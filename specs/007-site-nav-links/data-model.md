# Phase 1 Data Model: Site Navigation Links

This feature introduces no persisted data and no change to `MapFile` or the
domain model. The only new structure is an in-memory, ui-layer constant.

## Entity: SiteDestination (ui-layer, not persisted)

A labelled external location the nav can send the user to.

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | `string` | yes | Stable key for React lists and tests (e.g. `"home"`). |
| `label` | `string` | yes | Visible text on the link (e.g. `"Home"`). Also the default accessible name. |
| `href` | `string` | yes | Absolute destination URL (e.g. the dskrybe.com homepage). Absolute so it works from any host (FR-005). |
| `ariaLabel` | `string` | no | Overrides the accessible name when the visible label alone isn't descriptive. |
| `title` | `string` | no | Optional hover tooltip. |

- **Validation / rules**: `href` is an absolute URL; `id` is unique within the
  list. These are authored constants, not user input — no runtime validation
  beyond TypeScript types is required.
- **State transitions**: none — the list is static for the life of the session.

### Initial data

```text
SITE_DESTINATIONS = [
  { id: "home", label: "Home", href: "https://dskrybe.com", ariaLabel: "Back to dskrybe.com home" }
]
```

The CharacterMap **project page** entry is intentionally absent (deferred; built
elsewhere). Adding it later is appending one `SiteDestination` object — no type or
component change (FR-007).

## Existing data this feature reads (not owned here)

- **`model.dirty: boolean`** (model/history) — whether the map has unsaved
  changes. The nav's click guard reads it exactly as `Toolbar.tsx` does today. The
  nav never mutates it.

## Not touched

`MapFile` / save schema, auto-save state (004), `Selection` view-state, host
actions, and all scene data remain unchanged.
