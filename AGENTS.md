# AGENTS.md — Side Quest (Multi-Game Platform & Kerb Racing)

> **Modular Rules, Skills, Templates, Memory & Hooks (Antigravity / Codex / Claude Code):**
> All project rules (`00`–`14`), slash workflows & skills, templates, memory logs, and automated `PreToolUse`/`PostToolUse` hooks live in [`.agent/`](./.agent/README.md) (see also [CLAUDE.md](./CLAUDE.md)). Before any task:
>
> 1. Read [`.agent/rules/00-core-behavior.md`](./.agent/rules/00-core-behavior.md) (always) and [`.agent/README.md`](./.agent/README.md) to pick matching rules.
> 2. Read [`.agent/rules/01-tech-stack-and-architecture.md`](./.agent/rules/01-tech-stack-and-architecture.md) and [`.agent/rules/02-game-loop-and-lifecycle.md`](./.agent/rules/02-game-loop-and-lifecycle.md) for any game/loop/state work (and [`13-database-serverless.md`](./.agent/rules/13-database-serverless.md) / [`14-security-and-secrets.md`](./.agent/rules/14-security-and-secrets.md) for DB, auth, or API changes).
> 3. Follow matching skills/workflows in `.agent/skills/` (`new-game`, `fix-bug`, `release`, `add-sidequest-game`, `integrate-game-audio`, `performance-audit`, `fix-jitter-lag`) and reuse `.agent/templates/`.
> 4. Check and update `.agent/memory/decisions.md` and `.agent/memory/known-issues.md` when resolving pitfalls or making architectural changes.
> 5. Apply the gates in [rule 12](./.agent/rules/12-testing-and-release.md) to the paths changed. Record what passed, what was skipped, and any outstanding warnings.
> 6. Use the [audit remediation tracker](./audit/side-quest-40-game-readiness.md) for shared-runtime and persistence findings. Close an item with its regression result and fixing commit or PR.

## Project Overview

**Side Quest** is a multi-game browser gaming platform built with **SvelteKit 3** (configured in `vite.config.ts`; no `svelte.config.js`), **Svelte 5 (runes mode)**, **TypeScript (strict)**, **Tailwind CSS v4**, **Canvas 2D**, **PixiJS v8** (with **Rapier2D** for Skyhook), **Vanilla Three.js**, and **MongoDB**. The root route (`/`) presents the **Game Hub** launcher where players choose a game, and each game lives in its own isolated domain module (`src/lib/games/<slug>/`) mounted through `<GameShell>` on `/games/[slug]`. Read [rule 05](./.agent/rules/05-pixi-rapier2d.md) for PixiJS or Rapier2D work.

## Commands

Run from the repository root:

- `npm run dev` — Start Vite development server
- `npm run check` — Run `svelte-kit sync` and `svelte-check --tsconfig ./tsconfig.json`
- `npm run lint` — Run Prettier check and ESLint (`recommendedTypeChecked`)
- `npm run format` — Format workspace files with Prettier
- `npm run build` — Build production SvelteKit bundle
- `npm run test:unit` — Run Vitest unit tests (`tests/unit/`)
- `npm run test:e2e` — Run Playwright browser tests (`tests/e2e/`)
- `npm run db:indexes` — Out-of-band MongoDB index sync (`scripts/db-indexes.mjs`)
- `npm run verify` — Full verification gate (`check`, `lint`, `test:unit`, `build`)
- `npm run verify:game -- <slug>` — Fast single-game scoped gate (`svelte-check`, scoped Prettier/ESLint, `tests/unit/<slug>/` + `<slug>-plugin.test.ts`, Chromium `tests/e2e/<slug>/`, `check:chunks`). Pass `--all-browsers` and/or `--with-hub` at game phase checkpoints; `--unit-only` / `--skip-e2e` for fast inner loops.
- `npm run verify:full` — Runs `verify`, production/critical `npm audit`, and the browser suite. Use `npm run verify:release` with an explicit disposable replica set in `TEST_MONGODB_URI` for the complete [rule 12](./.agent/rules/12-testing-and-release.md) gate.

## Architecture & Layer Boundaries

Keep shared platform infrastructure, individual games, simulation, rendering, audio, input, persistence, and UI strictly separated:

```text
src/
├── env.ts                             # Typed $app/env/private env var schema (defineEnvVars)
├── hooks.server.ts                    # Request auth/DB locals, security headers & scrubbed HandleServerError
├── hooks.client.ts                    # Sanitized client HandleClientError logging (PII-scrubbed)
├── routes/
│   ├── +layout.svelte                 # App shell, favicon, default title, global CSS
│   ├── layout.css                     # Shared Day/Night (--ka-*) design tokens
│   ├── +page.svelte                   # Clean initial landing screen & Game Hub (canonical + absolute OG)
│   ├── sitemap.xml/+server.ts         # Dynamic XML sitemap from playable GAME_CATALOG routes
│   ├── profile/, verify-email/, reset-password/ # Account utility routes (noindex, nofollow)
│   ├── privacy/, terms/, support/     # Configurable operator disclosures & support portal
│   ├── api/                           # auth/*, account/* (incl. export/delete), games/[slug]/*, leaderboards/*, support, health, telemetry/game
│   └── games/
│       ├── +layout.server.ts          # Per-game runtime kill-switch gate (503 maintenance)
│       ├── +error.svelte              # Styled game route error & 503 maintenance screen
│       └── [slug]/+page.svelte        # Canonical dynamic game route (<GameHead> + <GameShell>)
├── lib/
│   ├── platform/                      # Shared multi-game engine & portal infrastructure
│   │   ├── audio/                     # Typed static AudioEngine (static/audio/audio_manifest.json)
│   │   ├── auth/                      # Client auth store & score-outbox orchestration
│   │   ├── display/                   # HiDPI 2D canvas viewport helpers (desktop<=2, mobile<=1.5)
│   │   ├── engine/                    # PlayableGame contract, GameShellControlsBridge, ClientGameRuntimeEntry
│   │   ├── game-catalog.ts            # GameManifest & per-game non-neon palette registry
│   │   ├── observability/             # Shared PII-scrubbing error sanitizer
│   │   ├── theme.svelte.ts            # Shared Day / Night theme state & persistence
│   │   ├── loop.ts                    # Shared deterministic FixedStepAccumulator (MAX_FRAME_DT = 0.05)
│   │   ├── input/                     # Shared Keyboard + Gamepad polling -> InputFrame
│   │   ├── juice/                     # Hitstop & screen shake utilities
│   │   ├── progression/               # createAccountStateController + durable score-outbox
│   │   ├── registry/                  # Lazy client-registry () => import(...) map
│   │   ├── storage/                   # Resilient sessionStorage fallback + replay-db (IndexedDB)
│   │   ├── telemetry/                 # Cookieless game lifecycle & crash beacon helpers
│   │   └── ui/                        # GameHub, GameAccessGate, GameShell (<svelte:boundary>), GameHead, PerfMonitor
│   ├── server/                        # Auth, Mongo repos, anti-cheat runTokens, kill-switch availability, observability, game plugins
│   └── games/
│       ├── kerb-racing/               # Flagship 3D circuit racer (Three.js)
│       ├── ping-pong/                 # Canvas 2D arcade table tennis
│       ├── neon-dash/                 # Canvas 2D rhythm platformer
│       ├── pacman/                    # Canvas 2D maze chase
│       ├── skyhook/                   # PixiJS + Rapier2D grappling arcade
│       ├── shooter/                   # PixiJS tactical shooter
│       └── nebula-dash/               # PixiJS bullet hell
```

Root legal & operational ledgers include `ASSET_LICENSES.md` and `static/robots.txt`.

### Hard Architectural Rules

1. **Multi-Game Isolation**: Each game lives under `src/lib/games/<slug>/` and mounts through `src/routes/games/[slug]/+page.svelte` and `<GameShell>`. The Svelte component path uses `<svelte:boundary>`. Both runtime types own recovery for callbacks outside the component boundary. Never cross-import between two different games; shared primitives belong strictly in `src/lib/platform/`.
2. **Client & Server Registry Contracts**: Register games lazily in `client-registry.ts` using either `kind: 'svelte'` (a Svelte 5 wrapper registering `GameShellControlsBridge`) or `kind: 'imperative'` (`PlayableGame`). Keep `src/lib/server/games/registry.ts` purely static (zero `$app/env/private` or MongoDB imports; enforce runtime kill-switches in `availability.ts`), and keep Hub summaries lightweight and independent of game internals.
3. **Pure Simulation Isolation**: Pure simulation modules (`src/lib/platform/loop.ts`, and per-game `track/`, `physics/`, `ai/`, `game/` except `.svelte.ts` UI bridges, and `progression/` except `storage.ts`) MUST NOT import `three`, `pixi.js`, `@dimforge/rapier2d-compat`, DOM/browser globals (`window`, `document`), or Svelte APIs. They must run deterministically in Node/Vitest.
4. **SEO & Utility Route Hygiene**: Emit canonical URLs and absolute `og:image`/`og:url` metadata via `GameHead.svelte`, `/`, and `/sitemap.xml`, keep `<meta name="robots" content="noindex, nofollow" />` on `/profile`, `/verify-email`, and `/reset-password`, and record new `static/audio/` or `static/og/` assets in `ASSET_LICENSES.md`.
5. **Fixed-Timestep Determinism**: Simulation steps run at `FIXED_DT = 1 / 60` seconds with `MAX_FRAME_DT = 0.05` clamping so results do not vary with monitor refresh rate.
6. **Renderer Ownership & Disposal**: All Three.js / Canvas / Pixi scene objects, procedural meshes, materials, and cameras live in each game's `renderer/` folder. Every created `BufferGeometry`, `Material`, `Texture`, `InstancedMesh`, shadow target, and `WebGLRenderer` must be explicitly disposed on track change or route unmount (e.g., when returning to `/`).
7. **Svelte 5 Runes Mode**: `vite.config.ts` enforces runes mode across the project. Use `$state`, `$derived`, `$effect`, and `$props`. Keep high-frequency 60 Hz simulation data in plain TypeScript objects and sync throttled/display snapshots into reactive `.svelte.ts` state for the HUD.
8. **Mount Ownership**: Each mount owns its pending work, registered callbacks, and acquired resources. Dispose them on failure, cancellation, and exit. Route frame and resize failures through the runtime’s recovery path. Verify a late completion after replacement and a failure after first play. See [rule 02](./.agent/rules/02-game-loop-and-lifecycle.md).
9. **No Dumping-Ground Files**: Never create `utils.ts`, `helpers.ts`, `common/`, or `misc/`. Place every file in its specific domain folder above.
10. **Path Aliases**: Use `#lib/...` (configured in `package.json`) for cross-module imports inside `src/lib/`.

## Visual Design, Landing Screen & Clean Color System

UI across `/` and every `/games/<slug>` game must feel intentionally crafted, restrained, and cohesive — never like a generic AI template:

- **No Funky or Neon "AI-Slop" Colors**: Do NOT use blue-slate radial backgrounds (`#090f1c` / `slate-950` glows), neon `box-shadow` glowing dots, multi-color rainbow gradients, saturated neon badge clutter, or internal developer copy/file paths on player-facing screens.
- **Day & Night Mode (`src/routes/layout.css` + `src/lib/platform/theme.svelte.ts`)**:
  - **Day Mode (`data-theme="day"`)**: Warm Alabaster `#F5F5F2` canvas, `#FFFFFF` card surface, `#ECECE8` subtle surface, `#DCDCD6` 1px hairline borders, `#141413` carbon primary ink, `#575753` neutral secondary ink; crisp frosted ivory HUD panels (`rgba(250, 250, 247, 0.92)`) over 3D scenes.
  - **Night Mode (`data-theme="night"`, default)**: Neutral Matte Carbon `#121211` canvas, `#1A1A18` card surface, `#242421` subtle surface, `#2C2C28` 1px hairline borders, `#F4F4F1` ink, `#B5B5AE` secondary ink; crisp matte carbon HUD overlays (`rgba(20, 20, 19, 0.90)`) with zero blue-slate tint.
  - Both `/` and every game must respect the shared `Day` / `Night` switcher, and 3D games should additionally support per-session `Auto / Day / Night` scene lighting where applicable.
- **Per-Game Color Variation (`GameManifest.theme`)**: Do NOT reuse the exact same accent color across every game on the platform. Keep shared platform chrome neutral while each game declares its own clean, non-neon accent tokens in `game-catalog.ts` (e.g., Racing Crimson `#B92B27` for Kerb Racing, Forest Green `#1F6E4A`, Paddock Cobalt `#255387`, Terracotta Ochre `#A95826`, Steel Indigo `#3F4B75` for other titles). Semantic status uses muted Sage and understated metallic Bronze/Silver/Gold tones only where functionally needed.
- **Initial Landing Screen (`/`)**: `/` serves as a clean, player-first landing page for **Side Quest** with a direct above-the-fold launch CTA, Day / Night toggle, platform overview, and crisp **Game Library** cards styled with each game's distinct accent.

## Performance, Responsiveness & Zero-Jitter Gameplay

Smooth, lag-free, low-latency driving feel is a first-class requirement on every change:

- **Fast Input Response**: Poll keyboard, gamepad, and touch inputs at the start of every frame with zero artificial delay on throttle/brake/steer; blur clicked HUD buttons immediately so `Space` (handbrake) never triggers UI focus actions.
- **Jitter-Free Frame Pacing**: Run physics at `FIXED_DT = 1 / 60` (`MAX_FRAME_DT = 0.05` from `#lib/platform/loop.js`), and drive camera tracking with frame-rate-independent exponential smoothing (`1 - Math.exp(-k * dt)`) and shortest-angle yaw wrapping so motion stays silky across 60/120/144+ Hz displays.
- **Zero Per-Frame GC / Lag Spikes**: Never allocate objects, arrays, `THREE.Vector3`s, or run `JSON.parse`/`localStorage` inside 60 Hz physics, AI, audio, or render hot paths; reuse pre-allocated scratch buffers and `Float64Array` tables.
- **Lean GPU & DOM Budget**: Cap `devicePixelRatio` at `<= 2` on desktop and `<= 1.5` on mobile, keep shadow maps `<= 1024x1024`, merge or instance static/particle geometry to minimize draw calls, throttle reactive Svelte HUD snapshots (`~20 Hz`), and avoid forced DOM layout reflows during animation frames.

## Code Quality & Type Safety

- **Zero `any` Policy**: Never use `any`, `@ts-ignore`, or `eslint-disable`. Use strict interfaces, discriminated unions, generics, or `unknown` with type guards.
- **Zero Build or Lint Errors**: `npm run check`, `npm run lint` (Prettier + ESLint), and `npm run build` must always pass with zero errors and zero warnings before any task is considered complete.
- **Size & Complexity Limits**: Keep standard modules concise (< 300–500 lines), functions <= 75 lines, and nesting <= 3 levels.

## Phase-Wise Workflow Contract

1. **Source of Truth**: `tasks/plan.md` holds the architecture and phase roadmap; `tasks/todo.md` holds the ordered tasks and checkpoints.
2. **Phase-by-Phase Execution**: Work strictly one phase (and one task) at a time in dependency order. Do not start Phase `N + 1` until Phase `N`'s Checkpoint passes completely.
3. **Track Progress**: Update `tasks/todo.md` checkboxes as each task is completed and verified.
4. **Definition of Done (Every Task & Checkpoint)**:
   - Acceptance criteria for the task are met.
   - `npm run check` and `npm run lint` pass with zero errors.
   - Relevant Vitest unit tests (and Playwright tests at checkpoints) pass after the final edit.
   - `npm run build` succeeds.
