# Feature Specification: Map Auto-Save & Session Restore

**Feature Branch**: `004-map-autosave`

**Created**: 2026-07-16

**Status**: Approved (Dawson, 2026-07-16)

**Input**: User description: "I'd like it if CharacterMap can store in local storage the state of the map as sort of an auto-save feature. Let a user come back to their character map they forgot to export and still be where they were as long as they don't create a new map or something along the lines."

## Clarifications

### Session 2026-07-16

- Q: How large a map must auto-save protect, given picture-heavy maps can exceed the ~5MB quota of simple key-value browser storage? → A: Full parity — auto-save must handle any map the app can hold, including all embedded pictures (same ceiling as file export); degradation is reserved for genuinely exceptional cases (storage unavailable, full disk, browser eviction).
- Q: When a user returns with a preserved session, how should the app bring the map back? → A: Silent automatic restore — the app opens directly into the preserved map with no prompt; starting fresh is done via the existing "New map" action.
- Q: After a user confirms "New map" or loads a file, should the previous auto-saved map be recoverable at all? → A: No backup — confirming the unsaved-changes warning is the point of no return; the replaced map is unrecoverable unless it was exported.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Return to an unsaved map (Priority: P1)

A user spends time building a character map, closes the browser tab (or the browser crashes) without exporting the map to a file, and later reopens CharacterMap. The map is exactly as they left it — characters, relationships, relation types, and camera view — with no action required on their part.

**Why this priority**: This is the core value of the feature. Losing an unsaved map is the single worst experience the app can inflict; recovering it silently converts a catastrophic loss into a non-event.

**Independent Test**: Build a small map, close the tab without exporting, reopen the app, and confirm the map (including the camera view) is restored as it was.

**Acceptance Scenarios**:

1. **Given** a map with characters, links, and custom relation types, **When** the user closes the tab and reopens the app, **Then** the full map is restored — every character (with pictures and descriptions), every link (type, direction, summaries), every relation type, and the camera position/orbit target.
2. **Given** a restored session, **When** the user continues editing, **Then** subsequent changes keep being preserved the same way — restore is not a one-shot event.
3. **Given** a fresh browser with no prior session, **When** the user opens the app, **Then** they get the normal empty new-map experience with no restore attempt or error.
4. **Given** an in-progress edit session, **When** the browser or tab is terminated abruptly (crash, forced close) shortly after the last change, **Then** on next open the map reflects that last change (within the auto-save latency defined in SC-002).

---

### User Story 2 - Deliberately starting over replaces the session (Priority: P2)

A user with an auto-saved map decides to start a new map (or load a map from a file). The app treats this as a deliberate replacement: the auto-saved session now tracks the new/loaded map, and the previous map is no longer restorable — which is why the existing unsaved-changes warning must fire first.

**Why this priority**: Without correct replacement semantics, auto-save either resurrects maps the user intentionally discarded or silently drops the map they just loaded. It defines the boundary of the P1 behavior.

**Independent Test**: With an auto-saved map present, choose "New map", confirm the unsaved-changes warning, close and reopen the app, and confirm the empty new map (not the old one) is what returns.

**Acceptance Scenarios**:

1. **Given** an auto-saved map with unsaved changes, **When** the user chooses "New map" and confirms the unsaved-changes warning, **Then** the auto-saved session becomes the new empty map; reopening the app later restores the empty map, not the old one.
2. **Given** an auto-saved map, **When** the user loads a map from a JSON file (confirming any warning), **Then** the auto-saved session becomes the loaded map, and future edits to it continue to be preserved.
3. **Given** the unsaved-changes warning for "New map" or "Load", **When** the user cancels, **Then** the current map and its auto-saved session are untouched.

---

### User Story 3 - Auto-save degrades gracefully when it can't work (Priority: P3)

A user works in a browser context where local persistence genuinely cannot function — storage disabled (e.g. private browsing), a full disk, or the browser evicting stored data under pressure. The app keeps working normally; it tells the user, once and unobtrusively, that auto-save is not protecting them and that exporting to a file is their safety net. These are exceptional conditions: ordinary picture-heavy maps are within auto-save's capacity (see FR-001) and never trigger this path.

**Why this priority**: Failure handling doesn't add value on its own, but silent auto-save failure is worse than no auto-save — users would rely on protection they don't have.

**Independent Test**: Simulate storage being full or unavailable, make an edit, and confirm the app continues working and shows a single non-blocking notice that auto-save is inactive.

**Acceptance Scenarios**:

1. **Given** a browser whose available storage genuinely cannot hold the map (e.g. full disk), **When** an auto-save attempt fails, **Then** editing continues unaffected and the user sees one non-blocking notice explaining auto-save is not keeping up and recommending a file export.
2. **Given** a browser context where local storage is unavailable, **When** the app starts, **Then** it functions fully as it does today (manual export/load), with a single unobtrusive indication that auto-save is unavailable.
3. **Given** auto-save previously failed due to size, **When** the user shrinks the map (e.g. removes characters/pictures) and a subsequent auto-save succeeds, **Then** protection resumes without any user action and the notice does not reappear.

---

### Edge Cases

- **Corrupt or incompatible stored session**: if the stored session fails validation (corrupted data, or written by an incompatible future version), the app starts with a fresh map rather than crashing or half-loading; the invalid session must not be re-restored on every launch.
- **Older stored session after an app update**: a session written under an older schema version migrates on restore, exactly as file loads do (the persistence schema is already versioned).
- **Multiple tabs open at once**: each tab auto-saves the map it is editing; the most recently saved state wins. No cross-tab merging or locking is required, but one tab must never corrupt the stored session into an unloadable state.
- **Restore of a large map**: restoring must not leave the user staring at a blank scene wondering whether the app is empty or loading (see SC-004).
- **Pictures**: embedded pictures are part of map state and must survive the save/restore round trip, subject to the size limits in User Story 3.
- **Export, then close**: a user who exports to a file and closes without further edits must, on return, find the restored map in its "saved" state — the session must not claim unsaved changes that were in fact exported.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST automatically preserve the complete current map state on the user's device as the user works, without any user action. "Complete map state" means everything the existing JSON file export captures: characters (name, picture, description, position), relation types, links (type, direction, per-direction summaries), and camera position + orbit target. Auto-save capacity MUST match the app's own ceiling: any map that can be built and exported to a file MUST also be preservable, embedded pictures included.
- **FR-002**: On startup, the system MUST detect a previously preserved session and restore it automatically, placing the user back in their map (including camera view) with no prompts or extra steps. If no session exists, startup behaves exactly as today (empty new map with starter relation types).
- **FR-003**: Auto-save MUST capture changes promptly: any user-visible change to the map (create/edit/delete of characters, links, relation types; node moves) MUST be preserved within the latency bound in SC-002, and MUST NOT be lost by closing the tab immediately after the change settles.
- **FR-004**: "New map" and "Load from file" MUST replace the preserved session with the new/loaded map (after the existing unsaved-changes warning). The previously preserved map is thereafter unrecoverable through the app; cancelling the warning leaves both the current map and the preserved session untouched.
- **FR-005**: Auto-save MUST never interfere with editing: saving happens in the background, MUST NOT block or visibly stutter interaction with the scene or panels, and a failed save MUST NOT affect the in-memory map.
- **FR-006**: A preserved session that fails validation on restore MUST be discarded safely: the app starts with a fresh map, does not crash or partially load, and does not retry the broken session on subsequent launches. Restoring MUST apply the same schema validation and version migration as file loads.
- **FR-007**: When auto-save cannot function (storage unavailable, disk full, or similar exceptional conditions), the system MUST inform the user once via a non-blocking notice that recommends exporting to a file, MUST keep all other functionality working, and MUST resume auto-save automatically if the condition clears.
- **FR-008**: Auto-save is a session-continuity mechanism, not a replacement for file export: the existing Save (export) flow and its unsaved-changes semantics MUST remain unchanged. Restoring a session restores its "unsaved changes" status as well — a restored, never-exported map still warns before being discarded.

### Key Entities

- **Preserved session**: a single stored snapshot of the complete current map state plus the schema version it was written under. Exactly one exists per browser profile; it always represents "the map the user was last working on" and is overwritten in place as the user works.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A user who builds a map, closes the browser without exporting, and returns finds 100% of their map content (characters, pictures, links, types, camera view) intact, for any map the app can hold — embedded pictures included.
- **SC-002**: Any completed edit is preserved within 2 seconds of the user finishing it; closing the tab after that window loses nothing.
- **SC-003**: Auto-save causes no perceptible interaction hitch: scene interaction (dragging, orbiting) remains smooth while auto-save runs, even for large picture-heavy maps.
- **SC-004**: On return, a preserved map of typical size (≤ 50 characters with pictures) is visible and interactive within 3 seconds of the app loading.
- **SC-005**: In storage-unavailable or over-quota conditions, users can still perform every existing operation (edit, export, load), and 100% of such sessions surface the "auto-save inactive" notice exactly once rather than repeatedly.

## Assumptions

- **Automatic, prompt-free restore** was confirmed in clarification (no "Restore previous session?" prompt, no banner). The unsaved-changes warning on New/Load remains the guard against accidental loss.
- **Single preserved session** per browser profile is sufficient — the feature protects "the map I was working on", not a gallery of past maps. Multiple named auto-saves, session history, and undo across sessions are out of scope.
- **Replacement semantics**: confirmed in clarification — "New map" and "Load file" repoint the session at the new map, with no backup of the replaced one. No separate "clear auto-save" control or "recover previous map" action is needed.
- **Storage medium**: the browser's built-in per-origin persistence (per the project constraint of no backend). Per the full-parity clarification, the plan must select a storage mechanism whose quota comfortably holds picture-heavy maps (i.e. large-quota origin storage such as IndexedDB, not the ~5MB simple key-value store), and whose writes are asynchronous so saving cannot stutter the scene (FR-005).
- **Same-device, same-browser scope**: sessions do not roam across devices, browsers, or profiles, and private-browsing sessions may not persist after the window closes — both acceptable for an auto-save safety net.
- **Reuse of the existing persistence schema**: the preserved session uses the same versioned map schema as file export/load (spec 001), so validation and migration behavior is inherited rather than invented.
- **Undo history and UI selection state are not preserved** — only the map content and camera view. Restoring with an empty undo stack is acceptable.
