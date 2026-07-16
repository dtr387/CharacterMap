# Research: Map Auto-Save & Session Restore

**Feature**: 004-map-autosave | **Date**: 2026-07-16

All Technical Context unknowns resolved below. No NEEDS CLARIFICATION markers remain.

## R1 — Storage mechanism

**Decision**: IndexedDB — one database (`charactermap`), one object store (`autosave`), one record under a fixed key.

**Rationale**: The approved spec requires full parity with file export ("any map that can be built and exported to a file MUST also be preservable, embedded pictures included"). Pictures are embedded as ≤512×512 JPEG/PNG data URIs (~30–80 KB each), so realistic maps reach single-to-low-double-digit megabytes.
- `localStorage` is capped at ~5 MB per origin (and stores UTF-16 strings, roughly doubling base64 payload cost in some engines) — it cannot honor full parity. Its writes are also synchronous on the main thread, which conflicts with FR-005/SC-003 (no interaction stutter).
- IndexedDB quotas are disk-proportional in all three target browsers (Chrome/Firefox: typically ≥ hundreds of MB up to GBs; Safari: ~1 GB order before prompting) and writes are asynchronous.
- A single-record `put` is atomic, which directly satisfies the multi-tab edge case (last writer wins; no torn state).

**Alternatives considered**:
- `localStorage` — rejected: quota and synchronous writes, as above.
- Origin Private File System (OPFS) — larger quotas too, but a newer API with more Safari friction and no benefit over IndexedDB for a single JSON blob.
- Cache API — designed for request/response caching; semantically wrong fit.
- Splitting pictures out of the JSON into separate records — unnecessary complexity at these payload sizes; revisit only if profiling shows serialization cost (out of current scope).

## R2 — Write scheduling (SC-002 ≤ 2 s, SC-003 no jank)

**Decision**: Trailing-edge debounce of ~1 s over model `subscribe` events (including `camera-changed`), plus a best-effort flush on `pagehide` and `visibilitychange → hidden`. On `attach` (boot, restore, or document swap) write one immediate snapshot.

**Rationale**: Model listeners fire synchronously on every mutation; a drag or orbit emits streams of events, so per-event writes would serialize the map dozens of times per second. A 1 s trailing debounce caps work at ~1 serialize+write per idle second (well inside the 2 s bound), and the `pagehide` flush covers "edit, then immediately close the tab". `toFile()` is a synchronous deep copy — cheap at realistic sizes — while the IndexedDB `put` is async, so nothing blocks the frame. The immediate write on attach is what repoints the session at a fresh/loaded map (FR-004) even though such a map starts non-dirty.

**Alternatives considered**:
- Write on every event — rejected: wasteful, jank risk during drags.
- Long interval timer (e.g. 10 s) — rejected: violates SC-002.
- Web Worker serialization — unnecessary for current payloads; noted as a future escape hatch if `toFile()` ever profiles hot.
- `beforeunload` flush — `pagehide` is the more reliable modern signal (fires on bfcache navigations too); IndexedDB writes started in `pagehide` generally complete, and the debounce window means at most ~1 s of work is ever pending.

## R3 — Eviction & storage persistence

**Decision**: Call `navigator.storage.persist()` once at boot, best-effort; ignore the boolean result beyond logging. Treat eviction as the already-specified "session missing" case (fresh start) — no extra handling.

**Rationale**: Browsers may evict origin storage under pressure ("best-effort" mode). `persist()` upgrades the origin to persistent storage where granted (Chrome grants heuristically, Firefox may prompt, Safari ignores). The spec already treats auto-save as a safety net, not a guarantee (Assumptions: private browsing may not persist), so a denied request needs no UI.

**Alternatives considered**: Surfacing eviction risk to the user — rejected as noise; the FR-007 notice covers actual failure, and export remains the durable path.

## R4 — Testing IndexedDB in Vitest

**Decision**: Add `fake-indexeddb` as a dev-dependency; autosave store unit tests run in the node environment importing `fake-indexeddb` explicitly (no global auto-setup), with Vitest fake timers driving the debounce. Failure paths are tested by injecting a store factory whose `put`/`open` rejects.

**Rationale**: Constitution: model/app logic tests run in node. `fake-indexeddb` is the de-facto standard in-memory IndexedDB (pure JS, no browser), works under node ≥18 (relies on `structuredClone`, available). Explicit import per test file keeps the global environment clean, matching the project's per-file jsdom opt-in convention.

**Alternatives considered**:
- jsdom's IndexedDB — jsdom does not ship one; it would use fake-indexeddb anyway.
- Testing only through the real browser via the `verify` skill — rejected as the sole strategy: debounce/failure/corrupt-record logic needs deterministic unit coverage; `verify` walks the happy paths end-to-end (constitution V) on top.

## R5 — Restoring the "unsaved changes" state (FR-008)

**Decision**: Persist `dirty: boolean` alongside the `MapFile` in the autosave record; add a `markDirty()` method to the `CharacterMapModel` contract (mirror of existing `markSaved()`), called by the app layer after a successful restore of a dirty session.

**Rationale**: `loadMap()` intentionally yields a non-dirty document (correct for file opens). A restored never-exported map must still warn before New/Load discards it (FR-008). The dirty bit is a property of the session, so it lives in the autosave record; re-arming it needs one pure, additive model mutation. `markDirty()` sets the flag and (like `markSaved()`) does not touch undo history.

**Alternatives considered**:
- Tracking "restored dirty" in the app/UI layer outside the model — rejected: the Toolbar's unsaved-warning reads `model.dirty`; a parallel source of truth invites drift.
- Making `loadMap` accept a dirty option — rejected: widens a shared load path for a niche caller; a separate mutation is smaller and self-describing.

## R6 — Safari-specific behavior

**Decision**: No special-casing beyond the existing failure path: any error opening the DB or writing flips status to `inactive` (one-time notice) and the app continues.

**Rationale**: Current desktop Safari supports IndexedDB adequately; historical quirks (lazy first-open delays in old versions, ITP seven-day eviction for rarely-visited sites) either predate the support target or are covered by R3's "eviction = fresh start" stance. Private browsing in modern Safari exposes IndexedDB but drops it when the window closes — acceptable per spec Assumptions.

**Alternatives considered**: Open-timeout watchdogs and Safari UA sniffing — rejected: complexity without a demonstrated failure on target versions; the generic failure path already degrades gracefully.
