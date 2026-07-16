# Implementation Plan: Map Auto-Save & Session Restore

**Branch**: `004-map-autosave` | **Date**: 2026-07-16 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/004-map-autosave/spec.md`

## Summary

Continuously persist the current map (the exact `MapFile` snapshot that file export produces) to IndexedDB from the app layer, debounced off model change events, and restore it silently at startup through the existing `loadMap` validation/migration path. "New map" / "Load file" already swap in a new model instance via `replaceDocument`; auto-save simply follows the live model, which yields the spec's replacement semantics for free. Failures (storage unavailable, write errors) degrade to a one-time non-blocking notice; the model layer stays pure (no browser storage APIs in `src/model`).

## Technical Context

**Language/Version**: TypeScript (strict), ES2022 target via Vite

**Primary Dependencies**: Vite, React, Three.js (unchanged). New dev-dependency: `fake-indexeddb` for unit-testing the auto-save store (see research.md R4)

**Storage**: IndexedDB (single DB `charactermap`, object store `autosave`, one record). Chosen over `localStorage` per the full-parity clarification — see research.md R1

**Testing**: Vitest — node environment for model + autosave store (with `fake-indexeddb`), per-file jsdom for the notice UI component test

**Target Platform**: Current desktop Chrome, Firefox, Safari (per constitution)

**Project Type**: Single-page web app, three layers (model / scene / ui) + app integration layer

**Performance Goals**: SC-002 edit preserved ≤ 2s after it settles; SC-003 no interaction hitch (serialize is a sync `toFile()` deep-copy, write is async IndexedDB); SC-004 restored map interactive ≤ 3s

**Constraints**: No backend (constitution); model layer must remain free of DOM/storage APIs (constitution IV); auto-save must reuse the versioned `MapFile` schema and `loadMap` migration (spec FR-006)

**Scale/Scope**: Maps up to the app's own ceiling — pictures embedded as ≤512×512 JPEG/PNG data URIs, so realistic payloads are single-to-low-double-digit MB; IndexedDB quotas cover this comfortably (research.md R1)

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|---|---|---|
| I. Spec-first | PASS | `specs/004-map-autosave/spec.md` is `Status: Approved (Dawson, 2026-07-16)`; plan implements only what it covers |
| II. Human approval gates | PASS | Plan/design artifacts only; no merge, no deletions. Implementation merge remains Dawson-gated |
| III. Lead/worker + review | PASS | Work will be delegated via `/speckit-tasks` output to worker(s) on `feat/*` branches with lead review; plan flags the contract changes the lead must authorize up front |
| IV. Contract-first architecture | PASS (with two lead-authorized contract changes) | Auto-save lives in `src/app/` (integration layer), not the model. Two deliberate contract edits: (1) `CharacterMapModel.markDirty()` plus a `saved-state-changed` model event emitted by both `markDirty()` and `markSaved()` — added to `src/model/api.ts` so a restored session re-enters the "unsaved changes" state accurately even after an export (FR-008; `/speckit-analyze` finding I1, Dawson-approved 2026-07-16); (2) `mountUI` gains an optional read-only autosave-status store so the UI can render the FR-007 notice. Both are minimal, additive, and frozen once workers start |
| V. Verify in running app | PASS | quickstart.md defines end-to-end walks (reload-restore, replacement, failure notice) for the `verify` skill; notice behavior also gets a jsdom component test per the keyboard/focus precedent |

**Post-design re-check (after Phase 1)**: PASS — data-model reuses the existing `MapFile` schema unchanged; contracts confine browser storage to the app layer; no new violations introduced. No Complexity Tracking entries needed.

## Project Structure

### Documentation (this feature)

```text
specs/004-map-autosave/
├── spec.md              # Approved feature spec
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/
│   └── autosave.md      # Phase 1 output — app-layer store API + contract deltas
├── checklists/
│   └── requirements.md  # Spec quality checklist (passing)
└── tasks.md             # Phase 2 output (/speckit-tasks — NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
src/
├── model/
│   ├── api.ts               # EDIT: add markDirty() to CharacterMapModel (contract change 1)
│   ├── MapDocument.ts       # EDIT: implement markDirty()
│   └── MapDocument.test.ts  # EDIT: markDirty unit tests (node env)
├── app/
│   ├── autosave.ts          # NEW: AutosaveStore — IndexedDB persistence, debounce, status
│   ├── autosave.test.ts     # NEW: unit tests (node env + fake-indexeddb + fake timers)
│   └── types.ts             # (unchanged)
├── ui/
│   ├── index.ts             # EDIT: mountUI accepts optional autosave-status store (contract change 2)
│   ├── mountUI.tsx          # EDIT: thread status store to App
│   ├── App.tsx              # EDIT: render one-time "auto-save inactive" notice
│   ├── App.autosave.test.tsx# NEW: jsdom test — notice renders once, non-blocking, clears
│   ├── Toolbar.tsx          # EDIT (polish): replace manual dirty re-render nudge with saved-state-changed subscription
│   └── stores.ts            # EDIT (if needed): tiny external-store helper reuse
└── main.tsx                 # EDIT: async bootstrap — restore session before mountAll; attach store to each model instance (incl. replaceDocument swaps)
```

**Structure Decision**: Existing three-layer single-project layout is kept. All browser-storage code is confined to the new `src/app/autosave.ts`; the model gains only the pure `markDirty()` mutation; the UI gains only a passive status display. `main.tsx` remains the integration point, which is exactly where document-lifetime concerns (create/load/replace/restore) already live.

## Design Overview

### Save path

1. `main.tsx` creates one `AutosaveStore` at boot and calls `store.attach(model)` inside `mountAll` (and `store.detach()` on swap), so every live model instance — initial, restored, or swapped in by `replaceDocument` — is tracked.
2. `attach` writes an immediate snapshot (this is what repoints the session on New/Load per FR-004, even though a fresh map isn't dirty) and subscribes to the model; every model event (including `camera-changed` and `saved-state-changed`) schedules a trailing-edge debounced write (~1 s, comfortably inside SC-002's 2 s bound).
3. A write = `model.toFile()` (sync deep copy) + `dirty` flag + timestamp, `put` into IndexedDB under a fixed key. Single-record `put` is atomic — a torn/corrupt session cannot result from racing tabs (last writer wins, per spec edge case).
4. `pagehide`/`visibilitychange: hidden` triggers a best-effort flush of any pending debounced write, covering "close the tab right after an edit".

### Restore path

1. Boot becomes async: `store.load()` → if a record exists, `loadMap(record.file)` (full validation + v1→v2-style migration, FR-006); if it validates and `record.dirty`, call `model.markDirty()` (FR-008); `mountAll(model)`.
2. `loadMap` throwing → delete the bad record, fall back to `createEmptyMap()` (FR-006: no crash, no retry loop).
3. No record / IndexedDB unavailable → `createEmptyMap()`, status `inactive` (FR-002 fresh-start behavior).

### Failure handling & notice (FR-007, SC-005)

- `AutosaveStore` exposes `status: 'active' | 'inactive'` + subscription. It flips to `inactive` when the DB can't open or a write fails, and back to `active` on a later successful write (US3 scenario 3).
- The UI shows one dismissible, non-blocking notice per session on the first `active → inactive` transition, recommending file export. No repeat notices (SC-005).
- `navigator.storage.persist()` is requested best-effort at boot to reduce eviction risk (research.md R3); its result is advisory only.

### Explicitly out of scope (per spec)

Undo history and selection are not persisted; no multi-session gallery; no backup of a replaced session; Save/export flow untouched (auto-save never calls `markSaved()`).

## Complexity Tracking

No constitution violations — table intentionally empty.
