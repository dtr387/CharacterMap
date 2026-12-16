# Feature Specification: Site Navigation Links

**Feature Branch**: `007-site-nav-links`

**Created**: 2026-12-15

**Status**: Approved (Dawson, 2026-12-15)

**Input**: User description: "This project is now hooked into dskrybe.com as map.dskrybe.com I'd like some navigation tools for people to get back to the homepage or to the project page from this project, is that feasible?"

## Summary

CharacterMap is now hosted at `map.dskrybe.com` as part of the wider dskrybe.com
site. Today the map is a dead end: once someone is in it, there is no in-app way
back out to the rest of the site. This feature adds a lightweight, always-visible
navigation control that lets a visitor return to the dskrybe.com homepage without
reaching for the browser's back button or editing the URL.

A dedicated CharacterMap project page does not exist yet (it is being built
separately). This spec therefore ships the **homepage** link now and is designed
so a second destination (the project page) can be added later by extending a
single list of destinations — no rework of the navigation itself.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Return to the homepage (Priority: P1)

A visitor is working in CharacterMap and wants to go back to the dskrybe.com
homepage. They see a clearly labelled "home" affordance in the app, activate it,
and land on the dskrybe.com homepage.

**Why this priority**: This is the core ask — making the map a connected part of
the site rather than a dead end. A single reliable path back home delivers the
requested value.

**Independent Test**: Load `map.dskrybe.com`, locate the home affordance, activate
it, and confirm the browser navigates to the dskrybe.com homepage.

**Acceptance Scenarios**:

1. **Given** the map is open, **When** the user activates the home navigation
   control, **Then** the browser navigates to the dskrybe.com homepage.
2. **Given** the map is open, **When** the user inspects the navigation control,
   **Then** its purpose (go to homepage) is clear from its label and/or icon.

---

### User Story 2 - Navigation stays available without disrupting the map (Priority: P2)

A visitor pans, zooms, and edits the map. The navigation control remains reachable
throughout and never obscures the part of the canvas the user is working on or
intercepts map interactions.

**Why this priority**: Determines whether the navigation is actually usable in
practice. Lower priority because it is a quality constraint on Story 1 rather than
a new destination.

**Independent Test**: With the navigation visible, pan/zoom/drag nodes across the
canvas and confirm the control stays reachable and does not swallow canvas gestures
or block node interaction beneath it.

**Acceptance Scenarios**:

1. **Given** the user is panning or zooming the map, **When** the gesture passes
   under the navigation area, **Then** the gesture still reaches the map (the
   control does not hijack canvas interaction) OR the control is positioned clear
   of the canvas interaction surface.
2. **Given** the navigation is visible, **When** the user works anywhere on the
   canvas, **Then** the control does not cover content the user is editing.

---

### Edge Cases

- **Unsaved work**: Activating the link while the map has unsaved changes could
  lose work. The app warns before leaving (see FR-006).
- **Opened as a local file / not under dskrybe.com**: The app can also be run
  standalone (local save-file workflow). The homepage link is still shown in that
  case (see FR-005) and points at the public dskrybe.com homepage.
- **Embedded in an iframe**: Out of scope — the map is served as a standalone page
  at `map.dskrybe.com`, not iframed (see Assumptions).
- **Destination unavailable**: If the homepage is down, the user lands on the
  site's own error page — no special handling needed in the map.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The app MUST present a persistent, always-visible navigation
  affordance that takes the user to the dskrybe.com homepage.
- **FR-002**: The navigation control MUST communicate its destination through a
  text label, an accessible name, and/or a recognisable icon, so its purpose is
  clear without activation.
- **FR-003**: Navigation controls MUST be reachable and operable by both pointer
  and keyboard, and MUST expose accessible names to assistive technology.
- **FR-004**: Navigation controls MUST NOT obscure the primary map canvas content
  nor intercept canvas pan/zoom/drag interactions in their resting state.
- **FR-005**: The navigation MUST be shown regardless of the host the app is served
  from (including local/standalone use); it does not hide itself off-site.
- **FR-006**: Activating a navigation link while the map has unsaved changes MUST
  prompt the user to confirm leaving the site, and MUST only navigate if the user
  confirms. When there are no unsaved changes, no prompt is shown.
- **FR-007**: Destination URLs MUST be defined in a single maintainable list, so a
  further destination (e.g. the forthcoming CharacterMap project page) can be added
  later by appending to that list without changing the navigation mechanism.

### Key Entities

- **Navigation destination**: A labelled external location the user can jump to.
  Attributes: display label, accessible name/icon, target URL, relative ordering.
  Initial set: *Homepage* only. Designed to grow (project page to follow).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: From anywhere in the map, a visitor can reach the dskrybe.com
  homepage in a single interaction (one click or one keyboard activation).
- **SC-002**: The navigation control carries an accessible name and is fully
  operable by keyboard alone.
- **SC-003**: Introducing the navigation causes no regression in map interaction:
  pan, zoom, node drag, and selection behave identically with the control present
  and absent across the full canvas area.
- **SC-004**: When unsaved changes exist, 100% of link activations present a
  confirmation before navigating away; when there are none, 0% do.
- **SC-005**: A visitor unfamiliar with the app can identify how to get back to the
  main site within 5 seconds of looking at the screen.

## Assumptions

- **Scope now**: Only the **homepage** link ships in this feature. The CharacterMap
  project page is being built by another effort and is out of scope here; FR-007
  keeps adding it later a one-line change.
- **Hosting model**: The map is served as a standalone page at `map.dskrybe.com`
  and navigated to directly (not embedded in an iframe on another page).
- **Homepage URL**: The homepage destination is the site root `https://dskrybe.com`.
- **Always visible (per decision)**: The link is shown on every host, including
  local/standalone use — it does not detect origin or hide itself.
- **Unsaved-work guard (per decision)**: A confirmation is shown on navigation only
  when unsaved changes exist (standard "leave site?" guard), independent of any
  autosave behaviour.
- **Navigation placement**: A compact control (e.g. a small header element or a
  corner control) consistent with the existing CharacterMap UI style; exact visual
  design is settled at plan/implementation time within the existing design system.
- **Link behaviour**: The link navigates the current tab (standard "back to site"
  behaviour) rather than opening a new tab.
- **No authentication/session concerns**: This is a plain public-site navigation
  link; it carries no map data and requires no auth.
- **Scope boundary (out)**: No full site menu, breadcrumb trail, search, or any
  dskrybe.com-side changes — only the in-map link back out.
