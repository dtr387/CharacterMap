# Quickstart Validation: Add Relations & Side-by-Side Relation Editing

**Feature**: 006-relation-side-panel | **Date**: 2026-07-18

Validation per constitution V. References: [spec.md](./spec.md) acceptance scenarios, [contracts/selection-contract.md](./contracts/selection-contract.md), [data-model.md](./data-model.md).

## Prerequisites

```bash
npm install
npm test           # Vitest incl. new RelationChooser / SidePanel / LinkEditor suites
npm run dev -- --port 5401 --strictPort
```

> Boot is async since spec 004 — poll for `window.cm` before driving. `window.cm` exposes `{ model, selection, controller, sceneController }`.

## Unit/component gates (jsdom)

| Suite | Covers |
|---|---|
| `src/ui/RelationChooser.test.tsx` | filters by name; excludes self; excludes candidates whose every relation type is already used; `onPick`/`onCancel` fire correctly |
| `src/ui/SidePanel.test.tsx` | paired render (character + relation windows both present for a `character`+`relationId` selection); swap-on-select replaces only the relation window; switch-character drops the companion; clear closes both; stale companion id renders as no companion |
| `src/ui/LinkEditor.test.tsx` | endpoint-picker sets `characterId`; dismiss closes relation window (relation preserved); delete returns to the paired character when present, else `none` |
| Existing suites | spec-003 popover/Escape and all prior tests keep passing (FR-009 / SC-005) |

## End-to-end walks (`verify` skill)

**W1 — Add relation from the panel, no canvas interaction (US1 / SC-001, SC-006)**
1. Create 3 characters via `window.cm.model`. Select one.
2. Click "Add relation"; in the chooser, confirm the selected character is absent from the list; pick another by name.
3. **Expect**: a new link exists (`model.links`), it uses drag defaults (two-way, starter type, empty summaries), and its editor opens beside the character — all with **zero** mouse events on the 3D canvas.
4. Exhausted-pair: give two characters a relation of every type; open "Add relation" → that candidate is excluded/blocked with an inline message (no `window.alert`).
5. Only-one-character map → "Add relation" is disabled/hidden with a hint.

**W2 — Edit a relation beside the character (US2 / SC-002)**
1. Select a character with ≥1 relation; click a relation entry.
2. **Expect**: both the character window and the relation editor are present in the DOM simultaneously, showing correct distinct content; the 3D scene highlights both the node and the relation line.
3. Edit the relation's type/direction → the character's Relations list entry updates while both windows stay open; edit the character's name → reflected wherever shown.
4. Delete the relation from its editor → relation window closes, character window remains, relation gone from the list.

**W3 — Swap / close transitions (US3 / SC-003, SC-004)**
1. With a relation open beside a character, click a different relation → exactly one relation window, now showing the second; character window unchanged.
2. Select a different character → relation window closes; new character window shown, no relation window until one is opened.
3. Dismiss the relation window (without deleting) → relation window closes, character stays selected, relation still exists.
4. Clear selection (empty space) → both windows close.
5. Undo an add-relation while its window is open → the relation window closes (relation no longer exists), no stale editor.

**W4 — Scene-clicked link endpoint pick (US2 sc.5 / FR-009)**
1. Click a link directly in the 3D scene → relation editor opens.
2. Use the endpoint-picker to choose one endpoint → that character's window appears beside the relation; choose "none" → only the relation window; choose the other endpoint → the other character's window. Editing the relation behaves identically to the panel-opened case.

**W5 — Narrow-viewport overlay (FR-010)**
1. Shrink the window so character + relation windows + scene can't all fit.
2. **Expect**: both windows keep their size and overlay the scene (scene remains full-width behind them, not shrunk); both windows fully usable.

**W6 — Regression (SC-005)**: spec-001/003 relation flows — drag-to-link in 3D, select a link in the scene, edit and delete a relation, edit a character — all behave as before. `npm run build` + `npx tsc --noEmit` clean.

## Sign-off checklist

- [ ] `npm test` green (new suites + existing intact)
- [ ] W1–W6 walked via `verify`; two-window layout and paired highlight eyeballed by Dawson
- [ ] `npm run build` + `tsc --noEmit` clean
- [ ] Lead code review on the worker branch(es)
- [ ] Dawson approval for merge to main
