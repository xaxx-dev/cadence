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

## Architecture

- `src/domain/` – pure TypeScript, no React, no I/O.
  - `dice.ts` – parses/rolls formulas like `1d20+3`. RNG is injectable for tests.
  - `encounter.ts` – `appReducer`: **every** state change goes through it. The reducer must stay pure:
    randomness (dice rolls, ids) happens _before_ dispatch (see `createCombatants`, `rollFor`).
  - `types.ts` – `AppState`, `Combatant`, `Group`, ...
- `src/state/` – `useAppState` hook + localStorage persistence. Users have real saved data: if you change the
  shape of `AppState`, bump the storage version in `storage.ts` and handle old data (never silently wipe it).
- `src/components/` – UI. Drag and drop uses `@dnd-kit` (pointer, touch and keyboard).
- `src/index.css` – all styles. Use the CSS variables on `:root`; keep dark mode working.
- `e2e/` – Playwright tests.

## Rules

- Every behaviour change needs a test: logic → `src/domain/*.test.ts`; user flows → `src/App.test.tsx` or `e2e/`.
- In tests, find elements by role/label text (what a user sees), not by CSS class, where possible.
- Accessibility: every button needs an accessible name; everything must be usable by keyboard and touch.
- Don't hard-code rules from one game system (e.g. D&D). Initiative is "a dice formula per combatant".
- Don't add a dependency without explaining why in the PR description.
- Keep changes focused: one feature/fix per branch and PR.

## Git workflow

- Never commit directly to `main`. Branch as `feat/<short-name>` or `fix/<short-name>`, then open a PR.
- CI (lint, format, tests, build, e2e) must pass before merge. Claude reviews every PR automatically.
- Commit messages: short, imperative ("Add HP tracking", not "Added stuff").
