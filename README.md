# Cadence

A simple, system-agnostic initiative tracker for tabletop RPGs.

- Add combatants one at a time (with a count, e.g. 4 goblins) or a whole saved group with one click
- Initiative is rolled automatically from any dice formula: `1d20+3`, `2d6`, `d20-1`, ...
- Edit a combatant's name, type or dice formula at any time without losing its place or turn
- Take a combatant out of the fight (dead, or waiting to join): turns skip it until you bring it back
- Let a group of minions share one initiative roll (**Roll once for all**), each still with its own row
- Drag and drop to reorder (mouse, touch, or keyboard)
- **Next** goes top to bottom and starts a new round after the last combatant. On a phone, whose turn
  it is and the turn buttons stay at the bottom of the screen
- **Spotlight** mode for games without a turn order (Daggerheart, Eat the Reich, ...): tap whoever goes next, let the
  GM jump in, and see how many turns everyone has had this scene and who is due one
- **Undo** steps back through the last 20 changes to the fight (saved groups are not affected)
- **Campaigns** keep their own players, characters and fight: set characters up once, then add them all to a fight with
  one click. Prepare several **encounters** per campaign and switch between them; each keeps its enemies, turn order
  and round. Without a campaign you are in a **quick fight**. Saved groups are shared by all of them
- Everything is saved in your browser automatically

## Run it locally

Requires [Node.js](https://nodejs.org) (version in `.nvmrc`).

```bash
npm install      # once, downloads libraries into node_modules/
npm run dev      # starts the app at http://localhost:5173
```

## Scripts

| Command            | What it does                                     |
| ------------------ | ------------------------------------------------ |
| `npm run dev`      | Dev server with instant reload                   |
| `npm test`         | Unit + component tests                           |
| `npm run test:e2e` | Browser tests (desktop + phone sizes)            |
| `npm run check`    | Everything CI checks: lint, format, tests, build |
| `npm run format`   | Auto-format all files                            |

## How this repo uses AI

See [docs/LEARNING.md](docs/LEARNING.md) for a guided tour of the AI harness (CLAUDE.md, hooks, skills) and the
AI-assisted CI/CD pipeline.
