# Implementation Plan: Interaction QOL — Unified Star Menu, Bigger Link Border, Camera Bindings, Orb Portraits

**Branch**: `005-interaction-qol` | **Date**: 2026-07-16 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/005-interaction-qol/spec.md`

## Summary

Four independent presentation/input changes, no model-layer involvement: (1) enlarge the spec-003 border-flare link zone by raising the existing scene constants (≥2×, ≥12 px on screen) and thickening the flare rendering; (2) rebuild the star-controls popover around a custom inline color picker (react-colorful + hex field), retiring the native `<input type="color">` whose floating browser panel causes today's overlap; (3) remap OrbitControls mouse buttons (left=pan, right=rotate, wheel=zoom); (4) render picture-less characters as a glowing orb — a circular billboard with a name label sharing the card's footprint, with a circular interior/ring pick split replacing the card's rectangular one.

## Technical Context

**Language/Version**: TypeScript (strict), ES2022 via Vite

**Primary Dependencies**: Vite, React, Three.js (unchanged). New runtime dependency: `react-colorful` (~2.8 kB, zero-dep inline color picker) — see research.md R1

**Storage**: None touched — presentation and input only; `MapFile` schema, auto-save (004), and all model contracts unchanged

**Testing**: Vitest — jsdom component tests for the popover/picker; node-env tests for any extracted geometry helpers; gesture/cursor/screen-space assertions in `verify` walks (headless Chrome CDP)

**Target Platform**: Current desktop Chrome, Firefox, Safari

**Project Type**: Single-page web app, three layers (model / scene / ui) + app integration

**Performance Goals**: No regression: hover flare and orb rendering reuse the existing per-node canvas-texture pipeline (redraw only on state change); picker drags write to the model live like today's sliders (SC-006)

**Constraints**: Model layer untouched (constitution IV); scene/UI still communicate only via existing contracts — no new cross-layer surfaces (research.md R6); spec-001/002/003/004 behaviors must keep passing (FR-009)

**Scale/Scope**: ~6 scene files, ~4 UI files, 1 new UI component, 1 new scene texture module; no data migration

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|---|---|---|
| I. Spec-first | PASS | spec.md `Status: Approved (Dawson, 2026-07-16)` after a 3-question clarify (picker form, orb footprint, orb ring geometry) |
| II. Human approval gates | PASS | Plan artifacts only; merge remains Dawson-gated |
| III. Lead/worker + review | PASS | Stories are independently implementable; delegation strategy defined in tasks phase; contract freeze not required — no shared contract changes (see IV) |
| IV. Contract-first architecture | PASS — **zero contract deltas** | All four stories change scene internals, UI internals, or scene constants. `NodePickKind` ('card' \| 'border') keeps its exact semantics for orbs (interior vs link ring). No model API, `MountUI`, `MountScene`, or host-action changes |
| V. Verify in running app | PASS | quickstart.md defines per-story walks incl. screen-space border measurement, CDP right/left-button camera gestures, and orb form-switch round trips; picker gets deterministic jsdom coverage |

**Post-design re-check (after Phase 1)**: PASS — design confirmed contract-free; the only public-ish surface touched is the scene-constants module, which is scene-internal. No Complexity Tracking entries.

## Project Structure

### Documentation (this feature)

```text
specs/005-interaction-qol/
├── spec.md              # Approved feature spec
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/
│   └── internal-seams.md# Phase 1 output — confirms zero contract deltas; documents internal seams
├── checklists/
│   └── requirements.md  # Spec quality checklist (passing)
└── tasks.md             # Phase 2 output (/speckit-tasks)
```

### Source Code (repository root)

```text
src/
├── scene/
│   ├── constants.ts     # EDIT: raise BORDER_ZONE_OUT/IN + BORDER_MIN_WORLD_THICKNESS (≥2×); orb constants (US1, US4)
│   ├── cardTexture.ts   # EDIT: keep canvas border pass as the flare's inner edge (US1)
│   ├── orbTexture.ts    # NEW: procedural orb canvas — glowing disc, crisp link ring on hover, name label (US4)
│   ├── nodes.ts         # EDIT: borderHit mesh becomes the visible hover flare (US1, analyze I1); per-form node build — card plane+frame vs orb disc+annulus pick targets; rebuild on picture add/remove (US4)
│   ├── interactions.ts  # EDIT (verify-only expected): pick kinds unchanged; confirm cursor logic is form-agnostic (US1, US4)
│   └── index.ts         # EDIT: OrbitControls.mouseButtons remap left↔right; context-menu suppression confirmed (US3)
├── ui/
│   ├── ColorPicker.tsx  # NEW: inline picker — react-colorful HexColorPicker + hex text field, popover-flow layout (US2)
│   ├── ColorPicker.test.tsx # NEW: jsdom — hex round trip, live updates, no overlay rendering (US2)
│   ├── CharacterEditor.tsx  # EDIT: header swatch becomes a button-styled swatch (no native input); StarControlsMenu embeds ColorPicker inline (US2)
│   └── ui.css           # EDIT: popover layout for the taller unified menu; swatch button styles (US2)
└── package.json         # EDIT: add react-colorful
```

**Structure Decision**: Existing three-layer layout untouched. US1+US4 live entirely in `src/scene/`, US2 entirely in `src/ui/`, US3 is a ~5-line scene change — which is what makes the stories independently reviewable.

## Design Overview

### US1 — Bigger border (scene constants + texture)

Current zone: `BORDER_ZONE_OUT 0.14 / BORDER_ZONE_IN 0.18` world units around a 1.6×2.0 card, floored at `BORDER_MIN_WORLD_THICKNESS 0.32`. Double all three (research.md R3). **Rendering the flare (`/speckit-analyze` I1)**: the card's canvas texture cannot draw beyond the card plane, but the zone extends outside it — so the flare is rendered by making the `borderHit` frame mesh itself visible on hover (glow-colored flare material with a bloom + bright-core look), instead of only widening canvas strokes. The frame mesh *is* the raycast target, so the visible flare and the pointer target coincide by construction (SC-002's what-you-see-is-what-you-grab). The canvas border pass remains as the flare's inner edge on the card face. The ≥12 px screen floor is asserted by projection math in the verify walk at star sizes 0.5/1.0/2.5, not hard-coded in the scene.

### US2 — Unified popover (inline picker)

The header swatch (`<input type="color">` that currently opens both the OS panel and the popover) becomes a plain button styled as the color swatch — it only opens the popover. Inside `StarControlsMenu`, the color row's native input is replaced by the new `ColorPicker` component (react-colorful's `HexColorPicker` + a hex text field), rendered in the popover's flow above the sliders. Everything (picker, Default button, badge, both sliders, resets) is simultaneously visible; no element floats. Escape/outside-click close, live model writes, and Default semantics are untouched.

### US3 — Camera bindings

`controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }` at construction. OrbitControls already suppresses the context menu on the canvas; the verify walk asserts it. Node/border/gizmo drags already run with OrbitControls disabled during the gesture, so they are unaffected by the remap (FR-006's "no other gesture changes" comes for free — confirmed in code review of `interactions.ts`).

### US4 — Orb form (scene-internal node variant)

A node's form is **derived state**: `character.picture === undefined` → orb. `nodes.ts` builds per form: card = today's plane + frame-shaped border target; orb = disc pick target (circle) + annulus border target around the silhouette, both sized so the footprint matches the card at the same star size (clarified). Visuals come from a new `orbTexture.ts` (same canvas-texture pipeline as cards): soft radial glow disc, name label beneath it inside the footprint, and on hover a **crisp stroked ring** at the silhouette edge — deliberately sharp against the soft halo (spec edge case) — in the effective glow color. `character-updated` events already trigger node refresh; the handler additionally rebuilds pick geometry when picture-presence flips. `NodePickKind` semantics ('card' = move/select, 'border' = link) are unchanged, so `interactions.ts` needs no gesture changes.

### Explicitly out of scope (per spec)

No rebindable controls UI, no trackpad/touch redesign, no orbs for pictured characters, no schema or model changes.

## Complexity Tracking

No constitution violations — table intentionally empty.
