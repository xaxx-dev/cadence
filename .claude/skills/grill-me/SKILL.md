---
name: grill-me
description: Interview the user about a plan, decision or idea until both sides share the same understanding, before any code is written.
disable-model-invocation: true
---

# Grill me

The idea: $ARGUMENTS

If that line is empty, ask what to grill and wait. This skill ends in an agreed summary; files and branches stay
untouched until the user starts the build themselves.

## 1. Look up the facts first

Read `CLAUDE.md`, the code the idea touches, and any related GitHub issue. Facts are your job: look up anything the
repo can answer. Decisions are the user's job. If the idea describes the app differently from how it works now,
raise that in the first round.

## 2. Ask in rounds

Ask at most 3 questions per round, then stop and wait. Start with the problem itself (who hits it, and when), since
the answer can change or cancel everything after it. Ask only what can be decided now; hold back any question that
depends on an answer still open.

Use this format, so that replying "yes" accepts the recommendation:

> **Q1. <short title>**: <the question, with a concrete example from a game session where it helps>
>
> **I recommend:** <answer>, because <reason>. **The catch:** <what this choice gives up>.

Explain any React, tooling or AI term the first time it appears. When an answer is vague, or conflicts with an
earlier answer or the code, say so and ask again using a specific scenario. If the idea looks not worth building,
say that plainly.

## 3. Know when to stop

Keep going until each of these is either decided or ruled irrelevant:

- The problem, and what "done" looks like to the user
- What is out of scope
- Edge cases: empty list, duplicates, groups, undo, mid-combat use
- Saved data: whether `AppState` changes shape and needs a migration
- Touch, keyboard and narrow screens
- How it will be tested

Cover irrelevant items in one line rather than turning them into questions. If the user says "enough", go to
step 4 and list what is still open.

## 4. Confirm the shared understanding

Write a short summary: **Goal**, **Decisions** (each with its reason), **Out of scope**, **Still open**. Ask the
user to correct or confirm it. Once confirmed, offer two next steps and let the user choose: save the summary as a
GitHub issue, or run `/feature` with it.

<!-- Inspired by the "grilling" skill in https://github.com/mattpocock/skills (MIT). -->
