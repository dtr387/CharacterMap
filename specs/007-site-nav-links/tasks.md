---

description: "Task list for 007-site-nav-links implementation"
---

# Tasks: Site Navigation Links

**Input**: Design documents from `/specs/007-site-nav-links/`

**Prerequisites**: plan.md, spec.md (both required) — read; research.md, data-model.md, contracts/, quickstart.md all present.

**Tests**: Included. The plan and quickstart explicitly request a deterministic jsdom test for the unsaved-changes guard (project rule: prove keyboard/focus/dialog behaviour in jsdom, not headless keypresses).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: US1 / US2 for user-story tasks; Setup, Foundational, and Polish tasks carry no story label
- Exact file paths are in each description

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Branch discipline and the destinations data the nav renders from.

- [ ] T001 Create the worker feature branch: `git checkout -b feat/site-nav-links`, then `git branch --show-current` to confirm, and state the result in the worker report (CLAUDE.md branch rule — first action before touching any file)
- [ ] T002 Create `src/ui/siteDestinations.ts`: export `interface SiteDestination { id: string; label: string; href: string; ariaLabel?: string; title?: string }` and `export const SITE_DESTINATIONS: readonly SiteDestination[]` containing exactly one entry — the homepage: `{ id: 'home', label: 'Home', href: 'https://dskrybe.com', ariaLabel: 'Back to dskrybe.com home' }`. Per data-model.md; absolute URL so it works from any host (FR-005). No project-page entry yet (deferred). NB: the data module is `siteDestinations.ts`, deliberately NOT `siteNav.ts`, so it does not collide with the `SiteNav.tsx` component on case-insensitive (macOS) filesystems

**Checkpoint**: Destinations list exists and typechecks.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Make the unsaved-changes rule a single shared definition so the Toolbar handlers and the new nav cannot drift.

**⚠️ CRITICAL**: T003 blocks the US1 guard (T006) — do it first.

- [ ] T003 In `src/ui/Toolbar.tsx`, extract the existing `UNSAVED_WARNING` constant and the `confirmDiscard` logic (`!model.dirty || window.confirm(UNSAVED_WARNING)`) into a reusable exported helper — e.g. `export const UNSAVED_WARNING` and `export function confirmDiscard(model: CharacterMapModel): boolean` — and have the current `handleNew`/`handleOpenClick` call it. No behaviour change to New/Open; this is a pure refactor to a shared source of truth (contract §3)

**Checkpoint**: One definition of "there are unsaved changes", reused by Toolbar, ready for the nav.

---

## Phase 3: User Story 1 - Return to the homepage (Priority: P1) 🎯 MVP

**Goal**: An always-visible, accessible "Home" link in the toolbar that returns the user to the dskrybe.com homepage in one interaction, guarded against discarding unsaved work.

**Independent Test**: Load the app; a labelled Home link is in the toolbar; activating it with a clean map navigates to the homepage; with unsaved changes it prompts first (cancel stays, confirm leaves). Covered by the jsdom test (T004) and quickstart walk steps 1–3.

### Tests for User Story 1 ⚠️

> Write first; confirm it fails before T005/T006 exist.

- [ ] T004 [P] [US1] Create `src/ui/SiteNav.test.tsx` (jsdom) asserting the contract in quickstart.md §"Automated check": (1) the homepage destination renders an `<a>` with the configured `href` and accessible name (`ariaLabel ?? label`) and no `target="_blank"`; (2) clean model (`dirty:false`) → click does not call `window.confirm` and does not `preventDefault`; (3) dirty model + `confirm` returning `false` → `preventDefault` called; (4) dirty model + `confirm` returning `true` → `preventDefault` not called; (5) **keyboard activation** — the link is focusable and a keyboard activation (`Enter`) on a dirty map runs the same guard (prompts, blocks on cancel), so keyboard/focus behaviour is proven in jsdom per constitution V. Use an injected `destinations` prop and a stub model; spy on `window.confirm`

### Implementation for User Story 1

- [ ] T005 [US1] Create `src/ui/SiteNav.tsx` implementing the component contract (contracts/site-nav-contract.md §2): props `{ model: CharacterMapModel; destinations?: readonly SiteDestination[] }` defaulting to `SITE_DESTINATIONS`; render one current-tab `<a href>` per destination in order, accessible name `ariaLabel ?? label`, optional `title`; render unconditionally (no `window.location`/origin branching, FR-005); attach no canvas listeners (FR-004) (depends on T002)
- [ ] T006 [US1] In `SiteNav.tsx`, implement the click guard using the shared helper from T003: `onClick={(e) => { if (!confirmDiscard(model)) e.preventDefault(); }}` so a dirty map prompts and cancel suppresses navigation, a clean map navigates with no prompt (FR-006, SC-004) (depends on T003, T005)
- [ ] T007 [US1] In `src/ui/Toolbar.tsx`, render `<SiteNav model={model} />` at the start of `cm-toolbar`, before the `cm-toolbar-title`/file controls, separated by an existing `cm-toolbar-sep` (contract §3) (depends on T005)

**Checkpoint**: Home link is live, accessible, and guarded — US1 is independently functional (MVP).

---

## Phase 4: User Story 2 - Navigation stays available without disrupting the map (Priority: P2)

**Goal**: The nav is reachable at all times and never covers the canvas or intercepts pan/zoom/drag.

**Independent Test**: With the nav visible, pan/zoom/drag/select across the whole canvas, including under the toolbar edge; behaviour is identical to before and no gesture is swallowed. Covered by quickstart walk step 4.

### Implementation for User Story 2

- [ ] T008 [US2] In `src/ui/ui.css`, style the nav link to sit inline in `cm-toolbar` (reuse the existing `cm-btn`/link styling for visual consistency) so it occupies toolbar space only and does not overlay the canvas; verify it does not change toolbar height in a way that shifts the canvas region (FR-004, SC-003) (depends on T007)

**Checkpoint**: US1 and US2 both hold — link present, no canvas regression.

---

## Phase 5: Polish & Cross-Cutting Concerns

**Purpose**: Gate quality and produce the running-app evidence the project requires.

- [ ] T009 Run `npm run typecheck` and `npm test`; both must be green, including the new `SiteNav.test.tsx` (SC-002, SC-004)
- [ ] T010 Run the `verify` skill through quickstart.md §"Running-app walk" steps 1–4 (link present/labelled; single-interaction return by pointer click; unsaved-changes prompt cancel/confirm; no canvas regression across the full canvas) and capture screenshots into `specs/007-site-nav-links/screenshots/` for visual sign-off. Keyboard/focus activation is proven in the T004 jsdom test, not in this headless walk (constitution V); mirrors spec 006's sign-off step
- [ ] T011 Lead review of `feat/site-nav-links`: confirm branch discipline (on `feat/*`, not main), model/scene/`Selection`/host-action/save-schema all untouched (contract §4), then hand to Dawson for the merge gate

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: T001 first (branch), then T002.
- **Foundational (Phase 2)**: T003 after Setup — blocks the US1 guard.
- **User Stories**: US1 (Phase 3) after Foundational; US2 (Phase 4) after US1's Toolbar integration (T007), since it styles what T007 renders.
- **Polish (Phase 5)**: after US1 + US2.

### Within User Story 1

- T004 (test) written first and failing → T005 (component) → T006 (guard, needs T003) → T007 (toolbar integration).

### Parallel Opportunities

- This is a small, single-worker feature with a mostly linear chain; genuine parallelism is limited.
- T004 (the test file) is marked [P] because it can be authored against the contract before/while the component exists (it must fail first).
- T002 (data module) is independent of T003 (Toolbar refactor) and the two could be done in either order by one worker.

---

## Implementation Strategy

### MVP (User Story 1 only)

1. Phase 1 Setup (T001–T002) → 2. Phase 2 Foundational (T003) → 3. Phase 3 US1 (T004–T007) → **STOP & VALIDATE** the Home link in the running app. This alone delivers the requested feature.

### Incremental

- Add US2 (T008) for the no-regression styling check, then Polish (T009–T011). US2 is a thin constraint layer over US1, not a new destination.

### Note on scope

The forthcoming CharacterMap **project-page** link is out of scope here; FR-007 and the `SITE_DESTINATIONS` list mean adding it later is appending one object to `siteDestinations.ts` with no component change.

---

## Notes

- [P] = different files, no dependencies on incomplete tasks.
- Worker: branch FIRST (T001); never commit to main; do not merge your own work (CLAUDE.md).
- Commit after each task or logical group; keep the branch small and reviewable.
- Model layer stays pure and untouched — this is a ui-only feature.
