---
trigger: model_decision
description: Multi-game domain isolation, pure simulation boundary, config centralization, GameShell, and registry parity.
---

# 01 — Tech Stack & Architecture

## Module & Route Boundaries

- **Multi-Game Isolation**: Each game lives strictly inside `src/lib/games/<slug>/` (`ai/`, `audio/`, `game/`, `physics/`, `progression/`, `renderer/`, `track/` or `levels/`, `ui/`). Never cross-import between games; shared primitives belong in `src/lib/platform/`.
- **No Dumping Grounds**: Never create `utils.ts`, `helpers.ts`, `common/`, or `misc/`.
- **Config Centralization**: Keep tunings, par times, spawn rates, and constants in dedicated typed config modules (e.g., `physics/constants.ts`, `physics/catalog.ts`), never hardcoded inside update loops.
- **Pure Simulation Boundary (`input -> update -> render`)**:
  - Pure simulation modules (`game/`, `physics/`, `ai/`, `track/`, `progression/types|career|save` excluding `.svelte.ts` bridges) MUST NOT import `three`, `pixi.js`, `svelte`, or access `window`, `document`, `localStorage`, or `sessionStorage`. They must run deterministically in Vitest/Node.

## Hosting & Registry Contracts

- Mount every game cleanly inside `<GameShell {game}>` (`src/lib/platform/ui/GameShell.svelte`), using `GameAccessGate` + `{#key authState.user?.id}`.
- Use the shell for pause/resume, restart, mute, fullscreen, and browser lifecycle policy. Route toolbar and keyboard actions to the same behavior. Keep scoring and reset rules in the game and send results through shared progression.
- Implement `PlayableGame` (`src/lib/platform/engine/types.ts`) for imperative canvas/WASM games. Svelte runtimes use component mount/unmount and `GameShellControlsBridge`. Both runtime types must support pause, resume, restart, resize, and teardown.
- Keep `src/lib/platform/game-catalog.ts`, `src/lib/platform/registry/client-registry.ts` (lazy `() => import(...)`), and `src/lib/server/games/registry.ts` 1:1 in sync.
- Keep Hub and auth dependencies limited to platform metadata and save summaries. Load runtime, assets, engine libraries, and optional game UI only when needed. Hub summaries must work without importing every game's runtime or progression module on mount.
- Zero shared mutable render/pose scratch objects between player and AI interpolation loops.
