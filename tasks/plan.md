# Implementation Plan: Kerb Racing

## Overview

**Kerb Racing** is a deterministic 3D sim-cade circuit racing game built with SvelteKit 3, Svelte 5 (runes mode), TypeScript, Tailwind CSS v4, and Three.js. Players focus on braking zones, apexes, kerb grip/rumble, and lap times across 4 progressively challenging circuits with AI opponents, grid starts, Time Trial ghost playback, procedural 3D visuals, procedural Web Audio soundscapes, and Desktop/Gamepad/Mobile Touch controls.

## Architecture Decisions

- **Pure Simulation Core (`track`, `physics`, `ai`, `game`)**: Zero Three.js rendering, DOM, or Svelte dependencies inside simulation modules so all physics, spline projections, lap timing, and AI racing-line logic can run deterministically in Vitest at `FIXED_DT = 1 / 60` seconds.
- **Procedural 3D Visuals & Audio**: Zero external `.glb`/audio asset dependencies; procedural Three.js track ribbons, segmented kerbs, car geometry, particles, and Web Audio API synthesis ensure fast load times and clean resource disposal.
- **Reactive State Bridge**: Physics and AI run on plain TypeScript structs at 60 Hz; `src/lib/game/hud-state.svelte.ts` receives throttled snapshots so Svelte 5 UI updates remain lightweight.
- **Multi-Level Career Progression**:
  - **Level 1 — Club Circuit (Kerb Academy)**: Wide flat asphalt, 2 sweepers + 1 heavy hairpin, flat apex kerbs, 4 cars / 3 laps (unlocked by default).
  - **Level 2 — Azure Bay (Coastal Chicane)**: Fast sweepers into tight left-right S-chicane, raised rumble/sausage kerbs, 6 cars / 3 laps (unlock: P3+ or Bronze on Level 1).
  - **Level 3 — Stelvio Park (Alpine Switchback)**: Elevation undulation (+uphill braking, -downhill compression), camber turns, gravel traps, 6 cars / 4 laps (unlock: P2+ or Bronze on Level 2).
  - **Level 4 — Kerbstone GP (Championship Finale)**: Long straight, double-apex, technical chicane, dusk stadium lighting, 8 cars / 5 laps (unlock: P2+ or Bronze on Level 3).

## Phase Roadmap (Task Index)

Detailed acceptance criteria, verification commands, dependencies, and file lists live in `tasks/todo.md`.

### Phase 1: Foundation, Testing Harness & 3D Viewport

- Task 1: Configure Vitest & Playwright Verification Harness
- Task 2: Deterministic Fixed-Timestep Loop & Closed Spline Math
- Task 3: Three.js WebGL Viewport Host & Resource Disposal
- **Checkpoint 1**: Foundation verified (`check`, `lint`, `test:unit`, `build`, canvas WebGL mount).

### Phase 2: Track Geometry, Sim-Cade Physics & Drivable Slice (Level 1)

- Task 4: Track Schema, Kerb Zones & Spatial Surface Lookup
- Task 5: Procedural Three.js Track & Environment Mesh Builder
- Task 6: Deterministic Sim-Cade Vehicle Physics Model
- Task 7: Procedural Car Mesh & Dynamic Chase Camera
- Task 8: Unified Input Abstraction & Drivable Level 1 Integration
- **Checkpoint 2**: Drivable Level 1 prototype verified in unit tests and browser.

### Phase 3: Lap Timing, Telemetry HUD & Procedural Web Audio

- Task 9: Checkpoint-Validated Lap & Sector Timing Engine
- Task 10: Race Telemetry HUD, Minimap & Pause Overlay
- Task 11: Procedural Web Audio API Soundscape
- **Checkpoint 3**: End-to-end solo Time Trial loop verified with audio and telemetry.

### Phase 4: Multi-Level Circuits, Career Progression & Menus

- Task 12: Elevation-Aware Spline & Levels 2–4 Circuit Definitions
- Task 13: Career Progression, Medals & Validated Persistence
- Task 14: Main Menu, Level Select & Post-Race Results UI
- **Checkpoint 4**: Multi-level selection, unlocks, and `localStorage` persistence verified.

### Phase 5: AI Opponents, Grid Starts & Race Standings

- Task 15: AI Racing Line Curvature Profiler & Driver Controller
- Task 16: Car-to-Car Soft Collisions, Slipstream & Race Standings
- Task 17: Grid Countdown, AI Rendering & Race Mode Integration
- **Checkpoint 5**: Full 4–8 car grid races verified across all 4 levels.

### Phase 6: Ghost Car, Camera Modes, Touch Controls & E2E Polish

- Task 18: Time Trial Ghost Car Recorder & Translucent Playback
- Task 19: Camera Angles, Skid Marks & Visual/Shader Polish
- Task 20: Mobile Touch Controls, Accessibility & Full E2E Suite
- **Checkpoint 6**: Release-ready verification (`check`, `lint`, `test:unit`, `test:e2e`, `build`).

## Risks and Mitigations

| Risk                                       | Impact | Mitigation                                                                                                |
| ------------------------------------------ | ------ | --------------------------------------------------------------------------------------------------------- |
| Car tunneling or getting stuck on walls    | High   | Fixed `dt = 1/60` delta clamp + continuous lateral track-boundary projection clamping within barriers.    |
| WebGL memory leaks on track switch/restart | Medium | Explicit `dispose()` methods on all Three.js geometries, materials, and renderer; verified in Playwright. |
| Svelte 5 reactivity overhead at 60 Hz      | Medium | Keep simulation in plain TS structs; push throttled HUD snapshots to `.svelte.ts` state.                  |
| Headless WebGL failures in CI/Playwright   | Medium | Use Chromium ANGLE/SwiftShader flags in `playwright.config.ts`.                                           |
| AI bunching or stalling at tight hairpins  | Medium | Lookahead curvature speed profiler + lateral passing offsets + automatic stuck-recovery reverse logic.    |

## Project-Wide Definition of Done

1. All acceptance criteria in `tasks/todo.md` checked off after verification.
2. Zero `any`, `@ts-ignore`, or `eslint-disable` usages.
3. `npm run check`, `npm run lint`, `npm run test:unit`, and `npm run build` pass cleanly after final edits (plus `npm run test:e2e` at phase checkpoints).
