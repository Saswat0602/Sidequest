# Implementation Plan: Game #6 — Shooter (`shooter`)

**Source Specs:**

- [`game-engine/multi_game_web_platform_architecture.md`](../game-engine/multi_game_web_platform_architecture.md) (Audio pack schema, `PlayableGame` contract, 7-point Production Gate)
- [`.agent/skills/add-sidequest-game/SKILL.md`](../.agent/skills/add-sidequest-game/SKILL.md) & [`.agent/skills/integrate-game-audio/SKILL.md`](../.agent/skills/integrate-game-audio/SKILL.md)
- [`.agent/rules/01-tech-stack-and-architecture.md`](../.agent/rules/01-tech-stack-and-architecture.md), [`02-game-loop-and-lifecycle.md`](../.agent/rules/02-game-loop-and-lifecycle.md), [`05-pixi-rapier2d.md`](../.agent/rules/05-pixi-rapier2d.md), & [`08-input-audio-mobile.md`](../.agent/rules/08-input-audio-mobile.md)

## Discovery & Prototype Audit (`dev/` vs `dev-/`)

- **`dev/` HTML Prototype Check**: Neither `dev/` nor `dev-/` contains a Shooter HTML prototype (`dev-/arcade1-10/main.html` holds Tetris, Galaga, Bomberman, Asteroids, Rhythm Dash, Super Hex, Snake DX, Invaders, Minesweeper, and Suika Drop; `dev-/arcade11-20/main.html` is `0` bytes). All 12 prototype folders (`14` files) previously committed in `dev-/` (`dcc3165`) were moved into gitignored `dev/` cleanly alongside `dev/audio/`.
- **Existing `shooter` Assets**: `dev/audio/shooter/` already ships **13 dual-codec cues** (`26` `.ogg` + `.mp3` files totaling ~`92 KB` `.ogg`): `bgm_combat`, `gun_pistol`, `gun_shotgun`, `gun_smg`, `gun_railgun`, `dry_click`, `reload`, `hit_marker`, `crit_kill`, `barrel_explode`, `pickup_ammo`, `dodge_roll`, and `wave_clear`. `src/lib/platform/audio/manifest.ts` already declares `AUDIO_PACK_CUES.shooter` and `SLUG_TO_AUDIO_PACK['shooter'] = 'shooter'`.

## Overview

Build **Shooter (`shooter`)** from scratch as Side Quest's **6th playable game** using **PixiJS v8 (`pixi.js`)** behind the standard **`PlayableGame`** imperative lifecycle (`init`, `start`, `pause`, `resume`, `restart`, `resize`, `destroy`) inside `<GameShell>`. The game delivers a fast top-down tactical wave-survival arena shooter with **4 distinct weapons** (Pistol, SMG, Shotgun, Railgun), **explosive barrel chains**, **dodge-roll i-frames**, **2 selectable arenas** (`Warehouse Sector` and `Foundry Yard`), **keyboard/mouse, gamepad, and dual-stick mobile touch controls**, and server-verified anti-cheat leaderboards.

## Architecture Decisions

1. **PixiJS v8 + Pure Deterministic 60 Hz Simulation (`engine: 'pixi'`) — Zero Rapier2D Bloat**:
   - Extend `GameEngineKind` in `src/lib/platform/game-catalog.ts` with `'pixi'` alongside `'three' | 'canvas2d' | 'svelte' | 'pixi-rapier2d'`.
   - Implement simulation (`game/arenas.ts`, `game/weapons.ts`, `game/collision.ts`, `game/engine.ts`, `game/rules.ts`) in pure framework-free TypeScript (`FIXED_DT = 1/60`, `MAX_FRAME_DT = 0.05`) using deterministic circle-vs-AABB cover collision, swept segment hitscan (`railgun`), pooled projectiles/pickups/barrels, and separate `prev`/`curr` interpolation slots per entity type.
   - **Rationale**: Pure TS runs natively in Node/Vitest, avoids pulling the `~1.3 MB` gzipped `vendor-rapier2d` WASM chunk when rigid-body joints are unnecessary, and uses `'pixi.js/unsafe-eval'` CSP hygiene already configured in `vite.config.ts` (`0` Pixi bytes leaked onto `/` or Canvas2D games).
2. **Standardized `PlayableGame` Lifecycle (`kind: 'imperative'`)**:
   - Follow `skyhook`'s imperative pattern (`mountImperativeGame`) with `createShooterGame()` implementing `PlayableGame`, calling `ctx.notifyStateChange?.()` on phase/mute transitions, using `getCappedDevicePixelRatio()` (`<= 2` desktop, `<= 1.5` mobile), handling `webglcontextlost`/`webglcontextrestored`, pausing immediately on `document.hidden` / `window.blur`, and calling `app.destroy(true, { children: true, texture: true })` on `destroy()`.
3. **Keybinding Discipline (Zero `<GameShell>` Shortcut Collisions)**:
   - `<GameShell>` owns `P` (Pause), `R` (Restart), `M` (Mute), `F` (Fullscreen), and `Escape` (Controls/Fullscreen).
   - Bind Shooter controls cleanly around them: `WASD`/Arrows move, `Mouse` aim + `Left Click` (hold) fire, `Space` / `Shift` dodge roll, `E` (or `Right Click` / auto-reload on empty + HUD Reload button) manual reload, and `1`–`4` / `Q` / `Wheel` weapon switch (`attachPlaySurfaceGuards` prevents page scroll & context menu).
   - Gate mobile dual virtual sticks cleanly on `touchPresence.active && phase === 'playing'` (never during `'menu'` or `'gameover'`, preventing mid-tap button layout shifts).
4. **Distributed Anti-Cheat & Reconciled Persistence (`shooter-plugin.ts`)**:
   - Request a single-use signed `runToken` via `authState.requestRunToken('shooter', arenaId)` at run start.
   - Validate leaderboard score submissions (`POST /api/games/shooter/scores`) in `shooterServerPlugin` against minimum run duration (`>= 6_000 ms`), finite bounded counters (`kills`, `critKills <= kills`, `wavesCleared`, `barrelKills`), score cap vs wave/kill upper bound, and compact deterministic `replay` digest (`[arenaIdx, elapsedMs, wavesCleared, kills, critKills, shotsFired, barrelKills]`).
5. **Deferred Catalog Activation**:
   - Keep `shooter` at `status: 'coming-soon'` (or register runtime + server plugin before `'playable'`) until Phase 3 wires `client-registry.ts` and `server/games/registry.ts`, keeping `npm run verify` green at every checkpoint.

## Completed Platform Foundation (Phases 1–14)

| Phases      | Scope Delivered                                                                                                                        | Status   | Archive                                                              |
| :---------- | :------------------------------------------------------------------------------------------------------------------------------------- | :------- | :------------------------------------------------------------------- |
| Phases 1–7  | Core loop harness, Kerb Racing, Ping Pong, Neon Dash, Day/Night tokens, auth & run tokens                                              | Complete | [`tasks/archive/phases-1-7-todo.md`](./archive/phases-1-7-todo.md)   |
| Phases 8–14 | Serverless adapter, fail-closed secrets, distributed anti-cheat, GDPR/ops, mobile DPR, Skyhook (`pixi-rapier2d`), Pac-Man (`canvas2d`) | Complete | [`tasks/archive/phases-8-14-todo.md`](./archive/phases-8-14-todo.md) |

## Task List Index (Detailed Checklists in [`tasks/todo.md`](./todo.md))

### Phase 1: Audio Promotion, Manifest Prep & Pure Simulation Core

- [x] **Task 1.1**: Promote `shooter` audio pack (`dev/audio/shooter/` -> `static/audio/shooter/`), update manifests & `ASSET_LICENSES.md` _(S)_
- [x] **Task 1.2**: Add non-neon `gunmetal` accent preset, `shooter` catalog stub (`coming-soon`), SVG thumbnail & `static/og/shooter.png` _(M)_
- [x] **Task 1.3**: Build deterministic shooter weapons, enemy archetypes & 2 arena cover/barrel layouts + unit tests _(M)_
- [x] **Task 1.4**: Implement pure 60 Hz `ShooterSimulation` (`collision.ts`, `engine.ts`, `rules.ts`) & headless Vitest suite _(M)_
- [x] **Checkpoint 1**: `npm run check && npm run lint && npm run test:unit`

### Phase 2: Progression, Account Sync & Authoritative Anti-Cheat Plugin

- [x] **Task 2.1**: Implement `shooter/progression/{types,save}.ts` (`UnifiedGameMetrics`, score submission digest) & unit tests _(M)_
- [x] **Task 2.2**: Implement `src/lib/server/games/shooter-plugin.ts` (bounds, replay plausibility & state reconciliation) & plugin unit tests _(M)_
- [x] **Checkpoint 2**: `npm run check && npm run lint && npm run test:unit`

### Phase 3: PixiJS v8 Renderer, HUD/Touch Runtime & Platform Activation

- [x] **Task 3.1**: Implement pooled `ShooterPixiScene` (`pixi-scene.ts`) with `'pixi.js/unsafe-eval'`, HiDPI cap, Day/Night palette & WebGL recovery _(M)_
- [x] **Task 3.2**: Implement tactical HUD/modals (`shooter-hud.ts`), multi-input (`input-handler.ts`), & `touchPresence`-gated mobile sticks (`shooter-touch.ts`) _(M)_
- [x] **Task 3.3**: Wire `createShooterGame()` (`PlayableGame`), register client/server runtimes, activate `status: 'playable'`, & verify bundle split _(M)_
- [x] **Checkpoint 3**: `npm run format && npm run verify` (`0` Pixi leakage in `/`, `<= 450` lines per module)

### Phase 4: Browser E2E, Mobile Touch, Leak Audit & Release Gate

- [x] **Task 4.1**: Add `tests/e2e/shooter/shooter.spec.ts`, add `'shooter'` to `shared-shell-lifecycle.spec.ts` & transfer budget in `hub.spec.ts` _(M)_
- [x] **Task 4.2**: Execute `?perf=1` `5×` leak stress check, update `.agent/memory/{decisions,known-issues}.md`, & run full release gate _(S)_
- [x] **Checkpoint 4**: All unit, build, Chromium/WebKit/mobile E2E & `?perf=1` leak checks pass cleanly

## Risks and Mitigations

| Risk                                                                           | Impact | Mitigation                                                                                                                                           |
| :----------------------------------------------------------------------------- | :----- | :--------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GameShell` shortcut conflict (`KeyR` restart, `KeyF` fullscreen vs reload)    | Medium | Bind manual reload to `KeyE` / HUD button / optional `Right Click` (cancelled `contextmenu`) plus auto-reload on empty clip; keep `KeyR`/`KeyF` pure |
| PixiJS chunk leakage into `/` or `vendor-rapier2d` pull                        | High   | Keep `'pixi'` free of `@dimforge/rapier2d-compat` imports, follow `'pixi.js/unsafe-eval'` pattern, and assert URLs/bytes in `hub.spec.ts`            |
| `static/audio/` unit test hardcoded file count (`50` -> `63`)                  | Low    | Update `tests/unit/platform/audio-manifest.test.ts` cleanly in Task 1.1 (`63` total cues; verify `oggBytes <= 600_000`, projected ~`452 KB`)         |
| Mid-tap touch control layout shift on menu (`known-issues.md` Pac-Man pitfall) | Medium | Mount virtual joysticks only while `touchPresence.active && phase === 'playing'` (`hidden` on `menu`, `paused`, `gameover`)                          |

## Open Questions (Confirm Before Starting Phase 1 Implementation)

1. **Physics Engine Choice (`engine: 'pixi'` vs `'pixi-rapier2d'`)**: Confirm using **PixiJS v8 + pure TS deterministic 60 Hz simulation (`engine: 'pixi'`)** (fast headless tests, `~1.3 MB` smaller payload than WASM) rather than loading Rapier2D WASM unless you want rigid-body physics crates/ricochets.
2. **Git Tracking of Moved `dev-/` Prototypes**: Moving `dev-/` -> `dev/` removed the tracked `dev-/` files added in `dcc3165` (`"html file for share"`). Confirm whether you want `D dev-/...` committed cleanly (keeping HTML prototypes locally in gitignored `dev/`) or left out of commits.
3. **Gameplay Scope & Naming**: Confirm title **`Shooter`** (`slug: 'shooter'`), 2 arenas (`Warehouse Sector`, `Foundry Yard`), and `Wave Survival` leaderboard boards (`warehouse`, `foundry`) before Phase 1 begins.
