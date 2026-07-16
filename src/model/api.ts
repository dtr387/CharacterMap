/**
 * Public contract of the model layer. The scene (Three.js) and UI (React)
 * layers depend only on this interface — never on the implementation class —
 * so the three layers can be developed and tested independently.
 *
 * Implemented by src/model/MapDocument.ts (feat/model).
 */

import type {
  CameraState,
  Character,
  CharacterId,
  Link,
  LinkId,
  MapFile,
  RelationType,
  RelationTypeId,
  Vec3,
} from './types';

/** Machine-readable reasons for rejected mutations. */
export type ModelErrorCode =
  | 'name-required'
  | 'missing-character'
  | 'missing-type'
  | 'missing-link'
  | 'self-link'
  | 'duplicate-link'
  | 'type-in-use'
  | 'invalid-file';

/** Every rejected mutation throws this; the model is left unchanged. */
export class ModelError extends Error {
  constructor(
    readonly code: ModelErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'ModelError';
  }
}

/**
 * Change notifications. Granular events carry the id of the affected entity;
 * 'document-replaced' fires after load/new-map and invalidates everything.
 * 'saved-state-changed' fires when the dirty flag actually transitions via
 * markDirty()/markSaved() (spec 004) — flag-only, never a history entry, and
 * never coalesced into content events.
 */
export type ModelEvent =
  | { kind: 'character-added' | 'character-updated' | 'character-removed'; id: CharacterId }
  | { kind: 'type-added' | 'type-updated' | 'type-removed'; id: RelationTypeId }
  | { kind: 'link-added' | 'link-updated' | 'link-removed'; id: LinkId }
  | { kind: 'camera-changed' }
  | { kind: 'saved-state-changed' }
  | { kind: 'document-replaced' };

export type ModelListener = (event: ModelEvent) => void;

/** What to do with a relation type's links when the type is deleted. */
export type TypeDisposition = { mode: 'cascade' } | { mode: 'reassign'; toTypeId: RelationTypeId };

export interface AddCharacterInput {
  name: string;
  position: Vec3;
  description?: string;
  picture?: string;
}

export interface AddLinkInput {
  sourceId: CharacterId;
  targetId: CharacterId;
  typeId: RelationTypeId;
  directed: boolean;
  summaryForward?: string;
  summaryReverse?: string;
}

/**
 * Duplicate rule (spec, Data model): a directed link occupies the ordered
 * pair (source, target) for its type; an undirected link occupies both
 * ordered pairs. A mutation is rejected with 'duplicate-link' if it would
 * make any ordered pair occupied twice for the same type. Self-links
 * (source === target) are always rejected with 'self-link'.
 */
export interface CharacterMapModel {
  // ---- Queries ------------------------------------------------------------
  // Query results are live read-only views of internal state. Never mutate
  // them — all writes go through the mutation methods, which validate, set
  // the dirty flag, and notify listeners. References may be invalidated by
  // subsequent mutations; re-query after a change event instead of caching.
  readonly characters: readonly Character[];
  readonly relationTypes: readonly RelationType[];
  readonly links: readonly Link[];
  readonly camera: CameraState;
  /** True when there are changes since the last markSaved()/load/new. */
  readonly dirty: boolean;

  getCharacter(id: CharacterId): Character | undefined;
  getRelationType(id: RelationTypeId): RelationType | undefined;
  getLink(id: LinkId): Link | undefined;
  /** All links where the character is source or target. */
  linksFor(id: CharacterId): readonly Link[];
  /** All links between the unordered pair {a, b}. */
  linksBetween(a: CharacterId, b: CharacterId): readonly Link[];
  /**
   * Preflight for the duplicate rule, for inline UI validation. `ignoreLinkId`
   * excludes an existing link from the check (when editing that link).
   * Returns null when allowed, otherwise the error code that addLink or
   * updateLink would throw.
   */
  checkLink(
    sourceId: CharacterId,
    targetId: CharacterId,
    typeId: RelationTypeId,
    directed: boolean,
    ignoreLinkId?: LinkId,
  ): ModelErrorCode | null;

  // ---- Mutations (throw ModelError; model unchanged on throw) --------------
  addCharacter(input: AddCharacterInput): Character;
  updateCharacter(id: CharacterId, patch: Partial<Omit<Character, 'id'>>): void;
  /** Also removes all links attached to the character. */
  removeCharacter(id: CharacterId): void;

  addRelationType(input: Omit<RelationType, 'id'>): RelationType;
  updateRelationType(id: RelationTypeId, patch: Partial<Omit<RelationType, 'id'>>): void;
  /**
   * Throws 'type-in-use' if links use the type and no disposition is given.
   * 'reassign' throws 'duplicate-link' if any reassigned link would collide.
   */
  removeRelationType(id: RelationTypeId, disposition?: TypeDisposition): void;

  addLink(input: AddLinkInput): Link;
  updateLink(id: LinkId, patch: Partial<Omit<Link, 'id'>>): void;
  removeLink(id: LinkId): void;

  setCamera(state: CameraState): void;

  // ---- History (spec 003, "Undo / redo") ------------------------------------
  /** True when undo()/redo() would change the document. */
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /**
   * Step backward/forward through mutation history. Every mutation above is
   * one undoable step (rapid updates to the same fields of the same entity
   * coalesce); camera changes never enter history and are never altered by
   * undo/redo. After a step the model emits 'document-replaced' so observers
   * fully resync. Safe no-ops when there is nothing to undo/redo.
   */
  undo(): void;
  redo(): void;

  // ---- Persistence ----------------------------------------------------------
  /** Serializable snapshot of the whole document (current save-file version). */
  toFile(): MapFile;
  /** Clears the dirty flag after a successful save. Emits
   * 'saved-state-changed' when the flag actually transitions. */
  markSaved(): void;
  /** Re-arms the unsaved-changes flag without altering content or history.
   *  Mirror of markSaved(); used by session restore (spec 004, FR-008).
   *  Emits 'saved-state-changed' when the flag actually transitions. */
  markDirty(): void;

  // ---- Change notification --------------------------------------------------
  /** Returns an unsubscribe function. Listeners fire synchronously after each change. */
  subscribe(listener: ModelListener): () => void;
}

/**
 * Factory contract, implemented in src/model/MapDocument.ts:
 *   createEmptyMap(): CharacterMapModel   — seeded with STARTER_TYPES, not dirty
 *   loadMap(data: unknown): CharacterMapModel — validates & migrates; throws
 *     ModelError('invalid-file') on anything malformed, not dirty on success
 */

/**
 * Relation types seeded into every new map (spec, Resolved question 3).
 * Stable ids so UIs can reference the default type for new links.
 */
export const STARTER_TYPES: readonly RelationType[] = [
  { id: 'rt-acquaintance', name: 'Acquaintance', color: '#9aa0a6', lineStyle: 'solid' },
  { id: 'rt-friend', name: 'Friend', color: '#4caf50', lineStyle: 'solid' },
  { id: 'rt-family', name: 'Family', color: '#2196f3', lineStyle: 'solid' },
  { id: 'rt-love', name: 'Love', color: '#e91e63', lineStyle: 'solid' },
  { id: 'rt-rival', name: 'Rival', color: '#ff9800', lineStyle: 'dashed' },
  { id: 'rt-enemy', name: 'Enemy', color: '#f44336', lineStyle: 'solid' },
  { id: 'rt-knows-of', name: 'Knows Of', color: '#9e9e9e', lineStyle: 'dotted' },
];

/** Default type for a freshly dragged link (spec, Resolved question 6). */
export const DEFAULT_LINK_TYPE_ID: RelationTypeId = 'rt-acquaintance';
