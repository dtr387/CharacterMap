/**
 * DEV-ONLY minimal in-memory CharacterMapModel for exercising the scene layer
 * before the real model (feat/model) lands. Not imported by production code;
 * only src/scene/dev/main.ts (loaded via scene-dev.html) uses it.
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
  type ModelErrorCode,
  type ModelEvent,
  type ModelListener,
  type RelationType,
  type RelationTypeId,
  type TypeDisposition,
} from '../../model';

export interface FakeModel extends CharacterMapModel {
  /** Dev-only: swap the whole document and emit 'document-replaced'. */
  devReplaceDocument(file: Omit<MapFile, 'version'>): void;
}

export function createFakeModel(): FakeModel {
  let characters: Character[] = [];
  let relationTypes: RelationType[] = STARTER_TYPES.map((t) => ({ ...t }));
  let links: Link[] = [];
  let camera: CameraState = { position: { x: 0, y: 4, z: 14 }, target: { x: 0, y: 0, z: 0 } };
  let dirty = false;
  let nextId = 1;
  const listeners = new Set<ModelListener>();

  /** Notify without touching the dirty flag (saved-state-changed, spec 004). */
  const notify = (event: ModelEvent): void => {
    for (const listener of [...listeners]) listener(event);
  };
  const emit = (event: ModelEvent): void => {
    dirty = true;
    notify(event);
  };
  const id = (prefix: string): string => `${prefix}${nextId++}`;

  const checkLink = (
    sourceId: CharacterId,
    targetId: CharacterId,
    typeId: RelationTypeId,
    directed: boolean,
    ignoreLinkId?: LinkId,
  ): ModelErrorCode | null => {
    if (sourceId === targetId) return 'self-link';
    if (!characters.some((c) => c.id === sourceId) || !characters.some((c) => c.id === targetId)) {
      return 'missing-character';
    }
    if (!relationTypes.some((t) => t.id === typeId)) return 'missing-type';
    const occupies = (l: Pick<Link, 'sourceId' | 'targetId' | 'directed'>): Array<[string, string]> =>
      l.directed
        ? [[l.sourceId, l.targetId]]
        : [
            [l.sourceId, l.targetId],
            [l.targetId, l.sourceId],
          ];
    const wanted = occupies({ sourceId, targetId, directed });
    for (const existing of links) {
      if (existing.id === ignoreLinkId || existing.typeId !== typeId) continue;
      for (const [s, t] of occupies(existing)) {
        if (wanted.some(([ws, wt]) => ws === s && wt === t)) return 'duplicate-link';
      }
    }
    return null;
  };

  const model: FakeModel = {
    get characters() {
      return characters;
    },
    get relationTypes() {
      return relationTypes;
    },
    get links() {
      return links;
    },
    get camera() {
      return camera;
    },
    get dirty() {
      return dirty;
    },

    getCharacter: (cid) => characters.find((c) => c.id === cid),
    getRelationType: (tid) => relationTypes.find((t) => t.id === tid),
    getLink: (lid) => links.find((l) => l.id === lid),
    linksFor: (cid) => links.filter((l) => l.sourceId === cid || l.targetId === cid),
    linksBetween: (a, b) =>
      links.filter(
        (l) => (l.sourceId === a && l.targetId === b) || (l.sourceId === b && l.targetId === a),
      ),
    checkLink,

    addCharacter(input: AddCharacterInput): Character {
      if (!input.name.trim()) throw new ModelError('name-required', 'Name is required');
      const character: Character = {
        id: id('c'),
        name: input.name.trim(),
        description: input.description ?? '',
        position: { ...input.position },
        ...(input.picture !== undefined ? { picture: input.picture } : {}),
      };
      characters = [...characters, character];
      emit({ kind: 'character-added', id: character.id });
      return character;
    },
    updateCharacter(cid, patch) {
      const character = characters.find((c) => c.id === cid);
      if (!character) throw new ModelError('missing-character', `No character ${cid}`);
      characters = characters.map((c) => {
        if (c.id !== cid) return c;
        const next: Character = { ...c, ...patch };
        // Present-but-undefined optional keys clear the field, like MapDocument.
        for (const key of ['picture', 'glowColor', 'glowSize', 'starSize'] as const) {
          if (key in patch && patch[key] === undefined) delete next[key];
        }
        return next;
      });
      emit({ kind: 'character-updated', id: cid });
    },
    removeCharacter(cid) {
      if (!characters.some((c) => c.id === cid)) {
        throw new ModelError('missing-character', `No character ${cid}`);
      }
      const attached = links.filter((l) => l.sourceId === cid || l.targetId === cid);
      links = links.filter((l) => !attached.includes(l));
      for (const l of attached) emit({ kind: 'link-removed', id: l.id });
      characters = characters.filter((c) => c.id !== cid);
      emit({ kind: 'character-removed', id: cid });
    },

    addRelationType(input) {
      const type: RelationType = { id: id('rt-custom-'), ...input };
      relationTypes = [...relationTypes, type];
      emit({ kind: 'type-added', id: type.id });
      return type;
    },
    updateRelationType(tid, patch) {
      if (!relationTypes.some((t) => t.id === tid)) throw new ModelError('missing-type', `No type ${tid}`);
      relationTypes = relationTypes.map((t) => (t.id === tid ? { ...t, ...patch } : t));
      emit({ kind: 'type-updated', id: tid });
    },
    removeRelationType(tid, disposition?: TypeDisposition) {
      const used = links.filter((l) => l.typeId === tid);
      if (used.length > 0 && !disposition) {
        throw new ModelError('type-in-use', 'Type in use');
      }
      if (disposition?.mode === 'reassign') {
        links = links.map((l) => (l.typeId === tid ? { ...l, typeId: disposition.toTypeId } : l));
        for (const l of used) emit({ kind: 'link-updated', id: l.id });
      } else if (disposition?.mode === 'cascade') {
        links = links.filter((l) => l.typeId !== tid);
        for (const l of used) emit({ kind: 'link-removed', id: l.id });
      }
      relationTypes = relationTypes.filter((t) => t.id !== tid);
      emit({ kind: 'type-removed', id: tid });
    },

    addLink(input: AddLinkInput): Link {
      const error = checkLink(input.sourceId, input.targetId, input.typeId, input.directed);
      if (error) throw new ModelError(error, `Link rejected: ${error}`);
      const link: Link = {
        id: id('l'),
        sourceId: input.sourceId,
        targetId: input.targetId,
        typeId: input.typeId,
        directed: input.directed,
        summaryForward: input.summaryForward ?? '',
        summaryReverse: input.summaryReverse ?? '',
      };
      links = [...links, link];
      emit({ kind: 'link-added', id: link.id });
      return link;
    },
    updateLink(lid, patch) {
      const link = links.find((l) => l.id === lid);
      if (!link) throw new ModelError('missing-link', `No link ${lid}`);
      const next = { ...link, ...patch };
      const error = checkLink(next.sourceId, next.targetId, next.typeId, next.directed, lid);
      if (error) throw new ModelError(error, `Link rejected: ${error}`);
      links = links.map((l) => (l.id === lid ? next : l));
      emit({ kind: 'link-updated', id: lid });
    },
    removeLink(lid) {
      if (!links.some((l) => l.id === lid)) throw new ModelError('missing-link', `No link ${lid}`);
      links = links.filter((l) => l.id !== lid);
      emit({ kind: 'link-removed', id: lid });
    },

    setCamera(state: CameraState) {
      camera = { position: { ...state.position }, target: { ...state.target } };
      emit({ kind: 'camera-changed' });
    },

    // History (spec 003): the scene harness never drives undo/redo; these are
    // contract-satisfying no-ops only (the UI dev fake has a real history).
    get canUndo() {
      return false;
    },
    get canRedo() {
      return false;
    },
    undo() {},
    redo() {},

    toFile(): MapFile {
      return {
        version: 2,
        characters: characters.map((c) => ({ ...c })),
        relationTypes: relationTypes.map((t) => ({ ...t })),
        links: links.map((l) => ({ ...l })),
        camera: { position: { ...camera.position }, target: { ...camera.target } },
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
      return () => listeners.delete(listener);
    },

    devReplaceDocument(file) {
      characters = file.characters.map((c) => ({ ...c }));
      relationTypes = file.relationTypes.map((t) => ({ ...t }));
      links = file.links.map((l) => ({ ...l }));
      camera = { position: { ...file.camera.position }, target: { ...file.camera.target } };
      emit({ kind: 'document-replaced' });
      dirty = false;
    },
  };

  return model;
}
