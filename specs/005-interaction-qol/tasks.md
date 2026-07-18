# Tasks: Interaction QOL — Unified Star Menu, Bigger Link Border, Camera Bindings, Orb Portraits

**Input**: Design documents from `/specs/005-interaction-qol/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/internal-seams.md, quickstart.md

**Tests**: INCLUDED — constitution (V) + quickstart.md gates; test-alongside convention (tests land with the code they cover).

**Organization**: Tasks grouped by user story. **No foundational/contract-freeze phase exists** — research.md R6 confirmed zero cross-layer contract deltas, so stories start immediately after Setup. The invariants in contracts/internal-seams.md are the regression rules every task must respect.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: parallelizable (different files, no dependency on incomplete tasks)
- **[Story]**: US1 (border), US2 (popover), US3 (camera), US4 (orbs)

## Path Conventions

Single-project layout at repo root: `src/scene/`, `src/ui/` (see plan.md Project Structure).

---

## Phase 1: Setup

- [ ] T001 Add `react-colorful` to `dependencies` in package.json (runtime, zero transitive deps — research.md R1); real coverage lands with T006

---

## Phase 2: Foundational

**None.** Zero contract deltas (plan.md Constitution Check IV; research.md R6) — no blocking prerequisites. Stories may proceed in parallel immediately, subject only to the `src/scene/constants.ts` file-ordering note below.

---

## Phase 3: User Story 1 — Linking and moving are unmistakably different gestures (Priority: P1) 🎯 MVP

**Goal**: The border-flare link zone is ≥2× today's and ≥12 px on screen at default distance, with distinct cursors, at every star size — zero cross-triggered gestures.

**Independent Test**: quickstart.md W1 (gesture matrix at star sizes 0.5/1.0/2.5 + screen-space border measurement).

### Implementation for User Story 1

- [x] T002 [US1] Double the border-zone constants in src/scene/constants.ts: `BORDER_ZONE_OUT` 0.14→0.28, `BORDER_ZONE_IN` 0.18→0.36, `BORDER_MIN_WORLD_THICKNESS` 0.32→0.64 (research.md R3); confirm `makeBorderGeometry`/`borderScale` in src/scene/nodes.ts pick the new values up with no further change
- [x] T003 [US1] Render the hover flare on the `borderHit` frame mesh in src/scene/nodes.ts (analyze I1; plan.md US1 design): on hover, swap its invisible material for a glow-colored flare material (bloom + bright-core look, matching the canvas flare style) so the visible flare and the raycast target coincide by construction; keep src/scene/cardTexture.ts's border pass as the flare's inner edge on the card face, and keep drop-target > flare > selected > default priority intact — depends on T002
- [x] T004 [US1] Run quickstart.md W1 via the `verify` skill: projection measurement of the **visible flare** (≥12 px, ≥2× pre-change; identical to the hit target per T003's construction), 20+20 drag matrix at each of star sizes 0.5/1.0/2.5, cursor checks, border-click-selects, overlapping-characters and gizmo-vs-border steps; record measurements in the worker report — depends on T003

**Checkpoint**: US1 verifiable on its own — MVP if we stop here

---

## Phase 4: User Story 2 — One coherent star-controls menu (Priority: P2)

**Goal**: Color picking happens inline inside the popover (custom picker, native input retired); picker, sliders, resets, Default all simultaneously visible with zero overlap.

**Independent Test**: quickstart.md W2 (zero intersecting bounding rects; live updates; Escape/outside-click; viewport-edge placement).

### Implementation for User Story 2

- [ ] T005 [P] [US2] Create src/ui/ColorPicker.tsx: react-colorful `HexColorPicker` + hex text field, props `{ value, onChange }` per contracts/internal-seams.md; renders strictly in-flow (no portal/fixed positioning); not exported from src/ui/index.ts
- [ ] T006 [P] [US2] Create src/ui/ColorPicker.test.tsx (per-file jsdom): hex→picker and picker→field round trip, onChange fires live per input, no absolutely-positioned/portal nodes rendered — depends on T005
- [ ] T007 [US2] Rework src/ui/CharacterEditor.tsx: header swatch becomes a button styled as the color swatch (opens popover only — native `<input type="color">` removed from the header); `StarControlsMenu` embeds `ColorPicker` inline above the sliders, replacing the popover's native color input; Default button, badge, sliders, resets unchanged in behavior — depends on T005
- [ ] T008 [US2] Update src/ui/ui.css: unified popover layout (taller, picker above sliders), swatch-button styling identical to today's swatch look, and keep-on-screen placement so the popover never clips at viewport edges (spec edge case) — depends on T007
- [ ] T009 [US2] Run quickstart.md W2 via the `verify` skill (no native panel, pairwise rect-overlap = zero, live updates, Default semantics, Escape/outside-click close, viewport-edge case); confirm existing popover/Modal Escape jsdom suites still pass — depends on T006, T008

**Checkpoint**: US2 verifiable independently of all other stories

---

## Phase 5: User Story 3 — Pan on left-drag, rotate on right-drag (Priority: P3)

**Goal**: Left-drag pans, right-drag orbits (no context menu), wheel zooms; every node/border/gizmo gesture unchanged.

**Independent Test**: quickstart.md W3 (CDP button-specific camera gestures + spec-003 node walk rerun + camera persistence).

### Implementation for User Story 3

- [x] T010 [P] [US3] Set `controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }` at OrbitControls construction in src/scene/index.ts (research.md R2); verify OrbitControls' built-in contextmenu suppression covers the canvas (add nothing unless missing)
- [ ] T011 [US3] Run quickstart.md W3 via the `verify` skill: left=pan / right=orbit / wheel=zoom assertions on `model.camera`, no contextmenu event, spec-003 node walk unchanged, camera restores via auto-save after reload — depends on T010

**Checkpoint**: US3 verifiable independently

---

## Phase 6: User Story 4 — Imageless characters are glowing orbs (Priority: P4)

**Goal**: Picture-less characters render as a glowing orb + legible name (no blank portrait); circular ring = link, disc = move; footprint ≈ card; instant form switching.

**Independent Test**: quickstart.md W4 (orb rendering/legibility, ring-vs-halo distinctness, gesture parity, picture add/remove round trip, pre-005 save compatibility).

### Implementation for User Story 4

- [x] T012 [US4] Add orb constants to src/scene/constants.ts (`ORB_DISC_RADIUS`, ring inner/outer radii) sized so disc + ring footprint ≈ card footprint at equal star size (clarified rule; contracts/internal-seams.md) — after T002 lands (same file; coordinate if parallel)
- [x] T013 [P] [US4] Create src/scene/orbTexture.ts mirroring cardTexture.ts's state-in/canvas-out shape: soft radial glow disc in effective glow color, name label beneath the disc inside the footprint (same truncation as cards), hovered → crisp 2-pass stroked ring at the silhouette, visually distinct from the soft halo at all glow/star sizes (spec edge case); selected/drop-target variants match card behavior — depends on T012
- [x] T014 [US4] Rework src/scene/nodes.ts for per-form builds: orb form (picture === undefined) uses CircleGeometry interior pick target ('card' kind) + circle-with-hole ShapeGeometry ring target ('border' kind, honoring the doubled BORDER floors); card form unchanged; rebuild meshes in place on `character-updated` when picture-presence flips, preserving node-group identity (contracts invariant 5); `NodePickKind` semantics untouched so src/scene/interactions.ts needs no changes — depends on T013
- [ ] T015 [US4] Run quickstart.md W4 via the `verify` skill: orb rendering + name legibility screenshots (min/max glow/star), ring-vs-halo distinctness, 20+20 gesture matrix on orbs, footprint measurement vs card, picture add/remove round trip, pre-005 save renders orbs and round-trips byte-identically — depends on T014

**Checkpoint**: All four stories independently verified

---

## Phase 7: Polish & Cross-Cutting

- [ ] T016 [P] Full regression gates: `npm test` (existing 164 + new suites), `npm run build`, `npx tsc --noEmit` — all clean (SC-006)
- [ ] T017 Run quickstart.md W5 regression sweep (spec-001 core walk, spec-004 auto-save round trip) via the `verify` skill and assemble the worker report(s) for lead review; border sizing gets Dawson's eyeball sign-off per spec Assumption

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: T001 blocks only US2 (react-colorful); scene stories don't need it
- **Phase 2**: empty — no blockers
- **US1 (P3)**: T002 → T003 → T004
- **US2 (P4)**: T001 → T005 → {T006, T007} → T008 → T009
- **US3 (P5)**: T010 → T011 (fully independent files)
- **US4 (P6)**: T002 → T012 → T013 → T014 → T015 (constants.ts ordering)
- **Polish (P7)**: after all stories

### File-conflict notes

- `src/scene/constants.ts`: touched by T002 (US1) then T012 (US4) — sequential, US1 first.
- Everything else is disjoint: US2 owns `src/ui/*`, US3 owns `src/scene/index.ts`, US1 owns `cardTexture.ts`, US4 owns `orbTexture.ts`/`nodes.ts`.

### Parallel Opportunities

- **US2 (UI) is fully parallel to all scene stories** — zero shared files.
- US3 is parallel to US1/US4 (different scene files).
- Within US2: T005 ∥ nothing initially, then T006 ∥ T007.
- T016 ∥ T017 at the end.

## Parallel Example: two workers

```text
Worker A (scene), branch feat/qol-scene: T002 → T003 → T004 → T010 → T011 → T012 → T013 → T014 → T015
Worker B (ui),    branch feat/qol-ui:    T001 → T005 → T006 → T007 → T008 → T009
Lead: reviews each branch; merges (Dawson-gated) in either order — no shared files, no rebase risk.
Then either worker (or lead) runs T016–T017 on the merged result.
```

---

## Implementation Strategy

**Recommended: two workers in parallel** (scene + UI split above). Unlike 004 there are no shared contracts or files between the two lanes, so parallel work carries no rebase risk and halves wall-clock time; each branch is independently reviewable and mergeable. Single-worker fallback: T001–T017 in ID order.

**MVP cut**: Phases 1+3 (T002–T004) deliver US1 alone — the highest-value fix (gesture disambiguation) — if an early review checkpoint is wanted.

**Workflow guardrails (constitution)**: each worker's first action is `git checkout -b feat/<lane>` (lead verifies with git); workers never merge; per-task-group commits (sessions get cut — proven on 004); honest reporting of failures; lead review precedes Dawson-gated merges.
