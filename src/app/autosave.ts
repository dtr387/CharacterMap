/**
 * AutosaveStore — app-layer session persistence (spec 004).
 *
 * Continuously preserves the current map in IndexedDB (database `charactermap`,
 * object store `autosave`, one record under the fixed key "session") and
 * restores it at boot through the model's own loadMap validation/migration
 * (FR-006). Confined to the app layer per the constitution: browser storage
 * never touches src/model; this module imports only the model contract.
 *
 * Contract: specs/004-map-autosave/contracts/autosave.md (frozen).
 * Storage shape: specs/004-map-autosave/data-model.md (AutosaveRecord).
 */

import { loadMap, type CharacterMapModel, type MapFile } from '../model';

export type AutosaveStatus = 'active' | 'inactive';

export type AutosaveLoadResult =
  | { kind: 'restored'; model: CharacterMapModel; dirty: boolean } // record found, loadMap OK; markDirty already applied when dirty
  | { kind: 'empty' } // no record (fresh browser, or invalid record was discarded)
  | { kind: 'unavailable' }; // storage cannot be used at all (status is 'inactive')

export interface AutosaveStore {
  /**
   * Read + validate the preserved session. Never throws; never rejects.
   * A record that fails loadMap validation is deleted (FR-006) and reported
   * as { kind: 'empty' }. Resolves within 1 s even if IndexedDB misbehaves
   * or hangs (kind: 'unavailable').
   */
  load(): Promise<AutosaveLoadResult>;

  /**
   * Start tracking a model instance: write one immediate snapshot (FR-004 —
   * this is what repoints the session on New/Load), then debounce-write on
   * every model event, camera included (~1s trailing; SC-002 ≤ 2s).
   * Implicitly detaches any previously attached model.
   */
  attach(model: CharacterMapModel): void;

  /** Stop tracking (unsubscribe, cancel pending write). Called on document swap/dispose. */
  detach(): void;

  /** Best-effort synchronous-start flush of a pending debounced write (pagehide hook). */
  flush(): void;

  /** 'inactive' while storage is unusable; flips back to 'active' on a successful write. */
  readonly status: AutosaveStatus;

  /** Status subscription for the UI notice. Returns unsubscribe. Fires on every transition. */
  subscribeStatus(listener: (status: AutosaveStatus) => void): () => void;
}

// ---- Storage constants (data-model.md) ----------------------------------------

const DB_NAME = 'charactermap';
const DB_VERSION = 1;
const STORE_NAME = 'autosave';
const RECORD_KEY = 'session';

/** Trailing-edge debounce over model events (research R2; SC-002 bound is 2 s). */
const DEBOUNCE_MS = 1_000;
/** load() must resolve within this even if IndexedDB hangs (contract; SC-004). */
const LOAD_TIMEOUT_MS = 1_000;

/** The single persisted record (storage-only shape, never a domain entity). */
interface AutosaveRecord {
  file: MapFile;
  dirty: boolean;
  savedAt: number;
}

// ---- IndexedDB helpers ---------------------------------------------------------

/**
 * Resolved at every use (not cached): a failed or stubbed-out factory can
 * recover between operations, which is how auto-save resumes after a
 * transient failure (US3 scenario 3) without any special-casing.
 */
function idbFactory(): IDBFactory {
  const factory = (globalThis as { indexedDB?: IDBFactory }).indexedDB;
  if (!factory) throw new Error('IndexedDB is not available in this context.');
  return factory;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = idbFactory().open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed.'));
  });
}

/**
 * One operation per connection, closed afterwards: cheap at our write rate
 * (~1/s at most), immune to stale-connection failures, and multi-tab safe —
 * the single-record `put` stays atomic, so racing tabs can only produce
 * last-writer-wins, never a torn record (spec edge case; research R1).
 */
async function withStore<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, mode);
      const request = operation(tx.objectStore(STORE_NAME));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted.'));
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed.'));
    });
  } finally {
    db.close();
  }
}

const readRecord = (): Promise<unknown> => withStore('readonly', (s) => s.get(RECORD_KEY));
const putRecord = (record: AutosaveRecord): Promise<IDBValidKey> =>
  withStore('readwrite', (s) => s.put(record, RECORD_KEY));
const deleteRecord = (): Promise<undefined> => withStore('readwrite', (s) => s.delete(RECORD_KEY));

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('IndexedDB timed out.')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// ---- Store ----------------------------------------------------------------------

export function createAutosaveStore(): AutosaveStore {
  let attached: CharacterMapModel | null = null;
  let unsubscribe: (() => void) | null = null;
  let debounce: ReturnType<typeof setTimeout> | null = null;

  let status: AutosaveStatus = 'active';
  const statusListeners = new Set<(status: AutosaveStatus) => void>();

  /**
   * Writes are chained so they land strictly in start order: an in-flight
   * write for a detached model can never overtake the next attach-snapshot
   * (each write is a full-record put, so the last one wins). writeRecordSafe
   * never rejects, keeping the chain healthy.
   */
  let writeChain: Promise<void> = Promise.resolve();

  const setStatus = (next: AutosaveStatus): void => {
    if (next === status) return;
    status = next;
    for (const listener of [...statusListeners]) listener(next);
  };

  const writeRecordSafe = async (record: AutosaveRecord): Promise<void> => {
    try {
      await putRecord(record);
      setStatus('active'); // protection resumed (US3 scenario 3)
    } catch {
      // A failed save never throws into the model/UI and never touches the
      // in-memory map (FR-005); the one-time UI notice hangs off this flip.
      setStatus('inactive');
    }
  };

  /** Serialize now (sync deep copy — FR-005: the async put never blocks a frame). */
  const startWrite = (): void => {
    if (!attached) return;
    const record: AutosaveRecord = {
      file: attached.toFile(),
      dirty: attached.dirty,
      savedAt: Date.now(),
    };
    writeChain = writeChain.then(() => writeRecordSafe(record));
  };

  const cancelPending = (): void => {
    if (debounce === null) return;
    clearTimeout(debounce);
    debounce = null;
  };

  const scheduleWrite = (): void => {
    cancelPending();
    debounce = setTimeout(() => {
      debounce = null;
      startWrite();
    }, DEBOUNCE_MS);
  };

  const detach = (): void => {
    cancelPending();
    unsubscribe?.();
    unsubscribe = null;
    attached = null;
  };

  return {
    async load(): Promise<AutosaveLoadResult> {
      let record: unknown;
      try {
        record = await withTimeout(readRecord(), LOAD_TIMEOUT_MS);
      } catch {
        setStatus('inactive');
        return { kind: 'unavailable' };
      }
      if (record === undefined) return { kind: 'empty' };

      let model: CharacterMapModel;
      try {
        // Same deep validation + version migration as file opens (FR-006);
        // structurally alien records fall through to loadMap's rejection.
        model = loadMap(isRecord(record) ? record.file : undefined);
      } catch {
        // Discard so the broken session is never retried on later launches
        // (FR-006). Best-effort: if even the delete fails, storage is broken
        // enough that the next launch hits the unavailable path anyway.
        try {
          await withTimeout(deleteRecord(), LOAD_TIMEOUT_MS);
        } catch {
          // ignore — load() never throws or rejects
        }
        return { kind: 'empty' };
      }

      const dirty = isRecord(record) && record.dirty === true;
      if (dirty) model.markDirty(); // restored sessions keep their unsaved status (FR-008)
      return { kind: 'restored', model, dirty };
    },

    attach(model: CharacterMapModel): void {
      detach();
      attached = model;
      // Every model event — content, camera, and saved-state-changed alike —
      // schedules a trailing debounced write. The store never calls
      // markSaved(): auto-save is not an export (FR-008).
      unsubscribe = model.subscribe(() => scheduleWrite());
      // Immediate snapshot: repoints the session at this document even when
      // it is clean and will emit no events (New/Load — FR-004).
      startWrite();
    },

    detach,

    flush(): void {
      if (debounce === null) return; // nothing pending
      cancelPending();
      startWrite();
    },

    get status(): AutosaveStatus {
      return status;
    },

    subscribeStatus(listener: (status: AutosaveStatus) => void): () => void {
      statusListeners.add(listener);
      return () => {
        statusListeners.delete(listener);
      };
    },
  };
}
