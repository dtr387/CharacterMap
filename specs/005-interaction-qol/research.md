# Research: Interaction QOL

**Feature**: 005-interaction-qol | **Date**: 2026-07-16

## R1 — Inline color picker implementation

**Decision**: Add `react-colorful` (runtime dependency, ~2.8 kB gzipped, zero dependencies) and wrap its `HexColorPicker` in a small `ColorPicker` component together with a hex text field.

**Rationale**: The clarified requirement is a picking surface rendered in the popover's own flow — hue control + saturation/brightness area + hex input. react-colorful renders exactly that inline (plain divs, pointer events, no portal/overlay), is tree-shakeable, actively maintained, keyboard-accessible, and works identically in Chrome/Firefox/Safari. Hand-rolling a canvas HSV picker would be ~200 lines of pointer math plus its own test burden for zero user-visible benefit.

**Alternatives considered**:
- Hand-rolled canvas/gradient picker — rejected: more code and edge cases (pointer capture, touch, clamping, a11y) than the rest of the story combined.
- Keep native `<input type="color">` — rejected in clarification: the browser's floating panel cannot be positioned, which is the very overlap being fixed.
- Larger picker libs (react-color) — rejected: order-of-magnitude heavier, styled-components dependency, unmaintained.

## R2 — OrbitControls button remap & context menu

**Decision**: Set `controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }` where the controls are constructed in `src/scene/index.ts`. Rely on OrbitControls' built-in `contextmenu` prevention on the canvas; assert it in the verify walk rather than adding a second handler.

**Rationale**: `mouseButtons` is the supported API for exactly this remap; nothing else in the codebase assumes button identity for camera gestures. Node/border/gizmo drags disable or bypass OrbitControls during the gesture (existing spec-001/003 coordination), so FR-006's "no other gesture changes" holds without touching `interactions.ts`. Wheel zoom is unaffected by the remap.

**Alternatives considered**: Custom pointer handling replacing OrbitControls — rejected: enormous regression surface (damping, touch, focus flight integration) for a mapping the library supports natively.

## R3 — Border enlargement sizing

**Decision**: Double the three existing constants (`BORDER_ZONE_OUT` 0.14→0.28, `BORDER_ZONE_IN` 0.18→0.36, `BORDER_MIN_WORLD_THICKNESS` 0.32→0.64) and widen the flare's two canvas passes to fill the enlarged zone. Enforce the ≥12 px screen floor empirically: the verify walk projects the border band through the camera at default distance for star sizes 0.5/1.0/2.5 and asserts depth ≥12 px and ≥2× the pre-change values.

**Rationale**: The spec's floors are screen-space ("≥12 px at default camera distance, ≥2× today"), but the scene works in world units whose screen size depends on camera distance — encoding pixels in the scene would fight the camera. Doubling the world-unit constants is the direct "2×" translation; the projection assertion in the walk is the authoritative check, and Dawson eyeballs final feel at verification (per spec Assumptions). The existing `borderScale` mechanism already rebuilds the hit frame per star size, so the min-thickness floor keeps working at starSize 0.5 unchanged.

**Alternatives considered**: Screen-space-constant border (resize hit geometry every frame from camera distance) — rejected: continuous geometry rebuilds for marginal benefit; the min-world-thickness floor already protects the small end, and the spec explicitly allows implementer discretion above the floors.

## R4 — Orb rendering and picking

**Decision**: Orb = the same billboard/canvas-texture pipeline as cards, different content and pick shapes. New `orbTexture.ts` draws: soft radial-gradient glow disc (effective glow color), character name in a label band beneath the disc (same truncation rules as cards), and — hovered — a crisp stroked circle at the disc's silhouette (2-pass: bloom + bright core, like the card flare, but geometrically a ring). Pick targets: `CircleGeometry` for the interior ('card' pick kind) and a ring built like today's frame (outer circle minus inner circle `ShapeGeometry`) for the link zone ('border' pick kind), sized so disc + ring ≈ card footprint at the same star size (clarified). Form flips on `character-updated` when picture-presence changes: dispose and rebuild that node's meshes.

**Rationale**: Staying on the billboard pipeline keeps hit-testing, hover, selection, gizmo attachment, and link endpoints working with zero changes to `interactions.ts` or `links.ts` — the node group's interface to the rest of the scene is unchanged, only its internal geometry differs. Canvas texture gives free control of the halo-vs-ring contrast (spec edge case) without shader work. A true `SphereGeometry` was rejected: it buys nothing visually at these sizes (a radial gradient reads as a sphere), complicates raycast zones, and would be the only non-billboard node element.

**Alternatives considered**:
- Real sphere mesh + screen-space ring shader — rejected: shader/depth complexity, no interaction benefit.
- Reusing the rectangular border frame for orbs — rejected in clarification: the spec now mandates a circular ring around the silhouette.
- CSS/DOM overlay for the name — rejected: labels must occlude/scale with the 3D scene like card names do.

## R5 — Verification strategy per story

**Decision**: quickstart.md defines four walks: (1) gesture matrix at star sizes 0.5/1.0/2.5 — 20 border-drags + 20 interior-drags each form, plus screen-space border measurement (SC-001/002); (2) popover DOM assertions — picker and all controls simultaneously visible, `getBoundingClientRect` overlap check = zero intersections (SC-003); (3) CDP mouse walks with `button: 'left'|'right'` verifying pan vs orbit deltas on `model.camera` and no `contextmenu` (SC-004); (4) orb round trip — create picture-less character, assert orb form + label screenshot legibility, upload picture → card, remove → orb (SC-005). jsdom covers the ColorPicker component (hex round trip, live `updateCharacter` writes, no portal/overlay nodes).

**Rationale**: Cursor and drag disambiguation are pointer-level behaviors — the constitution mandates proving them in the running app; DOM-rect overlap math turns SC-003's "zero overlap" into an objective assertion; CDP exposes button-specific mouse events reliably (unlike synthesized keyboard events, which stay in jsdom per the house verification rule).

## R6 — Cross-layer surfaces audit

**Decision**: Confirmed zero contract changes. `NodePickKind` keeps 'card' | 'border' with identical semantics for both node forms; scene constants are scene-internal; the new UI component is UI-internal; no model API, MountScene/MountUI, host-action, or event changes.

**Rationale**: Verified against the code: `interactions.ts` consumes pick kinds abstractly (no card-shape assumptions); `links.ts` anchors to node group positions, not card geometry; the popover is already a UI-local component. This means no contract-freeze phase is needed and the four stories can be split across workers without a shared foundational phase (unlike 004).
