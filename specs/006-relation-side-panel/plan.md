# Implementation Plan: Add Relations & Side-by-Side Relation Editing

**Branch**: `006-relation-side-panel` | **Date**: 2026-07-18 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/006-relation-side-panel/spec.md`

## Summary

Two UI/interaction changes over the existing model, no saved-data changes: (1) an "Add relation" control in the selected character's Relations section opens a searchable character chooser that creates a link with drag-defaults and opens its editor; (2) the side panel becomes a **paired view** — a character window and one relation window shown together. The single change that makes this possible is extending the cross-layer `Selection` contract (`src/app/types.ts`) from "character or link, never both" to carry an optional companion, so both the panel and the scene highlight can show the pair. Everything else (model, save schema, auto-save, drag-to-link) is untouched.

## Technical Context

**Language/Version**: TypeScript (strict), ES2022 via Vite

**Primary Dependencies**: React, Three.js (unchanged). No new dependencies.

**Storage**: None touched — `Selection` is view-state, never persisted (`src/app/types.ts` comment); `MapFile`, model APIs, and auto-save (004) are unchanged.

**Testing**: Vitest — jsdom component tests for the paired SidePanel, the Add-relation chooser, and the LinkEditor endpoint-picker; `verify` walks for the end-to-end flows and scene-highlight pairing.

**Target Platform**: Current desktop Chrome, Firefox, Safari.

**Project Type**: Single-page web app, three layers (model / scene / ui) + app integration.

**Performance Goals**: No regression; panel is React re-render on selection change, same as today.

**Constraints**: Model layer untouched (constitution IV); the `Selection` contract change is the one deliberate cross-layer edit and must be frozen once workers start; existing relation workflows must keep passing (FR-009, SC-005).

**Scale/Scope**: 1 contract change (`Selection`), ~5 UI files + 1 new chooser component, ~1 small scene change (highlight pairing), CSS for the two-window/overlay layout. No model or data changes.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|---|---|---|
| I. Spec-first | PASS | spec.md `Status: Approved (Dawson, 2026-07-18)` after a 3-question clarify (scene-click endpoint, add-flow defaults, small-screen overlay) |
| II. Human approval gates | PASS | Plan artifacts only; merge remains Dawson-gated |
| III. Lead/worker + review | PASS | The `Selection` contract change is a **foundational task** completed and frozen before the UI stories; stories then largely parallelizable (see tasks phase) |
| IV. Contract-first architecture | PASS — **one deliberate contract change** | `Selection` in `src/app/types.ts` gains optional companion fields (paired character+relation). Scene and UI both adapt to it; the model is untouched. This overturns the spec-001 "never both" rule **on purpose** (spec Key Entities) and is the one frozen edit. No model API, MountScene/MountUI signature, or host-action changes |
| V. Verify in running app | PASS | quickstart.md walks each story in the running app, incl. paired scene highlight and the overlay layout; jsdom covers the panel/chooser/endpoint-picker component logic |

**Post-design re-check (after Phase 1)**: PASS — design keeps the change confined to the `Selection` view-state contract and the UI; the model and saved data are untouched, so 004 auto-save and file load/save are unaffected. No Complexity Tracking entries.

## Project Structure

### Documentation (this feature)

```text
specs/006-relation-side-panel/
├── spec.md              # Approved feature spec
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/
│   └── selection-contract.md  # Phase 1 — the Selection extension + scene/UI obligations
├── checklists/
│   └── requirements.md  # Spec quality checklist (passing)
└── tasks.md             # Phase 2 output (/speckit-tasks)
```

### Source Code (repository root)

```text
src/
├── app/
│   └── types.ts             # EDIT (contract change): extend Selection with optional companion (paired character+relation)
├── scene/
│   └── index.ts             # EDIT (small): applySelection highlights the pair — node + link when both present; gizmo targets the primary character
├── ui/
│   ├── SidePanel.tsx        # EDIT: render the paired view — character window + relation window in fixed slots per the extended Selection
│   ├── CharacterEditor.tsx  # EDIT: "Add relation" control + character chooser; relation entries open the relation as a companion (relationId) instead of replacing the selection
│   ├── LinkEditor.tsx       # EDIT: endpoint-picker for scene-selected links (choose paired character or none); dismiss control; delete returns to the paired character (not 'none') when there is one
│   ├── RelationChooser.tsx  # NEW: searchable character picker for "Add relation" (excludes self + fully-linked candidates)
│   ├── RelationChooser.test.tsx # NEW: jsdom — filtering, exclusion, selection callback
│   ├── SidePanel.test.tsx   # NEW/EXTEND: jsdom — paired render, swap-on-select, close transitions
│   └── ui.css               # EDIT: two-window layout; overlay-the-scene on narrow viewports (FR-010)
└── main.tsx                 # EDIT (maybe): reuse the link-with-defaults helper for the panel add-relation path; surface duplicate errors in the UI, not window.alert
```

**Structure Decision**: Existing three-layer layout kept. The feature is UI-centric with exactly one shared-contract edit (`Selection`), so the plan front-loads that edit as a frozen foundational task, after which the UI stories are largely independent.

## Design Overview

### The `Selection` contract change (foundational — frozen after this task)

Today (`src/app/types.ts`): `{ kind:'none' } | { kind:'character'; id } | { kind:'link'; id }`.

Extended to carry an optional companion so both entry points produce a character+relation pair on screen:

```ts
type Selection =
  | { kind: 'none' }
  | { kind: 'character'; id: CharacterId; relationId?: LinkId }   // relationId = relation open beside this character
  | { kind: 'link'; id: LinkId };                                 // link shown alone
```

Absent `relationId` = today's exact behavior (fully backward compatible). `relationId` is validated on read (a stale id renders as no companion, like the existing `getCharacter`/`getLink` guards in SidePanel). A link is only ever shown alone: the relation window's always-present "Show beside" picker opens an endpoint by making that character the primary (`character` + `relationId`) — spec 006 clarification 2026-07-19 / FR-009a.

### Panel rendering (US2/US3)

`SidePanel` renders two fixed slots: a **relation window** and a **character window**. From the extended Selection it resolves which of each is present:
- `kind:'character'` → character window = `id`; relation window = `relationId` if set.
- `kind:'link'` → relation window = `id`; character window = `characterId` if set.
Character window keeps its current right-side position; the relation window sits beside it. Swap/close is pure Selection transitions (below), so there is a single source of truth and nothing to desync.

### Selection transitions (US3 — the swap/close rules)

- Character selected, click a relation entry → `{ kind:'character', id, relationId }`.
- Click a different relation → replace `relationId`. Only one relation window ever (FR-005).
- Select a different character → `{ kind:'character', newId }` (companion dropped).
- Dismiss the relation window → `{ kind:'character', id }`.
- Clear selection → `{ kind:'none' }` (both close).
- Scene-click a link → `{ kind:'link', id }` (relation alone); the LinkEditor's always-present "Show beside" picker opens the source or target beside it → `{ kind:'character', id: endpoint, relationId: id }`, or "None" → `{ kind:'link', id }` (FR-009a).
- Delete the open relation → back to `{ kind:'character', id }` when a paired character exists, else `{ kind:'none' }`.

### Add relation (US1)

A control under Relations opens `RelationChooser` (searchable list; excludes the selected character and any candidate with which every relation type is already used). On pick, create the link with the existing drag-defaults helper (two-way, `DEFAULT_LINK_TYPE_ID`, empty summaries) and set selection to `{ kind:'character', id, relationId: newLink.id }` so it opens beside the character. Duplicate/exhausted-pair conditions surface as an inline panel message (replacing the current `window.alert` path noted in the polish backlog).

### Scene highlight (small change)

`applySelection` (scene/index.ts) currently highlights one item. It becomes: highlight the character node (primary `character` id) **and** the link line (primary `link` id, or a character's `relationId`); gizmo targets the primary character. Absent `relationId` = today's single highlight.

**No companion-without-gizmo state (updated 2026-07-19)**: earlier the plan kept a scene-clicked link's paired character as a gizmo-less companion. Per the 2026-07-19 clarification (FR-009a), choosing "Show beside" always makes the endpoint the *primary* character, so a shown character always carries the gizmo and a link is only ever shown alone. The former asymmetry is intentionally gone.

### Explicitly out of scope (per spec)

Multiple simultaneous relation windows; any model/schema change; redesign of the relation editor's controls (only its placement and the added endpoint-picker/dismiss change).

## Complexity Tracking

No constitution violations — table intentionally empty.
