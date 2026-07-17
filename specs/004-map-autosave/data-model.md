# Data Model: Map Auto-Save & Session Restore

**Feature**: 004-map-autosave | **Date**: 2026-07-16

This feature adds **no new domain entities** and **no changes to the map schema**. The map payload is the existing versioned `MapFile` (currently version 2, with v1 migrated on load) produced by `CharacterMapModel.toFile()` and consumed by `loadMap()` — see `src/model/api.ts` and `src/model/types.ts`. What's new is one storage record and one model flag transition.

## AutosaveRecord (new, storage-only)

The single record persisted in IndexedDB. It is an app-layer storage shape, not a domain entity — it never appears in model, scene, or UI contracts.

| Field | Type | Meaning |
|---|---|---|
| `file` | `MapFile` | Complete map snapshot, exactly as file export writes it (characters incl. picture data URIs, relation types, links, camera position + orbit target, `version`) |
| `dirty` | `boolean` | Whether the map had unsaved changes (`model.dirty`) at snapshot time; re-armed via `markDirty()` on restore (FR-008) |
| `savedAt` | `number` | Epoch ms of the snapshot; diagnostic only (not used for any expiry logic) |

**Storage location**: IndexedDB database `charactermap` (DB version 1) → object store `autosave` → fixed key `"session"`. Exactly one record exists per browser profile (spec: single preserved session); every write is a full `put` replacement, which is atomic (multi-tab edge case: last writer wins, no torn state).

**Validation**: none at write time (the record is produced from a live model). At restore time the record's `file` goes through `loadMap()` — the same deep schema validation and version migration as file opens (FR-006). A record that fails `loadMap` (or a structurally alien record) is deleted and ignored.

### Lifecycle / state transitions

```text
(no record)
   │  first model change or attach-snapshot
   ▼
{ file, dirty, savedAt }  ──every debounced write──►  overwritten in place
   │                                   ▲
   │ "New map" / "Load file" confirmed │  (attach writes the new document's
   ├───────────────────────────────────┘   snapshot immediately — FR-004)
   │
   │ restore fails loadMap validation
   ▼
(record deleted → no record)            (FR-006: broken sessions never retried)
```

There is deliberately **no delete path from user action**: replacement is always overwrite-by-new-snapshot, and the confirmed unsaved-changes warning is the point of no return (clarification: no backup kept).

## CharacterMapModel.dirty (existing flag, one new transition)

| Transition | Trigger | Existing? |
|---|---|---|
| `dirty := true` | any map mutation | existing |
| `dirty := false` | `markSaved()`, `createEmptyMap()`, `loadMap()` | existing |
| `dirty := true` | **`markDirty()`** — called by the app layer after restoring a session whose record had `dirty: true` | **new (contract change 1)** |

`markDirty()` mirrors `markSaved()`: flag only — no content change, no undo-history entry. Per contract change 1 (amended after `/speckit-analyze` I1), **both** methods emit a lightweight `saved-state-changed` model event when the flag actually transitions, so auto-save persists an accurate `dirty` bit even when the last user action was an export. Auto-save itself **never** calls `markSaved()` (FR-008: auto-save is not an export).

## AutosaveStatus (new, in-memory only)

`'active' | 'inactive'` — exposed by the `AutosaveStore` for the FR-007 notice. Not persisted. Transitions: `active → inactive` on DB-open or write failure (first such transition per session triggers the one-time notice); `inactive → active` on a subsequent successful write (US3 scenario 3, notice does not reappear).
