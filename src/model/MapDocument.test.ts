import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LINK_TYPE_ID,
  ModelError,
  STARTER_TYPES,
  type CharacterMapModel,
  type ModelErrorCode,
  type ModelEvent,
} from './api';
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

function expectModelError(fn: () => unknown, code: ModelErrorCode): ModelError {
  let caught: unknown;
  try {
    fn();
  } catch (error) {
    caught = error;
  }
  expect(caught, 'expected a ModelError to be thrown').toBeInstanceOf(ModelError);
  const modelError = caught as ModelError;
  expect(modelError.code).toBe(code);
  expect(modelError.message.length).toBeGreaterThan(0);
  return modelError;
}

/** Model unchanged on throw: snapshot before, expect the code, compare after. */
function expectRejectedUnchanged(
  doc: CharacterMapModel,
  fn: () => unknown,
  code: ModelErrorCode,
): void {
  doc.markSaved();
  const before = doc.toFile();
  expectModelError(fn, code);
  expect(doc.toFile()).toEqual(before);
  expect(doc.dirty).toBe(false);
}

// ---- createEmptyMap ------------------------------------------------------------

describe('createEmptyMap', () => {
  it('starts empty, seeded with the starter types, not dirty', () => {
    const doc = createEmptyMap();
    expect(doc.characters).toEqual([]);
    expect(doc.links).toEqual([]);
    expect(doc.relationTypes).toEqual(STARTER_TYPES);
    expect(doc.getRelationType(DEFAULT_LINK_TYPE_ID)?.name).toBe('Acquaintance');
    expect(doc.dirty).toBe(false);
  });

  it('does not share starter type objects with the STARTER_TYPES constant', () => {
    const doc = createEmptyMap();
    doc.updateRelationType('rt-love', { name: 'Amour' });
    expect(STARTER_TYPES.find((t) => t.id === 'rt-love')?.name).toBe('Love');
  });
});

// ---- Characters -----------------------------------------------------------------

describe('characters', () => {
  it('addCharacter stores a trimmed name, defaults, and a generated id', () => {
    const doc = createEmptyMap();
    const events = recordEvents(doc);
    const character = doc.addCharacter({ name: '  Alice  ', position: { x: 1, y: 2, z: 3 } });
    expect(character.name).toBe('Alice');
    expect(character.description).toBe('');
    expect(character.picture).toBeUndefined();
    expect(character.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(doc.getCharacter(character.id)).toEqual(character);
    expect(events).toEqual([{ kind: 'character-added', id: character.id }]);
    expect(doc.dirty).toBe(true);
  });

  it('rejects empty and whitespace-only names', () => {
    const doc = createEmptyMap();
    for (const name of ['', '   ', '\t\n']) {
      expectRejectedUnchanged(
        doc,
        () => doc.addCharacter({ name, position: { x: 0, y: 0, z: 0 } }),
        'name-required',
      );
    }
    expect(doc.characters).toHaveLength(0);
  });

  it('updateCharacter patches fields and can clear the picture', () => {
    const { doc, ids } = docWithCharacters('Alice');
    const id = ids[0]!;
    doc.updateCharacter(id, { picture: 'data:image/png;base64,AAA', description: 'hero' });
    expect(doc.getCharacter(id)).toMatchObject({
      picture: 'data:image/png;base64,AAA',
      description: 'hero',
    });
    doc.updateCharacter(id, { picture: undefined });
    expect(doc.getCharacter(id)?.picture).toBeUndefined();
  });

  it('updateCharacter rejects unknown ids and blank names', () => {
    const { doc, ids } = docWithCharacters('Alice');
    expectRejectedUnchanged(doc, () => doc.updateCharacter('nope', { name: 'X' }), 'missing-character');
    expectRejectedUnchanged(doc, () => doc.updateCharacter(ids[0]!, { name: '  ' }), 'name-required');
  });

  it('removeCharacter cascades its links (and only its links)', () => {
    const { doc, ids } = docWithCharacters('A', 'B', 'C');
    const [a, b, c] = ids as [string, string, string];
    const ab = doc.addLink({ sourceId: a, targetId: b, typeId: 'rt-friend', directed: false });
    const ba = doc.addLink({ sourceId: b, targetId: a, typeId: 'rt-rival', directed: true });
    const bc = doc.addLink({ sourceId: b, targetId: c, typeId: 'rt-friend', directed: false });
    const events = recordEvents(doc);
    doc.removeCharacter(a);
    expect(doc.getCharacter(a)).toBeUndefined();
    expect(doc.links.map((l) => l.id)).toEqual([bc.id]);
    expect(events).toEqual([
      { kind: 'link-removed', id: ab.id },
      { kind: 'link-removed', id: ba.id },
      { kind: 'character-removed', id: a },
    ]);
  });

  it('removeCharacter rejects unknown ids', () => {
    const doc = createEmptyMap();
    expectRejectedUnchanged(doc, () => doc.removeCharacter('nope'), 'missing-character');
  });
});

// ---- Relation types ---------------------------------------------------------------

describe('relation types', () => {
  it('addRelationType generates an id and requires a name', () => {
    const doc = createEmptyMap();
    const type = doc.addRelationType({ name: ' Nemesis ', color: '#123456', lineStyle: 'dashed' });
    expect(type.name).toBe('Nemesis');
    expect(doc.getRelationType(type.id)).toEqual(type);
    expectModelError(
      () => doc.addRelationType({ name: ' ', color: '#123456', lineStyle: 'solid' }),
      'name-required',
    );
  });

  it('updateRelationType patches fields and validates', () => {
    const doc = createEmptyMap();
    doc.updateRelationType('rt-enemy', { color: '#000000', lineStyle: 'dotted' });
    expect(doc.getRelationType('rt-enemy')).toMatchObject({
      name: 'Enemy',
      color: '#000000',
      lineStyle: 'dotted',
    });
    expectRejectedUnchanged(doc, () => doc.updateRelationType('nope', { name: 'X' }), 'missing-type');
    expectRejectedUnchanged(doc, () => doc.updateRelationType('rt-enemy', { name: '' }), 'name-required');
  });

  it('removes an unused type without a disposition', () => {
    const doc = createEmptyMap();
    const events = recordEvents(doc);
    doc.removeRelationType('rt-knows-of');
    expect(doc.getRelationType('rt-knows-of')).toBeUndefined();
    expect(events).toEqual([{ kind: 'type-removed', id: 'rt-knows-of' }]);
  });

  it('throws type-in-use when links use the type and no disposition is given', () => {
    const { doc, ids } = docWithCharacters('A', 'B');
    doc.addLink({ sourceId: ids[0]!, targetId: ids[1]!, typeId: 'rt-friend', directed: false });
    expectRejectedUnchanged(doc, () => doc.removeRelationType('rt-friend'), 'type-in-use');
  });

  it('cascade deletes exactly the links of the removed type', () => {
    const { doc, ids } = docWithCharacters('A', 'B');
    const [a, b] = ids as [string, string];
    const friend = doc.addLink({ sourceId: a, targetId: b, typeId: 'rt-friend', directed: false });
    const rival = doc.addLink({ sourceId: a, targetId: b, typeId: 'rt-rival', directed: false });
    const events = recordEvents(doc);
    doc.removeRelationType('rt-friend', { mode: 'cascade' });
    expect(doc.links.map((l) => l.id)).toEqual([rival.id]);
    expect(events).toEqual([
      { kind: 'link-removed', id: friend.id },
      { kind: 'type-removed', id: 'rt-friend' },
    ]);
  });

  it('reassign moves links to the target type', () => {
    const { doc, ids } = docWithCharacters('A', 'B', 'C');
    const [a, b, c] = ids as [string, string, string];
    const ab = doc.addLink({ sourceId: a, targetId: b, typeId: 'rt-friend', directed: false });
    const bc = doc.addLink({ sourceId: b, targetId: c, typeId: 'rt-friend', directed: true });
    const events = recordEvents(doc);
    doc.removeRelationType('rt-friend', { mode: 'reassign', toTypeId: 'rt-family' });
    expect(doc.getLink(ab.id)?.typeId).toBe('rt-family');
    expect(doc.getLink(bc.id)?.typeId).toBe('rt-family');
    expect(doc.getRelationType('rt-friend')).toBeUndefined();
    expect(events).toEqual([
      { kind: 'link-updated', id: ab.id },
      { kind: 'link-updated', id: bc.id },
      { kind: 'type-removed', id: 'rt-friend' },
    ]);
  });

  it('reassign throws duplicate-link on collision with an existing link, changing nothing', () => {
    const { doc, ids } = docWithCharacters('A', 'B');
    const [a, b] = ids as [string, string];
    doc.addLink({ sourceId: a, targetId: b, typeId: 'rt-friend', directed: false });
    doc.addLink({ sourceId: a, targetId: b, typeId: 'rt-family', directed: true });
    expectRejectedUnchanged(
      doc,
      () => doc.removeRelationType('rt-friend', { mode: 'reassign', toTypeId: 'rt-family' }),
      'duplicate-link',
    );
    expect(doc.getRelationType('rt-friend')).toBeDefined();
  });

  it('reassign throws duplicate-link when two reassigned links collide with each other', () => {
    const { doc, ids } = docWithCharacters('A', 'B');
    const [a, b] = ids as [string, string];
    // Legal under two distinct types; merging both onto rt-family would
    // put two links on the ordered pair (a, b) for one type.
    doc.addLink({ sourceId: a, targetId: b, typeId: 'rt-friend', directed: true });
    doc.addLink({ sourceId: a, targetId: b, typeId: 'rt-rival', directed: true });
    doc.removeRelationType('rt-friend', { mode: 'reassign', toTypeId: 'rt-love' });
    expectRejectedUnchanged(
      doc,
      () => doc.removeRelationType('rt-rival', { mode: 'reassign', toTypeId: 'rt-love' }),
      'duplicate-link',
    );
  });

  it('reassign rejects unknown target types and the type being removed', () => {
    const { doc, ids } = docWithCharacters('A', 'B');
    doc.addLink({ sourceId: ids[0]!, targetId: ids[1]!, typeId: 'rt-friend', directed: false });
    expectRejectedUnchanged(
      doc,
      () => doc.removeRelationType('rt-friend', { mode: 'reassign', toTypeId: 'nope' }),
      'missing-type',
    );
    expectRejectedUnchanged(
      doc,
      () => doc.removeRelationType('rt-friend', { mode: 'reassign', toTypeId: 'rt-friend' }),
      'missing-type',
    );
  });
});

// ---- Links -----------------------------------------------------------------------

describe('link creation rules', () => {
  it('addLink creates a link with defaulted summaries', () => {
    const { doc, ids } = docWithCharacters('A', 'B');
    const [a, b] = ids as [string, string];
    const link = doc.addLink({ sourceId: a, targetId: b, typeId: 'rt-love', directed: true });
    expect(link).toMatchObject({
      sourceId: a,
      targetId: b,
      typeId: 'rt-love',
      directed: true,
      summaryForward: '',
      summaryReverse: '',
    });
    expect(doc.getLink(link.id)).toEqual(link);
    expect(doc.linksFor(a)).toHaveLength(1);
    expect(doc.linksBetween(b, a)).toHaveLength(1);
  });

  it('rejects self-links and links to missing characters or types', () => {
    const { doc, ids } = docWithCharacters('A', 'B');
    const [a, b] = ids as [string, string];
    expectRejectedUnchanged(
      doc,
      () => doc.addLink({ sourceId: a, targetId: a, typeId: 'rt-love', directed: true }),
      'self-link',
    );
    expectRejectedUnchanged(
      doc,
      () => doc.addLink({ sourceId: a, targetId: 'nope', typeId: 'rt-love', directed: true }),
      'missing-character',
    );
    expectRejectedUnchanged(
      doc,
      () => doc.addLink({ sourceId: 'nope', targetId: b, typeId: 'rt-love', directed: true }),
      'missing-character',
    );
    expectRejectedUnchanged(
      doc,
      () => doc.addLink({ sourceId: a, targetId: b, typeId: 'nope', directed: true }),
      'missing-type',
    );
  });

  it('allows the asymmetric case: A→B Love plus B→A Acquaintance', () => {
    const { doc, ids } = docWithCharacters('A', 'B');
    const [a, b] = ids as [string, string];
    doc.addLink({ sourceId: a, targetId: b, typeId: 'rt-love', directed: true });
    doc.addLink({ sourceId: b, targetId: a, typeId: 'rt-acquaintance', directed: true });
    expect(doc.linksBetween(a, b)).toHaveLength(2);
  });

  it('allows a directed link both ways for the same type (distinct ordered pairs)', () => {
    const { doc, ids } = docWithCharacters('A', 'B');
    const [a, b] = ids as [string, string];
    doc.addLink({ sourceId: a, targetId: b, typeId: 'rt-love', directed: true });
    doc.addLink({ sourceId: b, targetId: a, typeId: 'rt-love', directed: true });
    expect(doc.linksBetween(a, b)).toHaveLength(2);
  });

  it('allows multiple two-way links of different types on one pair', () => {
    const { doc, ids } = docWithCharacters('A', 'B');
    const [a, b] = ids as [string, string];
    doc.addLink({ sourceId: a, targetId: b, typeId: 'rt-family', directed: false });
    doc.addLink({ sourceId: a, targetId: b, typeId: 'rt-rival', directed: false });
    expect(doc.linksBetween(a, b)).toHaveLength(2);
  });

  it('rejects a duplicate ordered pair for the same type', () => {
    const { doc, ids } = docWithCharacters('A', 'B');
    const [a, b] = ids as [string, string];
    doc.addLink({ sourceId: a, targetId: b, typeId: 'rt-love', directed: true });
    expectRejectedUnchanged(
      doc,
      () => doc.addLink({ sourceId: a, targetId: b, typeId: 'rt-love', directed: true }),
      'duplicate-link',
    );
  });

  it('a two-way link occupies both ordered pairs for its type', () => {
    const { doc, ids } = docWithCharacters('A', 'B');
    const [a, b] = ids as [string, string];
    doc.addLink({ sourceId: a, targetId: b, typeId: 'rt-friend', directed: false });
    for (const attempt of [
      { sourceId: a, targetId: b, directed: true },
      { sourceId: b, targetId: a, directed: true },
      { sourceId: b, targetId: a, directed: false },
    ]) {
      expectRejectedUnchanged(
        doc,
        () => doc.addLink({ ...attempt, typeId: 'rt-friend' }),
        'duplicate-link',
      );
    }
  });

  it('a directed link blocks a two-way link of the same type in either orientation', () => {
    const { doc, ids } = docWithCharacters('A', 'B');
    const [a, b] = ids as [string, string];
    doc.addLink({ sourceId: a, targetId: b, typeId: 'rt-friend', directed: true });
    expectRejectedUnchanged(
      doc,
      () => doc.addLink({ sourceId: a, targetId: b, typeId: 'rt-friend', directed: false }),
      'duplicate-link',
    );
    expectRejectedUnchanged(
      doc,
      () => doc.addLink({ sourceId: b, targetId: a, typeId: 'rt-friend', directed: false }),
      'duplicate-link',
    );
  });
});

describe('checkLink preflight', () => {
  it('returns the code addLink would throw, or null when allowed', () => {
    const { doc, ids } = docWithCharacters('A', 'B');
    const [a, b] = ids as [string, string];
    expect(doc.checkLink(a, b, 'rt-love', true)).toBeNull();
    expect(doc.checkLink(a, a, 'rt-love', true)).toBe('self-link');
    expect(doc.checkLink(a, 'nope', 'rt-love', true)).toBe('missing-character');
    expect(doc.checkLink(a, b, 'nope', true)).toBe('missing-type');
    doc.addLink({ sourceId: a, targetId: b, typeId: 'rt-love', directed: true });
    expect(doc.checkLink(a, b, 'rt-love', true)).toBe('duplicate-link');
    expect(doc.checkLink(a, b, 'rt-love', false)).toBe('duplicate-link');
    expect(doc.checkLink(b, a, 'rt-love', true)).toBeNull();
  });

  it('ignoreLinkId excludes the link being edited from the check', () => {
    const { doc, ids } = docWithCharacters('A', 'B');
    const [a, b] = ids as [string, string];
    const link = doc.addLink({ sourceId: a, targetId: b, typeId: 'rt-friend', directed: false });
    // Without the exclusion, the link collides with itself when toggling.
    expect(doc.checkLink(a, b, 'rt-friend', true)).toBe('duplicate-link');
    expect(doc.checkLink(a, b, 'rt-friend', true, link.id)).toBeNull();
    expect(doc.checkLink(b, a, 'rt-friend', false, link.id)).toBeNull();
  });
});

describe('link editing', () => {
  it('updateLink patches fields after validating the result', () => {
    const { doc, ids } = docWithCharacters('A', 'B');
    const [a, b] = ids as [string, string];
    const link = doc.addLink({ sourceId: a, targetId: b, typeId: 'rt-friend', directed: false });
    doc.updateLink(link.id, { typeId: 'rt-rival', summaryForward: 'begrudging respect' });
    expect(doc.getLink(link.id)).toMatchObject({
      typeId: 'rt-rival',
      summaryForward: 'begrudging respect',
      directed: false,
    });
  });

  it('preserves summaryReverse across directed toggles', () => {
    const { doc, ids } = docWithCharacters('A', 'B');
    const [a, b] = ids as [string, string];
    const link = doc.addLink({
      sourceId: a,
      targetId: b,
      typeId: 'rt-love',
      directed: false,
      summaryForward: 'adores B',
      summaryReverse: 'tolerates A',
    });
    doc.updateLink(link.id, { directed: true });
    expect(doc.getLink(link.id)?.summaryReverse).toBe('tolerates A');
    doc.updateLink(link.id, { directed: false });
    expect(doc.getLink(link.id)).toMatchObject({
      summaryForward: 'adores B',
      summaryReverse: 'tolerates A',
    });
  });

  it('rejects edits that would violate the duplicate rule, keeping the link unchanged', () => {
    const { doc, ids } = docWithCharacters('A', 'B');
    const [a, b] = ids as [string, string];
    doc.addLink({ sourceId: a, targetId: b, typeId: 'rt-love', directed: true });
    const other = doc.addLink({ sourceId: b, targetId: a, typeId: 'rt-acquaintance', directed: true });
    expectRejectedUnchanged(
      doc,
      () => doc.updateLink(other.id, { typeId: 'rt-love', sourceId: a, targetId: b }),
      'duplicate-link',
    );
    expectRejectedUnchanged(doc, () => doc.updateLink(other.id, { targetId: b }), 'self-link');
    expectRejectedUnchanged(
      doc,
      () => doc.updateLink(other.id, { typeId: 'nope' }),
      'missing-type',
    );
  });

  it('a link may keep its own slot when edited (self-collision excluded)', () => {
    const { doc, ids } = docWithCharacters('A', 'B');
    const [a, b] = ids as [string, string];
    const link = doc.addLink({ sourceId: a, targetId: b, typeId: 'rt-friend', directed: false });
    doc.updateLink(link.id, { directed: true });
    doc.updateLink(link.id, { sourceId: b, targetId: a });
    expect(doc.getLink(link.id)).toMatchObject({ sourceId: b, targetId: a, directed: true });
  });

  it('updateLink and removeLink throw missing-link on unknown ids', () => {
    const doc = createEmptyMap();
    expectRejectedUnchanged(doc, () => doc.updateLink('nope', { directed: true }), 'missing-link');
    expectRejectedUnchanged(doc, () => doc.removeLink('nope'), 'missing-link');
  });

  it('removeLink removes exactly that link', () => {
    const { doc, ids } = docWithCharacters('A', 'B');
    const [a, b] = ids as [string, string];
    const love = doc.addLink({ sourceId: a, targetId: b, typeId: 'rt-love', directed: true });
    const rival = doc.addLink({ sourceId: a, targetId: b, typeId: 'rt-rival', directed: false });
    doc.removeLink(love.id);
    expect(doc.links.map((l) => l.id)).toEqual([rival.id]);
  });
});

// ---- Camera --------------------------------------------------------------------

describe('camera', () => {
  it('setCamera stores a copy and emits camera-changed', () => {
    const doc = createEmptyMap();
    const events = recordEvents(doc);
    const state = { position: { x: 1, y: 2, z: 3 }, target: { x: 4, y: 5, z: 6 } };
    doc.setCamera(state);
    state.position.x = 99;
    expect(doc.camera).toEqual({ position: { x: 1, y: 2, z: 3 }, target: { x: 4, y: 5, z: 6 } });
    expect(events).toEqual([{ kind: 'camera-changed' }]);
    expect(doc.dirty).toBe(true);
  });
});

// ---- Persistence ----------------------------------------------------------------

/** A document exercising every feature: pictures, custom type, both link kinds. */
function buildFullDoc() {
  const doc = createEmptyMap();
  const a = doc.addCharacter({
    name: 'Alice',
    position: { x: 1, y: 2, z: 3 },
    description: 'protagonist',
    picture: 'data:image/jpeg;base64,QUJD',
  });
  const b = doc.addCharacter({ name: 'Bob', position: { x: -1, y: 0, z: 0.5 } });
  doc.updateCharacter(a.id, { glowColor: '#66ccff', glowSize: 2.5, starSize: 1.75 });
  const nemesis = doc.addRelationType({ name: 'Nemesis', color: '#ab12cd', lineStyle: 'dotted' });
  doc.addLink({
    sourceId: a.id,
    targetId: b.id,
    typeId: 'rt-love',
    directed: true,
    summaryForward: 'secretly in love',
    summaryReverse: 'unaware',
  });
  doc.addLink({ sourceId: b.id, targetId: a.id, typeId: nemesis.id, directed: false });
  doc.setCamera({ position: { x: 0, y: 5, z: 20 }, target: { x: 1, y: 1, z: 1 } });
  return doc;
}

describe('persistence', () => {
  it('toFile returns a deep copy — mutating it does not affect the document', () => {
    const doc = buildFullDoc();
    const file = doc.toFile();
    file.characters[0]!.name = 'Mallory';
    file.characters[0]!.position.x = 999;
    file.relationTypes[0]!.color = '#000000';
    file.links[0]!.typeId = 'hacked';
    file.camera.target.y = 999;
    expect(doc.characters[0]!.name).toBe('Alice');
    expect(doc.characters[0]!.position.x).toBe(1);
    expect(doc.relationTypes[0]!.color).toBe('#9aa0a6');
    expect(doc.links[0]!.typeId).toBe('rt-love');
    expect(doc.camera.target.y).toBe(1);
  });

  it('survives a JSON round-trip exactly', () => {
    const doc = buildFullDoc();
    const loaded = loadMap(JSON.parse(JSON.stringify(doc.toFile())));
    expect(loaded.toFile()).toEqual(doc.toFile());
    expect(loaded.dirty).toBe(false);
  });

  it('loads an empty map file', () => {
    const doc = loadMap(JSON.parse(JSON.stringify(createEmptyMap().toFile())));
    expect(doc.characters).toEqual([]);
    expect(doc.relationTypes).toEqual(STARTER_TYPES);
    expect(doc.dirty).toBe(false);
  });

  it('a loaded document is independent of the input data', () => {
    const file = buildFullDoc().toFile();
    const loaded = loadMap(file);
    file.characters[0]!.name = 'Mallory';
    expect(loaded.characters[0]!.name).toBe('Alice');
  });
});

describe('loadMap rejects invalid files', () => {
  /** Round-trip a valid file to plain JSON, corrupt it, and expect rejection. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function expectInvalid(mutate: (file: any) => unknown): void {
    const file = JSON.parse(JSON.stringify(buildFullDoc().toFile()));
    const data = mutate(file) ?? file;
    expectModelError(() => loadMap(data), 'invalid-file');
  }

  it('rejects non-objects and wrong versions', () => {
    for (const data of [null, undefined, 42, 'map', [], true]) {
      expectModelError(() => loadMap(data), 'invalid-file');
    }
    expectInvalid((f) => void (f.version = 3));
    expectInvalid((f) => void (f.version = '2'));
    expectInvalid((f) => void delete f.version);
  });

  it('rejects missing or non-array collections', () => {
    expectInvalid((f) => void delete f.characters);
    expectInvalid((f) => void (f.relationTypes = {}));
    expectInvalid((f) => void (f.links = 'none'));
  });

  it('rejects malformed characters', () => {
    expectInvalid((f) => void (f.characters[0] = 'Alice'));
    expectInvalid((f) => void delete f.characters[0].id);
    expectInvalid((f) => void (f.characters[0].id = ''));
    expectInvalid((f) => void (f.characters[0].name = '   '));
    expectInvalid((f) => void delete f.characters[0].name);
    expectInvalid((f) => void delete f.characters[0].description);
    expectInvalid((f) => void (f.characters[0].picture = 7));
    expectInvalid((f) => void delete f.characters[0].position.z);
    expectInvalid((f) => void (f.characters[0].position.x = 'far'));
  });

  it('rejects malformed relation types', () => {
    expectInvalid((f) => void (f.relationTypes[0].name = ''));
    expectInvalid((f) => void (f.relationTypes[0].color = 'red'));
    expectInvalid((f) => void (f.relationTypes[0].lineStyle = 'wavy'));
  });

  it('rejects duplicate ids within a collection', () => {
    expectInvalid((f) => void (f.characters[1].id = f.characters[0].id));
    expectInvalid((f) => void (f.relationTypes[1].id = f.relationTypes[0].id));
    expectInvalid((f) => void (f.links[1].id = f.links[0].id));
  });

  it('rejects dangling and self-referential links', () => {
    expectInvalid((f) => void (f.links[0].sourceId = 'ghost'));
    expectInvalid((f) => void (f.links[0].targetId = 'ghost'));
    expectInvalid((f) => void (f.links[0].typeId = 'ghost'));
    expectInvalid((f) => void (f.links[0].targetId = f.links[0].sourceId));
    expectInvalid((f) => void (f.links[0].directed = 'yes'));
    expectInvalid((f) => void (f.links[0].summaryForward = null));
    expectInvalid((f) => void delete f.links[0].summaryReverse);
  });

  it('rejects duplicate-rule violations between links in the file', () => {
    // Two directed links on the same ordered pair and type.
    expectInvalid((f) => {
      f.links[1] = { ...f.links[0], id: 'other-id' };
    });
    // Undirected link whose reverse pair is taken by a directed one.
    expectInvalid((f) => {
      f.links[1] = {
        ...f.links[0],
        id: 'other-id',
        sourceId: f.links[0].targetId,
        targetId: f.links[0].sourceId,
        directed: false,
      };
    });
  });

  it('rejects a malformed camera', () => {
    expectInvalid((f) => void delete f.camera);
    expectInvalid((f) => void delete f.camera.target);
    expectInvalid((f) => void (f.camera.position.z = null));
  });

  it('never partially loads: the throwing call returns no document', () => {
    const file = JSON.parse(JSON.stringify(buildFullDoc().toFile()));
    file.links[1].typeId = 'ghost';
    expect(() => loadMap(file)).toThrowError(ModelError);
  });
});

// ---- Star glow fields (spec 002) ---------------------------------------------------

describe('star glow fields', () => {
  it('updateCharacter sets glowColor, glowSize, and starSize', () => {
    const { doc, ids } = docWithCharacters('Alice');
    const id = ids[0]!;
    doc.updateCharacter(id, { glowColor: '#ff8800', glowSize: 0.25, starSize: 2.5 });
    expect(doc.getCharacter(id)).toMatchObject({
      glowColor: '#ff8800',
      glowSize: 0.25,
      starSize: 2.5,
    });
  });

  it('present-but-undefined keys clear an override (same pattern as picture)', () => {
    const { doc, ids } = docWithCharacters('Alice');
    const id = ids[0]!;
    doc.updateCharacter(id, { glowColor: '#ff8800', glowSize: 2, starSize: 2 });
    // A patch without the keys leaves them untouched…
    doc.updateCharacter(id, { description: 'x' });
    expect(doc.getCharacter(id)).toMatchObject({ glowColor: '#ff8800', glowSize: 2, starSize: 2 });
    // …while explicit undefined removes each one.
    doc.updateCharacter(id, { glowColor: undefined, glowSize: undefined, starSize: undefined });
    const after = doc.getCharacter(id)!;
    expect('glowColor' in after).toBe(false);
    expect('glowSize' in after).toBe(false);
    expect('starSize' in after).toBe(false);
  });

  it('updateCharacter rejects malformed colors and out-of-range or non-finite sizes', () => {
    const { doc, ids } = docWithCharacters('Alice');
    const id = ids[0]!;
    for (const glowColor of ['red', '66ccff', '#66ccf', '#xyzxyz', '']) {
      expectRejectedUnchanged(doc, () => doc.updateCharacter(id, { glowColor }), 'invalid-file');
    }
    for (const glowSize of [0.24, 3.01, -1, 0, NaN, Infinity, -Infinity]) {
      expectRejectedUnchanged(doc, () => doc.updateCharacter(id, { glowSize }), 'invalid-file');
    }
    for (const starSize of [0.49, 2.51, -1, 0, NaN, Infinity]) {
      expectRejectedUnchanged(doc, () => doc.updateCharacter(id, { starSize }), 'invalid-file');
    }
  });

  it('accepts the documented range boundaries', () => {
    const { doc, ids } = docWithCharacters('Alice');
    const id = ids[0]!;
    doc.updateCharacter(id, { glowSize: 0.25, starSize: 0.5 });
    doc.updateCharacter(id, { glowSize: 3, starSize: 2.5 });
    expect(doc.getCharacter(id)).toMatchObject({ glowSize: 3, starSize: 2.5 });
  });

  it('a rejected glow patch applies none of its other fields', () => {
    const { doc, ids } = docWithCharacters('Alice');
    const id = ids[0]!;
    expectRejectedUnchanged(
      doc,
      () => doc.updateCharacter(id, { name: 'Renamed', glowSize: 99 }),
      'invalid-file',
    );
    expect(doc.getCharacter(id)?.name).toBe('Alice');
  });

  it('toFile writes version 2 and persists all three fields through a round-trip', () => {
    const doc = buildFullDoc();
    const file = doc.toFile();
    expect(file.version).toBe(2);
    expect(file.characters[0]).toMatchObject({
      glowColor: '#66ccff',
      glowSize: 2.5,
      starSize: 1.75,
    });
    const loaded = loadMap(JSON.parse(JSON.stringify(file)));
    expect(loaded.toFile()).toEqual(file);
    expect(loaded.characters[1]!.glowColor).toBeUndefined();
    expect(loaded.characters[1]!.glowSize).toBeUndefined();
    expect(loaded.characters[1]!.starSize).toBeUndefined();
  });

  it('migrates a hand-written version-1 file: loads with the fields absent, saves as v2', () => {
    const v1 = {
      version: 1,
      characters: [
        {
          id: 'c-old',
          name: 'Legacy Hero',
          description: 'from spec 001',
          position: { x: 1, y: 2, z: 3 },
        },
      ],
      relationTypes: [{ id: 'rt-x', name: 'X', color: '#123456', lineStyle: 'solid' }],
      links: [],
      camera: { position: { x: 0, y: 0, z: 12 }, target: { x: 0, y: 0, z: 0 } },
    };
    const doc = loadMap(v1);
    const hero = doc.getCharacter('c-old')!;
    expect('glowColor' in hero).toBe(false);
    expect('glowSize' in hero).toBe(false);
    expect('starSize' in hero).toBe(false);
    expect(doc.toFile().version).toBe(2);
    expect(doc.dirty).toBe(false);
  });

  it('version-1 files ignore glow fields entirely (they did not exist yet)', () => {
    const v1 = JSON.parse(JSON.stringify(buildFullDoc().toFile()));
    v1.version = 1;
    v1.characters[0].glowColor = 'not-even-a-color';
    v1.characters[0].glowSize = 999;
    const doc = loadMap(v1);
    expect(doc.characters[0]!.glowColor).toBeUndefined();
    expect(doc.characters[0]!.glowSize).toBeUndefined();
  });

  it('rejects malformed v2 glow values on load', () => {
    const mutations: Array<(f: any) => void> = [
      (f) => void (f.characters[0].glowColor = 'red'),
      (f) => void (f.characters[0].glowColor = 7),
      (f) => void (f.characters[0].glowSize = 0.2),
      (f) => void (f.characters[0].glowSize = 3.5),
      (f) => void (f.characters[0].glowSize = 'big'),
      (f) => void (f.characters[0].glowSize = null),
      (f) => void (f.characters[0].starSize = 0.4),
      (f) => void (f.characters[0].starSize = 2.6),
      (f) => void (f.characters[0].starSize = Number.POSITIVE_INFINITY),
    ];
    for (const mutate of mutations) {
      const file = JSON.parse(JSON.stringify(buildFullDoc().toFile()));
      mutate(file);
      expectModelError(() => loadMap(JSON.parse(JSON.stringify(file))), 'invalid-file');
    }
  });

  it('accepts v2 files where the fields are simply absent', () => {
    const file = JSON.parse(JSON.stringify(buildFullDoc().toFile()));
    delete file.characters[0].glowColor;
    delete file.characters[0].glowSize;
    delete file.characters[0].starSize;
    const doc = loadMap(file);
    expect(doc.characters[0]!.glowColor).toBeUndefined();
  });
});

// ---- Dirty tracking ---------------------------------------------------------------

describe('dirty tracking', () => {
  it('every mutation sets dirty; markSaved clears it', () => {
    const { doc, ids } = docWithCharacters('A', 'B');
    const [a, b] = ids as [string, string];
    const mutations: Array<() => void> = [
      () => void doc.addCharacter({ name: 'C', position: { x: 0, y: 0, z: 9 } }),
      () => doc.updateCharacter(a, { description: 'x' }),
      () => void doc.addRelationType({ name: 'T', color: '#111111', lineStyle: 'solid' }),
      () => doc.updateRelationType('rt-love', { color: '#222222' }),
      () => doc.removeRelationType('rt-knows-of'),
      () => void doc.addLink({ sourceId: a, targetId: b, typeId: 'rt-love', directed: true }),
      () => doc.updateLink(doc.links[0]!.id, { summaryForward: 'hm' }),
      () => doc.removeLink(doc.links[0]!.id),
      () => doc.removeCharacter(b),
      () => doc.setCamera({ position: { x: 0, y: 0, z: 1 }, target: { x: 0, y: 0, z: 0 } }),
    ];
    for (const mutate of mutations) {
      doc.markSaved();
      expect(doc.dirty).toBe(false);
      mutate();
      expect(doc.dirty).toBe(true);
    }
  });

  it('failed mutations leave the dirty flag untouched', () => {
    const doc = createEmptyMap();
    doc.markSaved();
    expectModelError(
      () => doc.addCharacter({ name: '', position: { x: 0, y: 0, z: 0 } }),
      'name-required',
    );
    expect(doc.dirty).toBe(false);
  });

  it('fresh and loaded documents are clean until mutated', () => {
    const loaded = loadMap(JSON.parse(JSON.stringify(buildFullDoc().toFile())));
    expect(loaded.dirty).toBe(false);
    loaded.setCamera({ position: { x: 9, y: 9, z: 9 }, target: { x: 0, y: 0, z: 0 } });
    expect(loaded.dirty).toBe(true);
  });
});

// ---- markDirty / saved-state-changed (spec 004) -----------------------------------

describe('markDirty and the saved-state-changed event', () => {
  it('markDirty sets dirty without touching content, history, or toFile output', () => {
    const loaded = loadMap(JSON.parse(JSON.stringify(buildFullDoc().toFile())));
    const before = loaded.toFile();
    loaded.markDirty();
    expect(loaded.dirty).toBe(true);
    expect(loaded.toFile()).toEqual(before);
    expect(loaded.canUndo).toBe(false); // never a history entry
    expect(loaded.canRedo).toBe(false);
  });

  it('markDirty emits saved-state-changed on the transition and nothing when already dirty', () => {
    const doc = createEmptyMap();
    const events = recordEvents(doc);
    doc.markDirty();
    expect(events).toEqual([{ kind: 'saved-state-changed' }]);
    doc.markDirty(); // idempotent: flag unchanged, no event
    expect(events).toEqual([{ kind: 'saved-state-changed' }]);
  });

  it('markSaved emits saved-state-changed on the transition and nothing when already clean', () => {
    const doc = createEmptyMap();
    const events = recordEvents(doc);
    doc.markSaved(); // already clean: no event
    expect(events).toEqual([]);
    doc.addCharacter({ name: 'Alice', position: { x: 0, y: 0, z: 0 } });
    doc.markSaved();
    expect(events).toEqual([
      { kind: 'character-added', id: doc.characters[0]!.id },
      { kind: 'saved-state-changed' },
    ]);
    doc.markSaved(); // still clean: no second event
    expect(events).toHaveLength(2);
  });

  it('a mutation on an already-dirty document emits no saved-state-changed', () => {
    const doc = createEmptyMap();
    doc.markDirty();
    const events = recordEvents(doc);
    doc.addCharacter({ name: 'Alice', position: { x: 0, y: 0, z: 0 } });
    expect(events.some((e) => e.kind === 'saved-state-changed')).toBe(false);
  });

  it('markDirty pins the flag across undo until the next markSaved', () => {
    const doc = createEmptyMap();
    doc.markDirty(); // restored session with unsaved changes (FR-008)
    doc.addCharacter({ name: 'Alice', position: { x: 0, y: 0, z: 0 } });
    doc.undo();
    // Content is back at the saved position, but the restored session never
    // had its changes exported — it must stay dirty until an actual save.
    expect(doc.dirty).toBe(true);
    doc.markSaved();
    expect(doc.dirty).toBe(false);
  });
});

// ---- Events ----------------------------------------------------------------------

describe('change events', () => {
  it('fire synchronously with the correct kind and id for each mutation', () => {
    const doc = createEmptyMap();
    const events = recordEvents(doc);
    const character = doc.addCharacter({ name: 'A', position: { x: 0, y: 0, z: 0 } });
    const other = doc.addCharacter({ name: 'B', position: { x: 1, y: 0, z: 0 } });
    doc.updateCharacter(character.id, { description: 'x' });
    const type = doc.addRelationType({ name: 'T', color: '#333333', lineStyle: 'solid' });
    doc.updateRelationType(type.id, { name: 'T2' });
    const link = doc.addLink({
      sourceId: character.id,
      targetId: other.id,
      typeId: type.id,
      directed: false,
    });
    doc.updateLink(link.id, { directed: true });
    doc.removeLink(link.id);
    doc.removeRelationType(type.id);
    doc.removeCharacter(other.id);
    doc.setCamera({ position: { x: 0, y: 0, z: 5 }, target: { x: 0, y: 0, z: 0 } });
    expect(events).toEqual([
      { kind: 'character-added', id: character.id },
      { kind: 'character-added', id: other.id },
      { kind: 'character-updated', id: character.id },
      { kind: 'type-added', id: type.id },
      { kind: 'type-updated', id: type.id },
      { kind: 'link-added', id: link.id },
      { kind: 'link-updated', id: link.id },
      { kind: 'link-removed', id: link.id },
      { kind: 'type-removed', id: type.id },
      { kind: 'character-removed', id: other.id },
      { kind: 'camera-changed' },
    ]);
  });

  it('does not notify on failed mutations', () => {
    const { doc, ids } = docWithCharacters('A');
    const events = recordEvents(doc);
    expectModelError(
      () => doc.addLink({ sourceId: ids[0]!, targetId: ids[0]!, typeId: 'rt-love', directed: true }),
      'self-link',
    );
    expect(events).toEqual([]);
  });

  it('unsubscribe stops notifications', () => {
    const doc = createEmptyMap();
    const events: ModelEvent[] = [];
    const unsubscribe = doc.subscribe((event) => events.push(event));
    doc.addCharacter({ name: 'A', position: { x: 0, y: 0, z: 0 } });
    unsubscribe();
    doc.addCharacter({ name: 'B', position: { x: 0, y: 0, z: 0 } });
    expect(events).toHaveLength(1);
  });
});
