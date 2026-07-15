# Spec 002 — Universe Style: Starfield, Star-Glow Characters

Status: Approved (Dawson, 2026-07-15)
Author: Dawson + lead agent
Created: 2026-07-14
Depends on: spec 001 (shipped)

## Goal

Make the map feel like a universe: no grid, deep-space starfield backdrop, and
every character rendered as a star — the existing picture+name card wrapped in
a soft glowing halo whose color the user can customize per character.

## Decisions already made (Dawson, 2026-07-14)

- **Node look:** keep the billboard card, wrap it in a star-glow halo (no
  pure-orb mode, no distance-based morphing).
- **Background:** remove the grid entirely; deep-space background plus a
  static field of faint non-interactive background stars. No nebula.
- **Default glow:** stable per-character auto hue derived from the character
  id (same idea as the current avatar tint); the color picker overrides it.

## Scope — In

### Data model
- `Character` gains three optional fields:
  - `glowColor?: string` — CSS hex (e.g. `#66ccff`). Absent = automatic hue.
  - `glowSize?: number` — glow-halo scale multiplier, range **0.25–3**,
    absent = 1.
  - `starSize?: number` — whole-star scale multiplier (card, glow, handle,
    label all scale together), range **0.5–2.5**, absent = 1.
- Save-file schema bumps to **version 2** (characters may carry the three
  fields). `loadMap` migrates version 1 files transparently: they load with
  automatic colors and size 1. Saves always write version 2. Version-2
  validation accepts missing fields; rejects malformed colors and
  out-of-range or non-finite sizes.
- The **effective glow color** rule lives in one shared place (model layer or
  a shared util): explicit `glowColor` if set, else a deterministic hue from
  the character id. Scene and UI both consume it — no duplicated derivation.

### Scene
- **Grid removed** (delete the GridHelper).
- **Background:** near-black deep-space color plus ~2,000–3,000 background
  star points with subtle size/brightness variation. Static positions, far
  behind the working volume, **excluded from raycasting** — clicking a
  background star is clicking empty space (selection-clear and double-click
  create behave exactly as before).
- **Star glow:** an additive-blended radial-gradient sprite behind each
  character card, billboarded with it, tinted by the effective glow color and
  scaled by `glowSize` (relative to the star's own size). Glow sprites must
  not intercept raycasts (picking targets only the card, handle, and link
  tubes, as today). Glow updates live when color or size changes and is
  removed with the character.
- **Star size:** `starSize` scales the whole star — card, glow, link handle,
  and their raycast hit targets — proportionally. Link endpoints attach at
  the scaled card edge; moving/linking gestures work identically at any size.
- The default avatar (no-picture) tint uses the same effective glow color, so
  a character's star and avatar read as one identity.
- Hover / selection / drop-target borders and the link-handle ring are
  unchanged and must stay legible on the new background.

### UI
- Character editor gains a **"Star"** section:
  - A small colored **swatch square** showing the effective glow color
    (native `input[type=color]` — clicking it opens the system color picker).
  - A **glow size slider** (0.25–3, default 1) shown alongside the color
    swatch.
  - An **Auto** button that clears the color override (visually distinguish
    custom vs. auto).
  - A **star size slider** (0.5–2.5, default 1) so any character can be made
    larger or smaller than the others.
- All controls apply live via `model.updateCharacter` (slider drags update
  the scene in real time).

## Scope — Out (this spec)

- Nebula clouds, bloom/postprocessing, scene lighting.
- Glow pulsing/animation, star twinkling, parallax beyond normal orbiting.
- Distance-based card/star LOD.
- Glow color for links or relation types (type colors already exist).

## Approach

Single worker, single branch (`feat/universe`): the diff touches all three
layers but each piece is small (model: field + v2 migration + tests; scene:
grid/starfield/glow; UI: picker field). The layer boundaries and contracts
from spec 001 are unchanged apart from the optional `Character` field.

## Acceptance criteria

1. No grid is visible; the scene shows a deep-space background with faint
   stars from any camera angle.
2. Clicking or double-clicking on background stars behaves exactly like empty
   space (clear selection / create character); background stars are never
   hoverable or selectable.
3. Every character has a colored glow halo by default; two characters get
   different (stable) default hues, and reloading the app doesn't change them.
4. Clicking the swatch square opens a color picker; picking a color recolors
   that star's glow live; Auto reverts to the derived hue; the editor shows
   which mode is active.
5. The glow size slider resizes the halo live; the star size slider resizes
   the whole star live; both clamp to their documented ranges.
6. A character's default avatar tint matches its glow color.
7. Glow color and both sizes survive save → fresh session → open (version-2
   file).
8. A spec-001 (version-1) save file still loads, with automatic glow colors
   and size 1.
9. All spec-001 acceptance flows still pass at any star size (link
   creation/clicking, drag, editors, persistence) — glow sprites, starfield,
   and scaling don't break picking.
10. Model tests cover: persistence of all three fields, v1→v2 migration,
    malformed color / out-of-range size rejection, effective-color
    determinism.

## Resolved questions

1. **Glow size:** user-controlled per character via slider (0.25–3); no
   link-count coupling. *(Dawson, 2026-07-14)*
2. **Background darkness:** near-black `#05060a` approved.
   *(Dawson, 2026-07-14)*
3. **Star size:** per-character slider (0.5–2.5) scaling card, glow, handle,
   and hit targets together. *(Dawson, 2026-07-14)*
