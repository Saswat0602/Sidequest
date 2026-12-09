---
name: new-game
description: >-
  Slash workflow (/new-game) to scaffold, implement, wire audio/state/anti-cheat, and verify a brand-new
  game in Side Quest (delegating to add-sidequest-game and integrate-game-audio).
---

# `/new-game` Workflow

1. Read `.agent/rules/00-core-behavior.md`, `.agent/rules/01-architecture-and-state.md`, and `.agent/rules/02-performance-and-gameloop.md`.
2. Follow `.agent/skills/add-sidequest-game/SKILL.md` end to end (choosing `<canvas>` 2D, PixiJS+Rapier2D, or Three.js cleanly for the genre).
3. Wire sound & BGM loops from `static/audio/` via `.agent/skills/integrate-game-audio/SKILL.md`.
4. Add unit tests (`tests/unit/<slug>/`), Playwright E2E spec (`tests/e2e/<slug>/`), run `/release` verification, and log architecture notes in `.agent/memory/decisions.md`.
