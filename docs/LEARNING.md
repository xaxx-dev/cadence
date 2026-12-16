# Learning guide: AI harness + AI CI/CD

This project doubles as a sandbox for learning to work with AI coding agents. This guide explains every
AI-related file, why it exists, and suggests exercises in order.

## 1. The big picture

```
 You ──► Claude Code (local, in VS Code) ──► branch + commits ──► Pull Request on GitHub
                ▲                                                      │
                │ reads CLAUDE.md, skills,                             ▼
                │ follows settings & hooks                  ┌── CI: lint, tests, build, e2e
                │                                           ├── Claude: automatic PR review
                │                                           └── you: read, ask "@claude fix...", merge
                │                                                      │
                └──────────── next feature ◄── GitHub Pages ◄── Deploy (CD) after CI passes on main
```

An **agent** is an AI that can take actions (read files, run commands, edit code) in a loop until a task is
done. A **harness** is everything around the agent that steers it: instructions, permissions, automatic
checks, and reusable workflows. A good harness makes the agent's output reliable without you
micro-managing it.

## 2. The harness files

| File                               | What it is                                                                                                                                                                                              |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CLAUDE.md`                        | The agent's briefing. Read automatically at the start of every session (locally _and_ in GitHub Actions). Put stack, commands, architecture, and rules here.                                            |
| `.claude/settings.json`            | Shared project settings. `permissions.allow` lists commands Claude may run without asking; `deny` blocks things outright (reading `.env`, force-push).                                                  |
| `.claude/settings.local.json`      | _Your_ personal overrides. Git-ignored, never committed.                                                                                                                                                |
| `.claude/hooks/format-file.mjs`    | A **hook**: a script the harness runs automatically on an event. This one runs after every file edit and formats it with Prettier. Hooks are guaranteed; instructions in CLAUDE.md are only "requests". |
| `.claude/skills/feature/SKILL.md`  | A **skill**: a reusable, named workflow. Type `/feature add HP tracking` and Claude follows the branch → test → implement → verify → PR steps.                                                          |
| `.claude/skills/grill-me/SKILL.md` | A skill to use _before_ `/feature`. Type `/grill-me <idea>` and Claude questions you until you agree on a plan. Only you can start it (`disable-model-invocation`).                                     |

**Rule of thumb:** if you correct the agent twice about the same thing, write it down: as a rule in
`CLAUDE.md`, or as a hook if it must _always_ happen.

## 3. The pipeline files (`.github/workflows/`)

GitHub Actions runs these on GitHub's computers ("runners") when events happen.

| Workflow            | Trigger                           | Does                                                                                      |
| ------------------- | --------------------------------- | ----------------------------------------------------------------------------------------- |
| `ci.yml`            | every PR and push to `main`       | lint, format check, unit tests, build, browser tests                                      |
| `deploy.yml`        | CI succeeded on `main`            | builds and publishes the site to GitHub Pages                                             |
| `claude-review.yml` | PR opened / updated               | Claude reviews the diff and leaves inline comments                                        |
| `claude.yml`        | you write `@claude ...` on GitHub | Claude answers, or writes code and pushes/opens a PR. Only the repo owner can trigger it. |

The Claude workflows need a secret called `CLAUDE_CODE_OAUTH_TOKEN` (Settings → Secrets and variables →
Actions) and the Claude GitHub App installed on the repo.

## 4. Exercises (do them in order)

1. **Local loop.** In Claude Code, run `/feature add a "duplicate combatant" button`. Watch it branch, write a
   failing test, implement, and run `npm run check`. Read the diff before you accept anything.
2. **Your first AI-reviewed PR.** Let it push and open the PR. Watch CI go green and read Claude's review.
   Reply to a review comment with `@claude please fix this` and watch a new commit appear.
3. **Issue → PR.** Create a GitHub issue ("Export/import groups as a JSON file") and include `@claude` in it.
   Claude implements it from GitHub with no local session at all.
4. **Break it on purpose.** Ask Claude to change the `AppState` shape _without_ a storage migration. Does the
   reviewer catch it? (CLAUDE.md tells it to.) If not, improve the review prompt.
5. **Tune the harness.** Add a rule to `CLAUDE.md` after the agent makes a mistake you don't want repeated.
   Add a new skill (e.g. `/release` that writes a changelog entry).
6. **Advanced.** Write a custom subagent in `.claude/agents/` (e.g. an accessibility reviewer), or a
   scheduled workflow that asks Claude to triage open issues weekly.

## 5. Habits that matter more than tools

- **Small tasks win.** "Add HP tracking with +/- buttons" beats "make the app better".
- **Tests are the agent's eyes.** An agent can only verify what it can run. The better the tests, the more
  you can trust it.
- **Always read the diff.** You own the code; the AI is a fast pair, not an authority.
- **Never commit secrets.** API keys go in GitHub Secrets or git-ignored `.env` files, never in code.
