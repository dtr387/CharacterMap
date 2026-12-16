# Implementation Plan: Site Navigation Links

**Branch**: `007-site-nav-links` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/007-site-nav-links/spec.md`

## Summary

Add one always-visible "home" link to the existing toolbar so a visitor at
`map.dskrybe.com` can return to the dskrybe.com homepage in a single click or
keyboard activation. The link is a real anchor (`<a href>`) — keyboard- and
screen-reader-accessible by construction — whose click handler reuses the app's
existing unsaved-changes guard (`model.dirty` + `window.confirm`, already in
`Toolbar.tsx`) so leaving with unsaved edits asks for confirmation and a clean
map navigates straight through. Destinations live in a single small list so the
forthcoming project-page link is a one-line append (FR-007). This is an entirely
**ui-layer** change: the model, scene, save schema, auto-save (004), and all
cross-layer contracts are untouched.

## Technical Context

**Language/Version**: TypeScript (strict), ES2022 via Vite 8

**Primary Dependencies**: React 19 (unchanged). No new dependencies.

**Storage**: None touched. The unsaved-changes guard reads the existing
`model.dirty` flag (model/history); it writes nothing. No `MapFile` or auto-save
change.

**Testing**: Vitest — jsdom component test for the nav (renders the homepage link
with the right href + accessible name; a dirty model prompts and blocks on
cancel, a clean model navigates with no prompt). `verify` walk for the
running-app acceptance and the no-canvas-regression check.

**Target Platform**: Current desktop Chrome, Firefox, Safari.

**Project Type**: Single-page web app; three layers (model / scene / ui) + app
integration. This feature lives wholly in the ui layer.

**Performance Goals**: No regression. The link is static markup in the already-
mounted toolbar; it adds no canvas work and no new render path.

**Constraints**: Model and scene layers untouched (constitution IV). No shared
contract (`Selection`, host actions, `MapFile`) changes — nothing to freeze. The
link must not cover the canvas or intercept pan/zoom/drag (FR-004/SC-003); the
toolbar is already a non-canvas surface, so this is satisfied by placement.

**Scale/Scope**: 1 new tiny module (destinations list), 1 new small component +
its jsdom test, 1 edit to `Toolbar.tsx` to render it, a few lines of CSS. One
destination now (homepage); list designed to grow.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|---|---|---|
| I. Spec-first | PASS | spec.md `Status: Approved (Dawson, 2026-12-15)` after a 3-question clarify (project page deferred, always-show, confirm-on-unsaved) |
| II. Human approval gates | PASS | Plan artifacts only; the merge into main stays Dawson-gated |
| III. Lead/worker + review | PASS | One small, self-contained ui task for a single worker on a `feat/` branch; lead reviews before the Dawson-gated merge |
| IV. Contract-first architecture | PASS — **no contract changes** | Entirely ui-layer. Model is pure and untouched; scene untouched; `Selection`, host actions, and `MapFile` unchanged. The only new type is `SiteDestination`, an internal ui data shape (not a cross-layer contract). The unsaved guard *reads* the existing `model.dirty` contract, consistent with `Toolbar.tsx` today |
| V. Verify in running app | PASS | quickstart.md walks the home link and the no-regression canvas check in the running app; the confirm/keyboard behaviour is proven with a deterministic jsdom test, not headless keypresses (per project verification rule) |

**Post-design re-check (after Phase 1)**: PASS — design confines the change to a
new ui component, a ui constants module, and a `Toolbar.tsx` edit. No model,
scene, save-schema, or shared-contract files are touched, so 004 auto-save and
file load/save are unaffected. Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/007-site-nav-links/
├── spec.md              # Approved feature spec
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/
│   └── site-nav-contract.md   # Phase 1 — SiteDestination shape + SiteNav component obligations
├── checklists/
│   └── requirements.md  # Spec quality checklist (passing)
└── tasks.md             # Phase 2 output (/speckit-tasks)
```

### Source Code (repository root)

```text
src/
├── ui/
│   ├── siteDestinations.ts   # NEW: SiteDestination type + SITE_DESTINATIONS list (homepage now; project page appended later). NB: named distinctly from the SiteNav.tsx component so the two do not collide on case-insensitive (macOS) filesystems
│   ├── SiteNav.tsx           # NEW: renders the destination(s) as accessible anchor links; onClick runs the unsaved-changes guard
│   ├── SiteNav.test.tsx      # NEW: jsdom — link href + accessible name; dirty→confirm blocks on cancel, navigates on OK; clean→no prompt
│   ├── Toolbar.tsx           # EDIT: render <SiteNav> in the toolbar; share the existing dirty-confirm helper rather than duplicate window.confirm
│   └── ui.css                # EDIT: style the nav link to sit in the toolbar without covering the canvas
```

**Structure Decision**: Keep the existing three-layer layout. The feature is a
self-contained ui addition anchored in the already-present `cm-toolbar`. No new
directories, no shared-contract edits — so there is no foundational freeze step;
it is a single worker task with lead review.

## Design Overview

### Where the link lives

`Toolbar.tsx` already renders `cm-toolbar` with a `cm-toolbar-title`
("CharacterMap"). `<SiteNav>` renders at the start of that bar (a natural "back
to site" position), reusing `cm-toolbar-sep` to separate it from the existing
New/Open/Save controls. The toolbar is a fixed, non-canvas surface, so FR-004 /
SC-003 (no canvas obstruction or gesture interception) hold by placement — no new
event handling on the canvas.

### Real anchors, guarded on click

Each destination renders as a real `<a href={destination.href}>`:
- Keyboard-operable, focusable, and screen-reader-named for free (FR-003/SC-002);
  open-in-new-tab and middle-click still work.
- `onClick` applies the unsaved guard: if `model.dirty`, call
  `window.confirm(UNSAVED_WARNING)`; on cancel, `event.preventDefault()` so the
  navigation does not happen; otherwise let the anchor navigate the current tab.
  When `!model.dirty`, no prompt (FR-006/SC-004).
- This mirrors `Toolbar.handleNew`/`handleOpenClick`'s existing `confirmDiscard`.
  To avoid two copies of the rule, lift a shared `confirmDiscard(model)` helper
  (or pass the existing one down) — a small refactor kept inside `Toolbar.tsx`.

### Always shown (FR-005)

No origin sniffing. The nav renders on every host, including local/standalone
use; `href` points at the absolute public homepage URL so a local user who clicks
it reaches the real site. No conditional rendering tied to `window.location`.

### Destinations as data (FR-007)

`siteDestinations.ts` exports `SITE_DESTINATIONS: readonly SiteDestination[]` — one entry
(homepage) now. Adding the project page later is appending one object; `SiteNav`
maps over the list, so no component change is needed when the second destination
arrives.

### Explicitly out of scope (per spec)

The CharacterMap project-page link (deferred — built elsewhere), any site menu /
breadcrumb / search, any dskrybe.com-side change, iframe/frame-busting, and any
browser-level `beforeunload` guard (the guard is on the in-app link click only).

## Complexity Tracking

No constitution violations — table intentionally empty.
