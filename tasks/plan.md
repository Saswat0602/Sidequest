# Implementation Plan: Side Quest & Kerb Racing

## Overview

**Side Quest** is a multi-game SvelteKit 3 + Svelte 5 (runes mode) + TypeScript + Tailwind CSS v4 + Three.js browser gaming portal. The root route (`/`) serves as an interactive **Game Hub** where users choose which game to play, while each game lives in its own isolated route (`/games/<slug>`) and domain directory (`src/lib/games/<slug>/`) backed by shared infrastructure in `src/lib/platform/`. **Kerb Racing** is the flagship deterministic 3D sim-cade circuit racing game.

_(Design references: `dummy.html` and `dummy2.html` serve as architectural & feature references for render-state `alpha` interpolation, car contact shadows, embankment skirts, instanced biome scenery, instanced particle/skid ring buffers, zero-reflow `scaleX` HUD bars, car classes/handling presets, F1 launch control, and 3-second rewind.)_

## Architecture Decisions

- **Pure Simulation Core (`track`, `physics`, `ai`, `game`)**: Zero Three.js rendering, DOM, or Svelte dependencies inside simulation modules so all physics, spline projections, lap timing, and AI racing-line logic can run deterministically in Vitest at `FIXED_DT = 1 / 60` seconds.
- **Zero-Jitter Render Interpolation & Lean GPU**: Store `prevState` -> `currState` transform pairs and interpolate by `alpha` on every `requestAnimationFrame` for silky 60/120/144+ Hz motion; batch scenery, kerbs, particles, and skid marks via `InstancedMesh` ring buffers with zero per-frame allocations.
- **Procedural 3D Visuals & Hybrid Audio (`static/audio/` + Procedural Synthesis)**: Kerb Racing generates procedural Three.js track ribbons, embankment skirts, car meshes, instanced particles, and continuous engine RPM/tyre/kerb Web Audio synthesis while triggering `shared` UI/medal stingers through `platformAudio`. All 2D/3D arcade games share lazy-loaded packs (`shared` + 13 game packs, 168 cues) served from `static/audio/audio_manifest.json`.
- **Reactive State Bridge**: Physics and AI run on plain TypeScript structs at 60 Hz; `src/lib/games/kerb-racing/game/hud-state.svelte.ts` receives throttled (~20 Hz) snapshots so Svelte 5 UI updates remain lightweight.
- **Clean Neutral Visual System, Day/Night Mode & Per-Game Color Variation**: Platform shell supports crisp **Day** (`#F5F5F2` / `#FFFFFF`) and **Night** (`#121211` / `#1A1A18`) modes persisted in `localStorage` without neon glows or blue-slate tints; each game declares its own distinct, non-neon accent palette (`GameManifest.theme`) so titles have visual variety, and Kerb Racing additionally supports selectable **Auto / Day / Night** 3D track lighting.
- **Multi-Level Career Progression & Garages**:
  - **Level 1 — Club Circuit (Kerb Academy)**: Wide flat asphalt, 2 sweepers + 1 heavy hairpin, flat/rumble kerbs, grandstands & pine trees, 4 cars / 3 laps (unlocked by default).
  - **Level 2 — Azure Bay (Coastal Chicane)**: Fast coastal sweepers into tight left-right S-chicane, raised rumble/sausage kerbs, coastal palm trees & corner chevrons, 6 cars / 3 laps (unlock: P3+ or Bronze on Level 1).
  - **Level 3 — Stelvio Park (Alpine Switchback)**: Elevation undulation (+uphill braking, -downhill compression), embankment skirts, camber turns, gravel traps, 6 cars / 4 laps (unlock: P2+ or Bronze on Level 2).
  - **Level 4 — Kerbstone GP (Midnight / Dusk Championship)**: Full GP layout with long straight, double-apex, technical chicane, glowing portal arches, skyline monoliths, car headlights, 8 cars / 5 laps (unlock: P2+ or Bronze on Level 3).
  - **Car Classes & Handling Presets** _(from `dummy.html` reference)_: Selectable cars (`Apex GT3`, `S15 Drift`, `Formula V10`) + 6 liveries + handling modes (`Assist`, `Sport`, `Pro`) controlling slip freedom, opposite-lock counter-steer assist, and ESC.

## Phase Roadmap (Task Index)

Detailed acceptance criteria, verification commands, dependencies, and file lists live in `tasks/todo.md`.

### Phase 1: Foundation, Testing Harness & 3D Viewport _(Complete)_

- Task 1: Configure Vitest & Playwright Verification Harness
- Task 2: Deterministic Fixed-Timestep Loop & Closed Spline Math
- Task 3: Three.js WebGL Viewport Host & Resource Disposal
- **Checkpoint 1**: Foundation verified (`check`, `lint`, `test:unit`, `build`, canvas WebGL mount).

### Phase 2: Track Geometry, Sim-Cade Physics & Drivable Slice (Level 1) _(Complete)_

- Task 4: Track Schema, Kerb Zones & Spatial Surface Lookup
- Task 5: Procedural Three.js Track & Environment Mesh Builder
- Task 6: Deterministic Sim-Cade Vehicle Physics Model
- Task 7: Procedural Car Mesh & Dynamic Chase Camera
- Task 8: Unified Input Abstraction & Drivable Level 1 Integration
- **Checkpoint 2**: Drivable Level 1 prototype verified in unit tests and browser.

### Phase 3: Lap Timing, Telemetry HUD & Procedural Web Audio _(Complete)_

- Task 9: Checkpoint-Validated Lap & Sector Timing Engine
- Task 10: Race Telemetry HUD, Minimap & Pause Overlay
- Task 11: Procedural Web Audio API Soundscape
- **Checkpoint 3**: End-to-end solo Time Trial loop verified with audio and telemetry.

### Phase 4: Multi-Level Circuits, Car Classes, Career Progression & Menus _(Complete)_

- Task 12: Elevation-Aware Embankments, Instanced Scenery & Levels 2–4 Circuits
- Task 13: Car Classes, Handling Presets, Career Medals & Validated Persistence
- Task 14: Main Menu (Live Orbit Showcase), Level/Garage Select & Post-Race Results UI
- **Checkpoint 4**: Multi-level selection, car classes, unlocks, and `localStorage` persistence verified.

### Phase 4.5: Multi-Game Platform & Arcade Hub Restructure _(Complete)_

- Task R1: Extract shared `src/lib/platform/` layer (`loop.ts`, `input/`, `storage/`, `game-catalog.ts`)
- Task R2: Migrate Kerb Racing to `src/lib/games/kerb-racing/` & `/games/kerb-racing` with Return to Hub links
- Task R3: Build Game Hub launcher at `/` (`GameHub.svelte`, `GameCard.svelte`) & verify E2E routing
- Task R4: Clean Initial Landing Screen (`/`), Centralized Neutral Color Palette (`layout.css`), and Visual Restraint Audit across Hub & Kerb Racing UI
- **Checkpoint 4.5**: Multi-game routing, clean landing screen, neutral color system, clean WebGL disposal on exit to hub, and all tests passing.

### Phase 5: AI Opponents, F1 Launch Grid & Race Standings _(Complete — Kerb Racing)_

- Task 15: AI Racing Line Curvature Profiler & Driver Controller
- Task 16: Car-to-Car Soft Collisions, Slipstream & Race Standings
- Task 17: F1 Launch-Control Countdown, AI Rendering & Race Mode Integration
- **Checkpoint 5**: Full 4–8 car grid races verified across all 4 levels.

### Phase 6: Ghost Car, Rewind, Instanced FX, Touch Controls & E2E Polish _(Complete — Kerb Racing)_

- Task 18: Time Trial Ghost Car Playback & 3-Second Rewind Ring Buffer
- Task 19: Camera Angles (Chase/Hood/Elevated), Render Alpha Interpolation & Instanced Particles/Skids
- Task 20: Mobile Touch Controls, Accessibility & Full E2E Suite
- **Checkpoint 6**: Release-ready verification (`check`, `lint`, `test:unit`, `test:e2e`, `build`).

## Risks and Mitigations

| Risk                                           | Impact | Mitigation                                                                                                             |
| ---------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------- |
| Car tunneling or getting stuck on walls        | High   | Fixed `dt = 1/60` delta clamp + continuous lateral track-boundary projection clamping within barriers.                 |
| WebGL memory leaks on track switch/restart     | Medium | Explicit `dispose()` methods on all Three.js geometries, materials, and renderer; verified in Playwright.              |
| Sub-frame micro-stutter on 120/144 Hz monitors | Medium | Interpolate car & AI render transforms between `prev` and `curr` states by `alpha`, plus exponential camera smoothing. |
| Svelte 5 reactivity overhead at 60 Hz          | Medium | Keep simulation in plain TS structs; push throttled (~20 Hz) HUD snapshots to `.svelte.ts` state.                      |
| Headless WebGL failures in CI/Playwright       | Medium | Use Chromium ANGLE/SwiftShader flags with sequential worker in `playwright.config.ts`.                                 |
| AI bunching or stalling at tight hairpins      | Medium | Lookahead curvature speed profiler + lateral passing offsets + automatic stuck-recovery logic.                         |

## Project-Wide Definition of Done

1. All acceptance criteria in `tasks/todo.md` checked off after verification.
2. Zero `any`, `@ts-ignore`, or `eslint-disable` usages.
3. `npm run check`, `npm run lint`, `npm run test:unit`, and `npm run build` pass cleanly after final edits (plus `npm run test:e2e` at phase checkpoints).

### Phase 7: Scalable 20+ Game Architecture, State Hardening, Anti-Cheat & Unified Audio _(Complete)_

- **Owner-Scoped Account State & Guest Erasure**: `createAccountStateController` (`sessionStorage` under `sq_game_v1_<slug>/${owner ?? 'guest'}` + `/dirty` + optimistic concurrency `revision` in MongoDB), IndexedDB ghost persistence (`replay-db.ts`) for signed-in accounts only, and durable `score-outbox.ts` retries.
- **Signed Run-Session Anti-Cheat**: `src/lib/server/games/anti-cheat.ts` + `POST /api/games/[slug]/session` issuing single-use HMAC-SHA256 `runToken` claims checked against minimum physical run durations on score submission.
- **20–30 Game Shell & Dynamic Mounting**: `PlayableGame` contract (`src/lib/platform/engine/types.ts`), lazy `client-registry.ts`, shared `GameShell.svelte` + `?perf=1` `PerfMonitor.svelte`, catch-all `/games/[slug]/+page.svelte`, and Vite Rolldown `codeSplitting` keeping Three.js chunks under `400 kB`.
- **Unified Multi-Game Audio (`static/audio/` + `src/lib/platform/audio/`)**: Typed `SideQuestAudioEngine` (`platformAudio`) with runtime `audio_manifest.json` resolution, BGM crossfading, named continuous loops (`playLoop`/`stopLoop`), pause ducking (`setSlowMo`), and automatic buffer eviction on `GameShell` unmount (`releaseGame`), integrated across Ping Pong, Neon Dash, and Kerb Racing stingers.

## Multi-Game Audio & BGM Asset Map (`static/audio/audio_manifest.json`)

| Audio Pack Folder | Files | BGM & `[LOOP]` Tracks (Must Stop/Evict on Exit)            | Mapped Catalog Slugs                                                               |
| :---------------- | :---- | :--------------------------------------------------------- | :--------------------------------------------------------------------------------- |
| `shared/`         | 12    | `—` _(warm in cache across hub & games)_                   | Platform UI, Countdown & Stars                                                     |
| `pingpong/`       | 9     | `bgm_lofi`                                                 | `ping-pong`                                                                        |
| `neon-dash/`      | 8     | `bgm_dash`                                                 | `neon-dash`                                                                        |
| `angrybird/`      | 19    | `bgm_meadow`                                               | `angrybird`, `slingshot-siege`                                                     |
| `devil/`          | 14    | `bgm_troll`, `trap_saw_loop`                               | `devil`, `devil-door`                                                              |
| `pacman/`         | 12    | `siren_tier1`, `siren_tier2`, `siren_fright`, `siren_eyes` | `pacman`                                                                           |
| `tresure/`        | 14    | `bgm_island`, `bgm_ruins`                                  | `tresure`, `treasure-hunt`                                                         |
| `ragdoll-archer/` | 11    | `bgm_duel`                                                 | `ragdoll-archer`                                                                   |
| `skyhook/`        | 9     | `bgm_skyhook`, `wind_loop`                                 | `skyhook`                                                                          |
| `neon-blade/`     | 11    | `bgm_cyber`                                                | `neon-blade`                                                                       |
| `space-dash/`     | 9     | `bgm_space`, `thruster_loop`                               | `space-dash`                                                                       |
| `shooter/`        | 13    | `bgm_combat`                                               | `shooter`                                                                          |
| `arcade1-10/`     | 13    | `bgm_retro_upbeat`, `bgm_retro_action`, `ufo_warble`       | `tetris`, `snake`, `suika`, `galaga`, `asteroids`, `space-invaders`, `minesweeper` |
| `arcade11-20/`    | 14    | `bgm_puzzle_chill`, `bgm_versus_pulse`                     | `2048`, `sokoban`, `mini-golf`, `air-hockey`, `tron`, `connect-4`                  |

> **Workspace Automation (`.agent/`)**: Guardrails (`rules/sidequest-game-standards.md`), workflows (`skills/add-sidequest-game/`, `skills/integrate-game-audio/`), and `PreToolUse`/`PostToolUse` hooks (`hooks.json`) keep type safety, simulation purity, guest sessionStorage isolation, and audio manifest integrity enforced automatically.

## Platform Expansion Roadmap

1. **Completed Foundation**: Kerb Racing, Ping Pong, and Neon Dash run on `GameShell`, unified `createAccountStateController`, `anti-cheat.ts` run tokens, and `static/audio/`.
2. **Next Titles from `dev/`**: Use the `.agent/skills/add-sidequest-game/SKILL.md` checklist when implementing remaining 2D/3D prototypes (`angrybird`, `devil`, `pacman`, `ragdoll-archer`, `skyhook`, `neon-blade`, `space-dash`, `shooter`, `tresure`, `arcade1-10`, `arcade11-20`).
