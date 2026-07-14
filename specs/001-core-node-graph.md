# Spec 001 — Core 3D Character Node Graph

Status: Approved (Dawson, 2026-07-14)
Author: Dawson + lead agent
Created: 2026-07-14

## Goal

A browser-based 3D tool for mapping characters and their relationships. Users create character nodes in a 3D scene, link them by clicking and dragging between nodes, and annotate each link with a relationship type and per-direction summaries. Creating and linking must feel easy and intuitive.

## Decisions already made

- **Platform:** Web app, TypeScript + Three.js (Vite build).
- **Dimension:** True 3D — nodes live in 3D space with orbit/pan/zoom camera.
- **Persistence:** Local JSON file save/load (no backend).
- **Link types:** User-defined relation types, reusable across links; ships with starter types.

## Scope — In

### Data model
- **Character (node):** id, name (required), optional picture, description, 3D position.
- **RelationType:** id, name (e.g. "in love", "hates", "barely met"), color, line style (solid/dashed/dotted). User-created and editable; a starter set is seeded on new maps (e.g. Acquaintance, Friend, Family, Love, Rival, Enemy, Knows Of).
- **Link:** id, source character, target character, relation type, directionality (two-way or one-way), and a relation summary **per direction** — "how A relates to B" and (if two-way) "how B relates to A". One-way links cover "A knows of B but B doesn't know A".
- **Multiple links per pair are supported.** Asymmetric relationships are modeled as two one-way links (e.g. A→B "Love" and B→A "Acquaintance"), and a pair can also hold multiple two-way links of different types (e.g. "Family" and "Rival"). Duplicate constraint: at most one link per ordered pair per relation type, where a two-way link occupies both ordered pairs for its type.

### 3D scene & rendering
- Nodes render as camera-facing cards/billboards showing the picture (or a default avatar) and the character's name label; readable at typical zoom.
- Links render as lines between nodes, colored/styled by relation type. One-way links show an arrowhead toward the target; two-way links show none (or arrowheads both ways — implementer's choice, consistent).
- When a pair has multiple links, they render as slightly curved/offset parallel lines so each is individually visible, hoverable, and clickable.
- Orbit / pan / zoom camera controls (standard Three.js OrbitControls behavior).
- Hover feedback on nodes and links (highlight) so click targets are obvious.

### Interactions
- **Gesture disambiguation (normative):** hovering a node reveals a **link handle** (ring at the card's edge). Dragging from the handle draws a link; dragging from the card body moves the node. A mouse-down that travels less than a small pixel threshold (~4px) before release is a click (select), not a drag.
- **Create node:** double-click empty space spawns a node at that point on a camera-facing plane through the current orbit target; the toolbar "Add character" button spawns at the orbit target itself (nudged if a node already sits there). A new node immediately prompts for a name; cancelling the prompt discards the node.
- **Move node:** drag the node's card body to reposition it on its camera-facing plane (depth relative to camera preserved).
- **Create link (core gesture):** drag from a node's link handle to another node; a live rubber-band line follows the cursor, and the node under the cursor highlights as a valid drop target. Releasing over a second node creates the link and opens the link editor; releasing over empty space (or the source node) cancels. A new link defaults to **two-way, type "Acquaintance"**, empty summaries — the editor opens immediately so these are adjusted in the same motion.
- **Edit link:** clicking a link selects it and opens the link editor (in the side panel) to set relation type, direction (two-way / one-way / flip), and the per-direction summaries. Choosing a type/direction combination that would violate the duplicate constraint is rejected with an inline message; the link keeps its previous value. Switching two-way → one-way hides (but preserves) the reverse summary, so toggling back restores it. Links can be deleted here (with confirm).
- **Edit character:** clicking a node selects it and opens the side panel: name, picture (upload from disk), description, and a list of all their relations (each entry shows the other character, type, direction, summary). Clicking an entry selects that link — opening its editor and highlighting the line in the scene.
- **Selection:** one side panel; it shows the current selection (a node or a link, never both). Clicking empty space (without dragging) clears the selection.
- **Delete node:** from the side panel, with confirm; deletes its links too.
- **Manage relation types:** a panel to create/edit/delete types (name, color, line style). Edits restyle existing links immediately. Deleting a type in use requires reassigning or confirming cascade-delete of those links.

### Persistence
- **Save:** export the whole map (characters, types, links, camera position **and orbit target**) as a single JSON file via standard browser download; pictures embedded as base64 data URIs so the file is self-contained and portable. Uploaded pictures are downscaled client-side to fit within 512×512 before embedding, re-encoded as JPEG (~0.85 quality; PNG if the source has transparency).
- **Load:** open a previously saved JSON file via file picker, replacing the current map (with unsaved-changes warning). Files that fail schema validation are rejected with an error message, leaving the current map untouched.
- **New map:** clears to an empty map seeded with starter relation types (unsaved-changes warning applies).
- Schema carries a version number for forward migration.
- Target browsers: current desktop Chrome, Firefox, Safari.

### UI shell
- Minimal HUD: toolbar (New / Open / Save / Add character / Relation types), side panel for the selected node or link, and empty-state hint text ("double-click to add a character").
- UI panels built in React; the Three.js scene owns the canvas. State lives in a plain TypeScript model layer that both renderer and UI observe — the model must not depend on Three.js or React (keeps it testable and lets renderers evolve independently).

## Scope — Out (this spec)

- Undo/redo.
- Auto-layout / physics simulation of node positions.
- Search, filtering, or grouping of characters.
- Multiple maps open at once, tabs, or a map browser.
- Backend, accounts, sharing, collaboration.
- Mobile/touch support (desktop mouse + keyboard only).
- Import from other formats.

## Architecture / approach

- `src/model/` — pure TS domain model: Character, RelationType, Link, MapDocument; serialization (save/load + schema versioning); change events. Zero rendering dependencies; unit-tested.
- `src/scene/` — Three.js layer: renders the model, raycasting for picking, drag/rubber-band interactions, camera controls. Emits intents ("link A→B requested") to the model; never mutates DOM UI.
- `src/ui/` — React panels and toolbar bound to the model.
- Vite + TypeScript strict mode; Vitest for model tests.

## Acceptance criteria

1. I can create a node by double-clicking empty space, name it, and see it in the 3D scene.
2. I can orbit, pan, and zoom the camera, and drag nodes to reposition them.
3. I can drag from node A's link handle to node B and see a live line while dragging; releasing on B creates a link and opens its editor, while dragging A's card body moves A instead.
4. I can set a link's relation type, make it one-way or two-way, and write a distinct summary for each direction; one-way links render with a direction indicator.
5. I can create my own relation type with a name, color, and line style, and links using it render accordingly.
6. I can create both A→B "Love" (one-way) and B→A "Acquaintance" (one-way) between the same two characters, and both render as distinct, individually clickable lines.
7. I can give a character a picture and description; the picture shows on the node in the scene.
8. Selecting a character shows all their relations with summaries in a side panel.
9. Save produces a single JSON file; loading it in a fresh session reproduces the map exactly, pictures included.
10. Deleting a character removes it and its links; deleting anything asks for confirmation first.
11. Model layer has unit tests covering link creation rules (including multiple links per pair), direction handling, type deletion cascade, and save/load round-trip.

## Resolved questions

1. **Node spawn depth:** double-click spawns on the camera-facing plane through the current orbit target. *(Approved 2026-07-14)*
2. **Picture size cap:** uploads downscaled client-side to fit 512×512 before base64 embedding. *(Approved 2026-07-14)*
3. **Starter relation types:** seed list as proposed — Acquaintance, Friend, Family, Love, Rival, Enemy, Knows Of. *(Approved 2026-07-14)*
4. **Asymmetric relationships:** supported via multiple links per pair; two one-way links of different types between the same characters render as offset parallel lines. *(Added 2026-07-14)*
5. **Move vs. link gesture:** hover reveals a link handle at the card edge — drag handle = link, drag body = move. *(Approved 2026-07-14)*
6. **Defaults set by lead during ambiguity pass (2026-07-14):** new links start two-way/"Acquaintance" with editor open; cancelling the name prompt discards the new node; duplicate-violating edits are rejected inline; reverse summaries survive two-way→one-way toggles; saves capture orbit target; save/open via browser download + file picker; single selection panel.
