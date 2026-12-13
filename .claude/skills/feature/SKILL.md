---
name: feature
description: Build a feature or fix in Cadence end to end - branch, plan, test first, implement, verify, open a PR. Use when asked to implement something, e.g. "/feature add HP tracking" or "/feature #12".
---

# Feature workflow

The request: $ARGUMENTS

1. **Understand.** If the request is a GitHub issue number, read it with `gh issue view <n>`. Read `CLAUDE.md`
   and the files you will touch. If the request is ambiguous in a way that changes the design, ask before coding.
2. **Branch.** `git switch -c feat/<short-name>` (or `fix/...`) from an up-to-date `main`.
3. **Plan.** In 3-6 bullets: what changes in `src/domain`, `src/state`, `src/components`, and which tests.
   If `AppState` changes shape, the plan must include a storage version bump/migration.
4. **Test first.** Write or extend tests that describe the new behaviour and confirm they fail.
5. **Implement** the smallest change that makes them pass. Keep the reducer pure.
6. **Verify.** Run `npm run check`. If the change affects user flows, also run `npm run test:e2e`.
   Fix failures - never weaken or delete a test just to make it pass.
7. **Commit and open a PR** (ask the user before pushing). PR description: what & why, how it was tested,
   screenshots for UI changes, and `Closes #<n>` if there is an issue.
