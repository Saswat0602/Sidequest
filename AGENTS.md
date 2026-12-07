# AGENTS.md — Kerb Racing

## Project Overview

**Kerb Racing** is a deterministic 3D sim-cade circuit racing game built with **SvelteKit 3**, **Svelte 5 (runes mode)**, **TypeScript (strict)**, **Tailwind CSS v4**, and **Three.js**. Players attack braking zones, apexes, and rumble kerbs across 4 progressively technical circuits against AI opponents and Time Trial ghost cars.

## Commands

Run from the repository root:

- `npm run dev` — Start Vite development server
- `npm run check` — Run `svelte-kit sync` and `svelte-check --tsconfig ./tsconfig.json`
- `npm run lint` — Run Prettier check and ESLint (`recommendedTypeChecked`)
- `npm run format` — Format workspace files with Prettier
- `npm run build` — Build production SvelteKit bundle
- `npm run test:unit` — Run Vitest unit tests (`tests/unit/`) _(added in Phase 1)_
- `npm run test:e2e` — Run Playwright browser tests (`tests/e2e/`) _(added in Phase 1)_
- `npm run verify` — Full verification gate (`check`, `lint`, `test:unit`, `build`) _(added in Phase 1)_

## Architecture & Layer Boundaries

Keep simulation, rendering, audio, input, persistence, and UI strictly separated:

```text
src/
├── routes/                  # SvelteKit routes (+layout.svelte, +page.svelte, layout.css)
└── lib/
    ├── track/               # Closed 3D splines, elevation, kerb/surface queries, 4 circuit definitions
    ├── physics/             # Sim-cade vehicle dynamics, weight transfer, tyre grip, car collisions
    ├── ai/                  # Curvature speed profiler, racing-line steering/braking, overtaking
    ├── game/                # Fixed-timestep loop, lap/sector timing, standings, ghost buffer, session
    ├── input/               # Keyboard, Gamepad API, mobile touch controls -> unified InputFrame
    ├── renderer/            # Three.js WebGL host, procedural track/car meshes, cameras, particles
    ├── audio/               # Web Audio API procedural engine RPM, kerb rumble, tyre screech, chimes
    ├── progression/         # Career unlocks, Bronze/Silver/Gold medals, validated localStorage storage
    └── ui/                  # Svelte 5 HUD, minimap, menus, level select, pause/podium, touch overlay
```

### Hard Architectural Rules

1. **Pure Simulation Isolation**: Modules in `src/lib/track/`, `src/lib/physics/`, `src/lib/ai/`, `src/lib/game/` (except `.svelte.ts` UI state bridges), and `src/lib/progression/` (except `storage.ts`) MUST NOT import `three`, DOM/browser globals (`window`, `document`), or Svelte APIs. They must run deterministically in Node/Vitest.
2. **Fixed-Timestep Determinism**: Vehicle physics, AI, collisions, and lap timing run at `FIXED_DT = 1 / 60` seconds with frame-delta clamping so results do not vary with monitor refresh rate.
3. **Renderer Ownership & Disposal**: All Three.js scene objects, procedural meshes, materials, and cameras live in `src/lib/renderer/`. Every created `BufferGeometry`, `Material`, `Texture`, and `WebGLRenderer` must be explicitly disposed on track change or component unmount.
4. **Svelte 5 Runes Mode**: `vite.config.ts` enforces runes mode across the project. Use `$state`, `$derived`, `$effect`, and `$props`. Keep high-frequency 60 Hz simulation data in plain TypeScript objects and sync throttled/display snapshots into reactive `.svelte.ts` state for the HUD.
5. **No Dumping-Ground Files**: Never create `utils.ts`, `helpers.ts`, `common/`, or `misc/`. Place every file in its specific domain folder above.
6. **Path Aliases**: Use `#lib/...` (configured in `package.json`) for cross-module imports inside `src/lib/`.

## Code Quality & Type Safety

- **Zero `any` Policy**: Never use `any`, `@ts-ignore`, or `eslint-disable`. Use strict interfaces, discriminated unions, generics, or `unknown` with type guards.
- **Size & Complexity Limits**: Keep standard modules concise (< 300–500 lines), functions <= 75 lines, and nesting <= 3 levels.
- **Zero Per-Frame Heap Churn**: Avoid allocating temporary vectors/arrays inside the 60 Hz physics/render hot paths; reuse pre-allocated buffers or scalar fields.

## Phase-Wise Workflow Contract

1. **Source of Truth**: `tasks/plan.md` holds the architecture and phase roadmap; `tasks/todo.md` holds the ordered tasks and checkpoints.
2. **Phase-by-Phase Execution**: Work strictly one phase (and one task) at a time in dependency order. Do not start Phase `N + 1` until Phase `N`'s Checkpoint passes completely.
3. **Track Progress**: Update `tasks/todo.md` checkboxes as each task is completed and verified.
4. **Definition of Done (Every Task & Checkpoint)**:
   - Acceptance criteria for the task are met.
   - `npm run check` and `npm run lint` pass with zero errors.
   - Relevant Vitest unit tests (and Playwright tests at checkpoints) pass after the final edit.
   - `npm run build` succeeds.
