# Research: Add Relations & Side-by-Side Relation Editing

**Feature**: 006-relation-side-panel | **Date**: 2026-07-18

## R1 — How to represent a paired character+relation selection

**Decision**: Extend the existing `Selection` discriminated union (`src/app/types.ts`) with one optional companion field per branch: `{ kind:'character'; id; relationId? }` and `{ kind:'link'; id; characterId? }`. Keep `kind` as the discriminant.

**Rationale**: `Selection` is the single cross-layer view-state contract both the scene (highlight) and UI (panel) already consume; making it carry the pair keeps one source of truth, so the two windows and the scene highlight cannot desync. Adding optional fields is fully backward compatible — every existing `sel.kind === 'character'` / `'link'` check keeps working, and absent companion = today's behavior — which minimizes the blast radius of a constitution-IV contract change. The discriminant also encodes which item is "primary" (drives scene focus/gizmo), which the two inverse entry points (from-character vs from-scene-link) need.

**Alternatives considered**:
- **Separate UI-only "open relation" store**, leaving `Selection` unchanged — rejected: it can't represent the scene-click case (where the companion is a *character*, not a relation) without a second parallel store, and two stores invite desync between the panel and the scene highlight. It also hides a real behavioral change (the panel now shows two things) from the contract that exists precisely to describe selection.
- **A fully symmetric `{ character?, link?, primary }` shape** — rejected: a bigger rewrite of the scene's `kind` switch and every consumer, for no added capability over the optional-companion form.

## R2 — "Add relation" character chooser

**Decision**: New `RelationChooser` component: a searchable/filterable list of characters (reusing the name-search approach already in `SearchBar`, spec 003), excluding the selected character and any candidate with which every relation type is already used. On pick, create the link via the existing defaults helper and open it as the companion.

**Rationale**: The spec (FR-002) wants find-by-name over a possibly large cast; the project already has a search-by-name UI to mirror for consistency. Excluding invalid targets up front (self, exhausted pairs) prevents dead-end picks; the duplicate-constraint check (`model.checkLink`) is the same one the drag flow uses, so behavior is consistent. Reusing the drag-defaults helper (two-way, `DEFAULT_LINK_TYPE_ID`, empty summaries) satisfies the clarified "create-with-defaults-then-edit" flow without duplicating link-creation logic.

**Alternatives considered**:
- A plain `<select>` dropdown — rejected: doesn't scale to many characters and lacks search (FR-002).
- Pre-selecting relation type in the chooser — rejected in clarification (create-with-defaults-then-edit).

## R3 — Two-window layout and narrow-screen behavior

**Decision**: The character window keeps its current right-edge position; the relation window renders in a slot immediately beside it (toward the scene). When the viewport can't fit both windows plus a usable scene, the windows keep their size and **overlay** the scene (which stays full-width behind them), per the clarified FR-010. Implemented with the existing panel styling extended to a two-column arrangement that switches to overlay via CSS at a width threshold.

**Rationale**: Clarified decision — editing is never cramped; the scene is temporarily covered rather than squeezed. Keeping the character window in place preserves muscle memory; opening the relation window toward the scene keeps both under the eye. CSS-driven overlay avoids JS layout math and works across the target browsers.

**Alternatives considered**: Shrinking the scene (rejected in clarification); a modal relation editor (rejected — defeats the "see both at once" goal).

## R4 — Scene highlight for the pair

**Decision**: Generalize `applySelection` in `src/scene/index.ts` to highlight both members of the pair: the character node (from a `character` primary or a link's `characterId`) and the relation line (from a `link` primary or a character's `relationId`); the movement gizmo still targets only the primary character.

**Rationale**: `applySelection` is already a 3-line mapping from `Selection` to `nodes.setSelected` / `links.setSelected` / `gizmo.setTarget`; extending it to read the companion fields is minimal and keeps the scene reflecting exactly what the panel shows (US2 scenario 2 — "the 3D scene reflects the changes"). Gizmo-on-primary-only avoids ambiguous transform handles on two objects.

**Alternatives considered**: Leaving the scene single-highlight (companion not highlighted) — rejected: the open relation's line should be visibly identified while its editor is open, and the contract already carries the info.

## R5 — Verification strategy

**Decision**: jsdom component tests for the pure logic (RelationChooser filtering/exclusion, SidePanel paired render + swap/close transitions, LinkEditor endpoint-picker and delete-returns-to-character); `verify` walks for the end-to-end flows (add-relation with zero canvas interaction, both windows visible, swap-on-select, scene-click endpoint pick, paired scene highlight, overlay on a narrow window). Regression walk re-runs spec-001/003 relation flows (drag-to-link, scene link select, edit/delete) to prove FR-009/SC-005.

**Rationale**: Selection transitions and chooser filtering are deterministic and belong in fast jsdom tests (house convention); "both windows visible", the overlay, and the paired 3D highlight are visual/layout facts that must be shown in the running app (constitution V). Keyboard/focus (e.g. Escape closing the relation window) uses jsdom per the standing rule, not headless keypresses.
