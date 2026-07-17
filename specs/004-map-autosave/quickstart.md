# Quickstart Validation: Map Auto-Save & Session Restore

**Feature**: 004-map-autosave | **Date**: 2026-07-16

How to prove the feature works, per constitution V (verify in the running app) plus deterministic unit coverage. References: [spec.md](./spec.md) acceptance scenarios, [contracts/autosave.md](./contracts/autosave.md), [data-model.md](./data-model.md).

## Prerequisites

```bash
npm install        # picks up the new fake-indexeddb dev-dependency
npm test           # Vitest: model markDirty, autosave store, jsdom notice test
npm run dev        # app on the Vite dev server (window.cm handle available)
```

## Unit/component gates (must pass before end-to-end)

| Suite | Env | Covers |
|---|---|---|
| `src/model/MapDocument.test.ts` (markDirty cases) | node | contract change 1: sets `dirty`, idempotent, no history entry |
| `src/app/autosave.test.ts` | node + fake-indexeddb + fake timers | debounce ≤ 2s bound, attach-snapshot on swap (FR-004), corrupt-record discard (FR-006), dirty round-trip (FR-008), write-failure → `inactive` → recovery (FR-007), never throws into caller (FR-005) |
| `src/ui/App.autosave.test.tsx` | jsdom | notice shows once on `active→inactive`, dismissible, non-blocking, absent when source omitted (SC-005) |

## End-to-end walks (`verify` skill, headless Chrome against `npm run dev`)

> **Async boot note**: startup now awaits the session load, so `window.cm` appears later than pre-004 builds. Every walk must poll/wait for `window.cm` (app-ready) before driving the page — do not grab it immediately after navigation.

**E2E-1 — Restore round trip (US1 / SC-001, SC-002)**
1. Fresh profile → app shows empty map (US1 scenario 3).
2. Create 2 characters (one with an uploaded picture), link them, add a custom relation type, orbit the camera.
3. Wait ~2 s (SC-002 window), reload the page.
4. **Expect**: identical map — names, picture, link type/direction, custom type present, camera view unchanged (query `window.cm.model.toFile()` and compare to pre-reload snapshot; camera equality included). `model.dirty === true` (FR-008: never exported).
5. Edit again, reload again → edit present (US1 scenario 2: restore is not one-shot).
6. Click **Save** (export download), then reload without further edits. **Expect**: map restores with `model.dirty === false` — no unsaved-changes indicator (spec "export, then close" edge case; exercises the `saved-state-changed` event).

**E2E-2 — Replacement semantics (US2 / FR-004)**
1. With E2E-1's map restored, click **New**, accept the unsaved-changes confirm.
2. Reload. **Expect**: empty starter map, not the old one (US2 scenario 1).
3. Load a saved `.charactermap.json` via **Open**, reload. **Expect**: the loaded map returns (US2 scenario 2).
4. Click **New** but cancel the confirm, reload. **Expect**: current map still restored (US2 scenario 3).

**E2E-3 — Degradation notice (US3 / FR-007, SC-005)**
1. Force IndexedDB failure via a page **init script** injected before any app script runs (the verify tooling's evaluate-on-new-document mechanism): stub `indexedDB.open` to return a request that fires `onerror`. No product code or dev-only hook is needed.
2. Make an edit. **Expect**: exactly one dismissible notice recommending export; editing, Save (export), and Open all still work (US3 scenarios 1–2).
3. Restore IndexedDB, make an edit. **Expect**: no new notice; reload shows the latest map (US3 scenario 3).

**E2E-4 — Corrupt session (FR-006)**
1. Via DevTools console, overwrite the `autosave/"session"` record with garbage (`{ file: { version: 99 } }`).
2. Reload. **Expect**: app opens with a fresh empty map, no crash; reload again → still fresh (record was discarded, not retried).

**Performance spot-checks**: E2E-1 restore is visible/interactive ≤ 3 s (SC-004); during a continuous node drag, frame pacing shows no periodic stalls attributable to auto-save (SC-003 — eyeball via DevTools performance trace while the debounce fires).

**Multi-tab edge case** (spec Edge Cases): satisfied by design, not by test — the session is one record written by atomic IndexedDB `put`s, so concurrent tabs can only produce last-writer-wins, never a torn record (research.md R1). Reviewers should confirm the implementation keeps the single-`put` shape rather than multi-record writes.

## Sign-off checklist

- [ ] `npm test` green (all three suites above)
- [ ] E2E-1 … E2E-4 walked in the running app via `verify`
- [ ] `npm run build` + `tsc --noEmit` clean
- [ ] Lead code review on the worker's `feat/*` branch
- [ ] Dawson approval for merge to main
