---
name: add-sidequest-game
description: >-
  Step-by-step runbook for building and integrating any new web game from dev/ into Side Quest
  with isolated simulation, PlayableGame/GameShell lifecycle, account-scoped saves, anti-cheat run tokens, and static audio.
---

# Add a New Game to Side Quest

Use this workflow whenever migrating or creating a new game (e.g., from `dev/<slug>/`) into `src/lib/games/<slug>/`.

## 1. Register Manifests & Packs First (4 Touchpoints)

1. **Catalog (`src/lib/platform/game-catalog.ts`)**: Add the `GameManifest` entry (`id`, `slug`, `route: '/games/<slug>'` or dynamic `/games/<slug>`, distinct non-neon `GAME_ACCENT_PRESETS` palette, `status: 'playable'`).
2. **Client Runtime (`src/lib/platform/registry/client-registry.ts`)**: Register a lazy loader (`() => import(...)`) as either `kind: 'svelte'` or `kind: 'imperative'` (`PlayableGame`). Verify parity with `tests/unit/platform/client-registry.test.ts`.
3. **Server Plugin (`src/lib/server/games/<slug>-plugin.ts` + `registry.ts`)**: Implement `GameServerPlugin` (`validateState`, `mergeStates`, `validateScore`, optional `getMinRunDurationMs`, `computeRankingContribution`).
4. **Audio Mapping (`src/lib/platform/audio/manifest.ts`)**: Map `<slug>` in `SLUG_TO_AUDIO_PACK` to its `static/audio/<pack>/` pack (`angrybird`, `devil`, `pacman`, `tresure`, `ragdoll-archer`, `skyhook`, `neon-blade`, `space-dash`, `shooter`, `arcade1-10`, or `arcade11-20`).

## 2. Build Isolated Domain Modules (`src/lib/games/<slug>/`)

- `game/` & `physics/` & `ai/`: Pure deterministic TypeScript (`FixedStepAccumulator` at `1/60s`). **Zero** DOM, Three.js, Pixi, or Svelte imports.
- `progression/`: Define `GameSaveDescriptor<TState>` + score builders (`GameScoreSubmission`). Use `createAccountStateController` for owner-scoped `sessionStorage` (`/${owner ?? 'guest'}` + `/dirty`) — never `localStorage` for guest saves.
- `renderer/` & `ui/`:
  - Respect Day/Night CSS tokens (`--ka-*`) and blur interactive HUD buttons on click so `Space` gameplay inputs never trigger focused buttons.
  - Keep separate interpolation scratch structs per entity class (never share one scratch object across player + AI loops).
  - Request signed anti-cheat `runToken` via `authState.requestRunToken('<slug>')` at run start and attach it to `queueGameScore(...)` + `authState.retryPendingScores()`.

## 3. Mount Inside `GameShell` & Dispose Cleanly

- Use `/games/[slug]/+page.svelte` automatically, or wrap a custom route in `<GameShell {game}>`.
- Explicitly cancel RAF loops, free physics worlds, dispose GPU geometries/materials/textures, remove window listeners, and let `GameShell` call `platformAudio.releaseGame(slug)` on unmount.

## 4. Mandatory Verification Gate

1. Add unit tests for pure simulation/progression (`tests/unit/<slug>/`) + server plugin bounds (`tests/unit/server/`).
2. Add Playwright E2E spec (`tests/e2e/<slug>/<slug>.spec.ts`) covering Hub launch, Auth/Guest gate, real input gameplay, Pause/Restart, and clean exit to `/`.
3. Run `npm run format && npm run verify && npm run test:e2e`.
