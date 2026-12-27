# Implementation Plan: Space Waves (`space-waves`)

Source blueprint & assets:

- Reference code & math: [dev/skywaves/text.md](../dev/skywaves/text.md) (1,178 lines — constants, `InputQueue`, `ObstacleEval`, `SweptCollision`, `WaveSimulation`, `FixedLoop`, `TrailRibbonMesh`)
- Visual asset packs: [dev/skywaves/Space Waves SVG Asset Pack.html](../dev/skywaves/Space%20Waves%20SVG%20Asset%20Pack.html) (114 SVGs, 12 categories, 0 `<filter>`, 14 `<text>` elements to sanitize) and [dev/skywaves/Space Waves SVG Asset Pack1.html](../dev/skywaves/Space%20Waves%20SVG%20Asset%20Pack1.html) (37 core keyed SVGs, 0 `<filter>`, 0 `<text>`)

## Overview

Build **Space Waves** (`src/lib/games/space-waves/`), an authentic, razor-sharp one-button 2D diagonal precision arcade game inside **Side Quest**. Hold to climb at `+45°` (or `+63.43°` in optional Mini-Wave), release to dive at `-45°`, safely slide along flat ceilings/floors and matching 45° slopes in standard worlds (`allowSafeSlide: true`), and dodge lethal surfaces in World 3 (`Lava Core`, `allowSafeSlide: false`), forgiving inset spikes, and rotating/moving saw gears. Ships with **Classic** (30 handcrafted levels across Worlds 1–3 + Special World), **Practice** (`Q`/`E` checkpoint flag stack), **Endless** (Reachability-Cone chunk generator scored in meters), **Race** (5 deterministic AI ghost rivals), and **Diamond Meta-Progression** (cosmetic arrows, trails, colors + Daily Wheel).

## Side Quest Architecture Adaptations

> The standalone blueprint mentions CrazyGames SDK v3, Howler.js, and standalone Vite `base: './'`. Inside **Side Quest**, we reuse the platform's existing infrastructure with **zero new npm dependencies**:

- **Renderer & Runtime:** Installed **PixiJS v8** (`^8.23.0`) via `PixiHost` + imperative `PlayableGame` mounted inside `<GameShell>` on `/games/space-waves` (`client-registry.ts`, `kind: 'imperative'`). No React, no Three.js, no Howler.js, no CrazyGames SDK.
- **240 Hz Sub-Tick Physics Isolation:** Keep `src/lib/platform/loop.ts` (`1/60s`) untouched for existing games. Implement Space Waves' dedicated pure **`240 Hz` (`FIXED_DT = 1/240`) fixed-timestep accumulator** + **64-slot timestamped `InputQueue` ring buffer** inside `src/lib/games/space-waves/game/fixed-loop.ts` & `input-queue.ts` (zero DOM/Pixi/Svelte imports, runs deterministically in Vitest). Clamp `MAX_FRAME_DT = 0.05` (12 sub-ticks max) per Side Quest Rule `02` so background tabs never stall or tunnel.
- **Zero-Allocation Hot Loop:** Pre-allocate `TrailRibbonMesh` (`256`-anchor `Float32Array` triangle-strip, 1 draw call), `ParticleContainer` pool (`128` pre-warmed particles), 1D X-sorted active obstacle window, scratch `EvalPos`/`SlideResult` structs, and update HUD only when displayed integer/state values change (no Svelte `$state()` proxies in the loop).
- **Audio (`platformAudio`):** Do **not** add Howler.js. Synthesize crisp low-latency micro-SFX (tap, slide hum, diamond chime, crash shatter, checkpoint, win) via `platformAudio`'s synth bus helper, and register looping `.ogg` music tracks under `static/audio/space-waves/` (`AUDIO_PACK_CUES` + `audio_manifest.json` + `ASSET_LICENSES.md`) with persistent `touchend`/`click` unlock handled cleanly through `platformAudio`.
- **Persistence & Anti-Cheat:** Store progress in versioned `SpaceWavesSaveData` (`schemaVersion: 1`) implementing `GameSaveDescriptor<SpaceWavesSaveData>` via `createAccountStateController` (owner-scoped guest fallback + cloud merge). Validate scores, PB-delta diamond payouts, unlock purchases, and replay digests inside pure static `src/lib/server/games/space-waves-plugin.ts` (registered lazily in `src/lib/server/games/registry.ts`).
- **CSP-Safe Sanitized SVGs:** Extract unique SVGs from `Space Waves SVG Asset Pack.html` / `Pack1.html` into `src/lib/games/space-waves/renderer/assets/`, stripping all `<text>` elements and `font-family` attributes (replace wordmark & wheel numbers with DOM/canvas text or pure `<path>` glyphs), prefixing IDs with `sw_`, and verifying **0 `<filter>` / 0 `<text>` / 0 external fonts** via Vitest. Bake all textures once into a PixiJS atlas at boot (`player`/`hazards`/`glows`).
- **Platform Visual Restraint:** Menus, pause, shop, and HUD chrome strictly obey Side Quest's Day/Night `--ka-*` tokens and flat `1px` hairline layout (`07-svelte-ui.md`); inside the WebGL arena, each World renders its own crisp figure-ground `ThemePalette` (`Deep Space`, `Neon Grid`, `Lava Core`, `Singularity`).
- **No `vite.config.ts` Pixi Bucket Changes:** Follow Rule `05` — import `'pixi.js/unsafe-eval'` cleanly via `PixiHost`, never add a manual `vendor-pixi` split, and verify cold-load isolation on `/` (`client-registry.test.ts` + `check:chunks`).

## Directory Structure (`src/lib/games/space-waves/`)

```text
src/lib/games/space-waves/
├── game/                   # Pure deterministic TS (0 DOM, 0 Pixi, 0 Svelte)
│   ├── constants.ts        # 240 Hz, speed tiers, dual-hitbox radii, bevel & shrink ratios
│   ├── types.ts            # WorldDef, LevelDef, ObstacleDef, EndlessChunkDef, RunState, HudSnapshot
│   ├── input-queue.ts      # 64-slot timestamped ring buffer + unified 1-button bitmask
│   ├── obstacle-eval.ts    # Pure time-based motion (linear/orbit) + 1D X-sorted active window
│   ├── swept-collision.ts  # DistSq, inset spike AABB, saw circle, slide clamp, 0.06 corner bevel, 45° slopes
│   ├── wave-physics.ts     # 240 Hz WaveSimulation stepper + Practice checkpoint stack
│   ├── fixed-loop.ts       # Accumulator + MAX_FRAME_DT clamp + alpha interpolation
│   ├── endless-generator.ts# Reachability-Cone chunk stitcher + distance tier ramp
│   ├── race-ai.ts          # 5 deterministic ghost rivals tracking raceCenterline + danger rolls
│   ├── level-linter.ts     # Gap height G, 45° turn window (ms), CPS & BPM beat-sync validator
│   └── rules.ts            # PB-delta diamond math, score bounds, replay digest validators
├── levels/                 # Static JSON packs (lazy-loaded per World)
│   ├── worlds.json         # World 1 (Deep Space), World 2 (Neon Grid), World 3 (Lava Core), Special
│   ├── endless-chunks.json # 40+ validated T1–T4 modular chunks
│   ├── world1/             # 10 Classic levels (Green → Yellow)
│   ├── world2/             # 10 Classic levels (Yellow → Orange + Demon finale)
│   ├── world3/             # 10 Lava Core levels (allowSafeSlide: false)
│   └── special/            # 5 Singularity unlockable levels (2,000 diamonds)
├── progression/
│   ├── economy.ts          # Skin catalog (12 arrows, 8 trails, 12 colors), Daily Wheel, purchase ops
│   ├── save.ts             # schemaVersion: 1, parse/merge/summarize/extractMetrics + score submissions
│   └── types.ts            # SaveDataV1, RunReport, SkinCatalog types
├── renderer/
│   ├── assets/             # Sanitized SVG defs (sw_* IDs, 0 <filter>, 0 <text>)
│   ├── sprites.ts          # Boot-time SVG atlas baker + 2 soft-glow textures + warmup render
│   ├── trail-ribbon.ts     # Zero-alloc 256-anchor Float32Array triangle-strip TrailRibbonMesh
│   ├── particle-pool.ts    # Pre-warmed 128-particle ParticleContainer wrapper
│   ├── pixi-scene.ts       # 3 RenderGroup layers (bg, world, fx), DPR cap, context-loss recovery
│   ├── sound-engine.ts     # platformAudio synth SFX + seamless .ogg BGM + iOS resume discipline
│   ├── space-waves-game.ts # PlayableGame imperative orchestrator + lifecycle/teardown
│   ├── sw-hud.ts           # Edge-pinned throttled DOM HUD (progress bar, race dots, practice flags)
│   ├── sw-menus.ts         # Flat --ka-* World/Level select, Pause, Crash/Win cards, Skin Shop, Wheel
│   └── sw-theme.ts         # World palette switching & reduced-flash option
```

## Registration Touchpoints (4 Core + Media)

1. `src/lib/platform/game-catalog.ts` — Add `space-waves` manifest (`engine: 'pixi'`, `category: 'Arcade'`, `status: 'playable'`, `GAME_ACCENT_PRESETS.cobalt` or new distinct accent, boards: `endless` + `classic` + `race`).
2. `src/lib/platform/registry/client-registry.ts` — Lazy `createImperativeRuntimeEntry('space-waves', ...)`.
3. `src/lib/server/games/space-waves-plugin.ts` + `src/lib/server/games/registry.ts` — Pure static plugin registration, score/diamond/skin anti-cheat.
4. `src/lib/platform/audio/manifest.ts` + `static/audio/audio_manifest.json` + `static/audio/space-waves/` + `static/og/space-waves.png` (`1200×630`) + `ASSET_LICENSES.md` + `src/lib/platform/ui/GameThumbnail.svelte`.

## Milestones & Task Map

Detailed checklist lives in [tasks/space-waves-todo.md](./space-waves-todo.md):

- **Phase 1 — Platform Registration & Pure 240 Hz Core (Tasks 1–4):** Register manifests/stubs, port & test `constants`, `types`, `input-queue`, `obstacle-eval`, `swept-collision` (corner-bevel snag fix), `wave-physics`, `fixed-loop`, and `level-linter`.
- **Phase 2 — Zero-Alloc PixiJS v8 Renderer & Audio (Tasks 5–8):** Extract & sanitize SVGs (`0 <filter>`, `0 <text>`), build atlas + soft-glow baker, `TrailRibbonMesh`, `ParticlePool`, 3-`RenderGroup` `PixiScene`, `SoundEngine` via `platformAudio`, and wire `PlayableGame` lifecycle with 1 Green test level + 1 Red 1-block stress corridor.
- **Phase 3 — HUD, Menus & Practice Mode (Tasks 9–11):** Build throttled flat `--ka-*` HUD, World/Level Select grid (difficulty faces, PB%, Clean-Clear badge), Pause/Crash/Win instant-retry overlays, and `Q`/`E` Practice Mode checkpoint stack (5 flags + 0.8s countdown).
- **Phase 4 — Modes: Endless Generator, Race AI & Diamond Economy (Tasks 12–15):** Build Reachability-Cone `endless-generator.ts` + 40 validated chunks, `race-ai.ts` (5 non-colliding ghost rivals), PB-delta diamond economy + Skin Shop (12 arrows, 8 trails, 12 colors) + UTC Daily Wheel, and server-authoritative `space-waves-plugin.ts` + `save.ts`.
- **Phase 5 — Classic Content Pack (30+ Levels) & Dev Level Linter/Editor (Tasks 16–18):** Author Worlds 1–3 (30 levels: Deep Space, Neon Grid, Lava Core) + 5 Special World Singularity stages (all passing `LevelLinter.ts`), plus optional dev-only level authoring tool (`scripts/lint-space-waves-levels.mjs` + `/editor` route).
- **Phase 6 — Profiling, E2E Verification, Thumbnail & Release Gate (Tasks 19–21):** Full unit/integration/server tests, Playwright E2E across Chromium/WebKit/Firefox (Hub launch, guest/auth, real input, Practice, Endless, Race, mobile DPR, 5× `?perf=1` leak check), 30s GC/draw-call budget check (`< 20` draw calls, flat heap), `static/og/space-waves.png`, `GameThumbnail.svelte`, `ASSET_LICENSES.md`, and memory updates.

## Risks & Mitigations

| Risk                                                                                   | Impact | Mitigation                                                                                                                                                                |
| :------------------------------------------------------------------------------------- | :----: | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Corner-snag deaths entering 1-block gaps while ceiling-sliding (original Level 39 bug) |  High  | Implement `CORNER_BEVEL_TOLERANCE = 0.06` snap-to-surface pass before fatal core check + dedicated Vitest stress corridor test.                                           |
| 240 Hz sub-tick loop drifting between 30 / 60 / 144 Hz refresh rates                   |  High  | Timestamped 64-slot `InputQueue` ring buffer + deterministic accumulator test comparing final `(x, y)` across 30/60/144 Hz schedules.                                     |
| Moving saws drifting on Practice checkpoint reload                                     |  High  | Evaluate motion strictly from `elapsedLevelTime` (`sin`/`cos`), never incremental `+= dt` accumulation.                                                                   |
| Unsolvable Endless chunk transitions                                                   |  High  | Enforce Reachability Cone invariant `                                                                                                                                     | yEntryB - yExitA | <= 0.75 * k * gapX` in both runtime picker and Vitest test over all chunk pairs. |
| CSP failures from SVG `<text>` / `<filter>` / inline fonts                             |  High  | Strip all `<text>`, `font-family`, and `<filter>` tags when extracting `dev/skywaves/` SVGs; assert via `assets.test.ts`.                                                 |
| First-frame GPU stall & sawtooth GC on Chromebooks/phones                              |  High  | Pre-bake atlas + soft glow textures + warmup render at boot; `TrailRibbonMesh` `Float32Array` ring buffer; `ParticleContainer` pool; DPR cap (`1` mobile, `<=2` desktop). |
| Diamond farming on first 10% of Classic levels                                         | Medium | Award Classic diamonds strictly on `deltaPct = max(0, runPct - prevBestPct)` + one-time clear bonus, enforced in `space-waves-plugin.ts`.                                 |
| `hub.rawBytes` Tailwind CSS budget pressure (`tests/e2e/hub.spec.ts:950`)              | Medium | Build game UI with imperative DOM + scoped `<style>` tokens (like Nebula Dash's `nd-scope`) to avoid bloating shared `_layout.*.css`.                                     |

## Open Questions

1. **Game slug & title:** Confirm **`space-waves`** (`/games/space-waves`, title **Space Waves**), matching the blueprint (folder `dev/skywaves/` stays untracked reference material).
2. **Accent preset on Hub:** Reuse **`cobalt` (`#255387`)** or add a restrained new preset (e.g., **electric slate / cyan-blue `#1f5c99`**) so Hub cards stay visually distinct? _(Default: reuse `cobalt` or add a muted slate-blue preset if approved.)_
3. **Classic MVP level count:** Author **10 levels per main World (30 total) + 5 Special World (35 total)** right away in Phase 5, or start with a tight **6 per World (18 total) + 3 Special (21 total)** vertical slice to ship faster and expand? _(Default: 30 + 5 = 35 linted levels.)_
4. **Dev-only Level Editor (`/editor`):** Include a browser-based `/editor` route (guarded behind `dev` mode so it adds 0 bytes to production) or rely on a CLI compiler + `LevelLinter` script first? _(Default: CLI `lint-space-waves-levels.mjs` mandatory + dev-only `/editor` as optional bonus task.)_
5. **BGM Audio Files:** Should we source/add 3–4 seamless `.ogg` tracks under `static/audio/space-waves/` (recorded in `ASSET_LICENSES.md`) or reuse existing upbeat Side Quest synth loops for MVP while wiring custom Web Audio micro-SFX? _(Default: Web Audio synthesized micro-SFX + dedicated `.ogg` tracks once provided/approved.)_
