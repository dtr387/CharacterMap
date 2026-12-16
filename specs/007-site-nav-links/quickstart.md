# Quickstart / Validation Guide: Site Navigation Links

Proves the feature against the spec's acceptance scenarios and success criteria.
Component logic (the unsaved-changes guard) is proven with a deterministic jsdom
test; the user-facing behaviour and the no-regression check are walked in the
running app with the `verify` skill.

## Prerequisites

```bash
npm install        # if not already
npm run typecheck  # strict TS passes
npm test           # Vitest green, incl. the new SiteNav jsdom test
```

## Automated check (jsdom — the guard logic)

`src/ui/SiteNav.test.tsx` covers, without a real browser:

1. **Link renders correctly** — for the homepage destination, an `<a>` is present
   with the configured `href` and an accessible name (`ariaLabel ?? label`), and
   it does **not** set `target="_blank"`. *(FR-001, FR-002, FR-003, SC-002)*
2. **Clean map navigates with no prompt** — with a model where `dirty === false`,
   clicking the link does not call `window.confirm` and does not
   `preventDefault`. *(FR-006 negative case, SC-004 "0% when clean")*
3. **Dirty map prompts; cancel blocks** — with `dirty === true`, clicking calls
   `window.confirm`; when it returns `false`, `preventDefault` is called (no
   navigation). *(FR-006, SC-004 "100% when dirty")*
4. **Dirty map prompts; confirm proceeds** — with `dirty === true` and
   `window.confirm` returning `true`, `preventDefault` is **not** called (the
   anchor is allowed to navigate). *(FR-006)*
5. **Keyboard activation** — the link is reachable by keyboard (focusable) and
   activating it from the keyboard runs the same guard as a pointer click (a
   `keydown`/`Enter` activation on a dirty map prompts and blocks on cancel).
   Keyboard/focus behaviour is proven here in jsdom, not in the headless walk
   below (constitution V). *(FR-003, SC-002)*

See [contracts/site-nav-contract.md](./contracts/site-nav-contract.md) for the
exact component contract these assert against.

## Running-app walk (`verify` skill)

Launch the app and drive it end-to-end:

1. **Home link present & labelled** — the toolbar shows a clearly labelled "Home"
   link; its purpose is obvious at a glance. *(US1 scenario 2, SC-005)*
2. **Single-interaction return** — with no unsaved changes, clicking the Home link
   navigates the tab to the dskrybe.com homepage in one interaction. (Keyboard
   activation is proven in the jsdom check above, not here — constitution V.)
   *(US1 scenario 1, SC-001)*
3. **Unsaved-changes guard** — make an edit so the map is dirty (the Save button
   shows its unsaved marker), activate Home, confirm the "unsaved changes" dialog
   appears; cancelling keeps you in the map, confirming leaves. *(FR-006, SC-004)*
4. **No canvas regression** — with the nav visible, pan, zoom, drag a node, and
   select across the whole canvas, including the region beneath the toolbar edge;
   confirm behaviour is identical to before and the link never swallows a canvas
   gesture or covers edited content. *(US2, FR-004, SC-003)*

## Expected outcome

All jsdom assertions pass and every walk step behaves as described, demonstrating
a single-interaction, accessible, non-disruptive route back to the homepage with a
safe unsaved-changes guard — and a destinations list ready for the project-page
link to be appended later.
