---
name: verify
description: Build, launch, and drive CharacterMap end-to-end in headless Chrome to verify changes against spec acceptance criteria.
---

# Verifying CharacterMap

Surface: browser GUI (Vite + React + Three.js). Verify by driving the real
app, not tests.

## Launch

```bash
npm run dev -- --port 5401 --strictPort   # real app at http://localhost:5401/
# dev-only harnesses (isolate one layer against an in-memory fake model):
#   http://localhost:5401/ui-dev.html      — UI layer only
#   http://localhost:5401/scene-dev.html   — scene layer only
```

## Drive

Proven recipe: puppeteer-core + system Chrome
(`/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`,
`headless: 'new'`). A complete acceptance walkthrough for spec 001 exists —
copy and adapt `drive-app.mjs` from a previous session's scratchpad if
available, or rebuild from these gotchas:

- **Handles:** in dev mode the app exposes `window.cm = { model, selection,
  controller }` (see `src/main.tsx`, DEV-only). Assert against model state,
  drive with real CDP mouse events.
- **World→screen:** project node positions with a `THREE.PerspectiveCamera`
  (fov 60) built from `model.camera` — import three from the repo's
  node_modules. Node link-handle sits at billboard-plane offset `dx=0.96`.
- **Double-click** is manual in-app (two sub-4px clicks < 350ms): send two
  `mouse.click`s ~80ms apart; native dblclick timing also works but don't
  drag between.
- **Click-select waits:** empty-space clear and some selection paths are
  deferred ~350ms — sleep ≥500ms after clicks before asserting selection.
- **Dialogs:** deletes and unsaved-changes use native `confirm` →
  `page.on('dialog')`. The name prompt and type manager are React modals:
  `input[placeholder="Character name"]`, create button text `Add`, close via
  `button[aria-label=Close]` (Escape does NOT close modals).
- **Save:** CDP `Page.setDownloadBehavior` to a temp dir; file lands as
  `map.charactermap.json`. Open: `page.waitForFileChooser` + `accept([path])`.
- **Both summary textareas match `:last-of-type`** (each is alone in its
  label) — index `page.$$('.cm-editor textarea')` instead.
- Known benign console error: `/favicon.ico` 404.

## Flows worth driving (spec 001 acceptance criteria)

double-click create + name prompt · orbit persists camera · card-body drag
moves node · handle drag creates link + opens editor · one-way/two-way with
per-direction summaries (reverse preserved while one-way) · asymmetric pair
renders two clickable arcs · custom relation type restyles links · picture
upload downscales to ≤512 (JPEG opaque / PNG alpha) · save → fresh session →
open round-trips exactly · corrupt file → banner, map untouched · deletes
confirm and cascade.
