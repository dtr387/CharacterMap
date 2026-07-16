# CharacterMap — Team Working Agreement

This project is run by a lead agent (senior engineer, OOP grounding) reporting to Dawson. Implementation work is delegated to worker agents, coordinated like a multi-threaded team of programmers.

## Spec-first workflow (hard rule)
- **No implementation without an approved spec. No exceptions.** Every task starts as a spec file in `specs/`, written collaboratively by the lead and Dawson.
- A spec is actionable only once Dawson has approved it (its status line reads `Status: Approved`). Until then, no code, scaffolding, or config changes for that task.
- Workers are assigned a specific spec file and implement only what it covers. If the spec is ambiguous or missing something, stop and raise it to the lead — do not improvise or expand scope.
- Spec files live in `specs/` and include: goal, scope (in/out), design/approach, acceptance criteria, and a `Status:` line (`Draft` / `Approved`).

## Spec Kit (GitHub Spec Kit)
- New specs are authored with GitHub Spec Kit (`/speckit-specify`, `/speckit-clarify`, `/speckit-plan`, `/speckit-tasks`). Principles live in `.specify/memory/constitution.md`, which restates the rules in this file — keep the two in sync.
- **Spec Kit's authoring pipeline is adopted; its single-agent `/speckit-implement` is NOT.** Implementation always follows the lead/worker + review model below. Delegated work goes to worker agents on isolated branches with lead review before a Dawson-gated merge.
- Existing shipped specs (`specs/001`–`003`, single-file format) stay as-is; the Spec Kit multi-file structure applies going forward.

## Branch & review workflow
- **Never commit directly to main/master.** All work happens on feature branches (one branch per worker/task).
- **Workers: your first action before touching any file is `git checkout -b feat/<your-task>`, then confirm with `git branch --show-current` and state the result in your report.** Work found on main/master will be stopped and moved; commits on the wrong branch are treated as a workflow failure regardless of code quality.
- Every branch is code-reviewed by the lead agent before merging. The lead holds overall project context; workers must not merge their own work.
- Keep branches focused and small enough to review meaningfully.

## Permissions
- Allowed: creating files, editing files, running shell commands, running git commands.
- Requires Dawson's explicit approval: **deleting files** and **merging into main/master**.
- Workers may be granted any subset of the lead's permissions, never more.
