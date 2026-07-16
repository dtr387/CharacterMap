/**
 * Dev-only in-memory implementation of the CharacterMapModel contract, used
 * by the UI dev harness (ui-dev.html) and its tests. The real implementation
 * lands with the model branch (src/model/MapDocument.ts); this one exists so
 * the UI can be exercised end-to-end without scene or model. DOM-free so it
 * also runs under vitest's node environment.
 */

import {
  ModelError,
  STARTER_TYPES,
  type AddCharacterInput,
  type AddLinkInput,
  type CameraState,
  type Character,
  type CharacterId,
  type CharacterMapModel,
  type Link,
  type LinkId,
  type MapFile,
  type MapFileV1,
  type ModelErrorCode,
  type ModelEvent,
  type ModelListener,
  type RelationType,
  type RelationTypeId,
  type TypeDisposition,
  type Vec3,
} from '../../model';

const copyVec = (v: Vec3): Vec3 => ({ x: v.x, y: v.y, z: v.z });

let idCounter = 0;
const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${idCounter++}`;

/** Ordered pairs a link occupies for the duplicate rule. */
function occupiedPairs(link: Pick<Link, 'sourceId' | 'targetId' | 'directed'>): string[] {
  const forward = `${link.sourceId}>${link.targetId}`;
  if (link.directed) return [forward];
  return [forward, `${link.targetId}>${link.sourceId}`];
}

function hasDuplicates(links: readonly Link[]): boolean {
  const seen = new Set<string>();
  for (const link of links) {
    for (const pair of occupiedPairs(link)) {
      const key = `${link.typeId}:${pair}`;
      if (seen.has(key)) return true;
      seen.add(key);
    }
  }
  return false;
}

export function createFakeModel(file?: MapFile | MapFileV1): CharacterMapModel {
  let characters: Character[] = (file?.characters ?? []).map((c) => ({
    ...c,
    position: copyVec(c.position),
  }));
  let relationTypes: RelationType[] = (file?.relationTypes ?? STARTER_TYPES).map((t) => ({ ...t }));
  let links: Link[] = (file?.links ?? []).map((l) => ({ ...l }));
  let camera: CameraState = file
    ? { position: copyVec(file.camera.position), target: copyVec(file.camera.target) }
    : { position: { x: 0, y: 0, z: 10 }, target: { x: 0, y: 0, z: 0 } };
  let dirty = false;

  const listeners = new Set<ModelListener>();
  /** Notify without touching the dirty flag (saved-state-changed, spec 004). */
  const notify = (event: ModelEvent) => {
    for (const listener of [...listeners]) listener(event);
  };
  const emit = (event: ModelEvent) => {
    dirty = true;
    notify(event);
  };

  // History (spec 003): simple functional undo/redo so the UI dev harness can
  // exercise the toolbar buttons and shortcuts. The fake replaces its arrays
  // on every mutation (never mutates them), so a snapshot is just the three
  // references. No coalescing or saved-position dirty tracking here — that
  // fidelity lives in the real model (MapDocument).
  interface FakeSnapshot {
    characters: Character[];
    relationTypes: RelationType[];
    links: Link[];
  }
  let past: FakeSnapshot[] = [];
  let future: FakeSnapshot[] = [];
  const snapshot = (): FakeSnapshot => ({ characters, relationTypes, links });
  /** Call once per mutation, after every validation throw, before applying. */
  const record = () => {
    past = [...past, snapshot()].slice(-100);
    future = [];
  };

  const requireName = (name: string): string => {
    const trimmed = name.trim();
    if (!trimmed) throw new ModelError('name-required', 'A non-empty name is required.');
    return trimmed;
  };

  const getCharacter = (id: CharacterId) => characters.find((c) => c.id === id);
  const getRelationType = (id: RelationTypeId) => relationTypes.find((t) => t.id === id);
  const getLink = (id: LinkId) => links.find((l) => l.id === id);

  const checkLink = (
    sourceId: CharacterId,
    targetId: CharacterId,
    typeId: RelationTypeId,
    directed: boolean,
    ignoreLinkId?: LinkId,
  ): ModelErrorCode | null => {
    if (!getCharacter(sourceId) || !getCharacter(targetId)) return 'missing-character';
    if (!getRelationType(typeId)) return 'missing-type';
    if (sourceId === targetId) return 'self-link';
    const candidate = new Set(occupiedPairs({ sourceId, targetId, directed }));
    for (const link of links) {
      if (link.id === ignoreLinkId || link.typeId !== typeId) continue;
      for (const pair of occupiedPairs(link)) {
        if (candidate.has(pair)) return 'duplicate-link';
      }
    }
    return null;
  };

  const assertLinkAllowed = (
    sourceId: CharacterId,
    targetId: CharacterId,
    typeId: RelationTypeId,
    directed: boolean,
    ignoreLinkId?: LinkId,
  ) => {
    const code = checkLink(sourceId, targetId, typeId, directed, ignoreLinkId);
    if (code) throw new ModelError(code, `Link rejected: ${code}`);
  };

  return {
    get characters() {
      return characters as readonly Character[];
    },
    get relationTypes() {
      return relationTypes as readonly RelationType[];
    },
    get links() {
      return links as readonly Link[];
    },
    get camera() {
      return camera;
    },
    get dirty() {
      return dirty;
    },

    getCharacter,
    getRelationType,
    getLink,
    linksFor: (id) => links.filter((l) => l.sourceId === id || l.targetId === id),
    linksBetween: (a, b) =>
      links.filter(
        (l) =>
          (l.sourceId === a && l.targetId === b) || (l.sourceId === b && l.targetId === a),
      ),
    checkLink,

    addCharacter(input: AddCharacterInput): Character {
      const character: Character = {
        id: newId('c'),
        name: requireName(input.name),
        description: input.description ?? '',
        position: copyVec(input.position),
        ...(input.picture !== undefined ? { picture: input.picture } : {}),
      };
      record();
      characters = [...characters, character];
      emit({ kind: 'character-added', id: character.id });
      return character;
    },

    updateCharacter(id, patch) {
      const existing = getCharacter(id);
      if (!existing) throw new ModelError('missing-character', `No character ${id}`);
      const next: Character = { ...existing, ...patch };
      if ('name' in patch) next.name = requireName(patch.name ?? '');
      // Optional fields explicitly set to undefined are removed, like MapDocument.
      for (const key of ['picture', 'glowColor', 'glowSize', 'starSize'] as const) {
        if (key in patch && patch[key] === undefined) delete next[key];
      }
      record();
      characters = characters.map((c) => (c.id === id ? next : c));
      emit({ kind: 'character-updated', id });
    },

    removeCharacter(id) {
      if (!getCharacter(id)) throw new ModelError('missing-character', `No character ${id}`);
      record();
      const attached = links.filter((l) => l.sourceId === id || l.targetId === id);
      links = links.filter((l) => l.sourceId !== id && l.targetId !== id);
      for (const link of attached) emit({ kind: 'link-removed', id: link.id });
      characters = characters.filter((c) => c.id !== id);
      emit({ kind: 'character-removed', id });
    },

    addRelationType(input) {
      const type: RelationType = {
        id: newId('rt'),
        name: requireName(input.name),
        color: input.color,
        lineStyle: input.lineStyle,
      };
      record();
      relationTypes = [...relationTypes, type];
      emit({ kind: 'type-added', id: type.id });
      return type;
    },

    updateRelationType(id, patch) {
      const existing = getRelationType(id);
      if (!existing) throw new ModelError('missing-type', `No relation type ${id}`);
      const next: RelationType = { ...existing, ...patch };
      if ('name' in patch) next.name = requireName(patch.name ?? '');
      record();
      relationTypes = relationTypes.map((t) => (t.id === id ? next : t));
      emit({ kind: 'type-updated', id });
    },

    removeRelationType(id, disposition?: TypeDisposition) {
      if (!getRelationType(id)) throw new ModelError('missing-type', `No relation type ${id}`);
      const using = links.filter((l) => l.typeId === id);
      if (using.length > 0) {
        if (!disposition) {
          throw new ModelError('type-in-use', `Relation type ${id} is used by ${using.length} link(s).`);
        }
        if (disposition.mode === 'reassign') {
          const to = disposition.toTypeId;
          if (to === id || !getRelationType(to)) {
            throw new ModelError('missing-type', `Cannot reassign to relation type ${to}`);
          }
          const next = links.map((l) => (l.typeId === id ? { ...l, typeId: to } : l));
          if (hasDuplicates(next)) {
            throw new ModelError('duplicate-link', 'Reassigning would create a duplicate link.');
          }
          record();
          links = next;
          for (const link of using) emit({ kind: 'link-updated', id: link.id });
        } else {
          record();
          links = links.filter((l) => l.typeId !== id);
          for (const link of using) emit({ kind: 'link-removed', id: link.id });
        }
      } else {
        record();
      }
      relationTypes = relationTypes.filter((t) => t.id !== id);
      emit({ kind: 'type-removed', id });
    },

    addLink(input: AddLinkInput): Link {
      assertLinkAllowed(input.sourceId, input.targetId, input.typeId, input.directed);
      const link: Link = {
        id: newId('l'),
        sourceId: input.sourceId,
        targetId: input.targetId,
        typeId: input.typeId,
        directed: input.directed,
        summaryForward: input.summaryForward ?? '',
        summaryReverse: input.summaryReverse ?? '',
      };
      record();
      links = [...links, link];
      emit({ kind: 'link-added', id: link.id });
      return link;
    },

    updateLink(id, patch) {
      const existing = getLink(id);
      if (!existing) throw new ModelError('missing-link', `No link ${id}`);
      const next: Link = { ...existing, ...patch };
      assertLinkAllowed(next.sourceId, next.targetId, next.typeId, next.directed, id);
      record();
      links = links.map((l) => (l.id === id ? next : l));
      emit({ kind: 'link-updated', id });
    },

    removeLink(id) {
      if (!getLink(id)) throw new ModelError('missing-link', `No link ${id}`);
      record();
      links = links.filter((l) => l.id !== id);
      emit({ kind: 'link-removed', id });
    },

    setCamera(state) {
      // Camera changes never enter undo history (spec 003): no record().
      camera = { position: copyVec(state.position), target: copyVec(state.target) };
      emit({ kind: 'camera-changed' });
    },

    get canUndo() {
      return past.length > 0;
    },
    get canRedo() {
      return future.length > 0;
    },
    undo() {
      const previous = past[past.length - 1];
      if (!previous) return;
      past = past.slice(0, -1);
      future = [...future, snapshot()];
      ({ characters, relationTypes, links } = previous);
      emit({ kind: 'document-replaced' }); // camera untouched
    },
    redo() {
      const next = future[future.length - 1];
      if (!next) return;
      future = future.slice(0, -1);
      past = [...past, snapshot()];
      ({ characters, relationTypes, links } = next);
      emit({ kind: 'document-replaced' });
    },

    toFile(): MapFile {
      return {
        version: 2,
        characters: characters.map((c) => ({ ...c, position: copyVec(c.position) })),
        relationTypes: relationTypes.map((t) => ({ ...t })),
        links: links.map((l) => ({ ...l })),
        camera: { position: copyVec(camera.position), target: copyVec(camera.target) },
      };
    },

    markSaved() {
      const wasDirty = dirty;
      dirty = false;
      if (wasDirty) notify({ kind: 'saved-state-changed' });
    },

    markDirty() {
      const wasDirty = dirty;
      dirty = true;
      if (!wasDirty) notify({ kind: 'saved-state-changed' });
    },

    subscribe(listener: ModelListener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
