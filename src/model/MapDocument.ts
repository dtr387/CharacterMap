/**
 * MapDocument — implementation of the CharacterMapModel contract (api.ts).
 * See specs/001-core-node-graph.md, "Data model" and "Persistence".
 *
 * Pure TypeScript: no Three.js, React, or DOM dependencies.
 */

import {
  ModelError,
  STARTER_TYPES,
  type AddCharacterInput,
  type AddLinkInput,
  type CharacterMapModel,
  type ModelErrorCode,
  type ModelEvent,
  type ModelListener,
  type TypeDisposition,
} from './api';
import { GLOW_SIZE_MAX, GLOW_SIZE_MIN, STAR_SIZE_MAX, STAR_SIZE_MIN } from './glow';
import type {
  CameraState,
  Character,
  CharacterId,
  LineStyle,
  Link,
  LinkId,
  MapFile,
  RelationType,
  RelationTypeId,
  Vec3,
} from './types';

/** Default view for a fresh map: camera pulled back on +Z, looking at the origin. */
const DEFAULT_CAMERA: CameraState = {
  position: { x: 0, y: 0, z: 12 },
  target: { x: 0, y: 0, z: 0 },
};

// ---- Cloning helpers (keep internal state unaliased from caller objects) ----

function cloneVec3(v: Vec3): Vec3 {
  return { x: v.x, y: v.y, z: v.z };
}

function cloneCamera(c: CameraState): CameraState {
  return { position: cloneVec3(c.position), target: cloneVec3(c.target) };
}

function cloneCharacter(c: Character): Character {
  const copy: Character = {
    id: c.id,
    name: c.name,
    description: c.description,
    position: cloneVec3(c.position),
  };
  if (c.picture !== undefined) copy.picture = c.picture;
  if (c.glowColor !== undefined) copy.glowColor = c.glowColor;
  if (c.glowSize !== undefined) copy.glowSize = c.glowSize;
  if (c.starSize !== undefined) copy.starSize = c.starSize;
  return copy;
}

function cloneRelationType(t: RelationType): RelationType {
  return { ...t };
}

function cloneLink(l: Link): Link {
  return { ...l };
}

// ---- History (spec 003, "Undo / redo") --------------------------------------

/**
 * Undo history is snapshot-based: after every successful mutation the mutable
 * document state (characters, relation types, links — never the camera) is
 * deep-cloned and appended. Clones share immutable strings, so snapshots are
 * cheap at this document scale, and restoring one can never desync from an
 * inverse-operation bug.
 */
interface HistorySnapshot {
  readonly characters: readonly Character[];
  readonly relationTypes: readonly RelationType[];
  readonly links: readonly Link[];
}

/** Maximum undoable steps kept; the oldest step drops beyond this. */
const HISTORY_LIMIT = 100;

/**
 * Successive updates to the same field-set of the same entity merge into one
 * undo step while each follows the previous within this window (sliding, so a
 * continuously typed sentence or dragged slider is a single step).
 */
const COALESCE_WINDOW_MS = 800;

/** Coalescing identity: entity kind + id + the exact set of patched fields. */
function updateCoalesceKey(
  kind: 'character' | 'type' | 'link',
  id: string,
  patch: Record<string, unknown>,
): string {
  return `${kind}:${id}:${Object.keys(patch).sort().join(',')}`;
}

// ---- Duplicate rule (api.ts): ordered pairs occupied per relation type -----

function pairKey(typeId: RelationTypeId, sourceId: CharacterId, targetId: CharacterId): string {
  return `${typeId}\u0000${sourceId}\u0000${targetId}`;
}

/** Ordered pairs a link occupies for its type: one if directed, both if two-way. */
function occupiedKeys(
  typeId: RelationTypeId,
  sourceId: CharacterId,
  targetId: CharacterId,
  directed: boolean,
): string[] {
  return directed
    ? [pairKey(typeId, sourceId, targetId)]
    : [pairKey(typeId, sourceId, targetId), pairKey(typeId, targetId, sourceId)];
}

// ---- Shared validation --------------------------------------------------

function requireName(name: string, what: string): string {
  const trimmed = name.trim();
  if (trimmed === '') {
    throw new ModelError('name-required', `A ${what} needs a non-empty name.`);
  }
  return trimmed;
}

/**
 * Spec-002 star fields, validated identically by updateCharacter and the
 * save-file loader. The ModelErrorCode union is frozen (api.ts must not
 * change), so malformed values reuse 'invalid-file' as the generic
 * bad-value code; the message names the offending field.
 */
function requireGlowColor(value: string, where: string): string {
  if (!HEX_COLOR.test(value)) {
    throw new ModelError('invalid-file', `${where} must be a CSS hex color like "#66ccff".`);
  }
  return value;
}

function requireSizeInRange(value: number, min: number, max: number, where: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new ModelError(
      'invalid-file',
      `${where} must be a finite number between ${min} and ${max}.`,
    );
  }
  return value;
}

function newId(): string {
  return crypto.randomUUID();
}

export class MapDocument implements CharacterMapModel {
  private readonly _characters: Character[];
  private readonly _relationTypes: RelationType[];
  private readonly _links: Link[];
  private _camera: CameraState;
  private readonly listeners = new Set<ModelListener>();

  // History (spec 003): states[index] is always the current document state;
  // entries before it are undoable, after it redoable. History is per-instance
  // session state — a fresh document (New/Open) starts with only its baseline.
  private readonly states: HistorySnapshot[];
  private index = 0;
  /** History position at the last markSaved()/construction; -1 once that
   * position has been dropped by the HISTORY_LIMIT cap (unreachable). */
  private savedIndex = 0;
  /** Camera changes never enter history but do count as unsaved changes. */
  private cameraDirty = false;
  /** Set by markDirty() (spec 004 session restore): forces dirty regardless of
   * history position, until the next markSaved(). Never set by mutations. */
  private restoredDirty = false;
  private coalesceKey: string | null = null;
  private coalesceTime = 0;
  /** Non-null while a mutation runs: events buffer here and flush after the
   * history push, so listeners never observe a half-recorded mutation. */
  private pendingEvents: ModelEvent[] | null = null;

  /**
   * Prefer the factories: createEmptyMap() and loadMap(). The file, when
   * given, must already be validated; it is deep-copied, never aliased.
   */
  constructor(file?: MapFile) {
    if (file) {
      this._characters = file.characters.map(cloneCharacter);
      this._relationTypes = file.relationTypes.map(cloneRelationType);
      this._links = file.links.map(cloneLink);
      this._camera = cloneCamera(file.camera);
    } else {
      this._characters = [];
      this._relationTypes = STARTER_TYPES.map(cloneRelationType);
      this._links = [];
      this._camera = cloneCamera(DEFAULT_CAMERA);
    }
    this.states = [this.captureSnapshot()];
  }

  // ---- Queries ------------------------------------------------------------
  // Per api.ts: query results are live read-only views of internal state —
  // never mutated by callers (only `camera` returns a copy; it is small and
  // the natural thing to feed back into setCamera). All writes go through
  // the mutation methods below.

  get characters(): readonly Character[] {
    return this._characters;
  }

  get relationTypes(): readonly RelationType[] {
    return this._relationTypes;
  }

  get links(): readonly Link[] {
    return this._links;
  }

  get camera(): CameraState {
    return cloneCamera(this._camera);
  }

  get dirty(): boolean {
    // Dirty tracks truth across undo/redo: standing exactly on the last-saved
    // history position with an unmoved camera is clean; anything else is not.
    // restoredDirty (markDirty) pins the flag until the next markSaved().
    return this.restoredDirty || this.cameraDirty || this.index !== this.savedIndex;
  }

  getCharacter(id: CharacterId): Character | undefined {
    return this._characters.find((c) => c.id === id);
  }

  getRelationType(id: RelationTypeId): RelationType | undefined {
    return this._relationTypes.find((t) => t.id === id);
  }

  getLink(id: LinkId): Link | undefined {
    return this._links.find((l) => l.id === id);
  }

  linksFor(id: CharacterId): readonly Link[] {
    return this._links.filter((l) => l.sourceId === id || l.targetId === id);
  }

  linksBetween(a: CharacterId, b: CharacterId): readonly Link[] {
    return this._links.filter(
      (l) =>
        (l.sourceId === a && l.targetId === b) || (l.sourceId === b && l.targetId === a),
    );
  }

  checkLink(
    sourceId: CharacterId,
    targetId: CharacterId,
    typeId: RelationTypeId,
    directed: boolean,
    ignoreLinkId?: LinkId,
  ): ModelErrorCode | null {
    if (!this.getCharacter(sourceId) || !this.getCharacter(targetId)) {
      return 'missing-character';
    }
    if (!this.getRelationType(typeId)) return 'missing-type';
    if (sourceId === targetId) return 'self-link';
    const wanted = new Set(occupiedKeys(typeId, sourceId, targetId, directed));
    for (const link of this._links) {
      if (link.id === ignoreLinkId || link.typeId !== typeId) continue;
      for (const key of occupiedKeys(link.typeId, link.sourceId, link.targetId, link.directed)) {
        if (wanted.has(key)) return 'duplicate-link';
      }
    }
    return null;
  }

  // ---- Mutations ------------------------------------------------------------

  addCharacter(input: AddCharacterInput): Character {
    return this.record(null, () => {
      const name = requireName(input.name, 'character');
      const character: Character = {
        id: newId(),
        name,
        description: input.description ?? '',
        position: cloneVec3(input.position),
      };
      if (input.picture !== undefined) character.picture = input.picture;
      this._characters.push(character);
      this.touch({ kind: 'character-added', id: character.id });
      return cloneCharacter(character);
    });
  }

  updateCharacter(id: CharacterId, patch: Partial<Omit<Character, 'id'>>): void {
    this.record(updateCoalesceKey('character', id, patch), () => {
      this.applyCharacterUpdate(id, patch);
    });
  }

  private applyCharacterUpdate(id: CharacterId, patch: Partial<Omit<Character, 'id'>>): void {
    const character = this.getCharacter(id);
    if (!character) {
      throw new ModelError('missing-character', `No character with id "${id}".`);
    }
    // Validate everything before mutating anything.
    const name = patch.name !== undefined ? requireName(patch.name, 'character') : undefined;
    if (patch.glowColor !== undefined) requireGlowColor(patch.glowColor, 'glowColor');
    if (patch.glowSize !== undefined) {
      requireSizeInRange(patch.glowSize, GLOW_SIZE_MIN, GLOW_SIZE_MAX, 'glowSize');
    }
    if (patch.starSize !== undefined) {
      requireSizeInRange(patch.starSize, STAR_SIZE_MIN, STAR_SIZE_MAX, 'starSize');
    }
    if (name !== undefined) character.name = name;
    if (patch.description !== undefined) character.description = patch.description;
    if (patch.position !== undefined) character.position = cloneVec3(patch.position);
    // Present-but-undefined optional keys clear the override (same for all four).
    if ('picture' in patch) {
      if (patch.picture === undefined) delete character.picture;
      else character.picture = patch.picture;
    }
    if ('glowColor' in patch) {
      if (patch.glowColor === undefined) delete character.glowColor;
      else character.glowColor = patch.glowColor;
    }
    if ('glowSize' in patch) {
      if (patch.glowSize === undefined) delete character.glowSize;
      else character.glowSize = patch.glowSize;
    }
    if ('starSize' in patch) {
      if (patch.starSize === undefined) delete character.starSize;
      else character.starSize = patch.starSize;
    }
    this.touch({ kind: 'character-updated', id });
  }

  removeCharacter(id: CharacterId): void {
    this.record(null, () => {
      const index = this._characters.findIndex((c) => c.id === id);
      if (index === -1) {
        throw new ModelError('missing-character', `No character with id "${id}".`);
      }
      // Cascade: a character's links go with it (spec, acceptance criterion 10).
      // The whole cascade is one history step: undo restores links and all.
      const attached = this._links.filter((l) => l.sourceId === id || l.targetId === id);
      for (const link of attached) {
        this._links.splice(this._links.indexOf(link), 1);
        this.touch({ kind: 'link-removed', id: link.id });
      }
      this._characters.splice(index, 1);
      this.touch({ kind: 'character-removed', id });
    });
  }

  addRelationType(input: Omit<RelationType, 'id'>): RelationType {
    return this.record(null, () => {
      const name = requireName(input.name, 'relation type');
      const type: RelationType = {
        id: newId(),
        name,
        color: input.color,
        lineStyle: input.lineStyle,
      };
      this._relationTypes.push(type);
      this.touch({ kind: 'type-added', id: type.id });
      return cloneRelationType(type);
    });
  }

  updateRelationType(id: RelationTypeId, patch: Partial<Omit<RelationType, 'id'>>): void {
    this.record(updateCoalesceKey('type', id, patch), () => {
      const type = this.getRelationType(id);
      if (!type) throw new ModelError('missing-type', `No relation type with id "${id}".`);
      const name = patch.name !== undefined ? requireName(patch.name, 'relation type') : undefined;
      if (name !== undefined) type.name = name;
      if (patch.color !== undefined) type.color = patch.color;
      if (patch.lineStyle !== undefined) type.lineStyle = patch.lineStyle;
      this.touch({ kind: 'type-updated', id });
    });
  }

  removeRelationType(id: RelationTypeId, disposition?: TypeDisposition): void {
    this.record(null, () => {
      this.applyRelationTypeRemoval(id, disposition);
    });
  }

  private applyRelationTypeRemoval(id: RelationTypeId, disposition?: TypeDisposition): void {
    const index = this._relationTypes.findIndex((t) => t.id === id);
    if (index === -1) {
      throw new ModelError('missing-type', `No relation type with id "${id}".`);
    }
    const used = this._links.filter((l) => l.typeId === id);
    if (used.length > 0 && !disposition) {
      throw new ModelError(
        'type-in-use',
        `${used.length} link(s) use this relation type; pass a disposition (cascade or reassign) to remove it.`,
      );
    }
    if (used.length > 0 && disposition?.mode === 'reassign') {
      const { toTypeId } = disposition;
      if (toTypeId === id) {
        throw new ModelError(
          'missing-type',
          'Cannot reassign links to the relation type being removed.',
        );
      }
      if (!this.getRelationType(toTypeId)) {
        throw new ModelError('missing-type', `No relation type with id "${toTypeId}" to reassign to.`);
      }
      // Validate every reassignment (against existing links of the target type
      // AND the other reassigned links) before mutating anything.
      const occupied = new Set<string>();
      for (const link of this._links) {
        if (link.typeId !== toTypeId) continue;
        for (const key of occupiedKeys(toTypeId, link.sourceId, link.targetId, link.directed)) {
          occupied.add(key);
        }
      }
      for (const link of used) {
        for (const key of occupiedKeys(toTypeId, link.sourceId, link.targetId, link.directed)) {
          if (occupied.has(key)) {
            throw new ModelError(
              'duplicate-link',
              `Reassigning would create a duplicate link between "${link.sourceId}" and "${link.targetId}" for the target type.`,
            );
          }
          occupied.add(key);
        }
      }
      for (const link of used) {
        link.typeId = toTypeId;
        this.touch({ kind: 'link-updated', id: link.id });
      }
    } else if (used.length > 0) {
      // cascade
      for (const link of used) {
        this._links.splice(this._links.indexOf(link), 1);
        this.touch({ kind: 'link-removed', id: link.id });
      }
    }
    this._relationTypes.splice(index, 1);
    this.touch({ kind: 'type-removed', id });
  }

  addLink(input: AddLinkInput): Link {
    return this.record(null, () => {
      this.assertLinkAllowed(input.sourceId, input.targetId, input.typeId, input.directed);
      const link: Link = {
        id: newId(),
        sourceId: input.sourceId,
        targetId: input.targetId,
        typeId: input.typeId,
        directed: input.directed,
        summaryForward: input.summaryForward ?? '',
        summaryReverse: input.summaryReverse ?? '',
      };
      this._links.push(link);
      this.touch({ kind: 'link-added', id: link.id });
      return cloneLink(link);
    });
  }

  updateLink(id: LinkId, patch: Partial<Omit<Link, 'id'>>): void {
    this.record(updateCoalesceKey('link', id, patch), () => {
      const link = this.getLink(id);
      if (!link) throw new ModelError('missing-link', `No link with id "${id}".`);
      // Merge into a candidate; only defined patch values apply. summaryReverse
      // is untouched by direction toggles, so it survives one-way round trips.
      const next = cloneLink(link);
      if (patch.sourceId !== undefined) next.sourceId = patch.sourceId;
      if (patch.targetId !== undefined) next.targetId = patch.targetId;
      if (patch.typeId !== undefined) next.typeId = patch.typeId;
      if (patch.directed !== undefined) next.directed = patch.directed;
      if (patch.summaryForward !== undefined) next.summaryForward = patch.summaryForward;
      if (patch.summaryReverse !== undefined) next.summaryReverse = patch.summaryReverse;
      this.assertLinkAllowed(next.sourceId, next.targetId, next.typeId, next.directed, id);
      Object.assign(link, next);
      this.touch({ kind: 'link-updated', id });
    });
  }

  removeLink(id: LinkId): void {
    this.record(null, () => {
      const index = this._links.findIndex((l) => l.id === id);
      if (index === -1) throw new ModelError('missing-link', `No link with id "${id}".`);
      this._links.splice(index, 1);
      this.touch({ kind: 'link-removed', id });
    });
  }

  setCamera(state: CameraState): void {
    // Camera changes never enter undo history (spec 003) but are savable
    // document state, so they still count as unsaved changes.
    this._camera = cloneCamera(state);
    this.cameraDirty = true;
    this.emit({ kind: 'camera-changed' });
  }

  // ---- History ----------------------------------------------------------------

  get canUndo(): boolean {
    return this.index > 0;
  }

  get canRedo(): boolean {
    return this.index < this.states.length - 1;
  }

  undo(): void {
    if (!this.canUndo) return;
    this.index--;
    this.restoreSnapshot(this.states[this.index]!);
    this.coalesceKey = null; // an edit after undo is always a fresh step
    this.emit({ kind: 'document-replaced' });
  }

  redo(): void {
    if (!this.canRedo) return;
    this.index++;
    this.restoreSnapshot(this.states[this.index]!);
    this.coalesceKey = null;
    this.emit({ kind: 'document-replaced' });
  }

  // ---- Persistence ----------------------------------------------------------

  toFile(): MapFile {
    return {
      version: 2,
      characters: this._characters.map(cloneCharacter),
      relationTypes: this._relationTypes.map(cloneRelationType),
      links: this._links.map(cloneLink),
      camera: cloneCamera(this._camera),
    };
  }

  markSaved(): void {
    const wasDirty = this.dirty;
    this.savedIndex = this.index; // undoing back here is clean again
    this.cameraDirty = false;
    this.restoredDirty = false;
    this.coalesceKey = null; // edits after a save must not merge into the saved step
    // Flag-only event (spec 004): fires only on an actual transition, so
    // observers (auto-save, toolbar indicator) track the dirty bit accurately.
    if (wasDirty) this.emit({ kind: 'saved-state-changed' });
  }

  markDirty(): void {
    // Mirror of markSaved() (spec 004, FR-008): re-arms the unsaved-changes
    // flag after a dirty session restore. No content change, no history entry.
    const wasDirty = this.dirty;
    this.restoredDirty = true;
    if (!wasDirty) this.emit({ kind: 'saved-state-changed' });
  }

  // ---- Change notification --------------------------------------------------

  subscribe(listener: ModelListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  // ---- Internals ------------------------------------------------------------

  private assertLinkAllowed(
    sourceId: CharacterId,
    targetId: CharacterId,
    typeId: RelationTypeId,
    directed: boolean,
    ignoreLinkId?: LinkId,
  ): void {
    const code = this.checkLink(sourceId, targetId, typeId, directed, ignoreLinkId);
    if (code === null) return;
    switch (code) {
      case 'missing-character':
        throw new ModelError(
          code,
          `Link endpoints must be existing characters (got "${sourceId}" → "${targetId}").`,
        );
      case 'missing-type':
        throw new ModelError(code, `No relation type with id "${typeId}".`);
      case 'self-link':
        throw new ModelError(code, 'A character cannot be linked to itself.');
      default:
        throw new ModelError(
          'duplicate-link',
          'These characters already have a link of this type in that direction.',
        );
    }
  }

  /**
   * Run one public mutation as one history step. The body validates before
   * mutating (class invariant), so a throw means nothing changed and nothing
   * is recorded. Events the body raises via touch() are buffered and flushed
   * only after the history push, so listeners always observe the document
   * with its history already consistent.
   */
  private record<T>(coalesceKey: string | null, mutation: () => T): T {
    const buffered: ModelEvent[] = [];
    this.pendingEvents = buffered;
    let result: T;
    try {
      result = mutation();
    } finally {
      this.pendingEvents = null;
    }
    this.pushHistory(coalesceKey);
    for (const event of buffered) this.emit(event);
    return result;
  }

  private pushHistory(coalesceKey: string | null): void {
    const now = Date.now();
    const snapshot = this.captureSnapshot();
    const coalesce =
      coalesceKey !== null &&
      coalesceKey === this.coalesceKey &&
      this.index === this.states.length - 1 &&
      now - this.coalesceTime <= COALESCE_WINDOW_MS;
    if (coalesce) {
      // Same field-set, same entity, within the window: replace the step's
      // end state instead of adding a new step. (markSaved and undo/redo
      // reset coalesceKey, so a saved or restored step is never overwritten.)
      this.states[this.index] = snapshot;
    } else {
      this.states.length = this.index + 1; // a new edit truncates the redo tail
      this.states.push(snapshot);
      this.index++;
      if (this.states.length > HISTORY_LIMIT + 1) {
        this.states.shift();
        this.index--;
        // The saved position slides with the drop; if it falls off the front,
        // the saved state is unreachable by undo and the document stays dirty.
        this.savedIndex = this.savedIndex <= 0 ? -1 : this.savedIndex - 1;
      }
    }
    this.coalesceKey = coalesceKey;
    this.coalesceTime = now;
  }

  private captureSnapshot(): HistorySnapshot {
    return {
      characters: this._characters.map(cloneCharacter),
      relationTypes: this._relationTypes.map(cloneRelationType),
      links: this._links.map(cloneLink),
    };
  }

  /** Replace live state with clones of a snapshot; the camera is untouched. */
  private restoreSnapshot(snapshot: HistorySnapshot): void {
    this._characters.length = 0;
    for (const character of snapshot.characters) this._characters.push(cloneCharacter(character));
    this._relationTypes.length = 0;
    for (const type of snapshot.relationTypes) this._relationTypes.push(cloneRelationType(type));
    this._links.length = 0;
    for (const link of snapshot.links) this._links.push(cloneLink(link));
  }

  /** Raise a mutation event: buffered while a mutation is being recorded. */
  private touch(event: ModelEvent): void {
    if (this.pendingEvents) {
      this.pendingEvents.push(event);
      return;
    }
    this.emit(event);
  }

  private emit(event: ModelEvent): void {
    for (const listener of [...this.listeners]) listener(event);
  }
}

// ---- Factories ---------------------------------------------------------------

/** New map: empty, seeded with STARTER_TYPES, default camera, not dirty. */
export function createEmptyMap(): MapDocument {
  return new MapDocument();
}

/**
 * Load a save file (parsed JSON of unknown shape). Accepts version 2 and
 * migrates version 1 transparently (v1 characters load with automatic glow
 * colors and size 1, i.e. the fields stay absent). Validates the whole file
 * before constructing anything, so a bad file never partially loads; throws
 * ModelError('invalid-file') with a message naming the offending field.
 * The result is not dirty.
 */
export function loadMap(data: unknown): MapDocument {
  return new MapDocument(validateMapFile(data));
}

// ---- Save-file validation ------------------------------------------------------

const LINE_STYLES: readonly LineStyle[] = ['solid', 'dashed', 'dotted'];

/** #rgb, #rgba, #rrggbb, or #rrggbbaa (types.ts documents colors as CSS hex). */
const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

function invalid(message: string): never {
  throw new ModelError('invalid-file', message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseString(value: unknown, path: string): string {
  if (typeof value !== 'string') invalid(`${path} must be a string.`);
  return value;
}

function parseName(value: unknown, path: string): string {
  if (parseString(value, path).trim() === '') {
    invalid(`${path} must be a non-empty name.`);
  }
  return value as string;
}

function parseId(value: unknown, path: string, seen: Set<string>): string {
  const id = parseString(value, path);
  if (id === '') invalid(`${path} must be a non-empty id.`);
  if (seen.has(id)) invalid(`${path} duplicates id "${id}".`);
  seen.add(id);
  return id;
}

function parseFiniteNumber(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    invalid(`${path} must be a finite number.`);
  }
  return value;
}

function parseVec3(value: unknown, path: string): Vec3 {
  if (!isRecord(value)) invalid(`${path} must be an object with x, y, z.`);
  return {
    x: parseFiniteNumber(value.x, `${path}.x`),
    y: parseFiniteNumber(value.y, `${path}.y`),
    z: parseFiniteNumber(value.z, `${path}.z`),
  };
}

function parseArray(value: unknown, path: string): readonly unknown[] {
  if (!Array.isArray(value)) invalid(`"${path}" must be an array.`);
  return value;
}

function parseCharacter(
  value: unknown,
  path: string,
  ids: Set<string>,
  version: 1 | 2,
): Character {
  if (!isRecord(value)) invalid(`${path} must be an object.`);
  const character: Character = {
    id: parseId(value.id, `${path}.id`, ids),
    name: parseName(value.name, `${path}.name`),
    description: parseString(value.description, `${path}.description`),
    position: parseVec3(value.position, `${path}.position`),
  };
  if (value.picture !== undefined) {
    character.picture = parseString(value.picture, `${path}.picture`);
  }
  if (version === 2) {
    // Spec-002 fields: optional; validated when present. Version-1 files
    // predate them, so they are ignored there (migration = fields absent).
    if (value.glowColor !== undefined) {
      character.glowColor = requireGlowColor(
        parseString(value.glowColor, `${path}.glowColor`),
        `${path}.glowColor`,
      );
    }
    if (value.glowSize !== undefined) {
      character.glowSize = requireSizeInRange(
        parseFiniteNumber(value.glowSize, `${path}.glowSize`),
        GLOW_SIZE_MIN,
        GLOW_SIZE_MAX,
        `${path}.glowSize`,
      );
    }
    if (value.starSize !== undefined) {
      character.starSize = requireSizeInRange(
        parseFiniteNumber(value.starSize, `${path}.starSize`),
        STAR_SIZE_MIN,
        STAR_SIZE_MAX,
        `${path}.starSize`,
      );
    }
  }
  return character;
}

function parseRelationType(value: unknown, path: string, ids: Set<string>): RelationType {
  if (!isRecord(value)) invalid(`${path} must be an object.`);
  const color = parseString(value.color, `${path}.color`);
  if (!HEX_COLOR.test(color)) invalid(`${path}.color must be a CSS hex color like "#e91e63".`);
  const lineStyle = parseString(value.lineStyle, `${path}.lineStyle`);
  if (!(LINE_STYLES as readonly string[]).includes(lineStyle)) {
    invalid(`${path}.lineStyle must be one of ${LINE_STYLES.join(', ')}.`);
  }
  return {
    id: parseId(value.id, `${path}.id`, ids),
    name: parseName(value.name, `${path}.name`),
    color,
    lineStyle: lineStyle as LineStyle,
  };
}

function parseLink(
  value: unknown,
  path: string,
  ids: Set<string>,
  characterIds: ReadonlySet<string>,
  typeIds: ReadonlySet<string>,
  occupied: Set<string>,
): Link {
  if (!isRecord(value)) invalid(`${path} must be an object.`);
  const sourceId = parseString(value.sourceId, `${path}.sourceId`);
  const targetId = parseString(value.targetId, `${path}.targetId`);
  const typeId = parseString(value.typeId, `${path}.typeId`);
  if (!characterIds.has(sourceId)) {
    invalid(`${path}.sourceId references unknown character "${sourceId}".`);
  }
  if (!characterIds.has(targetId)) {
    invalid(`${path}.targetId references unknown character "${targetId}".`);
  }
  if (!typeIds.has(typeId)) invalid(`${path}.typeId references unknown relation type "${typeId}".`);
  if (sourceId === targetId) invalid(`${path} links character "${sourceId}" to itself.`);
  if (typeof value.directed !== 'boolean') invalid(`${path}.directed must be a boolean.`);
  for (const key of occupiedKeys(typeId, sourceId, targetId, value.directed)) {
    if (occupied.has(key)) {
      invalid(`${path} duplicates an ordered pair for its relation type (duplicate-link rule).`);
    }
    occupied.add(key);
  }
  return {
    id: parseId(value.id, `${path}.id`, ids),
    sourceId,
    targetId,
    typeId,
    directed: value.directed,
    summaryForward: parseString(value.summaryForward, `${path}.summaryForward`),
    summaryReverse: parseString(value.summaryReverse, `${path}.summaryReverse`),
  };
}

/** Validates a v1 or v2 file; the result is always migrated to version 2. */
function validateMapFile(data: unknown): MapFile {
  if (!isRecord(data)) invalid('Save file must be a JSON object.');
  if (data.version !== 1 && data.version !== 2) {
    invalid(`Unsupported save-file version ${JSON.stringify(data.version)} (expected 1 or 2).`);
  }
  const version = data.version;

  const characterIds = new Set<string>();
  const characters = parseArray(data.characters, 'characters').map((v, i) =>
    parseCharacter(v, `characters[${i}]`, characterIds, version),
  );

  const typeIds = new Set<string>();
  const relationTypes = parseArray(data.relationTypes, 'relationTypes').map((v, i) =>
    parseRelationType(v, `relationTypes[${i}]`, typeIds),
  );

  const linkIds = new Set<string>();
  const occupied = new Set<string>();
  const links = parseArray(data.links, 'links').map((v, i) =>
    parseLink(v, `links[${i}]`, linkIds, characterIds, typeIds, occupied),
  );

  if (!isRecord(data.camera)) invalid('"camera" must be an object.');
  const camera: CameraState = {
    position: parseVec3(data.camera.position, 'camera.position'),
    target: parseVec3(data.camera.target, 'camera.target'),
  };

  return { version: 2, characters, relationTypes, links, camera };
}
