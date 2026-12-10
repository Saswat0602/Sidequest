# CLAUDE.md

Side Quest is a multi-game arcade platform (**SvelteKit 3 + Svelte 5 Runes + TypeScript + Canvas 2D / Vanilla Three.js + MongoDB**; **PixiJS + Rapier2D** planned via `/add-dependency`).

Follow [AGENTS.md](./AGENTS.md) and the full index in [.agent/README.md](./.agent/README.md) before making any change:

1. Read [.agent/rules/00-core-behavior.md](./.agent/rules/00-core-behavior.md) always, plus matching rules (`01`–`14`) and [.agent/memory/](./.agent/memory/decisions.md).
2. Follow [.agent/skills/](./.agent/skills/add-sidequest-game/SKILL.md) (`new-game`, `fix-bug`, `release`, `add-sidequest-game`, `integrate-game-audio`, `performance-audit`, `fix-jitter-lag`).
3. Before finishing, satisfy every check in [.agent/rules/12-testing-and-release.md](./.agent/rules/12-testing-and-release.md) (`npm run format && npm run verify && npm run test:e2e`).
