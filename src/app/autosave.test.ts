/**
 * AutosaveStore unit tests (spec 004) — node environment.
 *
 * IndexedDB comes from fake-indexeddb, installed per-test on
 * globalThis.indexedDB (no global auto-setup, matching the project's per-file
 * environment convention). The store resolves the factory at every use, so
 * swapping the global mid-test models storage failing and later recovering.
 *
 * Timers: only setTimeout/clearTimeout are faked (the debounce and the load
 * timeout); fake-indexeddb's internal scheduling keeps running on real
 * setImmediate, so `settle()` lets in-flight IndexedDB work finish.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { createAutosaveStore, type AutosaveStatus } from './autosave';
import { createEmptyMap } from '../model';

const DB_NAME = 'charactermap';
const STORE_NAME = 'autosave';
const RECORD_KEY = 'session';

const globals = globalThis as { indexedDB?: IDBFactory };

beforeEach(() => {
  globals.indexedDB = new IDBFactory(); // fresh, isolated database per test
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});

afterEach(() => {
  vi.useRealTimers();
  delete globals.indexedDB;
});

/** node's setImmediate — absent from the DOM lib types this project compiles
 * against, but present in the vitest node runtime. Real macrotask turns that
 * fake-indexeddb's internal queue runs on while setTimeout is faked. */
declare function setImmediate(callback: () => void): unknown;

/** Let fake-indexeddb's real-setImmediate queue drain. */
async function settle(): Promise<void> {
  for (let i = 0; i < 25; i++) {
    await new Promise((resolve) => setImmediate(() => resolve(undefined)));
  }
}

function openTestDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = globals.indexedDB!.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Read the stored session record directly (undefined when absent). */
async function readStored(): Promise<unknown> {
  const db = await openTestDb();
  try {
    return await new Promise((resolve, reject) => {
      const request = db
        .transaction(STORE_NAME, 'readonly')
        .objectStore(STORE_NAME)
        .get(RECORD_KEY);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

/** Write an arbitrary value as the session record (corrupt-record setup). */
async function putStored(value: unknown): Promise<void> {
  const db = await openTestDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(value, RECORD_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

function makeDirtyModel() {
  const model = createEmptyMap();
  model.addCharacter({ name: 'Alice', position: { x: 1, y: 2, z: 3 } });
  return model;
}

describe('attach and debounced writes', () => {
  it('attach writes one immediate snapshot, even for a clean model (FR-004)', async () => {
    const store = createAutosaveStore();
    const model = createEmptyMap();
    const before = Date.now();
    store.attach(model);
    await settle();
    const record = (await readStored()) as { file: unknown; dirty: boolean; savedAt: number };
    expect(record.file).toEqual(model.toFile());
    expect(record.dirty).toBe(false);
    expect(record.savedAt).toBeGreaterThanOrEqual(before);
    store.detach();
  });

  it('an edit is preserved by a trailing ~1s debounce, inside the 2s bound (SC-002)', async () => {
    const store = createAutosaveStore();
    const model = createEmptyMap();
    store.attach(model);
    await settle();

    const alice = model.addCharacter({ name: 'Alice', position: { x: 0, y: 0, z: 0 } });
    // Not yet: the debounce is trailing-edge.
    vi.advanceTimersByTime(999);
    await settle();
    let record = (await readStored()) as { file: { characters: unknown[] }; dirty: boolean };
    expect(record.file.characters).toEqual([]);

    vi.advanceTimersByTime(1);
    await settle();
    record = (await readStored()) as { file: { characters: unknown[] }; dirty: boolean };
    expect(record.file).toEqual(model.toFile());
    expect(record.file.characters).toEqual([expect.objectContaining({ id: alice.id })]);
    expect(record.dirty).toBe(true);
    store.detach();
  });

  it('rapid events coalesce into one trailing write; camera changes count too (FR-001)', async () => {
    const store = createAutosaveStore();
    const model = createEmptyMap();
    store.attach(model);
    await settle();

    model.addCharacter({ name: 'Alice', position: { x: 0, y: 0, z: 0 } });
    vi.advanceTimersByTime(500);
    model.setCamera({ position: { x: 9, y: 9, z: 9 }, target: { x: 1, y: 1, z: 1 } });
    vi.advanceTimersByTime(999); // 1499ms after the edit — debounce restarted by the camera
    await settle();
    let record = (await readStored()) as { file: { characters: unknown[] } };
    expect(record.file.characters).toEqual([]);

    vi.advanceTimersByTime(1);
    await settle();
    record = (await readStored()) as { file: { characters: unknown[] } };
    expect(record.file).toEqual(model.toFile()); // camera position included
    store.detach();
  });

  it('flush() starts a pending write immediately (pagehide path, FR-003)', async () => {
    const store = createAutosaveStore();
    const model = createEmptyMap();
    store.attach(model);
    await settle();

    model.addCharacter({ name: 'Alice', position: { x: 0, y: 0, z: 0 } });
    store.flush(); // no timer advance at all
    await settle();
    const record = (await readStored()) as { file: unknown };
    expect(record.file).toEqual(model.toFile());
    store.detach();
  });

  it("markSaved() after an edit writes dirty:false (spec 'export, then close')", async () => {
    const store = createAutosaveStore();
    const model = makeDirtyModel();
    store.attach(model);
    vi.advanceTimersByTime(1000);
    await settle();
    let record = (await readStored()) as { dirty: boolean };
    expect(record.dirty).toBe(true);

    model.markSaved(); // export — emits saved-state-changed, which schedules a write
    vi.advanceTimersByTime(1000);
    await settle();
    record = (await readStored()) as { dirty: boolean };
    expect(record.dirty).toBe(false);
    store.detach();
  });
});

describe('document replacement (US2, FR-004)', () => {
  it('attach(newModel) immediately overwrites the stored record even when clean', async () => {
    const store = createAutosaveStore();
    const oldModel = makeDirtyModel();
    store.attach(oldModel);
    await settle();
    let record = (await readStored()) as { file: { characters: unknown[] }; dirty: boolean };
    expect(record.file.characters).toHaveLength(1);

    const newModel = createEmptyMap(); // "New map": clean, will emit no events
    store.attach(newModel); // implicit detach of oldModel
    await settle();
    record = (await readStored()) as { file: { characters: unknown[] }; dirty: boolean };
    expect(record.file).toEqual(newModel.toFile());
    expect(record.file.characters).toEqual([]);
    expect(record.dirty).toBe(false);
    store.detach();
  });

  it("detach() cancels the old model's pending debounced write for good", async () => {
    const store = createAutosaveStore();
    const model = createEmptyMap();
    store.attach(model);
    await settle();

    model.addCharacter({ name: 'Alice', position: { x: 0, y: 0, z: 0 } });
    store.detach(); // pending ~1s write must never land
    vi.advanceTimersByTime(5000);
    await settle();
    const record = (await readStored()) as { file: { characters: unknown[] } };
    expect(record.file.characters).toEqual([]); // still the attach-time snapshot

    // The detached model keeps emitting without effect.
    model.addCharacter({ name: 'Bob', position: { x: 1, y: 0, z: 0 } });
    vi.advanceTimersByTime(5000);
    await settle();
    expect(((await readStored()) as { file: { characters: unknown[] } }).file.characters).toEqual(
      [],
    );
  });
});

describe('failure handling and recovery (US3, FR-005/FR-007)', () => {
  /** A factory whose open() always fails — storage genuinely unusable. */
  const failingFactory = () =>
    ({
      open() {
        throw new Error('storage unavailable');
      },
    }) as unknown as IDBFactory;

  it('open failure: load() resolves unavailable and status flips inactive', async () => {
    globals.indexedDB = failingFactory();
    const store = createAutosaveStore();
    const statuses: AutosaveStatus[] = [];
    store.subscribeStatus((s) => statuses.push(s));
    await expect(store.load()).resolves.toEqual({ kind: 'unavailable' });
    expect(store.status).toBe('inactive');
    expect(statuses).toEqual(['inactive']);
  });

  it('write failure mid-session: inactive, model untouched, no exception; recovery flips back (US3 sc.3)', async () => {
    const store = createAutosaveStore();
    const statuses: AutosaveStatus[] = [];
    store.subscribeStatus((s) => statuses.push(s));
    const model = createEmptyMap();
    store.attach(model);
    await settle();
    expect(store.status).toBe('active');

    const workingFactory = globals.indexedDB!;
    globals.indexedDB = failingFactory(); // storage breaks mid-session
    model.addCharacter({ name: 'Alice', position: { x: 0, y: 0, z: 0 } }); // must not throw
    const beforeFailure = model.toFile();
    vi.advanceTimersByTime(1000);
    await settle();
    expect(store.status).toBe('inactive');
    expect(model.toFile()).toEqual(beforeFailure); // in-memory map untouched (FR-005)
    expect(model.dirty).toBe(true);

    globals.indexedDB = workingFactory; // condition clears
    model.addCharacter({ name: 'Bob', position: { x: 1, y: 0, z: 0 } });
    vi.advanceTimersByTime(1000);
    await settle();
    expect(store.status).toBe('active'); // protection resumed without user action
    expect(statuses).toEqual(['inactive', 'active']); // one event per transition
    const record = (await readStored()) as { file: { characters: { name: string }[] } };
    expect(record.file.characters.map((c) => c.name)).toEqual(['Alice', 'Bob']);
    store.detach();
  });

  it('repeated write failures emit no duplicate status transitions', async () => {
    const store = createAutosaveStore();
    const statuses: AutosaveStatus[] = [];
    store.subscribeStatus((s) => statuses.push(s));
    const model = createEmptyMap();
    globals.indexedDB = failingFactory();
    store.attach(model); // attach snapshot fails
    await settle();
    model.addCharacter({ name: 'Alice', position: { x: 0, y: 0, z: 0 } });
    vi.advanceTimersByTime(1000);
    await settle();
    model.addCharacter({ name: 'Bob', position: { x: 1, y: 0, z: 0 } });
    vi.advanceTimersByTime(1000);
    await settle();
    expect(statuses).toEqual(['inactive']); // fired once, not per failed write
    store.detach();
  });
});

describe('load()', () => {
  it('returns empty on a fresh browser profile', async () => {
    const store = createAutosaveStore();
    await expect(store.load()).resolves.toEqual({ kind: 'empty' });
    expect(store.status).toBe('active');
  });

  it('restores the saved map and re-arms dirty via markDirty (FR-008)', async () => {
    const writer = createAutosaveStore();
    const model = makeDirtyModel();
    model.setCamera({ position: { x: 4, y: 5, z: 6 }, target: { x: 0, y: 1, z: 0 } });
    writer.attach(model);
    vi.advanceTimersByTime(1000);
    await settle();
    writer.detach();

    const reader = createAutosaveStore();
    const result = await reader.load();
    expect(result.kind).toBe('restored');
    if (result.kind !== 'restored') return;
    expect(result.dirty).toBe(true);
    expect(result.model.dirty).toBe(true); // markDirty already applied
    expect(result.model.toFile()).toEqual(model.toFile()); // camera included
  });

  it('restores a clean (exported) session without re-arming dirty (FR-008)', async () => {
    const writer = createAutosaveStore();
    const model = makeDirtyModel();
    model.markSaved();
    writer.attach(model);
    await settle();
    writer.detach();

    const result = await createAutosaveStore().load();
    expect(result.kind).toBe('restored');
    if (result.kind !== 'restored') return;
    expect(result.dirty).toBe(false);
    expect(result.model.dirty).toBe(false);
  });

  it('deletes a corrupt record, reports empty, and never retries it (FR-006)', async () => {
    await putStored({ file: { version: 99 }, dirty: true, savedAt: 1 });
    const store = createAutosaveStore();
    await expect(store.load()).resolves.toEqual({ kind: 'empty' });
    expect(await readStored()).toBeUndefined(); // discarded, not retried
    await expect(store.load()).resolves.toEqual({ kind: 'empty' });
  });

  it('discards structurally alien records the same way (FR-006)', async () => {
    await putStored('not even an object');
    await expect(createAutosaveStore().load()).resolves.toEqual({ kind: 'empty' });
    expect(await readStored()).toBeUndefined();
  });

  it('resolves unavailable (never rejects) when IndexedDB is missing', async () => {
    delete globals.indexedDB;
    const store = createAutosaveStore();
    const statuses: AutosaveStatus[] = [];
    store.subscribeStatus((s) => statuses.push(s));
    await expect(store.load()).resolves.toEqual({ kind: 'unavailable' });
    expect(store.status).toBe('inactive');
    expect(statuses).toEqual(['inactive']);
  });

  it('resolves unavailable within ~1s when IndexedDB hangs forever', async () => {
    globals.indexedDB = {
      open: () => ({}) as IDBOpenDBRequest, // a request that never fires any event
    } as unknown as IDBFactory;
    const store = createAutosaveStore();
    const pending = store.load();
    vi.advanceTimersByTime(1000); // the load timeout
    await expect(pending).resolves.toEqual({ kind: 'unavailable' });
    expect(store.status).toBe('inactive');
  });
});
