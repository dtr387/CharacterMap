# Phase 0 Research: Site Navigation Links

All spec clarifications were resolved during authoring (Dawson, 2026-12-15), so
there are no open `NEEDS CLARIFICATION` items. This file records the small set of
design decisions that shape the plan.

## Decision 1 — Link element: real anchor, not a button+handler

- **Decision**: Render each destination as a real `<a href="…">`.
- **Rationale**: An anchor is keyboard-focusable and operable, exposes an
  accessible name, and supports middle-click / "open in new tab" with zero extra
  code — directly satisfying FR-003/SC-002. A `<button>` that calls
  `window.location` would have to re-implement all of that.
- **Alternatives considered**: `<button onClick={() => location.href=…}>`
  (rejected — loses native link affordances and accessibility for no gain);
  React-router-style client nav (rejected — the destinations are *external* to
  this SPA; it is a full document navigation to another site).

## Decision 2 — Unsaved-changes guard reuses the existing pattern

- **Decision**: In the anchor's `onClick`, if `model.dirty` show
  `window.confirm(UNSAVED_WARNING)` and `preventDefault()` on cancel; otherwise
  allow navigation. No prompt when the map is clean.
- **Rationale**: `Toolbar.tsx` already guards New/Open with exactly this
  `confirmDiscard` pattern against `model.dirty`. Reusing it keeps one definition
  of "there are unsaved changes" and makes the behaviour deterministically
  testable in jsdom (per the project rule that keyboard/focus/dialog behaviour is
  proven with jsdom, not flaky headless keypresses).
- **Alternatives considered**: A global `beforeunload` handler (rejected —
  broader than the spec, which scopes the guard to the in-app link; `beforeunload`
  also can't show custom text and fires on every unload); relying solely on 004
  auto-save with no prompt (rejected — Dawson chose the explicit confirm, Q3).

## Decision 3 — Destinations held as a data list

- **Decision**: A `siteDestinations.ts` module exports a `SiteDestination` type and a
  `SITE_DESTINATIONS` array; `SiteNav` maps over it.
- **Rationale**: FR-007 requires adding the future project page without reworking
  the nav. A list makes that a one-object append and keeps all URLs in one place
  (FR-007).
- **Alternatives considered**: Hardcoding the single link inline in `Toolbar.tsx`
  (rejected — the project page is explicitly coming, so design for the append
  now); build-time env vars via `import.meta.env` (rejected — no deployment-config
  need yet; a typed constant is simpler and reviewable, and can be swapped for env
  later without touching `SiteNav`).

## Decision 4 — Always shown, no origin detection

- **Decision**: Render the nav unconditionally on every host; `href` is the
  absolute public homepage URL.
- **Rationale**: Dawson chose "always show" (Q2). Absolute URLs mean a
  local/standalone user who clicks still reaches the real site, and there is no
  `window.location` branching to test or get wrong.
- **Alternatives considered**: Show only when served from `*.dskrybe.com`
  (rejected per Q2 — adds origin-sniffing complexity for no requested benefit).

## Decision 5 — Placement in the existing toolbar

- **Decision**: Render `<SiteNav>` inside the existing `cm-toolbar`, before the
  file controls, separated by the existing `cm-toolbar-sep`.
- **Rationale**: The toolbar is already a fixed, non-canvas surface, so FR-004 /
  SC-003 (no canvas obstruction, no gesture interception) are satisfied by
  placement with no new canvas event handling. It also matches where users
  already look for top-level actions.
- **Alternatives considered**: A floating corner control over the canvas
  (rejected — introduces overlap/gesture-interception risk the toolbar avoids).
