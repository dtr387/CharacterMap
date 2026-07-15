# Spec 003 — QOL: border linking, search & focus, undo/redo, star controls menu, movement gizmo

Status: Approved (Dawson, 2026-07-15)
Author: Dawson + lead agent
Created: 2026-07-15
Depends on: specs 001 and 002 (both shipped)

## Initial plan (Dawson)

Right now linking is intuitive but annoying. The circle that pops out from the side is clear for how to make links between characters, but it should be easier than that. Instead, on hover the outline border should flare out, and clicking anywhere on the border should allow link drawing.

When nothing is selected there should be a search bar where the user can search a character name. This search bar should attempt to auto complete as soon as a single letter is typed in the box and should show a dropdown list of possible matches. I believe the performance of this should be fine even on large character graphs, but if there are ways we can improve the performance we should look for them. Searching a character or selecting from the list should pan the camera over and center that character as well as open the character description sidebar.

Right now we have no undo or redo. With the inclusion of deleting characters I feel we should have the ability to undo deletions.

Grouping has been moved to a different spec.

The color UI is fine, but I'd really prefer that the color be in the top right of the character card at the same level as "Character." The glow size, star size, auto color and auto glow should all be in the same menu that appears with the color picker when the user clicks on the box that contains the star color.

When clicking and dragging a star we should give the user the option to move it in a specific direction, is it possible to show a three dimensional movement box like unity has in this tool?

## Decisions already made (Dawson, 2026-07-15)

- **Undo is full-history**, not deletion-only — deletion is the motivating case,
  but every mutation should be undoable.
- **"Auto" renames to "Default"** — the current label is unclear. The star menu
  gets a Default (color) action plus reset-to-default for both sizes.
- Grouping is out — its own future spec.

## Scope — In

### 1. Border linking (replaces the side handle)
- The pop-out handle ring is removed. Hovering a card **flares the border**: a
  visibly thicker/brighter outline in the character's glow color.
- **Drag from anywhere on the flared border = draw a link** (same rubber-band,
  drop-target, and default-type behavior as today). **Drag from the card
  interior = move the node.** Click anywhere on the card (border included) =
  select.
- Cursor: crosshair over the border, grab over the interior.
- The border's raycast zone stays generous at every `starSize` — target a
  minimum effective hit thickness around ~12px on screen at typical zoom, so
  small stars are not fiddly to link.

### 2. Character search & focus
- When nothing is selected, the side panel shows a **search bar** above the
  empty-state hint.
- From the **first typed character**, a dropdown shows case-insensitive
  matches (prefix matches ranked before substring matches), capped at 8.
  Keyboard: ↑/↓ to highlight, Enter to choose, Escape to clear/close. Mouse
  click also chooses.
- Choosing a result: the camera **flies smoothly (~0.5s, eased)** to center
  that character at a comfortable reading distance, keeping the current view
  direction; the character is selected so their editor panel opens. The final
  camera state persists via `setCamera` (excluded from undo history like all
  camera moves).
- Performance note: matching is in-memory over character names — no index
  needed at any realistic map size; the result cap keeps the dropdown cheap.
- **Contract change:** the scene gains a controller seam —
  `mountScene` returns `{ controller: { focusCharacter(id) }, dispose }` (or
  equivalent), wired by the app layer so the UI can request focus. This
  resolves the deferred "programmatic camera moves" question from spec 001
  integration; the scene continues to ignore raw `camera-changed` events.

### 3. Undo / redo (full history)
- The model layer gains a history: **every mutation is undoable** —
  add/update/remove of characters, links, and relation types, including
  cascades (undoing a character deletion restores its links; undoing a type
  cascade restores the type and its links).
- **Camera changes are excluded** from history entirely.
- **Coalescing:** rapid successive updates to the same field of the same
  entity (typing in a summary, dragging a slider) merge into a single undo
  step; distinct fields or entities never merge.
- History is capped (~100 steps), cleared on New/Open, and survives nothing —
  it is session state, never saved to file.
- The dirty flag should track truth across undo: undoing back to the exact
  last-saved state clears dirty; moving away from it sets dirty.
- After an undo/redo the model emits events that fully refresh scene and UI
  (granular events or `document-replaced` — implementer's choice, but the
  scene/UI must not desync). If the current selection's entity no longer
  exists afterwards, selection clears.
- **Contract change:** `CharacterMapModel` gains `undo()`, `redo()`,
  `canUndo`, `canRedo` (and whatever event support they need).
- UI: toolbar **Undo / Redo buttons** (disabled when unavailable) plus
  keyboard shortcuts — Cmd/Ctrl+Z and Shift+Cmd/Ctrl+Z (also Ctrl+Y). The
  global shortcut must not fire while focus is in a text input/textarea
  (the browser's native text-editing undo applies there).

### 4. Star controls menu (relocation + rename)
- The color swatch moves to the **top-right of the side panel header, on the
  same line as the "Character" title**.
- Clicking the swatch opens a small **popover menu** containing: the color
  picker, a **Default** button for the color (replaces "Auto"; disabled when
  already default), the glow-size slider, the star-size slider, and a
  reset-to-default control for each slider. The custom-vs-default color
  indication moves into this popover.
- The popover closes on outside click and **Escape**. While in this area:
  **Escape also closes the existing modals** (name prompt, relation types) —
  clearing that item from the polish backlog.
- The old inline "Star" section in the editor body is removed.

### 5. Movement gizmo (Unity-style)
- Selecting a character shows a **3-axis translation gizmo**
  (Three.js `TransformControls`, translate mode only) on its star.
- Dragging an arrow moves the character along that axis only; orbit controls
  are suppressed during the drag (TransformControls handles this); the new
  position is written to the model **on release** (one undo step).
- Plain card-interior drag keeps today's camera-plane movement unchanged.
- The gizmo is never a link/selection pick target, scales sanely with camera
  distance, and disappears when the selection clears or the character is
  removed.

## Scope — Out (this spec)

- Grouping (future spec).
- Undo history persistence in save files.
- Search over descriptions or relation summaries (names only).
- Gizmo rotation/scale modes; snapping.
- Any change to link editing, relation types, or persistence format (schema
  stays v2).

## Approach

Three worker branches, independently reviewable and mergeable:

1. **`feat/undo`** — model history + contract additions, toolbar buttons,
   keyboard shortcuts. (Model + UI. The heavyweight item.)
2. **`feat/search-focus`** — search bar + dropdown, scene controller seam,
   camera fly-to. (UI + scene + app seam.)
3. **`feat/star-interactions`** — border linking, movement gizmo, star
   controls popover, Escape-closes-modals. (Scene + UI polish.)

Each follows the standing workflow: worktree isolation, branch-first, NUL-byte
scan, commit early/often, real-app verification per `.claude/skills/verify`,
lead review, Dawson-gated merge.

## Acceptance criteria

1. Hovering a card flares its border; dragging from the border draws a link
   exactly like the old handle did; dragging from the interior moves the node;
   this works comfortably at starSize 0.5 and 2.5. The side handle is gone.
2. With nothing selected, typing one letter in the search bar shows a ranked
   dropdown (≤8); ↑/↓/Enter and click both work; Escape closes it.
3. Choosing a search result flies the camera smoothly to center the character
   and opens their editor panel.
4. Every mutation type can be undone and redone, including a character
   deletion (its links return) and a relation-type cascade delete.
5. A slider drag or a typed sentence undoes as one step, not dozens.
6. Camera orbiting/panning/zooming never appears in undo history.
7. Undo/redo buttons enable/disable correctly; Cmd/Ctrl+Z and
   Shift+Cmd/Ctrl+Z work, but not while typing in a text field.
8. Undoing back to the last-saved state clears the unsaved-changes dot.
9. The color swatch sits in the panel header line; clicking it opens the
   popover with picker, Default (color), both sliders and their resets; all
   apply live; outside click and Escape close it.
10. Escape now also closes the name prompt and relation-types modals.
11. A selected star shows the translation gizmo; each arrow constrains
    movement to its axis; release writes one undoable move; orbit doesn't
    fight the drag; the gizmo vanishes on deselect/delete.
12. All spec-001/002 flows still pass (linking via border, editors, save/load
    round-trip, glow/size controls in their new home).
13. Model tests cover: history for every mutation kind incl. cascades,
    coalescing, cap, camera exclusion, dirty-flag behavior across undo,
    canUndo/canRedo, clear-on-load.

## Resolved questions

1. **Gizmo trigger:** always visible on selection. *(Dawson, 2026-07-15)*
2. **Undo of New/Open:** not undoable — history clears on document
   replacement. *(Dawson, 2026-07-15)*
