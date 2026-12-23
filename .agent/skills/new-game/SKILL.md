---
name: new-game
description: >-
  Slash workflow (/new-game) to scaffold, implement, wire audio/state/anti-cheat, and verify a brand-new
  game in Side Quest (delegating to add-sidequest-game and integrate-game-audio).
---

# `/new-game` Workflow

Start with the existing task tracker. For a new project copy [the game checklist](../../templates/game-checklist.md) into `tasks/<slug>-todo.md`, tailor it to the game and link it from `tasks/todo.md`. Reuse an existing checklist for the same game. Follow [the resume instructions](../../README.md#resume-a-phased-task) and run `node .agent/scripts/next-task.mjs tasks/<slug>-todo.md` before continuing. Record evidence for each gate and explain any inapplicable checks.

1. Read [core behavior](../../rules/00-core-behavior.md), [architecture](../../rules/01-tech-stack-and-architecture.md), [lifecycle](../../rules/02-game-loop-and-lifecycle.md), and [input, audio, and mobile](../../rules/08-input-audio-mobile.md).
2. Follow `.agent/skills/add-sidequest-game/SKILL.md` end to end (choosing `<canvas>` 2D, PixiJS+Rapier2D, or Three.js cleanly for the genre).
3. Wire sound & BGM loops from `static/audio/` via `.agent/skills/integrate-game-audio/SKILL.md`.
4. Add unit tests (`tests/unit/<slug>/`), Playwright E2E spec (`tests/e2e/<slug>/`), run `/release` verification, and log architecture notes in `.agent/memory/decisions.md`.
