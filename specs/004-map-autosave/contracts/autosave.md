# Contracts: Map Auto-Save & Session Restore

**Feature**: 004-map-autosave | **Date**: 2026-07-16

Three contract surfaces are touched. Per constitution IV these are **frozen once implementation starts**; changing them mid-flight requires lead authorization.

## 1. `AutosaveStore` (new module contract — `src/app/autosave.ts`)

App-layer only. May use browser APIs (IndexedDB, `window` events). Must not import from `src/scene` or `src/ui`; imports only types + `loadMap` from `src/model`.

```ts
import type { CharacterMapModel, MapFile } from '../model';

export type AutosaveStatus = 'active' | 'inactive';

export type AutosaveLoadResult =
  | { kind: 'restored'; model: CharacterMapModel; dirty: boolean } // record found, loadMap OK; markDirty already applied when dirty
  | { kind: 'empty' }        // no record (fresh browser, or invalid record was discarded)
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

export function createAutosaveStore(): AutosaveStore;
```

**Behavioral guarantees** (unit-tested):
- A failed write never throws into the model/UI and never mutates the in-memory map (FR-005); it flips `status` to `'inactive'`.
- Writes serialize via `model.toFile()` and store `{ file, dirty: model.dirty, savedAt: Date.now() }` (see data-model.md).
- `saved-state-changed` events schedule a write like any other model event, so the stored `dirty` bit tracks exports accurately (spec edge case "Export, then close").
- `load()` resolves within **1 s** even if IndexedDB hangs or never responds, returning `{ kind: 'unavailable' }` — keeps the restore path inside SC-004's 3 s budget.
- `load()` applies `markDirty()` to the restored model when the record was dirty (FR-008).
- The store never calls `markSaved()`.

## 2. `CharacterMapModel.markDirty()` + `saved-state-changed` event (contract change 1 — `src/model/api.ts`)

```ts
/** Re-arms the unsaved-changes flag without altering content or history.
 *  Mirror of markSaved(); used by session restore (spec 004, FR-008). */
markDirty(): void;

// ModelEvent union gains:
//   | { kind: 'saved-state-changed' }
// Emitted by BOTH markDirty() and markSaved() when the dirty flag actually
// transitions (idempotent calls that leave the flag unchanged emit nothing).
// Never an undo-history entry; never coalesced into content events.
```

- Rationale (`/speckit-analyze` finding I1): the auto-save store persists `model.dirty` on model events. `markSaved()` historically emitted no event, so an export after the last edit would leave a stale `dirty: true` in the stored session, and restore would wrongly re-arm the unsaved warning (violating FR-008 and the spec's "export, then close" edge case). Emitting `saved-state-changed` closes that hole — and lets the Toolbar replace its manual re-render nudge with a normal subscription.
- Pure model mutations: flag + event only; no content change, no undo-history entry.
- Idempotent; legal on any document.
- Model layer remains free of DOM/storage/React/Three imports (constitution IV).

## 3. `mountUI` optional autosave status (contract change 2 — `src/ui/index.ts`)

`mountUI` gains one optional argument (or options field, matching the existing optional-4th-arg pattern used for `UIHostActions`):

```ts
export interface AutosaveStatusSource {
  readonly status: 'active' | 'inactive';
  subscribeStatus(listener: (status: 'active' | 'inactive') => void): () => void;
}

// mountUI(el, model, selection, host?, autosave?: AutosaveStatusSource)
```

- **When absent**: UI renders exactly as today (dev harness unaffected).
- **When present**: on the first `active → inactive` transition of the session, the UI shows one dismissible, non-blocking notice ("Auto-save isn't working — export your map to keep it safe", exact copy at implementer's discretion) — FR-007/SC-005. It never re-appears in the session; recovery to `'active'` is silent.
- The UI treats the source as read-only; it never drives autosave behavior.

## 4. Integration wiring (`src/main.tsx` — not a published contract, listed for review)

- Boot: `const store = createAutosaveStore(); const result = await store.load();` → `mountAll(result.kind === 'restored' ? result.model : createEmptyMap())`.
- `mountAll` calls `store.attach(model)`; `replaceDocument`'s swap path calls `store.detach()` before disposal and relies on `mountAll` re-attaching the new instance.
- `pagehide` / `visibilitychange→hidden` listeners call `store.flush()`.
- `navigator.storage.persist()` requested once, fire-and-forget (research R3).
