# Data Model: Add Relations & Side-by-Side Relation Editing

**Feature**: 006-relation-side-panel | **Date**: 2026-07-18

**No saved-data changes.** The `MapFile` schema, every model entity (Character, RelationType, Link, CameraState), model APIs, and the auto-save record (spec 004) are all untouched. Saved and auto-saved maps need no migration. The only change is to **view-state** — the in-memory `Selection` that the panel and scene read, which is never persisted.

## Selection (view-state contract — extended)

`src/app/types.ts`, consumed by the scene (highlight) and UI (panel). Not part of the saved document.

**Before:** `{ kind:'none' } | { kind:'character'; id } | { kind:'link'; id }`

**After:**

| Variant | Fields | Meaning |
|---|---|---|
| `none` | — | Nothing selected; both windows closed |
| `character` | `id: CharacterId`, `relationId?: LinkId` | Character selected (primary). If `relationId` is set, that relation opens beside it |
| `link` | `id: LinkId` | Link selected (primary, e.g. scene-clicked), shown alone |

Rules:
- **At most one relation window and at most one character window** are ever derivable from a Selection (FR-005) — the shape makes >1 of either unrepresentable.
- **A link is only ever shown alone** (spec 006 clarification 2026-07-19 / FR-009a): the relation window's "Show beside" picker opens an endpoint by making that character the *primary* (`character` + `relationId`), so there is no link-with-companion state — the paired character always carries the gizmo.
- **`relationId` absent ⇒ pre-006 behavior** (single window, single highlight): fully backward compatible.
- **`relationId` is validated on read**: one that no longer resolves (deleted, or not actually a relation of the character) renders as no companion — mirroring the existing `getCharacter`/`getLink` null-guards in SidePanel. No invalid state is persisted because Selection is never persisted.

## Derived UI state (not stored)

| Derived value | Source | Used by |
|---|---|---|
| character window target | `kind==='character' ? id : undefined` | SidePanel character slot; scene node highlight |
| relation window target | `kind==='link' ? id : relationId` | SidePanel relation slot; scene link highlight |
| gizmo target | primary character only (`kind==='character' ? id : null`) | scene gizmo |
| add-relation candidates | `model.characters` minus self minus fully-linked pairs (`model.checkLink`) | RelationChooser |

## Transitions

See plan.md "Selection transitions" for the full list (open relation, swap, switch character, dismiss, clear, scene-click endpoint pick, delete). All are pure `SelectionStore.set` calls; no model mutation is required to open/close/swap windows (creating a relation via Add-relation is the one path that also mutates the model, using the existing `addLink`).
