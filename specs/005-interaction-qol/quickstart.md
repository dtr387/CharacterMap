# Quickstart Validation: Interaction QOL

**Feature**: 005-interaction-qol | **Date**: 2026-07-16

Validation per constitution V. References: [spec.md](./spec.md) acceptance scenarios, [contracts/internal-seams.md](./contracts/internal-seams.md), [research.md](./research.md).

## Prerequisites

```bash
npm install        # picks up react-colorful
npm test           # Vitest incl. new ColorPicker jsdom suite
npm run dev -- --port 5401 --strictPort
```

> Walks use the `verify` skill (headless Chrome + CDP). Boot is async since spec 004 — poll for `window.cm` before driving.

## Unit/component gates

| Suite | Env | Covers |
|---|---|---|
| `src/ui/ColorPicker.test.tsx` | jsdom | hex round trip (picker→field, field→picker), live onChange per input, renders in-flow (no portal/absolutely-positioned overlay nodes) |
| Existing popover/Modal Escape suites | jsdom | unified popover must keep passing them unchanged (regression, invariant 3) |
| Full suite `npm test` | mixed | 164 existing tests keep passing (FR-009 / SC-006) |

## End-to-end walks (`verify` skill)

**W1 — Border gesture matrix (US1 / SC-001, SC-002)**
1. Create two characters; set star size to 0.5, 1.0, then 2.5 (via `window.cm.model`).
2. At each size: measure the **visible** flared border's on-screen depth by projecting the flare mesh's band through the camera (three.js projection math per the verify recipe) — the flare mesh is the raycast target, so this measures both at once (SC-002). **Expect**: ≥12 px and ≥2× the spec-003 values at default camera distance.
3. At each size: 20 drags starting on the flared border → **all 20** start link rubber-bands; 20 drags starting on the card interior → **all 20** move the node (assert via model positions / link count; zero cross-triggers).
4. Hover checks: crosshair cursor over border, grab over interior, before any press.
5. Click (sub-4 px) on the border → selects, does not link (US1 scenario 4).
6. **Overlapping characters** (spec edge case): position two cards so they visually overlap; hover and border-drag on the shared region → the topmost/hovered character owns the zone, and the link resolves to it, never the one beneath.
7. **Border vs gizmo** (spec edge case): select a character (movement gizmo visible); drag a gizmo handle that sits near the enlarged border zone → gizmo movement starts, never a link; then drag the same node's flared border away from the handles → link rubber-band starts, never a gizmo move.

**W2 — Unified popover (US2 / SC-003)**
1. Select a character, click the header color swatch. **Expect**: popover opens; **no OS/native color panel** (the swatch is no longer a native color input).
2. Assert simultaneous visibility: picker surface, hex field, Default button, badge, both sliders, both resets — all in one popover with **zero intersecting bounding rects** (DOM `getBoundingClientRect` pairwise check).
3. Drag the picker → star color updates live in-scene; drag a slider mid-pick → both apply; type a hex value → applies.
4. Default button: disabled when default; after a custom pick, enabled; click → returns to default color and badge flips (spec 003 behavior preserved).
5. Escape and outside-click both close the whole popover (existing AC10 regression).
6. Move the selected panel near the viewport bottom (small window) → popover remains fully on-screen (spec edge case).

**W3 — Camera bindings (US3 / SC-004)**
1. Over empty space: CDP left-button drag → `model.camera.target` translates (pan), orientation preserved; right-button drag → camera orbits target (position changes, target fixed); wheel → zoom.
2. Assert **no `contextmenu`** fires on the canvas during/after right-drag (page listener).
3. Re-run the spec-003 node walk at default settings: select, interior-move, border-link, double-click create, gizmo drag — all unchanged (FR-006).
4. Reload → camera state restored by auto-save exactly as before (invariant 4).

**W4 — Orb form (US4 / SC-005)**
1. Create a character without a picture. **Expect**: glowing orb (no card frame/blank portrait anywhere), name legible in a 1:1 screenshot at default camera distance, at min and max glow/star sizes (spec edge cases).
2. Hover: crisp link ring appears at the silhouette, visually distinct from the soft halo (screenshot check); ring drag → link; disc drag → move; footprint ≈ card footprint at same star size (projection measurement).
3. Upload a picture → instant card form; remove it → orb again; position, links, selection survive both flips (US4 scenario 3).
4. Load a pre-005 save containing picture-less characters → they render as orbs, file round-trips byte-identically (FR-008).

**W5 — Regression sweep (SC-006)**: spec-001 core walk (create/link/edit/save/load), spec-004 auto-save round trip (edit → reload → restored), `npm run build` + `npx tsc --noEmit` clean.

## Sign-off checklist

- [ ] `npm test` green (incl. ColorPicker suite; existing 164 intact)
- [ ] W1–W5 walked via `verify`; border sizing eyeballed and accepted by Dawson (spec Assumption)
- [ ] `npm run build` + `tsc --noEmit` clean
- [ ] Lead code review on the worker branch(es)
- [ ] Dawson approval for merge to main
