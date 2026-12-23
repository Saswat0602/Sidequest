---
name: add-sidequest-game
description: >-
  Step-by-step runbook for building and integrating any new web game from dev/ into Side Quest
  with isolated simulation, PlayableGame/GameShell lifecycle, account-scoped saves, anti-cheat run tokens, and static audio.
---

# Add a New Game to Side Quest

Use this workflow whenever migrating or creating a new game (e.g., from `dev/<slug>/`) into `src/lib/games/<slug>/`.

Start with the existing task tracker. For a new project copy [the game checklist](../../templates/game-checklist.md) into `tasks/<slug>-todo.md`, tailor it to the game and link it from `tasks/todo.md`. Reuse an existing checklist for the same game. Follow [the resume instructions](../../README.md#resume-a-phased-task) and run `node .agent/scripts/next-task.mjs tasks/<slug>-todo.md` before continuing. Record evidence for each gate and explain any inapplicable checks.

## 1. Register Manifests & Packs First (4 Touchpoints)

1. **Catalog (`src/lib/platform/game-catalog.ts`)**: Add the `GameManifest` entry (`id`, `slug`, `route: '/games/<slug>'`, distinct non-neon `GAME_ACCENT_PRESETS` palette, `status: 'playable'`), add `static/og/<slug>.png` (1200×630), record provenance for the OG image & audio pack in `ASSET_LICENSES.md`, and provide card thumbnail artwork in `GameThumbnail.svelte` (or manifest `thumbnail`). (`/sitemap.xml` indexes playable routes automatically.)
2. **Client Runtime (`src/lib/platform/registry/client-registry.ts`)**: Register a lazy loader (`() => import(...)`) as either `kind: 'svelte'` or `kind: 'imperative'` (`PlayableGame`), plus `loadMetrics(ownerId)` reading owner-scoped saves cleanly. Verify parity with `tests/unit/platform/client-registry.test.ts`.
3. **Server Plugin (`src/lib/server/games/<slug>-plugin.ts` + `registry.ts`)**: Implement `GameServerPlugin` (`validateState`, `mergeStates`, `extractMetrics`, `validateScore`, `getMinRunDurationMs`, `computeRankingContribution`). Keep `registry.ts` static/pure (no `$app/env/private` or DB imports — `availability.ts` & `/games/+layout.server.ts` enforce `DISABLED_GAMES`/`game_flags` kill-switches automatically).
4. **Audio Mapping (`src/lib/platform/audio/manifest.ts`)** — Map the slug to its audio pack. Follow [audio integration](../integrate-game-audio/SKILL.md) for preload ownership and shared packs. (SvelteKit 3 configuration lives in `vite.config.ts`, and any server env vars are declared via `defineEnvVars` in `src/env.ts`.)

## 2. Build Isolated Domain Modules (`src/lib/games/<slug>/`)

- `game/` & `physics/` & `ai/`: Pure deterministic TypeScript (`FixedStepAccumulator` at `1/60s`). **Zero** DOM, Three.js, Pixi, or Svelte imports.
- `progression/` — Define `GameSaveDescriptor<TState>` and score builders (`GameScoreSubmission`). Use the account controller with versioned local payloads and owner-scoped fallbacks as described in [rule 10](../../rules/10-security-and-scores.md).
- `renderer/` & `ui/`:
  - Respect Day/Night CSS tokens (`--ka-*`) and blur interactive HUD buttons on click so `Space` gameplay inputs never trigger focused buttons.
  - Keep separate interpolation scratch structs per entity class (never share one scratch object across player + AI loops).
  - For ranked play, bind the run token to the mount, account, board, and attempt. Submit the matching result through the shared outbox and verify a restart before the earlier token response returns.

## 3. Mount Inside `GameShell` & Dispose Cleanly

- Use `/games/[slug]/+page.svelte` automatically (do not create duplicate per-game `+page.svelte` files unless custom `+page.server.ts` loading is needed), mounted inside `<GameShell {game}>`. Route callback failures through the mount’s recovery path because browser callbacks run outside the Svelte component boundary.
- Use the shared pause and restart controls and implement the runtime lifecycle in [rule 02](../../rules/02-game-loop-and-lifecycle.md). Apply [rule 08](../../rules/08-input-audio-mobile.md) to play-surface input, touch detection, and first-play controls.
- Keep Hub summaries lightweight and independent of each game's runtime. Verify that cold launches fetch only the selected game and shared platform dependencies.

## 4. Mandatory Verification Gate

1. Add unit tests for pure simulation/progression (`tests/unit/<slug>/`) + server plugin bounds (`tests/unit/server/`), and confirm `client-registry.test.ts`, `audio-manifest.test.ts`, and `sitemap-and-seo.test.ts` pass.
2. Add Playwright E2E spec (`tests/e2e/<slug>/<slug>.spec.ts`) covering Hub launch, Auth/Guest gate, real input gameplay, Pause/Restart, and clean exit to `/`.
3. Run [the release workflow](../release/SKILL.md) and verify the new game's cold requests, mobile DPR, and teardown through [the performance audit](../performance-audit/SKILL.md). Include cancellation during launch, a fault after first play, and bounded state after a long session. For account-backed play, verify concurrent progress and failure between local save and server acknowledgement.
