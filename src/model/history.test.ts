/**
 * Undo/redo history tests (spec 003, "3. Undo / redo", acceptance criterion
 * 13): a step for every mutation kind including cascades, coalescing, the
 * step cap, camera exclusion, dirty tracking across undo, canUndo/canRedo
 * transitions, and clean history on fresh/loaded documents.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type CharacterMapModel, type ModelEvent } from './api';
import { createEmptyMap, loadMap } from './MapDocument';

// ---- Helpers -----------------------------------------------------------------

function docWithCharacters(...names: string[]) {
  const doc = createEmptyMap();
  const ids = names.map(
    (name, i) => doc.addCharacter({ name, position: { x: i, y: 0, z: 0 } }).id,
  );
  return { doc, ids };
}

function recordEvents(doc: CharacterMapModel): ModelEvent[] {
  const events: ModelEvent[] = [];
  doc.subscribe((event) => events.push(event));
  return events;
}

/** The document's undoable content (everything except the camera). */
function content(doc: CharacterMapModel) {
  const { characters, relationTypes, links } = doc.toFile();
  return { characters, relationTypes, links };
}

// ---- Fresh documents ----------------------------------------------------------

describe('history starts empty', () => {
  it('a new document has nothing to undo or redo, and both are safe no-ops', () => {
    const doc = createEmptyMap();
    expect(doc.canUndo).toBe(false);
    expect(doc.canRedo).toBe(false);
    const events = recordEvents(doc);
    const before = doc.toFile();
    doc.undo();
    doc.redo();
    expect(events).toEqual([]);
    expect(doc.toFile()).toEqual(before);
    expect(doc.dirty).toBe(false);
  });

  it('a loaded document starts with empty history — load/new are not undoable', () => {
    const source = createEmptyMap();
    source.addCharacter({ name: 'Alice', position: { x: 0, y: 0, z: 0 } });
    const loaded = loadMap(JSON.parse(JSON.stringify(source.toFile())));
    expect(loaded.canUndo).toBe(false);
    expect(loaded.canRedo).toBe(false);
    loaded.undo(); // no-op: cannot undo past the loaded baseline
    expect(loaded.characters).toHaveLength(1);
    expect(loaded.dirty).toBe(false);
  });
});

// ---- Every mutation kind is one undoable, redoable step -------------------------

describe('undo/redo per mutation kind', () => {
  it('addCharacter', () => {
    const doc = createEmptyMap();
    const before = content(doc);
    doc.addCharacter({ name: 'Alice', position: { x: 1, y: 2, z: 3 } });
    const after = content(doc);
    doc.undo();
    expect(content(doc)).toEqual(before);
    doc.redo();
    expect(content(doc)).toEqual(after); // same id and fields, exactly
  });

  it('updateCharacter', () => {
    const { doc, ids } = docWithCharacters('Alice');
    const before = content(doc);
    doc.updateCharacter(ids[0]!, { name: 'Alicia', glowColor: '#66ccff' });
    const after = content(doc);
    doc.undo();
    expect(content(doc)).toEqual(before);
    expect(doc.getCharacter(ids[0]!)?.name).toBe('Alice');
    expect(doc.getCharacter(ids[0]!)?.glowColor).toBeUndefined();
    doc.redo();
    expect(content(doc)).toEqual(after);
  });

  it('removeCharacter restores the character AND its cascaded links on undo', () => {
    const { doc, ids } = docWithCharacters('Alice', 'Bob', 'Cara');
    const [a, b, c] = ids as [string, string, string];
    doc.addLink({ sourceId: a, targetId: b, typeId: 'rt-friend', directed: false });
    doc.addLink({ sourceId: c, targetId: a, typeId: 'rt-rival', directed: true });
    const survivor = doc.addLink({ sourceId: b, targetId: c, typeId: 'rt-family', directed: false });
    const before = content(doc);

    doc.removeCharacter(a); // one step: character + 2 attached links
    expect(doc.characters).toHaveLength(2);
    expect(doc.links.map((l) => l.id)).toEqual([survivor.id]);

    doc.undo();
    expect(content(doc)).toEqual(before);
    expect(doc.linksFor(a)).toHaveLength(2);

    doc.redo(); // the cascade redoes as one step too
    expect(doc.characters.map((ch) => ch.id)).toEqual([b, c]);
    expect(doc.links.map((l) => l.id)).toEqual([survivor.id]);
  });

  it('addRelationType / updateRelationType', () => {
    const doc = createEmptyMap();
    const before = content(doc);
    const type = doc.addRelationType({ name: 'Nemesis', color: '#ab12cd', lineStyle: 'dotted' });
    doc.updateRelationType(type.id, { color: '#000000' });
    doc.undo(); // update undone
    expect(doc.getRelationType(type.id)?.color).toBe('#ab12cd');
    doc.undo(); // add undone
    expect(content(doc)).toEqual(before);
    doc.redo();
    doc.redo();
    expect(doc.getRelationType(type.id)?.color).toBe('#000000');
  });

  it('removeRelationType with cascade restores the type and its links on undo', () => {
    const { doc, ids } = docWithCharacters('Alice', 'Bob');
    const [a, b] = ids as [string, string];
    doc.addLink({ sourceId: a, targetId: b, typeId: 'rt-love', directed: false });
    const before = content(doc);

    doc.removeRelationType('rt-love', { mode: 'cascade' });
    expect(doc.getRelationType('rt-love')).toBeUndefined();
    expect(doc.links).toHaveLength(0);

    doc.undo(); // one step: type + cascaded link both return
    expect(content(doc)).toEqual(before);

    doc.redo();
    expect(doc.getRelationType('rt-love')).toBeUndefined();
    expect(doc.links).toHaveLength(0);
  });

  it('removeRelationType with reassign restores original link types on undo', () => {
    const { doc, ids } = docWithCharacters('Alice', 'Bob');
    const [a, b] = ids as [string, string];
    const link = doc.addLink({ sourceId: a, targetId: b, typeId: 'rt-love', directed: false });
    const before = content(doc);

    doc.removeRelationType('rt-love', { mode: 'reassign', toTypeId: 'rt-friend' });
    expect(doc.getLink(link.id)?.typeId).toBe('rt-friend');

    doc.undo();
    expect(content(doc)).toEqual(before);
    expect(doc.getLink(link.id)?.typeId).toBe('rt-love');

    doc.redo();
    expect(doc.getRelationType('rt-love')).toBeUndefined();
    expect(doc.getLink(link.id)?.typeId).toBe('rt-friend');
  });

  it('addLink / updateLink / removeLink', () => {
    const { doc, ids } = docWithCharacters('Alice', 'Bob');
    const [a, b] = ids as [string, string];
    const empty = content(doc);

    const link = doc.addLink({ sourceId: a, targetId: b, typeId: 'rt-friend', directed: false });
    const added = content(doc);
    doc.updateLink(link.id, { directed: true, summaryForward: 'mentor' });
    const updated = content(doc);
    doc.removeLink(link.id);

    doc.undo();
    expect(content(doc)).toEqual(updated);
    doc.undo();
    expect(content(doc)).toEqual(added);
    doc.undo();
    expect(content(doc)).toEqual(empty);
    doc.redo();
    expect(content(doc)).toEqual(added);
    doc.redo();
    expect(content(doc)).toEqual(updated);
    doc.redo(); // back to the removed state
    expect(doc.links).toHaveLength(0);
    expect(doc.canRedo).toBe(false);
  });

  it('a failed mutation records nothing', () => {
    const { doc, ids } = docWithCharacters('Alice');
    expect(() => doc.updateCharacter(ids[0]!, { name: '  ' })).toThrow();
    expect(() => doc.removeCharacter('nope')).toThrow();
    expect(doc.canUndo).toBe(true); // only the addCharacter step exists
    doc.undo();
    expect(doc.canUndo).toBe(false);
  });
});

// ---- Events and observer resync --------------------------------------------------

describe('undo/redo events', () => {
  it('emits exactly one document-replaced per undo and per redo', () => {
    const { doc } = docWithCharacters('Alice');
    const events = recordEvents(doc);
    doc.undo();
    doc.redo();
    expect(events).toEqual([{ kind: 'document-replaced' }, { kind: 'document-replaced' }]);
  });

  it('mutation listeners observe the document only after the step is recorded', () => {
    const doc = createEmptyMap();
    let canUndoDuringEvent: boolean | null = null;
    doc.subscribe(() => {
      canUndoDuringEvent = doc.canUndo;
    });
    doc.addCharacter({ name: 'Alice', position: { x: 0, y: 0, z: 0 } });
    expect(canUndoDuringEvent).toBe(true);
  });
});

// ---- Redo truncation ---------------------------------------------------------------

describe('redo truncation', () => {
  it('a new mutation after undo drops the redo tail', () => {
    const doc = createEmptyMap();
    doc.addCharacter({ name: 'Alice', position: { x: 0, y: 0, z: 0 } });
    doc.addCharacter({ name: 'Bob', position: { x: 1, y: 0, z: 0 } });
    doc.undo();
    expect(doc.canRedo).toBe(true);

    doc.addCharacter({ name: 'Cara', position: { x: 2, y: 0, z: 0 } });
    expect(doc.canRedo).toBe(false);
    doc.redo(); // no-op
    expect(doc.characters.map((c) => c.name)).toEqual(['Alice', 'Cara']);

    doc.undo();
    doc.undo();
    expect(doc.characters).toEqual([]);
    expect(doc.canUndo).toBe(false);
  });
});

// ---- Coalescing ----------------------------------------------------------------------

describe('coalescing', () => {
  const T0 = 1_000_000;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(T0);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('rapid updates to the same field of the same entity merge into one step', () => {
    const { doc, ids } = docWithCharacters('Alice');
    const id = ids[0]!;
    // A "typed sentence": one description update per keystroke, 100ms apart.
    const sentence = 'She keeps the map.';
    for (let i = 1; i <= sentence.length; i++) {
      vi.setSystemTime(T0 + i * 100);
      doc.updateCharacter(id, { description: sentence.slice(0, i) });
    }
    expect(doc.getCharacter(id)?.description).toBe(sentence);

    doc.undo(); // the whole sentence is one step
    expect(doc.getCharacter(id)?.description).toBe('');
    expect(doc.getCharacter(id)?.name).toBe('Alice'); // add step still intact

    doc.redo(); // redo reproduces the coalesced step exactly
    expect(doc.getCharacter(id)?.description).toBe(sentence);
  });

  it('the window slides: a long drag with sub-800ms gaps is still one step', () => {
    const { doc, ids } = docWithCharacters('Alice');
    const id = ids[0]!;
    for (let i = 1; i <= 5; i++) {
      vi.setSystemTime(T0 + i * 700); // 5 updates spanning 3.5s, each gap < 800ms
      doc.updateCharacter(id, { glowSize: 1 + i * 0.2 });
    }
    doc.undo();
    expect(doc.getCharacter(id)?.glowSize).toBeUndefined();
    expect(doc.canUndo).toBe(true); // only the addCharacter step remains
  });

  it('updates beyond the window do not merge', () => {
    const { doc, ids } = docWithCharacters('Alice');
    const id = ids[0]!;
    doc.updateCharacter(id, { description: 'first' });
    vi.setSystemTime(T0 + 801);
    doc.updateCharacter(id, { description: 'second' });

    doc.undo();
    expect(doc.getCharacter(id)?.description).toBe('first');
    doc.undo();
    expect(doc.getCharacter(id)?.description).toBe('');
  });

  it('different field-sets of the same entity never merge', () => {
    const { doc, ids } = docWithCharacters('Alice');
    const id = ids[0]!;
    doc.updateCharacter(id, { description: 'scout' });
    doc.updateCharacter(id, { name: 'Alicia' }); // immediate, but different field
    doc.undo();
    expect(doc.getCharacter(id)).toMatchObject({ name: 'Alice', description: 'scout' });
    doc.undo();
    expect(doc.getCharacter(id)).toMatchObject({ name: 'Alice', description: '' });
  });

  it('the same field on different entities never merges', () => {
    const { doc, ids } = docWithCharacters('Alice', 'Bob');
    doc.updateCharacter(ids[0]!, { description: 'scout' });
    doc.updateCharacter(ids[1]!, { description: 'medic' });
    doc.undo();
    expect(doc.getCharacter(ids[1]!)?.description).toBe('');
    expect(doc.getCharacter(ids[0]!)?.description).toBe('scout');
  });

  it('adds and removes never merge with anything', () => {
    const doc = createEmptyMap();
    doc.addCharacter({ name: 'Alice', position: { x: 0, y: 0, z: 0 } });
    doc.addCharacter({ name: 'Bob', position: { x: 1, y: 0, z: 0 } });
    doc.undo();
    expect(doc.characters.map((c) => c.name)).toEqual(['Alice']);
  });

  it('undo breaks a coalescing run: typing after undo is a fresh step', () => {
    const { doc, ids } = docWithCharacters('Alice');
    const id = ids[0]!;
    doc.updateCharacter(id, { description: 'draft one' });
    doc.undo();
    doc.updateCharacter(id, { description: 'draft two' }); // same field, within window
    doc.undo();
    expect(doc.getCharacter(id)?.description).toBe(''); // not 'draft one'
    expect(doc.canRedo).toBe(true);
  });

  it('coalesced steps of link summaries redo exactly', () => {
    const { doc, ids } = docWithCharacters('Alice', 'Bob');
    const link = doc.addLink({
      sourceId: ids[0]!,
      targetId: ids[1]!,
      typeId: 'rt-friend',
      directed: false,
    });
    doc.updateLink(link.id, { summaryForward: 'old friends' });
    doc.updateLink(link.id, { summaryForward: 'old friends from school' });
    doc.undo();
    expect(doc.getLink(link.id)?.summaryForward).toBe('');
    doc.redo();
    expect(doc.getLink(link.id)?.summaryForward).toBe('old friends from school');
  });
});

// ---- Cap -------------------------------------------------------------------------------

describe('history cap', () => {
  it('keeps at most 100 undo steps, dropping the oldest', () => {
    const doc = createEmptyMap();
    for (let i = 0; i < 105; i++) {
      doc.addCharacter({ name: `C${i}`, position: { x: i, y: 0, z: 0 } });
    }
    let undos = 0;
    while (doc.canUndo) {
      doc.undo();
      undos++;
    }
    expect(undos).toBe(100);
    // The oldest 5 steps fell off: the floor state retains the first 5 adds.
    expect(doc.characters.map((c) => c.name)).toEqual(['C0', 'C1', 'C2', 'C3', 'C4']);
  });

  it('a saved position that falls off the cap can never read clean again', () => {
    const doc = createEmptyMap();
    doc.markSaved();
    for (let i = 0; i < 101; i++) {
      doc.addCharacter({ name: `C${i}`, position: { x: i, y: 0, z: 0 } });
    }
    while (doc.canUndo) doc.undo();
    expect(doc.dirty).toBe(true); // the saved state is unreachable
  });
});

// ---- Camera exclusion ---------------------------------------------------------------------

describe('camera exclusion', () => {
  it('setCamera creates no history step', () => {
    const doc = createEmptyMap();
    doc.setCamera({ position: { x: 5, y: 5, z: 5 }, target: { x: 0, y: 0, z: 0 } });
    expect(doc.canUndo).toBe(false);
    doc.undo(); // safe no-op
    expect(doc.camera.position).toEqual({ x: 5, y: 5, z: 5 });
  });

  it('undo/redo never alter the camera, and camera moves between edits are skipped', () => {
    const doc = createEmptyMap();
    doc.addCharacter({ name: 'Alice', position: { x: 0, y: 0, z: 0 } });
    doc.setCamera({ position: { x: 1, y: 1, z: 1 }, target: { x: 0, y: 0, z: 0 } });
    doc.addCharacter({ name: 'Bob', position: { x: 1, y: 0, z: 0 } });
    const finalCamera = { position: { x: 9, y: 9, z: 9 }, target: { x: 2, y: 2, z: 2 } };
    doc.setCamera(finalCamera);

    doc.undo(); // skips the camera moves entirely, lands on the Bob add
    expect(doc.characters.map((c) => c.name)).toEqual(['Alice']);
    expect(doc.camera).toEqual(finalCamera);
    doc.undo();
    expect(doc.characters).toEqual([]);
    expect(doc.camera).toEqual(finalCamera);
    doc.redo();
    expect(doc.camera).toEqual(finalCamera);
  });
});

// ---- Dirty tracking across undo/redo ----------------------------------------------------------

describe('dirty across undo/redo', () => {
  it('undoing back to the exact last-saved state clears dirty; other positions set it', () => {
    const doc = createEmptyMap();
    doc.addCharacter({ name: 'Alice', position: { x: 0, y: 0, z: 0 } });
    doc.markSaved();
    expect(doc.dirty).toBe(false);

    doc.addCharacter({ name: 'Bob', position: { x: 1, y: 0, z: 0 } });
    expect(doc.dirty).toBe(true);

    doc.undo(); // back at the saved position
    expect(doc.dirty).toBe(false);
    doc.undo(); // before the saved position
    expect(doc.dirty).toBe(true);
    doc.redo(); // saved again
    expect(doc.dirty).toBe(false);
    doc.redo(); // past it again
    expect(doc.dirty).toBe(true);
  });

  it('markSaved mid-history anchors the current position', () => {
    const doc = createEmptyMap();
    doc.addCharacter({ name: 'Alice', position: { x: 0, y: 0, z: 0 } });
    doc.addCharacter({ name: 'Bob', position: { x: 1, y: 0, z: 0 } });
    doc.undo();
    doc.markSaved(); // save while a redo tail exists
    expect(doc.dirty).toBe(false);
    doc.redo();
    expect(doc.dirty).toBe(true);
    doc.undo();
    expect(doc.dirty).toBe(false);
  });

  it('markSaved breaks coalescing so later typing never rewrites the saved step', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000_000);
    try {
      const { doc, ids } = docWithCharacters('Alice');
      const id = ids[0]!;
      doc.updateCharacter(id, { description: 'saved text' });
      doc.markSaved();
      doc.updateCharacter(id, { description: 'saved text plus more' }); // within the window
      expect(doc.dirty).toBe(true);
      doc.undo();
      expect(doc.getCharacter(id)?.description).toBe('saved text');
      expect(doc.dirty).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('an unsaved camera move keeps the document dirty even at the saved position', () => {
    const doc = createEmptyMap();
    doc.addCharacter({ name: 'Alice', position: { x: 0, y: 0, z: 0 } });
    doc.markSaved();
    doc.addCharacter({ name: 'Bob', position: { x: 1, y: 0, z: 0 } });
    doc.setCamera({ position: { x: 5, y: 5, z: 5 }, target: { x: 0, y: 0, z: 0 } });
    doc.undo();
    // Content matches the save, but the camera (also saved state) does not.
    expect(doc.dirty).toBe(true);
    doc.markSaved();
    expect(doc.dirty).toBe(false);
  });
});

// ---- canUndo/canRedo transitions ------------------------------------------------------------------

describe('canUndo/canRedo transitions', () => {
  it('tracks the position through mutate → undo → redo cycles', () => {
    const doc = createEmptyMap();
    expect([doc.canUndo, doc.canRedo]).toEqual([false, false]);

    doc.addCharacter({ name: 'Alice', position: { x: 0, y: 0, z: 0 } });
    expect([doc.canUndo, doc.canRedo]).toEqual([true, false]);

    doc.undo();
    expect([doc.canUndo, doc.canRedo]).toEqual([false, true]);

    doc.redo();
    expect([doc.canUndo, doc.canRedo]).toEqual([true, false]);

    doc.redo(); // no-op at the end of history
    expect([doc.canUndo, doc.canRedo]).toEqual([true, false]);

    doc.undo();
    doc.undo(); // no-op at the start of history
    expect([doc.canUndo, doc.canRedo]).toEqual([false, true]);
  });

  it('markSaved never changes canUndo/canRedo', () => {
    const { doc } = docWithCharacters('Alice', 'Bob');
    doc.undo();
    doc.markSaved();
    expect([doc.canUndo, doc.canRedo]).toEqual([true, true]);
  });
});
