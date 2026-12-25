# Cadence

Initiative tracker for tabletop RPGs (system-agnostic). React 19 + TypeScript + Vite. No backend: state is
saved in the browser's localStorage. Deployed to GitHub Pages. Primary device is a laptop; phones/tablets
are a planned target, so everything must work with touch and at narrow widths.

## Commands

- `npm run dev` – local dev server (http://localhost:5173)
- `npm test` – unit/component tests (Vitest + Testing Library)
- `npm run test:e2e` – browser tests (Playwright, desktop + phone viewports; builds the app first)
- `npm run check` – lint + format check + unit tests + typecheck/build. **Run this before saying work is done.**
- `npm run format` – auto-format with Prettier

On Windows, run tests from a path with a capital drive letter (`C:`, not `c:`). In Git Bash, from the repo root, put
`cd "$(pwd -W)" && ` before the test command, in the same call. From `c:\...` (how the shell often starts) every
suite fails with "Vitest failed to find the runner". That error means the wrong path, not broken tests.

## Architecture

- `src/domain/` – pure TypeScript, no React, no I/O.
  - `dice.ts` – parses/rolls formulas like `1d20+3`. RNG is injectable for tests.
  - `app.ts` – `appReducer`: **every** state change goes through it. Handles groups and campaigns, and passes the
    rest on to the open table (the open campaign's, or the quick fight's). `campaigns.ts` has the helpers.
  - `encounter.ts` – `tableReducer`: changes to one table (the fight and its players). Reducers must stay pure:
    randomness (dice rolls, ids) happens _before_ dispatch (see `createCombatants`, `rollFor`).
  - `history.ts` – `historyReducer`: wraps `appReducer` to add Undo for the encounter (not groups or campaigns). Memory
    only, never saved, and cleared when another campaign or encounter opens.
  - `types.ts` – `AppState`, `Combatant`, `Group`, ...
- `src/state/` – `useAppState` hook + localStorage persistence. Users have real saved data: if you change the
  shape of `AppState`, bump the storage version in `storage.ts` and handle old data (never silently wipe it).
- `src/components/` – UI. Drag and drop uses `@dnd-kit` (pointer, touch and keyboard).
- Offline use: `vite-plugin-pwa` (in `vite.config.ts`) generates the service worker on build. A new version waits for
  the Update button in `AppStatus.tsx`. Not active in `npm run dev`; tested in `e2e/offline.spec.ts`.
- `src/index.css` – all styles. Use the CSS variables on `:root`; keep dark mode working.
- `e2e/` – Playwright tests.

## Rules

- Every behaviour change needs a test: logic → `src/domain/*.test.ts`; user flows → `src/App.test.tsx` or `e2e/`.
- In tests, find elements by role/label text (what a user sees), not by CSS class, where possible.
- Start tests from the state users are normally in, reached through the UI or reducer actions, not only a
  convenient hand-made one. Example: adding combatants and Roll all already leave the list highest-first, so a
  Sort test that only starts from a shuffled list misses what the first click does in normal play.
- Accessibility: every button needs an accessible name; everything must be usable by keyboard and touch.
- Don't hard-code rules from one game system (e.g. D&D). Initiative is "a dice formula per combatant".
- Don't add a dependency without explaining why in the PR description.
- Keep changes focused: one feature/fix per branch and PR.
- If a request is ambiguous, or describes the app differently from how it works now, ask before writing code (on
  GitHub: reply with the question and stop). Example: an issue said Sort was alphabetical, but it sorts by initiative.

## Git workflow

- Never commit directly to `main`. Branch as `feat/<short-name>` or `fix/<short-name>`, then open a PR.
- CI (lint, format, tests, build, e2e) must pass before merge. Claude reviews every PR automatically.
- Put `.github/workflows/` changes in their own PR and merge it first. The Claude review skips itself on a PR
  where `claude-review.yml` differs from `main`, so feature code in that PR would go unreviewed.
- A green check doesn't prove the work ran: a skipped review still shows green. Before relying on it, confirm
  the review comment exists or read the job log.
- Commit messages: short, imperative ("Add HP tracking", not "Added stuff").
