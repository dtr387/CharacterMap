# Data Model: Interaction QOL

**Feature**: 005-interaction-qol | **Date**: 2026-07-16

**No data-model changes.** All four stories are presentation and input-mapping only: the `MapFile` schema (v2), every model entity (Character, RelationType, Link, CameraState), the auto-save record (spec 004), and all model APIs are untouched. Saved and auto-saved maps need no migration and remain byte-compatible in both directions.

## Derived state (not stored)

| Derived value | Source | Used by |
|---|---|---|
| **Node form** (`orb` \| `card`) | `character.picture === undefined` → orb; otherwise card | Scene node builder only (spec US4). Never persisted — a map file has no "form" field; old files render orbs for picture-less characters automatically (FR-008) |
| **Effective glow color** | existing `effectiveGlowColor` helper (spec 002) | Orb disc, link ring, and flare tint — reused unchanged |

## Form transitions (scene-internal)

```text
picture added   (character-updated event) : orb  → card   — rebuild node meshes in place
picture removed (character-updated event) : card → orb    — rebuild node meshes in place
```

Position, selection, links, and gizmo attachment are properties of the node group, not the form — they survive rebuilds untouched (US4 scenario 3).

## Scene constants (tuning values, not data)

`BORDER_ZONE_OUT / BORDER_ZONE_IN / BORDER_MIN_WORLD_THICKNESS` double per research.md R3, and orb disc/ring radii are added beside them in `src/scene/constants.ts`. These are compile-time presentation constants with no persistence or contract surface.
