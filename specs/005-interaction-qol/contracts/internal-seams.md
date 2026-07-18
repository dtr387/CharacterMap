# Contracts: Interaction QOL — Zero Contract Deltas

**Feature**: 005-interaction-qol | **Date**: 2026-07-16

**This feature changes no published cross-layer contracts** (research.md R6): no model API, `ModelEvent`, `MountScene`/`MountUI`, `UIHostActions`, or `SceneController` changes. This document instead pins the *internal* seams workers must preserve, so parallel story work can't drift.

## Invariants that MUST hold (regression surface)

1. **`NodePickKind` semantics** (`src/scene/nodes.ts`): `'card'` = select/move target (now: card plane *or* orb disc), `'border'` = link-drag target (now: rectangular frame *or* circular annulus). `interactions.ts` continues to consume these kinds without knowing the node's form.
2. **Gesture rules** (spec 001 §interactions + 003 §1): <4 px press-release = click/select; interior drag = move; border drag = link rubber-band; unchanged for both forms and unchanged by the camera remap (node gestures already run with OrbitControls suspended).
3. **Popover behavior contract** (spec 003 §4, AC10): opens from the header swatch; closes on outside click and Escape; all controls write to the model live; Default button disabled when already default. The unified layout must not regress the existing `Modal`/popover Escape jsdom tests.
4. **Camera persistence**: the remap changes input mapping only — `model.setCamera` writes on OrbitControls 'end', focus flight, and spec-004 auto-save of camera state are untouched.
5. **Node group interface**: links, selection highlights, and the movement gizmo attach to the node *group* (position/scale), never to form-specific meshes — orb rebuilds must keep the group identity stable.

## Internal seams added (not published contracts)

- `src/ui/ColorPicker.tsx` — props: `{ value: string /* #rrggbb */, onChange(next: string): void }`. Renders inline (no portal); react-colorful + hex field. UI-internal; not exported from `src/ui/index.ts`.
- `src/scene/orbTexture.ts` — `drawOrbTexture(state)` mirroring `cardTexture.ts`'s state-in/canvas-out shape (name, effective glow color, hovered/selected/drop flags, star size). Scene-internal.
- `src/scene/constants.ts` additions: `ORB_DISC_RADIUS`, `ORB_RING_*` sized so orb footprint ≈ card footprint at equal star size (clarified rule).

## Dependency delta

- `react-colorful` added to `dependencies` (runtime, ~2.8 kB, zero transitive deps) — research.md R1.
