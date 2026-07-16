/**
 * Sanity tests for the dev-harness fake model, so UI flows exercised against
 * it (duplicate rule, cascades, type dispositions, save round-trip) behave
 * like the contract in src/model/api.ts describes.
 */

import { describe, expect, it } from 'vitest';
import { ModelError, STARTER_TYPES } from '../../model';
import type { CharacterMapModel } from '../../model';
import { createFakeModel } from './fakeModel';

const pos = { x: 0, y: 0, z: 0 };

function withPair(): { model: CharacterMapModel; a: string; b: string } {
  const model = createFakeModel();
  const a = model.addCharacter({ name: 'A', position: pos }).id;
  const b = model.addCharacter({ name: 'B', position: pos }).id;
  return { model, a, b };
}

describe('createFakeModel', () => {
  it('seeds starter types and starts clean', () => {
    const model = createFakeModel();
    expect(model.relationTypes.map((t) => t.id)).toEqual(STARTER_TYPES.map((t) => t.id));
    expect(model.characters).toHaveLength(0);
    expect(model.dirty).toBe(false);
  });

  it('requires and trims character names', () => {
    const model = createFakeModel();
    expect(() => model.addCharacter({ name: '   ', position: pos })).toThrowError(ModelError);
    const c = model.addCharacter({ name: '  Ada  ', position: pos });
    expect(c.name).toBe('Ada');
    expect(() => model.updateCharacter(c.id, { name: '' })).toThrowError(ModelError);
  });

  it('treats a present-but-undefined picture key as removal, like MapDocument', () => {
    const model = createFakeModel();
    const c = model.addCharacter({ name: 'Ada', position: pos, picture: 'data:image/png;base64,x' });
    // A patch without the picture key leaves the picture untouched...
    model.updateCharacter(c.id, { description: 'cartographer' });
    expect(model.getCharacter(c.id)?.picture).toBe('data:image/png;base64,x');
    // ...while an explicit undefined removes it (the UI's Remove button relies on this).
    model.updateCharacter(c.id, { picture: undefined });
    expect(model.getCharacter(c.id)?.picture).toBeUndefined();
    expect('picture' in (model.getCharacter(c.id) ?? {})).toBe(false);
  });

  it('enforces the duplicate rule: two-way occupies both ordered pairs', () => {
    const { model, a, b } = withPair();
    model.addLink({ sourceId: a, targetId: b, typeId: 'rt-friend', directed: false });
    expect(model.checkLink(a, b, 'rt-friend', true)).toBe('duplicate-link');
    expect(model.checkLink(b, a, 'rt-friend', true)).toBe('duplicate-link');
    // Different type is fine; same type opposite direction is not.
    expect(model.checkLink(b, a, 'rt-rival', true)).toBeNull();
  });

  it('allows opposite one-way links of the same type, rejects same-direction dupes', () => {
    const { model, a, b } = withPair();
    model.addLink({ sourceId: a, targetId: b, typeId: 'rt-love', directed: true });
    expect(model.checkLink(b, a, 'rt-love', true)).toBeNull();
    expect(model.checkLink(a, b, 'rt-love', true)).toBe('duplicate-link');
    expect(() =>
      model.addLink({ sourceId: a, targetId: b, typeId: 'rt-love', directed: true }),
    ).toThrowError(ModelError);
  });

  it('rejects self-links and missing entities via checkLink', () => {
    const { model, a } = withPair();
    expect(model.checkLink(a, a, 'rt-friend', false)).toBe('self-link');
    expect(model.checkLink(a, 'nope', 'rt-friend', false)).toBe('missing-character');
    expect(model.checkLink(a, a, 'nope', false)).toBe('missing-type');
  });

  it('ignoreLinkId lets a link be edited in place', () => {
    const { model, a, b } = withPair();
    const link = model.addLink({ sourceId: a, targetId: b, typeId: 'rt-friend', directed: false });
    expect(model.checkLink(a, b, 'rt-friend', true, link.id)).toBeNull();
    model.updateLink(link.id, { directed: true });
    expect(model.getLink(link.id)?.directed).toBe(true);
  });

  it('rejects updates that would collide (e.g. flip onto an existing link)', () => {
    const { model, a, b } = withPair();
    model.addLink({ sourceId: a, targetId: b, typeId: 'rt-love', directed: true });
    const other = model.addLink({ sourceId: b, targetId: a, typeId: 'rt-love', directed: true });
    // Flipping `other` to a→b collides with the first link.
    expect(() =>
      model.updateLink(other.id, { sourceId: a, targetId: b }),
    ).toThrowError(ModelError);
    expect(model.getLink(other.id)?.sourceId).toBe(b); // unchanged on throw
  });

  it('cascades link removal when a character is removed', () => {
    const { model, a, b } = withPair();
    model.addLink({ sourceId: a, targetId: b, typeId: 'rt-friend', directed: false });
    model.removeCharacter(a);
    expect(model.links).toHaveLength(0);
    expect(model.getCharacter(a)).toBeUndefined();
  });

  it('handles relation type deletion dispositions', () => {
    const { model, a, b } = withPair();
    model.addLink({ sourceId: a, targetId: b, typeId: 'rt-rival', directed: false });

    // In use, no disposition → type-in-use, nothing changed.
    expect(() => model.removeRelationType('rt-rival')).toThrowError(ModelError);
    expect(model.getRelationType('rt-rival')).toBeDefined();

    // Reassign collision: a friend link already exists on the same pair.
    model.addLink({ sourceId: a, targetId: b, typeId: 'rt-friend', directed: false });
    expect(() =>
      model.removeRelationType('rt-rival', { mode: 'reassign', toTypeId: 'rt-friend' }),
    ).toThrowError(ModelError);
    expect(model.links).toHaveLength(2);

    // Reassign to an unused type works and retypes the link.
    model.removeRelationType('rt-rival', { mode: 'reassign', toTypeId: 'rt-enemy' });
    expect(model.getRelationType('rt-rival')).toBeUndefined();
    expect(model.links.filter((l) => l.typeId === 'rt-enemy')).toHaveLength(1);

    // Cascade deletes the links using the type.
    model.removeRelationType('rt-enemy', { mode: 'cascade' });
    expect(model.links).toHaveLength(1); // only the friend link remains
  });

  it('accepts and round-trips the spec-002 star fields as version 2', () => {
    const model = createFakeModel();
    const c = model.addCharacter({ name: 'Nova', position: pos });
    model.updateCharacter(c.id, { glowColor: '#66ccff', glowSize: 2.4, starSize: 1.9 });
    expect(model.getCharacter(c.id)).toMatchObject({
      glowColor: '#66ccff',
      glowSize: 2.4,
      starSize: 1.9,
    });
    const file = model.toFile();
    expect(file.version).toBe(2);
    const reloaded = createFakeModel(file);
    expect(reloaded.getCharacter(c.id)).toMatchObject({
      glowColor: '#66ccff',
      glowSize: 2.4,
      starSize: 1.9,
    });
    // An explicit undefined clears each override, like MapDocument.
    model.updateCharacter(c.id, { glowColor: undefined, glowSize: undefined, starSize: undefined });
    const after = model.getCharacter(c.id)!;
    expect('glowColor' in after).toBe(false);
    expect('glowSize' in after).toBe(false);
    expect('starSize' in after).toBe(false);
  });

  it('round-trips through toFile and tracks dirty/markSaved', () => {
    const { model, a, b } = withPair();
    model.addLink({
      sourceId: a,
      targetId: b,
      typeId: 'rt-knows-of',
      directed: true,
      summaryForward: 'Has heard rumors.',
    });
    expect(model.dirty).toBe(true);
    model.markSaved();
    expect(model.dirty).toBe(false);

    const file = model.toFile();
    const reloaded = createFakeModel(file);
    expect(reloaded.dirty).toBe(false);
    expect(reloaded.toFile()).toEqual(file);
  });

  it('supports undo/redo so the UI harness can drive the toolbar', () => {
    const model = createFakeModel();
    expect(model.canUndo).toBe(false);
    expect(model.canRedo).toBe(false);

    const c = model.addCharacter({ name: 'Ada', position: pos });
    expect(model.canUndo).toBe(true);

    model.undo();
    expect(model.getCharacter(c.id)).toBeUndefined();
    expect(model.canUndo).toBe(false);
    expect(model.canRedo).toBe(true);

    model.redo();
    expect(model.getCharacter(c.id)?.name).toBe('Ada');
    expect(model.canRedo).toBe(false);
  });

  it('undo restores a character delete with its cascaded links, camera untouched', () => {
    const { model, a, b } = withPair();
    model.addLink({ sourceId: a, targetId: b, typeId: 'rt-friend', directed: false });
    model.setCamera({ position: { x: 7, y: 7, z: 7 }, target: { x: 0, y: 0, z: 0 } });
    const camera = model.camera;

    model.removeCharacter(a);
    expect(model.links).toHaveLength(0);
    model.undo();
    expect(model.getCharacter(a)).toBeDefined();
    expect(model.linksFor(a)).toHaveLength(1);
    expect(model.camera).toEqual(camera); // undo never touches the camera
  });

  it('a new mutation after undo truncates the redo tail', () => {
    const model = createFakeModel();
    model.addCharacter({ name: 'Ada', position: pos });
    model.addCharacter({ name: 'Bel', position: pos });
    model.undo();
    expect(model.canRedo).toBe(true);
    model.addCharacter({ name: 'Cy', position: pos });
    expect(model.canRedo).toBe(false);
    expect(model.characters.map((ch) => ch.name)).toEqual(['Ada', 'Cy']);
  });
});
