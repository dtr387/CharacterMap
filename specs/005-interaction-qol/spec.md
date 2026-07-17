# Feature Specification: Interaction QOL — Unified Star Menu, Bigger Link Border, Camera Bindings, Orb Portraits

**Feature Branch**: `005-interaction-qol`

**Created**: 2026-07-16

**Status**: Approved (Dawson, 2026-07-16 — via /speckit-plan go-ahead after 3-question clarify)

**Input**: User description: "Some quality of life changes as a new spec, the current color picker is correct, but when clicking on the color for a given character the color picker appears and overlaps the glow and size adjustments. Ideally that would all be one menu with the color picker and the slider in the same element. Additionally, the border flair for creating bonds needs to be larger so its more obvious, right now its hard to distinguish moving the character in 3d space and creating a new link. Also we should swap pan view to left click and rotate view to right click. And if there isn't an image associated with a character we don't need a blank portrait, it should just be a glowing orb with the name clearly visible."

## Clarifications

### Session 2026-07-16

- Q: How should color picking work inside the unified star-controls popover, given the native browser color panel's placement can't be controlled? → A: Custom inline picker built into the popover itself (e.g. hue slider + saturation/brightness area + hex field) — zero overlap guaranteed, identical across target browsers; the native color input is retired from this flow.
- Q: Should an orb-form (picture-less) character keep the same interactive footprint as today's portrait card, or be a visibly smaller target? → A: Comparable footprint — the orb's hit area (interior + flared border ring) roughly matches the current card size; the visible sphere may be smaller within it, so interactions feel identical across both forms and US1's border floors apply unchanged.
- Q: How does border-drag linking work on an orb (raised as a possible reason to scrap US4)? → A: Keep orbs. The orb presents a circular silhouette to the camera, so the link affordance is a **flared circular ring** around that silhouette (disc interior = move, ring = link) — the same gesture rules as the card, with an added requirement that the flare ring reads visually distinct from the orb's own glow halo. Scrap only if it fails the verify walk visually.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Linking and moving are unmistakably different gestures (Priority: P1)

A user hovers a character to either reposition it or draw a link to another character. The link affordance — the flared border introduced in spec 003 — is now large and obvious enough that the user always knows which of the two gestures they are about to perform, and reliably starts the one they intend.

**Why this priority**: Mis-starting a move when a link was intended (and vice versa) corrupts the core workflow the app exists for. Dawson reports the current flare is too subtle to distinguish the two zones.

**Independent Test**: Hover characters at the smallest and largest star sizes and repeatedly perform both gestures; every attempt starts the intended action, and the two zones are visually unmistakable before the mouse button is pressed.

**Acceptance Scenarios**:

1. **Given** a hovered character, **When** the border flares, **Then** the flared border is markedly larger than today — both visually and as a pointer target — and clearly reads as a distinct outer zone in the character's glow color.
2. **Given** a hovered character at any star size in the supported range (0.5–2.5), **When** the pointer sits over the flared border, **Then** the cursor is a crosshair and the border presents an on-screen target deep enough to hit without precision aiming; over the interior the cursor signals move (grab).
3. **Given** the pointer over the flared border, **When** the user drags, **Then** a link rubber-band starts (never a node move); **Given** the pointer over the interior, **When** the user drags, **Then** the node moves (never a link).
4. **Given** the enlarged border, **When** the user clicks (without dragging) anywhere on the card, border included, **Then** selection behaves exactly as before — the bigger border changes gesture disambiguation only, not click semantics.

---

### User Story 2 - One coherent star-controls menu with nothing overlapping (Priority: P2)

A user opens the star-controls popover from the color swatch in the panel header. Choosing a color and adjusting glow/star size now happens in one visually unified menu: the color picker is embedded inline in the same element as the sliders, so nothing pops over or hides the glow and size controls.

**Why this priority**: Today's picker opens as a separate overlay that covers the glow/size sliders, forcing users to close one control to reach another. The popover's contents are right (per spec 003 §4) — the presentation is broken.

**Independent Test**: Open the star-controls popover, interact with the color picker and both sliders in a single session without anything overlapping, and confirm color/glow/size all update live.

**Acceptance Scenarios**:

1. **Given** the star-controls popover is open, **When** the user activates the color control, **Then** the picker renders inline within the popover — the glow-size and star-size sliders (and their reset controls, and the Default color action) remain fully visible and operable at the same time.
2. **Given** the inline picker is showing, **When** the user drags a slider, **Then** the slider responds immediately without dismissing or occluding the picker, and vice versa.
3. **Given** any popover state, **When** the user picks a color, **Then** color selection behaves as today (live update, Default action, custom-vs-default indication) — the capability is unchanged, only the layout is.
4. **Given** the popover with the inline picker open, **When** the user clicks outside or presses Escape, **Then** the whole popover closes as one unit (existing spec 003 behavior preserved).

---

### User Story 3 - Pan on left-drag, rotate on right-drag (Priority: P3)

A user navigates the 3D scene. Dragging empty space with the **left** button now pans the view; dragging with the **right** button rotates/orbits it. Zoom stays on the scroll wheel.

**Why this priority**: A deliberate ergonomics change to the most frequent background interaction; valuable but independent of the other stories.

**Independent Test**: In an empty area, left-drag and observe panning; right-drag and observe orbiting; wheel zooms; all node/link/border gestures still work.

**Acceptance Scenarios**:

1. **Given** the pointer over empty space, **When** the user drags with the left button, **Then** the camera pans (no orbit); **When** the user drags with the right button, **Then** the camera orbits (no pan); **When** the user scrolls, **Then** the camera zooms.
2. **Given** a right-button drag in the scene, **When** the button is released, **Then** no browser context menu interrupts or follows the gesture.
3. **Given** the new bindings, **When** the user performs node interactions (click-select, interior drag-move, border drag-link, double-click create, gizmo handles), **Then** all behave exactly as before — the swap applies to camera control on empty space only.
4. **Given** a saved or restored map, **When** it loads, **Then** camera state (position/orbit target) persists and restores exactly as before; only the input mapping changes.

---

### User Story 4 - Imageless characters are glowing orbs, not blank portraits (Priority: P4)

A user creates characters without uploading pictures. Instead of a card with an empty/default portrait, each imageless character appears as a glowing orb in the character's glow color, with the character's name clearly legible beside/beneath it. Uploading a picture later switches the character to the regular portrait card; removing the picture returns it to an orb.

**Why this priority**: Pure visual polish with real readability value (imageless is the default state of every new character), but it changes no interactions.

**Independent Test**: Create a character without a picture and confirm it renders as a named glowing orb; add a picture and confirm it becomes a portrait card; confirm all gestures work identically on both forms.

**Acceptance Scenarios**:

1. **Given** a character with no picture, **When** it renders in the scene, **Then** it appears as a glowing orb tinted with the character's glow color — no blank/placeholder portrait frame — with the name clearly readable at typical viewing distance.
2. **Given** an orb-form character, **When** the user hovers, clicks, drags the interior, or drags its flared border, **Then** selection, movement, and linking behave identically to portrait-card characters — the orb's border is a **flared circular ring around its silhouette** (disc interior = move, ring = link), its interactive footprint roughly matches the portrait card's at the same star size, and User Story 1's border floors apply unchanged (clarified: the visible sphere may be smaller than the hit area).
3. **Given** an orb-form character, **When** the user uploads a picture, **Then** the character switches to the portrait-card presentation; **When** the picture is removed, **Then** it returns to the orb — in both directions immediately, with links, selection, and position unaffected.
4. **Given** existing saved maps containing imageless characters, **When** they are loaded (or restored by auto-save), **Then** those characters render as orbs with no data change — this is presentation only.

---

### Edge Cases

- **Popover near the viewport edge**: with the picker inline the popover is taller; it must remain fully on-screen (repositioning/scrolling as needed) rather than clipping the sliders it was rebuilt to expose.
- **Border vs gizmo**: when the movement gizmo (spec 003 §5) is showing on a selected character, the enlarged border must not swallow gizmo handle hits, and vice versa.
- **Overlapping characters**: the enlarged border increases each card's effective footprint; when two characters visually overlap, the topmost/hovered one owns the border zone, and link drops on a crowded target still resolve to the intended character.
- **Right-drag leaving the canvas**: an orbit drag that ends outside the window must not strand the camera in a dragging state or fire a context menu on re-entry.
- **Orb glow at extreme settings**: at minimum glow/star size the orb must still be visible and its name legible; at maximum, the glow must not wash out the name.
- **Flare ring vs glow halo**: both are bright and in the same color family; the link ring must remain unmistakably distinct from the orb's ambient halo (e.g. a crisp stroked ring against the soft glow) at every glow/star-size combination, or the move/link disambiguation collapses for orbs (clarified requirement).
- **Very long names on orbs**: names truncate/wrap the same way portrait-card labels do today.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The hover flare border MUST be substantially larger than the current implementation — as a baseline, its on-screen depth MUST be at least twice today's and never below ~12 px at default camera distance across star sizes 0.5–2.5 — so the link zone is obvious before any button is pressed. Exact visual tuning is at implementer's discretion within these floors, subject to the acceptance walk.
- **FR-002**: The border and interior zones MUST be distinguishable **before** dragging: distinct cursors (crosshair vs grab) and a visibly distinct flared treatment, in the character's glow color, at every supported star size.
- **FR-003**: Drag-from-border MUST always begin link creation and drag-from-interior MUST always begin node movement; click semantics (select) and all other spec 001/003 gesture rules are unchanged.
- **FR-004**: The star-controls popover MUST present the color picker inline, in the same element as the glow-size slider, star-size slider, their reset controls, and the Default color action, with zero overlap among these controls in any state; all remain simultaneously visible and operable.
- **FR-005**: The unified popover MUST preserve existing behavior: live color/glow/size updates, custom-vs-default indication, Default disabled when already default, close on outside click and Escape, and full on-screen placement even near viewport edges.
- **FR-006**: Camera input on empty space MUST be: left-drag = pan, right-drag = rotate/orbit, wheel = zoom. The browser context menu MUST NOT appear for right-drag camera gestures over the scene. No other gesture (node, border, gizmo, double-click create) changes.
- **FR-007**: Characters without a picture MUST render as a glowing orb in the character's glow color with a clearly legible name, replacing the blank/default portrait card entirely; characters with a picture keep the current portrait-card rendering.
- **FR-008**: Orb-form and portrait-form characters MUST be interchangeable presentations of the same data: switching forms (adding/removing a picture) MUST be immediate and MUST NOT alter position, links, selection, or any stored data; existing saved/auto-saved maps render imageless characters as orbs with no migration.
- **FR-009**: All existing verified flows (spec 001–003 acceptance criteria, and spec 004 auto-save round-trips once shipped) MUST still pass with these changes — this spec re-skins and re-tunes interactions; it removes or breaks none.

### Key Entities

No data-model changes. All four changes are presentation and input-mapping only; the map schema, character/link/relation-type data, and camera persistence are untouched.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In a scripted verification walk covering star sizes 0.5, 1.0, and 2.5, 100% of border-drags start a link and 100% of interior-drags start a move — zero cross-triggers in 20 attempts of each.
- **SC-002**: The **visible** flared border is ≥ 12 px deep on screen at default camera distance for every supported star size, at least twice the pre-change depth, and coincides with the pointer target (what you see is exactly what you can grab — no invisible hit margin beyond the visible flare).
- **SC-003**: With the popover open, color picker, both sliders, both resets, and the Default action are all fully visible simultaneously — zero occluded or overlapping controls at any popover state, including near viewport edges.
- **SC-004**: 100% of camera gestures map correctly in verification: left-drag pans, right-drag orbits (with no context menu), wheel zooms; and 100% of the spec 003 node/gizmo walks still pass unchanged.
- **SC-005**: An imageless character's name is legible at default camera distance (readable in a 1:1 screenshot without zooming) for the full glow/star-size range, and no blank portrait frame appears in the **3D scene** for imageless characters.
- **SC-006**: All existing automated tests and prior-spec verification walks pass after the change (no regressions introduced).

## Assumptions

- **The four changes are one spec** (Dawson batched them as "quality of life changes") but each user story is independently implementable and testable, so they can be split across workers if desired.
- **Border sizing floors** (≥ 2× current, ≥ ~12 px at default distance) are reasonable defaults chosen to make the affordance obvious; final tuning happens in the verification walk with Dawson's eyes, not by pixel-count alone.
- **Inline picker form (clarified)**: a custom picker rendered in the popover's own flow — hue control, saturation/brightness surface, and a hex input for exact values — replacing the native `<input type="color">` in this flow (the native browser panel floats wherever the browser puts it and is the source of today's overlap). The popover may grow taller to accommodate it; that trade-off is accepted.
- **No user-configurable input bindings**: the pan/rotate swap is a hard default for everyone; a settings surface for rebinding is out of scope.
- **Trackpad/touch**: the swap targets mouse buttons; trackpad equivalents follow whatever the underlying camera control maps them to today. Dedicated trackpad/touch gesture design is out of scope.
- **Orb applies only to picture-less characters**: characters with pictures keep the current card. A global "always orbs" style option is out of scope.
- **Side-panel editor unchanged**: the character editor's picture-upload area keeps its current appearance for picture-less characters — it is a functional upload affordance, not the "blank portrait" this spec removes (that lives in the 3D scene).
- **Orb hover/selection treatment** reuses the existing highlight language (glow-color emphasis) so the scene stays visually consistent; exact orb geometry/label placement is implementer's discretion within the legibility criteria and the clarified comparable-footprint rule (hit area ≈ portrait card at the same star size).
