# Feature Specification: Add Relations & Side-by-Side Relation Editing

**Feature Branch**: `006-relation-side-panel`

**Created**: 2026-07-18

**Status**: Approved (Dawson, 2026-07-18)

**Input**: User description: "When a character node is selected, under the relations section there should be a way to 'add relation' that lets the user directly link two nodes without clicking into the 3d view. When editing a relation from a selected node the relation should open in a side window next to the character window, which will allow the user to see both the relation they are editing and the character they have selected simultaneously. Selecting a different bond should close the current side window and open the new one."

## Clarifications

### Session 2026-07-19

- Q: Should the "show which endpoint beside the relation" control appear only for scene-clicked links, or always on the relation window? → A: **Always.** The relation window always offers a "Show beside" choice of its two endpoints (or neither), however it was opened. Choosing an endpoint opens that character beside the relation **as the primary selection** (it gets the movement gizmo); choosing "None" shows the relation window alone. This supersedes the earlier scene-click-only scoping and removes the previous "companion-without-gizmo" asymmetry — a paired character is always the primary. (Implementation follow-on: the `link` selection no longer carries a paired-companion id; a link is only ever shown alone.)

### Session 2026-07-18

- Q: When a user clicks a relation directly in the 3D scene (not via a character's Relations list), what should the panel show? → A: Open the relation editor and let the user pick which of the link's two characters to show as the paired character window — or neither. The paired view is available from the canvas too, but the primary endpoint is the user's choice rather than forced.
- Q: How much does the user set before the "Add relation" link exists? → A: Create-with-defaults-then-edit — picking a character immediately creates the link with drag defaults (two-way, starter type, empty summaries) and opens its editor; type/direction/summaries are adjusted there. Mirrors the drag-to-link flow.
- Q: On a narrow screen where the character window, relation window, and 3D scene don't all fit, what gives? → A: The windows keep their size and overlay on top of the 3D scene as needed; the scene stays full-width behind them and is temporarily covered rather than shrunk.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Add a relation from the character panel (Priority: P1)

A user has a character selected and wants to link them to another character. Instead of finding both nodes in the 3D scene and dragging a link between them, they use an "Add relation" control in the selected character's Relations section, choose the other character from a list, and a new relation is created and opened for editing — all without touching the 3D view.

**Why this priority**: This is the primary ask and the biggest ergonomics win — linking by name is far faster and more reliable than hunting two nodes in 3D space, especially on crowded or spread-out maps. It stands alone as a complete improvement.

**Independent Test**: Select a character, click "Add relation", pick a second character, and confirm a relation is created between them and opened for editing — with no interaction in the 3D canvas at any point.

**Acceptance Scenarios**:

1. **Given** a character is selected and at least one other character exists, **When** the user activates "Add relation" and chooses another character, **Then** a new relation is created between the two (using the same defaults as a drag-created link — two-way, starter type, empty summaries) and its editor opens for immediate adjustment.
2. **Given** the "Add relation" chooser is open, **When** the user searches or scrolls the list, **Then** they can find and select any other character by name (the currently selected character is not offered as a target).
3. **Given** the selected character already has a relation of every available type with a candidate, **When** the user tries to add another relation to that candidate, **Then** the system prevents the duplicate and explains why (consistent with the existing duplicate-relation rule), leaving existing relations untouched.
4. **Given** the selected character is the only character on the map, **When** the user looks at the Relations section, **Then** "Add relation" is unavailable (disabled or hidden) with a hint that another character is needed.
5. **Given** a relation was just added via the panel, **When** the user views the 3D scene, **Then** the new link is present and rendered exactly as a drag-created link would be.

---

### User Story 2 - Edit a relation beside the character (Priority: P2)

A user with a character selected clicks one of that character's relations. The relation opens in its own window positioned next to the character window, so the character's details and the relation's editor are visible at the same time — the user no longer loses sight of who they are editing relations for.

**Why this priority**: Today, opening a relation replaces the character view entirely (the panel shows a node or a link, never both), so the user loses the context of the character they were working on. Seeing both at once is the core of this request and removes constant back-and-forth.

**Independent Test**: Select a character, click one of its relations, and confirm both the character window and the relation's editor are visible simultaneously, each showing the correct content.

**Acceptance Scenarios**:

1. **Given** a character is selected with at least one relation, **When** the user clicks a relation entry, **Then** the relation's editor opens in a separate window adjacent to the character window, and both remain fully visible and usable at once.
2. **Given** both windows are open, **When** the user edits the relation (type, direction, summaries) or the character (name, description, etc.), **Then** each window updates independently and correctly, and the 3D scene reflects the changes and visibly highlights both the character's node and the open relation's line.
3. **Given** both windows are open, **When** the user makes a change in the relation editor that affects how it appears in the character's Relations list (e.g. changes the type or direction), **Then** the character window's Relations list reflects that change while both windows stay open.
4. **Given** the relation editor is open beside the character, **When** the relation is deleted (from its editor), **Then** the relation window closes and the character window remains, with the relation gone from its list.
5. **Given** the user clicks a relation directly in the 3D scene, **When** the relation editor opens, **Then** the user can choose which of the link's two characters (or neither) is shown as the paired character window, and editing the relation works identically to opening it from a character's Relations list.

---

### User Story 3 - Switching relations swaps the side window (Priority: P3)

While a relation is open beside the selected character, the user clicks a different relation of the same character. The currently open relation window closes and the newly chosen one opens in its place — only one relation is ever open at a time, and it is always shown alongside the character.

**Why this priority**: Defines the interaction's boundaries so it stays uncluttered — without this rule the screen could fill with stacked relation windows. It refines US2 rather than delivering standalone value.

**Independent Test**: With one relation open beside a character, click a second relation and confirm the first window closes and the second opens in the same place, character window unchanged.

**Acceptance Scenarios**:

1. **Given** a relation is open beside the selected character, **When** the user clicks a different relation of that character, **Then** the first relation window closes and the second opens in its place; the character window is unaffected.
2. **Given** a relation is open beside the selected character, **When** the user selects a different character, **Then** the relation window closes (its relation belonged to the previous character) and the new character window takes over; no relation window is shown until the user opens one for the new character.
3. **Given** a relation is open beside the selected character, **When** the user dismisses the relation window (without deleting the relation), **Then** the relation window closes, the character window remains selected, and the relation still exists.
4. **Given** a relation is open, **When** the user clears the selection entirely (e.g. clicks empty space), **Then** both windows close.

---

### Edge Cases

- **No other characters**: "Add relation" is unavailable until a second character exists (US1 scenario 4).
- **All relation types already used** between two characters: adding is blocked with the existing duplicate-relation explanation (US1 scenario 3).
- **The other character in the open relation**: the relation window references the other endpoint; how selecting/opening that other character interacts with the paired view (does it become the new primary selection?) must be defined — default is that acting on the other character follows the same rules as selecting any character (US3 scenario 2).
- **Deletion while open**: deleting the selected character or the relation shown in the side window closes the appropriate window(s) without leaving a stale editor. Since the paired character is always an endpoint of the open relation, deleting it cascades the relation away and both windows close (see FR-008).
- **Relation selected directly in the 3D scene** (not via the character panel): the relation editor opens alone; the always-present "Show beside" control (FR-009a) lets the user open either endpoint's character beside it as the primary selection, or none. Editing the relation itself is identical however it was reached.
- **Undo/redo** while both windows are open: the windows must reflect the resulting state (e.g. undo of an add-relation closes the relation window if that relation no longer exists).
- **Narrow viewport**: when the character window, relation window, and scene don't all fit, the windows keep their size and overlay the scene (which stays full-width behind them), rather than the scene shrinking (clarified).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The selected character's Relations section MUST offer an "Add relation" action that lets the user create a relation to another character chosen from a list, without any interaction in the 3D scene.
- **FR-002**: The character chooser MUST let the user find any other character by name (searchable/scrollable), MUST exclude the currently selected character, and SHOULD indicate or exclude candidates with which no new relation is possible (all types already used).
- **FR-003**: A relation created via "Add relation" MUST use the same defaults and validation as a drag-created relation (two-way, starter relation type, empty summaries; duplicate-relation constraint enforced with a clear message) and MUST open its editor immediately for adjustment.
- **FR-004**: When the user opens a relation from a selected character's Relations list, the relation's editor MUST appear in a distinct window positioned next to the character window, with both visible and independently usable at the same time.
- **FR-005**: At most one relation window MUST be open at a time. Opening a different relation of the same character MUST replace the currently open relation window; the character window MUST remain unchanged.
- **FR-006**: Selecting a different character, dismissing the relation window, or clearing the selection MUST close the relation window appropriately (per US3), and no window may show stale or deleted content.
- **FR-007**: Edits in either window MUST stay in sync: relation changes MUST reflect in the character's Relations list and the 3D scene, and character changes MUST reflect wherever that character appears, while both windows remain open.
- **FR-008**: Deleting the open relation MUST close its window and remove it from the character's Relations list; deleting the selected character MUST close both windows. Because the paired character is always one of the relation's two endpoints, deleting it also removes the relation (cascade), so both windows close — no window may show a deleted character or relation.
- **FR-009**: The feature MUST NOT break existing ways of working with relations (drag-to-link in 3D, selecting a link in the scene, the relation editor's existing controls) — it adds a panel entry point and a side-by-side layout. Editing a relation is identical however it was reached.
- **FR-009a**: The relation window MUST always offer a "Show beside" control listing the relation's two endpoint characters plus "None", indicating which (if any) is currently shown. Choosing an endpoint MUST open that character beside the relation as the **primary** selection (movement gizmo on it); choosing "None" MUST show the relation window alone. This applies however the relation was opened (from a character's Relations list or by selecting the link in the 3D scene).
- **FR-010**: When the character window, relation window, and 3D scene cannot all fit the viewport, the two windows MUST retain their size and overlay the scene (kept full-width behind them); the scene MUST NOT be shrunk to fit the windows.
- **FR-011**: While a character+relation pair is shown in the panel, the 3D scene MUST visibly identify both members of the pair — the character's node and the relation's line — so the open relation is distinguishable in the scene; the movement gizmo remains on the primary character only. When only one item is shown, scene highlighting is unchanged from today.

### Key Entities

- **Selection context**: the current focus of the side panel. Today this is a single item — a character or a link, never both. This feature introduces a paired context: a primary selected character plus, optionally, one of that character's relations open alongside it. No stored data model changes — characters, relations (links), and relation types are unchanged; only what the panel presents simultaneously changes.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A user can create a relation between two characters entirely from the panel, with zero clicks or drags on the 3D canvas, in a scripted walk.
- **SC-002**: When a relation is opened from a selected character, both the character window and the relation editor are visible on screen at the same time (verifiable by both being present and showing correct, distinct content).
- **SC-003**: With a relation open, selecting a different relation of the same character results in exactly one relation window showing the newly selected relation, with the character window unchanged — never two relation windows, never zero after a valid selection.
- **SC-004**: 100% of the close/swap transitions in the acceptance scenarios (switch relation, switch character, dismiss, clear selection, delete relation, delete character) leave the panel in the correct state with no stale editor.
- **SC-005**: All existing relation workflows (drag-to-link, scene link selection, relation editing and deletion, character editing) continue to pass their prior acceptance checks.
- **SC-006**: Adding a relation by name takes noticeably fewer user actions than the drag method for a character that is off-screen or far from the selected node (demonstrable: locate-and-drag requires camera navigation; the panel method does not).

## Assumptions

- **Add-relation mirrors drag-create** (confirmed in clarification): choosing a target from the list creates the link with the drag-gesture defaults (two-way, starter type "Acquaintance", empty summaries) and opens the editor; type/direction/summaries are adjusted there, exactly as with a dragged link.
- **Paired layout placement**: the character window keeps its current position and the relation window opens beside it (toward the scene). Exact placement and sizing are design decisions for the plan phase, constrained by "both fully visible and usable at once"; small-screen behavior is now pinned (windows overlay the scene — see FR-010).
- **Scene-selected links** (resolved in clarification): a relation selected directly in the 3D scene opens the relation editor alone; the always-present "Show beside" control (FR-009a) opens either endpoint's character beside it as the primary selection, or none.
- **One relation open at a time** is intended (the request says selecting a different bond closes the current one). Multiple simultaneously open relation windows are out of scope.
- **No data model changes**: this is a UI/interaction feature over the existing characters, links, and relation types; nothing about saved maps or the schema changes, so auto-save (spec 004) and file load/save are unaffected.
- **Reuses the existing relation editor**: the window that opens beside the character is the current relation editor's controls (type, direction, per-direction summaries, delete), not a new editor — only its placement relative to the character window changes.
