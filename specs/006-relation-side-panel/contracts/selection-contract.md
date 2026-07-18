# Contracts: Add Relations & Side-by-Side Relation Editing

**Feature**: 006-relation-side-panel | **Date**: 2026-07-18

**One cross-layer contract change** (`Selection`) plus internal UI seams. Per constitution IV the `Selection` change is **frozen once implementation starts**; changing it mid-flight requires lead authorization.

## 1. `Selection` (contract change — `src/app/types.ts`)

```ts
export type Selection =
  | { kind: 'none' }
  | { kind: 'character'; id: CharacterId; relationId?: LinkId }
  | { kind: 'link'; id: LinkId; characterId?: CharacterId };
```

- Additive: the two new fields are optional; every existing consumer keeps compiling and behaving unchanged when they are absent.
- `SelectionStore` (get/set/subscribe) signature is **unchanged** — only the `Selection` shape widens.
- `relationId` on a `character` = the relation open beside that character. `characterId` on a `link` = the paired endpoint chosen for a scene-selected link (source, target, or absent = none).
- The doc comment's "one side panel: node or link, never both" is replaced to describe the paired view (this is the deliberate reversal of the spec-001 rule).

### Consumer obligations (frozen behavior)

- **Scene** (`src/scene/index.ts`, `applySelection`): highlight the character node for `kind==='character'` **or** a link's `characterId`; highlight the link line for `kind==='link'` **or** a character's `relationId`; gizmo targets the primary character only (`kind==='character' ? id : null`). Absent companions ⇒ identical to today.
- **UI** (`SidePanel`): render a character window for the resolved character target and a relation window for the resolved relation target (see data-model.md derived state); each is absent when its target is absent or unresolvable. Character window keeps its current placement; relation window sits beside it.
- **Neither layer may persist Selection** (it is view-state) — unchanged from today.

## 2. Internal UI seams (not published contracts)

- `RelationChooser` (`src/ui/RelationChooser.tsx`) — props `{ model, sourceId: CharacterId, onPick(targetId: CharacterId): void, onCancel(): void }`. Renders a searchable character list excluding `sourceId` and any candidate for which `model.checkLink` shows no relation type is still available. UI-internal; not exported from `src/ui/index.ts`.
- `LinkEditor` gains: an **endpoint-picker** (choose which character, or none, is the paired companion for a scene-selected link → sets `characterId` via `selection.set`), and a **dismiss** control (relation window only). Its delete handler sets selection back to `{ kind:'character', id: <paired> }` when a paired character exists, else `{ kind:'none' }` (today it always sets `none`).
- `CharacterEditor` Relations section gains an **"Add relation"** control; relation entries call `selection.set({ kind:'character', id, relationId: link.id })` instead of `{ kind:'link', id }`.

## 3. Link-creation reuse (no new model API)

Add-relation reuses the existing defaults + duplicate-check logic (`model.addLink` with two-way / `DEFAULT_LINK_TYPE_ID` / empty summaries, guarded by `model.checkLink`) — the same helper the scene drag-intent uses (`createLinkWithDefaults` in `src/main.tsx`). If that helper is shared between the scene-drag path and the panel path, extract it without changing its behavior; surface the exhausted-pair case as an inline panel message rather than `window.alert`. **No model contract change.**

## 4. What does NOT change

Model API, `MapFile` schema, auto-save record (004), `MountScene`/`MountUI` signatures, `SceneActions`, `UIHostActions`, `SceneController` — all untouched.
