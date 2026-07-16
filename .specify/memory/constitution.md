# CharacterMap Constitution

The non-negotiable principles governing how CharacterMap is built. Spec Kit
artifacts (spec, plan, tasks) and any implementation must conform to these.
The repo-root `CLAUDE.md` is the authoritative operational restatement of the
workflow rules below; if the two ever diverge, reconcile them deliberately.

## Core Principles

### I. Spec-First (NON-NEGOTIABLE)
No implementation without an approved spec. Every task begins as a spec authored
collaboratively with Dawson and is actionable only once he has approved it
(`Status: Approved`). Ambiguity is resolved in the spec — during authoring, not
during implementation. Workers implement only what an approved spec covers; if a
spec is unclear or incomplete, stop and escalate to the lead rather than
improvise or expand scope.

### II. Human Approval Gates
Dawson approves specs before implementation and approves every merge into the
main branch. Deleting files and merging to main require his explicit approval,
even when the change passed review. Report outcomes faithfully — failing tests,
skipped steps, and uncertainty are surfaced, not smoothed over.

### III. Lead / Worker Division with Mandatory Review
Implementation is delegated to worker agents, each on its own isolated feature
branch (worktree). The lead holds overall project context and code-reviews every
branch before it merges; workers never merge their own work, and never commit to
main/master. The lead verifies branch discipline with git directly rather than
trusting reports.

### IV. Contract-First Architecture
The domain model is a pure TypeScript layer with zero rendering dependencies
(no Three.js, React, or DOM), unit-tested in isolation. Rendering (scene) and UI
(React) layers depend only on published contracts, never on each other. Contract
files are frozen during parallel work; changing one is a deliberate,
lead-authorized act, so independently built layers meet cleanly at integration.

### V. Verify in the Running App
Correctness is demonstrated by driving the real app end-to-end and observing
behavior (the `verify` skill), not by tests or typecheck alone. Every spec
carries explicit acceptance criteria that are walked in the running app before a
feature is considered done. Keyboard/focus behavior is proven with deterministic
jsdom component tests, not flaky headless-browser keypresses.

## Technical Constraints

- Stack: TypeScript (strict), Vite, React, Three.js. Browser target: current
  desktop Chrome, Firefox, Safari.
- Persistence: self-contained local JSON save files with a versioned schema;
  older versions migrate transparently on load. No backend.
- Tests: Vitest. Model/scene tests run in the node environment; component tests
  opt into jsdom per-file.

## Development Workflow

1. Author a spec with Dawson (goal, scope in/out, design, acceptance criteria,
   `Status:` line). Use `/speckit-specify` and `/speckit-clarify` to draft; the
   lead and Dawson finalize and approve.
2. `/speckit-plan` and `/speckit-tasks` produce the technical plan and task
   breakdown, which must conform to this constitution.
3. Implementation follows the lead/worker + review model above — NOT a single
   agent auto-running all tasks. `/speckit-implement` is used, if at all, only
   for lead-driven work on a reviewed branch; delegated work goes to worker
   agents on isolated branches with lead review before a Dawson-gated merge.
4. Existing shipped specs (`specs/001`–`003`, single-file format) remain as-is;
   the Spec Kit structure applies to new specs going forward.

## Governance

This constitution supersedes ad-hoc practice. Amendments require Dawson's
approval and a matching update to `CLAUDE.md`. All plans and reviews check
compliance with these principles.

**Version:** 1.0.0 | **Ratified:** 2026-07-16 | **Last amended:** 2026-07-16
