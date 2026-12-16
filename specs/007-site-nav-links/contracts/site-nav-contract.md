# Contract: Site Navigation (ui-internal)

This feature adds **no cross-layer contract change** (no `Selection`, host-action,
or `MapFile` edit). The surfaces below are internal to the ui layer; they are
documented so the worker and reviewer agree on shape and behaviour.

## 1. `SiteDestination` + `SITE_DESTINATIONS` (`src/ui/siteDestinations.ts`)

> Module name is `siteDestinations.ts` (not `siteNav.ts`) so it does not collide
> with the `SiteNav.tsx` component on case-insensitive (macOS) filesystems.

```ts
export interface SiteDestination {
  id: string;        // unique, stable (e.g. "home")
  label: string;     // visible link text
  href: string;      // absolute URL
  ariaLabel?: string;// accessible name override
  title?: string;    // optional tooltip
}

export const SITE_DESTINATIONS: readonly SiteDestination[];
```

**Obligations**
- The list contains the homepage entry now; additional entries may be appended
  without changing the type or `SiteNav`.
- `href` values are absolute URLs.

## 2. `<SiteNav>` component (`src/ui/SiteNav.tsx`)

```ts
function SiteNav(props: {
  model: CharacterMapModel;     // read-only; used only for model.dirty
  destinations?: readonly SiteDestination[]; // defaults to SITE_DESTINATIONS; injectable for tests
}): JSX.Element
```

**Behavioural contract**
- Renders one `<a href={d.href}>` per destination, in list order.
- Each anchor's accessible name is `ariaLabel ?? label`; `title` is applied when
  present.
- Anchors target the current tab (no `target="_blank"`).
- `onClick(event)`: if `model.dirty` is `true`, call `window.confirm(UNSAVED_WARNING)`;
  if the user cancels, call `event.preventDefault()` (navigation is suppressed).
  If `model.dirty` is `false`, do nothing special (the anchor navigates normally).
- The component renders unconditionally — it does **not** branch on
  `window.location` / origin (FR-005).
- The component performs no canvas event handling and attaches no listeners to
  the canvas (FR-004).

`UNSAVED_WARNING` is the same message constant already used by `Toolbar.tsx`
(shared, not duplicated).

## 3. `Toolbar` integration (`src/ui/Toolbar.tsx`)

- Renders `<SiteNav model={model} />` at the start of `cm-toolbar`, separated from
  the file controls by an existing `cm-toolbar-sep`.
- The unsaved-changes rule (`model.dirty` → `window.confirm`) has a single
  definition shared between the Toolbar's New/Open handlers and `SiteNav` (lift a
  `confirmDiscard(model)` helper or equivalent), so the behaviour cannot drift.

## 4. What stays frozen

`src/model/**`, `src/scene/**`, `src/app/types.ts` (`Selection`),
`src/ui/hostActions.ts`, and the save schema are **not** modified by this feature.
