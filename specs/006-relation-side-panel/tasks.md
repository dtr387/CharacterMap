# Tasks: Add Relations & Side-by-Side Relation Editing

**Input**: Design documents from `/specs/006-relation-side-panel/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/selection-contract.md, quickstart.md

**Tests**: INCLUDED — constitution (V) + quickstart.md gates; test-alongside convention (tests land with the code they cover).

**Organization**: Tasks grouped by user story. **One foundational phase exists**: the `Selection` contract change (contracts/selection-contract.md §1) must land and be frozen before any story, because scene and UI both build on it. After that, the stories are largely UI-parallel.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: parallelizable (different files, no dependency on incomplete tasks)
- **[Story]**: US1 (add relation), US2 (paired editing), US3 (swap/close)

## Path Conventions

Single-project layout at repo root: `src/app/`, `src/scene/`, `src/ui/` (see plan.md Project Structure).

---

## Phase 1: Setup

**None.** No new dependencies, no scaffolding — this feature is edits to existing files plus one new UI component. Proceed to Foundational.

---

## Phase 2: Foundational — the `Selection` contract change (frozen after this phase)

**Purpose**: Extend the cross-layer `Selection` view-state contract to carry an optional companion (contracts/selection-contract.md §1). Both the scene highlight and the UI panel depend on this; it is the one deliberate, lead-authorized contract edit and is **frozen once story work begins** (constitution IV). No behavior changes yet — absent companion fields must be byte-for-byte today's behavior.

- [X] T001 Extend the `Selection` union in src/app/types.ts with optional companion fields — `{ kind:'character'; id; relationId?: LinkId }` and `{ kind:'link'; id; characterId?: CharacterId }` — and replace the "node or link, never both" doc comment with the paired-view description (contracts §1). `SelectionStore` signature unchanged.
- [X] T002 Generalize `applySelection` in src/scene/index.ts to highlight the pair: node for `kind==='character'` or a link's `characterId`; link line for `kind==='link'` or a character's `relationId`; gizmo targets the primary character only (`kind==='character' ? id : null`). Absent companions ⇒ identical to today (FR-011) — depends on T001
- [X] T003 [P] Extend scene selection unit/coverage as available and re-run the scene suite to confirm no regression from the widened type; if the scene has no selection unit test, verify via typecheck + the T002 behavior in the US2 walk — depends on T002

**Checkpoint**: `Selection` extended and frozen; scene highlights pairs. Stories may proceed.

---

## Phase 3: User Story 1 — Add a relation from the character panel (Priority: P1) 🎯 MVP

**Goal**: An "Add relation" control in the selected character's Relations section creates a link to a chosen character (drag defaults) and opens its editor — zero 3D-canvas interaction.

**Independent Test**: quickstart.md W1 (add by name with no canvas events; exclusions; exhausted-pair message; only-one-character disabled).

### Implementation for User Story 1

- [X] T004 [P] [US1] Extract the link-with-defaults + duplicate-check helper (two-way, `DEFAULT_LINK_TYPE_ID`, empty summaries, guarded by `model.checkLink`) so both the scene-drag path (src/main.tsx `createLinkWithDefaults`) and the panel path share it; return a typed result distinguishing success from "exhausted pair" instead of `window.alert` (contracts §3). **The scene-drag caller in src/main.tsx MUST keep user feedback**: route the exhausted-pair result to the UI (e.g. the App's existing error `banner` in src/ui/App.tsx) rather than dropping the removed `window.alert` on the floor — losing it silently would regress existing scene-drag behavior (SC-005). Wire the intent through the existing UI seam; do not add scene→UI coupling that bypasses the contracts — depends on T001
- [X] T005 [P] [US1] Create src/ui/RelationChooser.tsx: searchable character list (mirror SearchBar), props `{ model, sourceId, onPick, onCancel }`, excluding `sourceId` and candidates with no available relation type (`model.checkLink`) — contracts §2
- [X] T006 [P] [US1] Create src/ui/RelationChooser.test.tsx (jsdom): name filtering, self excluded, exhausted candidate excluded, onPick/onCancel fire — depends on T005
- [X] T007 [US1] Add the "Add relation" control to the Relations section in src/ui/CharacterEditor.tsx: opens RelationChooser; on pick, create the link via the T004 helper and set selection to `{ kind:'character', id, relationId: newLink.id }`; disable/hide when no other character exists (US1 sc.4); surface the exhausted-pair case as an inline panel message (US1 sc.3) — depends on T004, T005
- [X] T008 [US1] Run quickstart.md W1 via the `verify` skill (port 5401): add-by-name with zero canvas events, self excluded, exhausted-pair inline message, only-one-character disabled, new link renders like a dragged one — depends on T007

**Checkpoint**: US1 works — a shippable MVP (add relations without touching 3D)

---

## Phase 4: User Story 2 — Edit a relation beside the character (Priority: P2)

**Goal**: Opening a relation from a selected character shows the relation editor beside the character window, both visible and in sync; scene highlights both.

**Independent Test**: quickstart.md W2 (both windows present + correct content; edits sync; paired scene highlight; delete closes relation window) and W4 (scene-click endpoint pick).

### Implementation for User Story 2

- [X] T009 [US2] Rework src/ui/SidePanel.tsx into the paired view: resolve character-window and relation-window targets from the extended Selection (data-model.md derived state), render each in a fixed slot (character window keeps its place; relation window beside it), each absent when its target is absent/unresolvable — depends on T001
- [X] T010 [US2] Update relation entries in src/ui/CharacterEditor.tsx to open a relation as the companion — `selection.set({ kind:'character', id, relationId: link.id })` instead of `{ kind:'link', id }` (US2 sc.1) — depends on T009
- [X] T011 [US2] Update src/ui/LinkEditor.tsx: add the scene-selected-link endpoint-picker (choose paired character = source / target / none → sets `characterId` via selection.set, FR-009/US2 sc.5); delete now returns to `{ kind:'character', id: <paired> }` when a paired character exists, else `{ kind:'none' }` (US2 sc.4, FR-008) — depends on T009
- [X] T012 [P] [US2] Add src/ui/SidePanel.test.tsx (jsdom): paired render (character + relation both present), correct distinct content, stale companion id renders as no companion, and **a model edit updates both windows while both are open** (FR-007 live sync — both editors mounted at once must re-render off model events) — depends on T009
- [X] T013 [P] [US2] Extend src/ui/LinkEditor.test.tsx (jsdom): endpoint-picker sets characterId; delete returns to paired character when present else none — depends on T011
- [X] T014 [US2] Update src/ui/ui.css: two-window layout (character window in place, relation window beside it toward the scene) — depends on T009
- [X] T015 [US2] Run quickstart.md W2 and W4 via the `verify` skill: both windows visible with correct content, edits sync both ways, paired scene highlight (FR-011), delete closes relation window, scene-click endpoint pick shows/hides the chosen character — depends on T010, T011, T014

**Checkpoint**: US1 + US2 work — paired editing is live

---

## Phase 5: User Story 3 — Switching relations swaps the side window (Priority: P3)

**Goal**: Only one relation window at a time; opening another swaps it; switching character / dismiss / clear / delete close it per the rules; no stale content.

**Independent Test**: quickstart.md W3 (swap, switch-character close, dismiss, clear, undo-of-add closes window).

### Implementation for User Story 3

- [X] T016 [US3] Implement the swap/close transitions across src/ui/CharacterEditor.tsx and src/ui/LinkEditor.tsx per plan.md "Selection transitions": clicking a different relation replaces `relationId` (one window only, FR-005); a dismiss control on the relation window sets `{ kind:'character', id }` (US3 sc.3); switching character drops the companion (US3 sc.2); the model's delete/undo already emit events, so the panel must render empty for a deleted **primary** (character or link whose id no longer resolves — matching today's SidePanel guard, FR-008) **and** "no companion" when a `relationId`/`characterId` no longer resolves (US3 sc.5 / stale-id guard) — depends on T009, T010, T011
- [X] T017 [P] [US3] Extend src/ui/SidePanel.test.tsx (jsdom): swap replaces only the relation window; switch-character drops companion; clear closes both; a now-invalid companion id renders as no companion (covers undo-of-add) — depends on T016
- [X] T018 [US3] Run quickstart.md W3 via the `verify` skill: swap-on-select, switch-character closes relation window, dismiss (relation preserved), clear closes both, undo of an add-relation closes its window with no stale editor — depends on T016

**Checkpoint**: all three stories independently verified

---

## Phase 6: Polish & Cross-Cutting

- [X] T019 [P] Full regression gates: `npm test` (existing suites + new RelationChooser/SidePanel/LinkEditor tests), `npm run build`, `npx tsc --noEmit` — all clean (SC-005/SC-006)
- [X] T020 Run quickstart.md W5 (narrow-viewport overlay — windows keep size and overlay the full-width scene, FR-010) and W6 (regression: drag-to-link, scene link select, edit/delete relation, edit character all unchanged) via the `verify` skill; **include an explicit check that a scene-drag between two characters who already share every relation type still surfaces user feedback** (the T004 exhausted-pair path via the App banner, not a silent no-op — SC-005); assemble the worker report(s) for lead review

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 2 (Foundational)**: T001 → T002 → T003; **blocks all stories** (contract freeze)
- **US1 (P1)**: T004/T005 (∥) → T006/T007 → T008; needs T001 only
- **US2 (P2)**: T009 → {T010, T011, T014} → {T012, T013} → T015; needs T001 (and T002 for the highlight walk)
- **US3 (P3)**: T016 → T017 → T018; needs US2's panel/editor changes (T009–T011)
- **Polish (P6)**: after all stories

### Key file-conflict note

`src/ui/CharacterEditor.tsx` is touched by T007 (US1), T010 (US2), T016 (US3); `src/ui/LinkEditor.tsx` by T011 (US2) and T016 (US3); `src/ui/SidePanel.tsx` by T009 (US2). Because the UI stories share these files, **a single worker taking US1→US2→US3 in order is the clean path** (see Implementation Strategy); splitting stories across workers here would collide on the editors.

### Parallel Opportunities

- Within the freeze: T003 is the only [P] (test/verify).
- US1 internal: T004 ∥ T005 ∥ T006 (helper, chooser, chooser test — distinct files).
- Test tasks T012/T013/T017 are [P] against each other once their code deps exist.
- T019 ∥ T020 at the end.

## Implementation Strategy

**Recommended: one worker, ID order.** Unlike 005, the three stories share the same three UI files (CharacterEditor, LinkEditor, SidePanel), so parallel lanes would collide — a single worker on `feat/relation-side-panel` doing T001–T020 in order, committing per phase, is cleanest. The `Selection` change (T001–T003) is the frozen foundation; land and review it first.

**MVP cut**: Phases 2+3 (T001–T008) deliver US1 alone — add relations from the panel without touching 3D — a complete, shippable increment if an early review checkpoint is wanted.

**Workflow guardrails (constitution)**: worker's first action is `git checkout -b feat/relation-side-panel` (lead verifies with git); commit early/often (sessions get cut — proven on 004/005); no self-merge; lead review precedes the Dawson-gated merge. The `Selection` contract is frozen once T001 merges into the branch.
