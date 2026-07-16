# Tasks: Map Auto-Save & Session Restore

**Input**: Design documents from `/specs/004-map-autosave/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/autosave.md, quickstart.md

**Tests**: INCLUDED — the constitution (V) and quickstart.md define mandatory unit/component gates; tasks below follow the project's test-alongside convention (tests land in the same task group as the code they cover).

**Organization**: Tasks are grouped by user story so each story is an independently testable increment. Per the constitution, implementation is delegated to worker agent(s) on `feat/*` branches with lead review; contract-delta tasks (Phase 2) are completed and frozen **before** parallel story work begins.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: US1 (restore), US2 (replacement), US3 (degradation)

## Path Conventions

Single-project layout at repo root: `src/model/`, `src/app/`, `src/ui/`, `src/main.tsx` (see plan.md Project Structure).

---

## Phase 1: Setup

**Purpose**: Dependencies needed by every later phase

- [x] T001 Add `fake-indexeddb` as a dev-dependency in package.json and verify a trivial node-env Vitest can `import 'fake-indexeddb'` and open a DB (research.md R4)

---

## Phase 2: Foundational — contract deltas (frozen after this phase)

**Purpose**: The two lead-authorized contract changes from contracts/autosave.md §2–§3. No user-story work may start until these merge into the feature branch, because US1 and US3 both build on them and contracts are frozen during parallel work (constitution IV).

- [x] T002 [P] Add `markDirty(): void` and the `{ kind: 'saved-state-changed' }` `ModelEvent` member to the `CharacterMapModel` contract in src/model/api.ts per contracts/autosave.md §2: both `markDirty()` and `markSaved()` emit it when the dirty flag actually transitions; never an undo-history entry
- [x] T003 Implement `markDirty()` and the `saved-state-changed` emission (from both `markDirty()` and `markSaved()`) in src/model/MapDocument.ts — flag set + event on transition only; idempotent calls emit nothing; no content/history change — depends on T002
- [x] T004 Add unit tests in src/model/MapDocument.test.ts (node env): `markDirty` sets `dirty`; both methods emit `saved-state-changed` on transition and nothing when the flag is unchanged; undo history and `toFile()` output untouched; update any existing tests that assume `markSaved()` emits no event — depends on T003
- [x] T005 [P] Add the optional `AutosaveStatusSource` parameter to `mountUI` in src/ui/index.ts and thread it through src/ui/mountUI.tsx to App as a prop (contracts/autosave.md §3); no rendering behavior yet — when absent, UI is byte-for-byte today's behavior (dev harness unaffected)

**Checkpoint**: Contracts frozen — US1/US2/US3 can proceed (in parallel if staffed)

---

## Phase 3: User Story 1 — Return to an unsaved map (Priority: P1) 🎯 MVP

**Goal**: The complete map (characters incl. pictures, links, types, camera, dirty state) silently persists as the user works and silently restores at next launch; corrupt/incompatible sessions are discarded safely.

**Independent Test**: quickstart.md E2E-1 (build → close → reopen → identical map, `dirty === true`) and E2E-4 (garbage record → fresh map, no crash, no retry).

### Implementation for User Story 1

- [x] T006 [P] [US1] Create src/app/autosave.ts with the contract types (`AutosaveStatus`, `AutosaveLoadResult`, `AutosaveStore`, `createAutosaveStore`) from contracts/autosave.md §1, plus private IndexedDB helpers (open DB `charactermap` v1, object store `autosave`, get/put/delete on fixed key `"session"` per data-model.md)
- [x] T007 [US1] Implement `attach`/`detach`/`flush` in src/app/autosave.ts: attach writes one immediate snapshot then subscribes to the model; every model event (camera and saved-state changes included) schedules a ~1 s trailing-edge debounced write of `{ file: model.toFile(), dirty: model.dirty, savedAt: Date.now() }`; attach implicitly detaches a prior model; detach cancels pending writes; flush force-starts a pending write (research.md R2) — depends on T006
- [x] T008 [US1] Implement `load()` in src/app/autosave.ts: read the record; validate via `loadMap` (FR-006 — same validation/migration as file opens); apply `markDirty()` when `record.dirty` (FR-008); delete the record and return `{ kind: 'empty' }` on validation failure; never throw/reject; resolve within 1 s with `{ kind: 'unavailable' }` when IndexedDB is unusable or hangs (contracts/autosave.md §1) — depends on T006
- [x] T009 [US1] Rework src/main.tsx bootstrap to async: create the store, `await store.load()`, `mountAll` the restored model or `createEmptyMap()`; call `store.attach(model)` inside `mountAll`; register `pagehide` + `visibilitychange→hidden` listeners calling `store.flush()`; fire-and-forget `navigator.storage.persist()` (research.md R3) — depends on T007, T008
- [x] T010 [P] [US1] Unit tests in src/app/autosave.test.ts (node env, fake-indexeddb import + Vitest fake timers): debounced write lands ≤ 2 s after a model event (SC-002); snapshot equals `toFile()` with correct `dirty`/`savedAt`; dirty round-trips through `load()` via `markDirty` (FR-008); `markSaved()` after an edit triggers a write whose record has `dirty: false` (spec "export, then close" edge case); corrupt record is deleted and reported `empty` (FR-006); `load()` never rejects — depends on T007, T008
- [ ] T011 [US1] Run quickstart.md E2E-1 and E2E-4 in the running app via the `verify` skill (dev server, headless Chrome, `window.cm` snapshot comparison incl. camera); record results in the worker report — depends on T009, T010

**Checkpoint**: US1 fully functional — this alone is a shippable MVP

---

## Phase 4: User Story 2 — Deliberately starting over replaces the session (Priority: P2)

**Goal**: A confirmed "New map"/"Load file" repoints the preserved session at the new document immediately; cancelling the warning changes nothing.

**Independent Test**: quickstart.md E2E-2 (New → reload shows empty; Open file → reload shows loaded map; cancelled confirm → old map still restores).

### Implementation for User Story 2

- [ ] T012 [US2] Wire document-swap tracking into src/main.tsx `replaceDocument`: `store.detach()` before disposing scene/UI, and rely on `mountAll` re-attaching the new instance so the attach-snapshot repoints the session (FR-004) even though a fresh/loaded map is not dirty — depends on T009
- [ ] T013 [P] [US2] Extend src/app/autosave.test.ts: `attach(newModel)` immediately overwrites the stored record even when the model is clean; a pending debounced write for the old model is cancelled by `detach()` and never lands afterwards — depends on T007
- [ ] T014 [US2] Run quickstart.md E2E-2 (all three scenarios incl. the cancel path) via the `verify` skill — depends on T012, T013

**Checkpoint**: US1 + US2 both pass their walks

---

## Phase 5: User Story 3 — Auto-save degrades gracefully (Priority: P3)

**Goal**: Storage failure never disturbs editing; the user sees exactly one non-blocking notice recommending export; protection resumes silently when the condition clears.

**Independent Test**: quickstart.md E2E-3 (forced IndexedDB failure → one dismissible notice, app fully usable; recovery → silent resume, no repeat notice).

### Implementation for User Story 3

- [ ] T015 [US3] Add status tracking to src/app/autosave.ts: `status` flips to `'inactive'` on DB-open or write failure and back to `'active'` on a later successful write; `subscribeStatus` fires on every transition; a failed write never throws into the caller and never touches the in-memory model (FR-005, FR-007) — depends on T007
- [ ] T016 [P] [US3] Extend src/app/autosave.test.ts with injected failing IndexedDB factories: open-failure → `load()` returns `unavailable` + status `inactive`; write-failure mid-session → `inactive`, model untouched, no exception; subsequent success → `active` (US3 scenario 3) — depends on T015
- [ ] T017 [US3] Implement the one-time dismissible notice in src/ui/App.tsx driven by the `AutosaveStatusSource` prop from T005: shown only on the session's **first** `active→inactive` transition, non-blocking, dismissible, copy recommends exporting to a file; never re-shown; recovery is silent (FR-007, SC-005) — depends on T005
- [ ] T018 [P] [US3] Add jsdom component test src/ui/App.autosave.test.tsx (per-file jsdom opt-in, constitution testing convention): notice appears once on transition, is dismissible, does not block other UI, absent entirely when no status source is passed — depends on T017
- [ ] T019 [US3] Pass the store as the `AutosaveStatusSource` to `mountUI` in src/main.tsx, then run quickstart.md E2E-3 via the `verify` skill — depends on T015, T017

**Checkpoint**: All three user stories independently verified

---

## Phase 6: Polish & Cross-Cutting

**Purpose**: Regression safety and sign-off evidence for lead review + Dawson's merge gate

- [ ] T020 [P] Full regression pass: `npm test` (all suites incl. specs 001–003 coverage), `npm run build`, `tsc --noEmit` — all clean
- [ ] T021 Walk the complete quickstart.md sign-off checklist incl. performance spot-checks (SC-003 no drag jank while debounce fires, SC-004 restore interactive ≤ 3 s) via the `verify` skill, and assemble the worker report for lead code review
- [ ] T022 [P] Replace the Toolbar's manual dirty re-render nudge with a `saved-state-changed` subscription in src/ui/Toolbar.tsx (enabled by T003; user-visible behavior identical, covered by existing Toolbar expectations + T020 regression)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: none — start immediately
- **Phase 2 (Foundational)**: after T001; **blocks all stories** (contract freeze)
- **Phase 3 (US1)**: after Phase 2; T009 additionally needs T007+T008
- **Phase 4 (US2)**: after T009 (shares src/main.tsx); test task T013 only needs T007
- **Phase 5 (US3)**: T015/T016 after T007; T017/T018 after T005 (can run before/parallel to US1's later tasks); T019 last (touches src/main.tsx after T012)
- **Phase 6 (Polish)**: after all desired stories

### Key file-conflict note

`src/main.tsx` is touched by T009 → T012 → T019 (strictly sequential) and `src/app/autosave.ts` by T006 → T007/T008 → T015 (sequential). If stories are split across multiple workers, US1 owns both files first; US2/US3 rebase on it — or a single worker takes T006–T019 in ID order (recommended given the size; see Implementation Strategy).

### Parallel Opportunities

- T002 ∥ T005 (model contract vs UI seam — different files)
- After the freeze: T006 ∥ T017-prep; T010 ∥ T013 ∥ T016 ∥ T018 are all additive test work in distinct files/suites once their code dependencies exist
- T020 can run parallel to T021's walk

### Parallel Example: after Phase 2 checkpoint

```text
Worker A: T006 → T007 → T008 → T009 → T010 → T011   (US1 core, owns src/app + src/main.tsx)
Worker B: T017 → T018                                 (US3 notice UI, owns src/ui, stubs a fake status source)
… then A (or B, after rebase) finishes T012–T016, T019.
```

---

## Implementation Strategy

**Recommended: one worker, ID order, three checkpoints.** The feature is one cohesive module plus wiring (~6 files); the sequential `src/main.tsx` / `autosave.ts` chains mean multi-worker parallelism buys little here and costs rebases. Suggested delegation: a single worker on `feat/map-autosave` implementing T001–T021 in order, committing per task group, stopping at each story checkpoint so the lead can review incrementally.

**MVP cut**: Phases 1–3 (T001–T011) alone deliver US1 — a complete, verifiable auto-save/restore loop — if we want an early review before US2/US3 land.

**Workflow guardrails (constitution)**: worker's first action is `git checkout -b feat/map-autosave` (verified by the lead with git directly); no merges by the worker; lead code review precedes a Dawson-gated merge; failing tests or skipped walks are reported, not smoothed over.
