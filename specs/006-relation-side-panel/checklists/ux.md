# Interaction/UX Requirements Quality Checklist: Add Relations & Side-by-Side Relation Editing

**Purpose**: Validate that spec 006's interaction/UX requirements are complete, clear, consistent, and measurable — i.e. ready to implement without a worker having to guess. This tests the *requirements writing*, not the eventual code.
**Created**: 2026-07-18
**Feature**: [spec.md](../spec.md)
**Focus**: Interaction/UX rigor · **Depth**: Standard review gate

## Requirement Completeness

- [x] CHK001 - Are requirements defined for every entry point that opens a relation window (from the Relations list, from "Add relation", from a scene link click)? [Completeness, Spec §US1/§US2/§FR-009]
- [x] CHK002 - Is the existence and behavior of a "dismiss relation window" control specified as distinct from deleting the relation? [Completeness, Spec §US3 sc.3/§FR-006]
- [ ] CHK003 - Are requirements defined for how the "Add relation" character chooser is opened, filtered, and cancelled (not just that it exists)? [Completeness, Spec §FR-001/§FR-002]
- [ ] CHK004 - Is the on-screen ordering of the two windows (which side the character vs relation window occupies) explicitly specified, or only "beside"? [Gap, Spec §FR-004]
- [x] CHK005 - Are requirements defined for the scene highlight while a pair is open (is the open relation's line and/or the paired node visibly identified)? [Gap, Spec §US2 sc.2]

## Requirement Clarity

- [ ] CHK006 - Is "next to the character window" pinned to a defined position/side rather than left to interpretation? [Clarity, Spec §FR-004]
- [ ] CHK007 - Is the point at which the narrow-viewport overlay engages defined, or left as the unquantified "cannot fit"? [Ambiguity, Spec §FR-010]
- [ ] CHK008 - Is the chooser's find-by-name interaction specified concretely (type-to-filter vs scroll-only)? [Clarity, Spec §FR-002]
- [x] CHK009 - Is "both fully visible and usable at once" defined precisely enough to judge (e.g. neither window occluding the other's controls)? [Clarity, Spec §FR-004/§SC-002]

## Requirement Consistency

- [x] CHK010 - Are the "Add relation" defaults (two-way, starter type, empty summaries) stated consistently with the drag-to-link defaults they mirror? [Consistency, Spec §FR-003]
- [x] CHK011 - Is the reversal of the spec-001 "one panel: node or link, never both" rule stated explicitly, with no remaining requirement still assuming a single panel? [Conflict, Spec §Key Entities]
- [ ] CHK012 - Do the scene-click endpoint-pick requirements (FR-009) stay consistent with "at most one relation window" (FR-005) — is it impossible to end up with two character windows or two relation windows? [Consistency, Spec §FR-005/§FR-009]
- [x] CHK013 - Are the US3 swap/close transitions consistent with the paired selection states in Key Entities (every transition lands in a representable state)? [Consistency, Spec §US3/§Key Entities]

## Scenario Coverage (transitions)

- [x] CHK014 - Are requirements defined for every close/swap trigger: switch relation, switch character, dismiss, clear selection, delete relation, delete character? [Coverage, Spec §US3/§FR-006/§FR-008]
- [x] CHK015 - Is behavior specified when the character paired via a scene-clicked link's endpoint pick is later deleted while the relation window stays open (FR-008 names the *selected* character — is the link-primary case covered)? [Coverage, Gap, Spec §FR-008]
- [x] CHK016 - Are requirements defined for undo/redo while a pair is open (e.g. undo of an add-relation closing its window)? [Coverage, Spec §Edge Cases]
- [x] CHK017 - Is the interaction with the "other" character named in an open relation specified (does acting on it become a new primary selection)? [Coverage, Spec §Edge Cases/§US3 sc.2]

## Edge Case Coverage

- [ ] CHK018 - Does the spec (not only the plan/data-model) state how a stale or invalid companion id renders (relation/character no longer resolvable)? [Gap, Spec §Edge Cases]
- [x] CHK019 - Is the empty-Relations case (selected character with zero relations but other characters exist) distinguished in requirements from the only-one-character case? [Coverage, Spec §US1 sc.4]
- [ ] CHK020 - Are requirements defined for reaching or interacting with the 3D scene while the windows overlay it on a narrow viewport? [Gap, Spec §FR-010]

## Acceptance Criteria Quality & Measurability

- [x] CHK021 - Can "both windows visible at the same time" (SC-002) be objectively verified as written? [Measurability, Spec §SC-002]
- [ ] CHK022 - Is SC-006's "noticeably fewer actions" expressed measurably, or does "noticeably" remain unquantified? [Ambiguity, Spec §SC-006]
- [ ] CHK023 - Is "usable" for the overlaid windows (FR-010) given an objective acceptance criterion? [Acceptance, Spec §FR-010]

## Notes

- Items are questions about the *requirements*, answerable yes/no by reading the spec. A "no" means the spec should be tightened (or the gap consciously deferred) before implementation — not that code is wrong.
- **Disposition (lead pass, 2026-07-18):** 13/23 pass, 10 unchecked.
  - **Fixed in spec**: CHK005 (added FR-011 requiring the paired scene highlight; US2 sc.2 updated) and CHK015 (extended FR-008 + the deletion edge case to cover a link-paired character).
  - **Consciously deferred to the plan phase** (already resolved in plan.md/data-model.md; not spec-level requirements): CHK004/CHK006 window ordering, CHK007 overlay threshold, CHK008 chooser filter interaction, CHK012 "at most one character window" (no conflict, just not explicitly bounded in the spec), CHK018 stale-companion-id rendering (in data-model.md), CHK020 scene reachability under overlay.
  - **Accepted soft acceptance wording**: CHK022 ("noticeably fewer actions") and CHK023 ("usable") stay qualitative — verified by demonstration in the quickstart walks rather than a hard metric, consistent with prior specs' UX criteria.
  - Nothing outstanding blocks implementation.
