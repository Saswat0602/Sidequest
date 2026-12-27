# Implementation Plan: Midnight Apex 3D (`midnight-apex`)

Source specs:

- `dev/apex3d/Midnight Apex 3D — Cyberpunk Street Pursuit.html` (1,668 lines — playable r128 WebGL prototype)
- `dev/apex3d/Midnight Apex 3D — Complete SVG, Multi-Car & Multi-Level Kit.html` (2,217 lines — 56 SVGs, 10 cars, 10 upgrade/perk cards, 6 district levels, Heat ★1–★5 AI, 10 pickups/hazards, TS spec)
- `dev/apex3d/midnight-apex-3d-audio-pack/` (53 stereo 44.1 kHz WAVs: 10 BGMs + 43 SFX, `audio-manifest.json`, `MidnightApexAudioEngine.ts`)

> Note: Existing `tasks/plan.md` and `tasks/todo.md` remain untouched because Nebula Dash still has unchecked manual QA items.

## Overview

Port and upgrade **Midnight Apex 3D** into Side Quest's 13th playable game (`src/lib/games/midnight-apex/`, route `/games/midnight-apex`) using **installed Vanilla Three.js (`three@^0.187.0`)**, pure deterministic **60 Hz TypeScript simulation**, **53 compressed `.ogg` + `.mp3` audio cues** wired through `platformAudio`, owner-scoped versioned persistence + `midnightApexServerPlugin` anti-cheat (`campaign` and `endless` ranked boards), and a **clean, cyberpunk street-pursuit Showroom Dashboard** built over a live rotating 3D supercar backdrop.

## Prototype → Complete Kit → Production Gap Analysis

| Dimension          | Single-File Prototype (`Street Pursuit.html`)                                  | Complete Kit Spec (`Complete Kit.html`)                                              | Side Quest Production Target                                                                                |
| ------------------ | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| Rendering / Bundle | CDN `three.js r128`, CDN Tailwind, Google Fonts (violates CSP)                 | Procedural 3D car specs + 56 SVGs + `CanvasTexture` decals                           | Installed `three@^0.187.0` behind dynamic `() => import(...)`; `check:chunks` < `500,000` B; zero CDN refs  |
| Simulation Loop    | Variable `dt` clamped `0.05s`, coupled to DOM + Three.js                       | Fixed 60 Hz decoupled physics, zero-allocation pools                                 | Pure DOM-free/Three-free `game/` module + `FixedStepAccumulator` (`FIXED_DT = 1/60`, `MAX_FRAME_DT = 0.05`) |
| Playable Cars      | 3 cars (`apex_gtr`, `valkyrie_v12`, `interceptor_x`)                           | 10 cars across Classes C/B/A/S/X w/ unique perks, gadgets & spoilers                 | All 10 cars + 6 liveries + live 3D chassis/spoiler swaps (`none`/`ducktail`/`gt`/`f1`)                      |
| Levels & Biomes    | 1 blue/pink highway forever                                                    | 6 named districts (`3.5–10.0 KM`) w/ palettes, weather, curves & bosses              | 6 Campaign Districts + Endless Pursuit Mode + distinct sky/fog/neon/weather layers                          |
| Upgrades & Perks   | None (`localStorage` best score only)                                          | 10 cards (7 permanent tuning/gadget/utility + 2 run perks + Mythic ECU)              | Persistent 5-tier Garage upgrades (`validatePurchase`) + between-stage 3-card Run Perk Draft                |
| Traffic & Hazards  | Coupes, SUVs, Trucks; 1–2 basic cruisers                                       | 10 rivals/traffic + Laser Roadblocks, Spike Strips, Chopper EMP Mines, Lane Closures | All civilian/police archetypes, telegraphed roadblocks/mines, Turbo Pads & 6 road pickups                   |
| Boss Rivals        | None                                                                           | `Kitsune-Z`, SWAT Convoy, Black-Ops Duo, Chopper Squad, `Apex King` (2-phase)        | Full Boss state machine w/ top-center HP/distance bar, defeat bounty & `Omega Apex-01` unlock               |
| Audio              | 2 oscillators + simple tones                                                   | 10 BGMs (`124.1s`) + 43 SFX (`35.4s`), V6/V12/EV dual-layer RPM loops                | All 53 cues compressed to `.ogg` + `.mp3` (`~709 KB` `.ogg`), dynamic RPM/wind/siren modulation             |
| Dashboard & UI     | Basic Tailwind blue-slate cards + `innerHTML`                                  | 56 SVGs (`Orbitron` text + `<filter>` recolor — needs sanitizing)                    | Clean pure-DOM (`createElement`) Showroom Dashboard, Day/Night aware, restrained neon trim                  |
| Safety & Lifecycle | Zero `dispose()`, no `ResizeObserver`, no `webglcontextlost`, no server plugin | Versioned `SaveStateV2`                                                              | Full GPU disposal, `renderer.compile()`, `AbortSignal` mount guard, `createRankedRun`, server plugin        |

## Architecture Decisions

1. **Pure Simulation Boundary (`src/lib/games/midnight-apex/game/`)**: Zero imports from `three`, `window`, `document`, or Svelte. Uses `FixedStepAccumulator` from `#lib/platform/loop.js`, pre-allocated entity pools, and scratch vectors to keep 60 Hz hot paths GC-free.
2. **Vanilla Three.js (`^0.187.0`) Renderer & GPU Hygiene (`renderer/`)**:
   - No new npm dependencies (uses installed `three`, already code-split in `vite.config.ts`).
   - Use `THREE.InstancedMesh` for repeated highway lane dashes, barrier neon strips, speed streaks, sparks, and weather particles (rain/embers/stars); share materials and geometries across pooled traffic, buildings, and gantries.
   - Lighting budget: 1 `HemisphereLight` + 1 `DirectionalLight` (+ optional single dynamic cop strobe light with zero shadow maps on mobile), DPR capped via `getCappedDevicePixelRatio` (`<= 2` desktop, `<= 1.5` mobile).
   - Run `renderer.compile(scene, camera)` during `init()` after mounting the initial district before launching gameplay.
   - Handle `webglcontextlost` (`e.preventDefault()`) / `webglcontextrestored`, `ResizeObserver`, and strict full disposal of every geometry, material, texture, `InstancedMesh`, and `WebGLRenderer` on `destroy()` and district switches.
3. **Audio Pack Integration & Live Loop Modulation (`platformAudio`)**:
   - Convert all 53 WAVs via `/opt/homebrew/bin/ffmpeg` (`libopus` `32k` BGM / `48k` SFX for `.ogg`, `libmp3lame -q:a 5` for Safari `.mp3` fallback) into `static/audio/midnight-apex/`. Estimated `.ogg` total: **~709 KB** (budget cap set to `850_000` bytes).
   - Update `totalFiles` in `tests/unit/platform/audio-manifest.test.ts` from `244` → `297` and defer all 10 BGMs + heavy environmental/pursuit loops in `DEFERRED_AUDIO_CUES` so cold launch never blocks on 53 decodes.
   - Add a small backwards-compatible `updateLoopParams(packId, cue, { volume?, rate? })` method to `SideQuestAudioEngine` (`src/lib/platform/audio/{types,voice-utils,audio-engine}.ts`) so Midnight Apex can authentically crossfade dual-layer V6/V12/EV engine RPM loops, wind rush (> 280 KM/H), distance-attenuated police sirens, and chopper rotor audio without bypassing `platformAudio`'s mute/visibility-silence/teardown ownership.
4. **Reconciling "Neon Style" Clean Dashboard vs Side Quest Design Rules (`AGENTS.md` / `07-svelte-ui.md`)**:
   - Platform rules prohibit blue-slate radial `#090f1c` AI-slop backdrops, rainbow gradients, pulsing neon `box-shadow` blobs, and multi-layered bordered card boxes on platform chrome.
   - Design synthesis: Build a **clean, razor-sharp Cyberpunk Street-Pursuit Showroom Dashboard** where:
     - The **live 3D rotating supercar on the wet neon highway** fills the center viewport and carries the glowing cyan/magenta/amber street-pursuit vibe directly in WebGL.
     - Overlay chrome uses flat, restrained frosted carbon (`rgba(16, 16, 15, 0.84)` Night / `rgba(250, 250, 247, 0.90)` Day), crisp **1px hairlines** (`divide-y`, `border-t`, zero nested boxed panels), geometric monospace telemetry, and **sharp electric-cyan / pursuit-crimson / turbo-amber hairline accents** (scoped strictly inside the game root; zero blur/shadow sprawl).
     - Four top-level tabs keep the center clear: **Showroom** (3D car spotlight + 6 districts `3×2` symmetrical grid + full-width Endless Pursuit banner + Launch CTA), **Garage** (10 cars with `C/B/A/S/X` filter + 6 liveries + live 3D preview swap), **Tuning** (7 upgrade cards + Mythic Apex ECU), and **Rankings / Settings** (best `S/A/B/C` medals, camera default, shake toggle, audio channels).
   - Pure DOM `createElement` + `textContent` everywhere (zero `innerHTML`).
   - Catalog chrome accent: reuse `GAME_ACCENT_PRESETS.teal` (closest restrained cyan match in `game-catalog.ts`) unless the user opts for a new preset (see Open Questions).
5. **SVG Sanitization & Baking**:
   - Strip external `Orbitron` / `JetBrains Mono` font imports and `<filter>` tags from any Complete Kit SVGs used as `CanvasTexture` decals (`decal_apex_wings`, `decal_cyber_stripes`), finish banner, or static thumbnail (`static/thumbnails/midnight-apex.svg`). Apply the 6 car liveries directly in Three.js PBR material hexes rather than SVG `feColorMatrix` filters.
6. **Progression, Anti-Cheat & Leaderboards**:
   - Owner-scoped versioned `MidnightApexSaveV1` (upgradable cleanly to v2 via `schemaVersion` parser, matching `SaveStateV2` fields: `cash`, `selectedCarId`, `selectedLivery`, `unlockedCarIds`, `upgradeTiers`, `highestStageCleared`, `stageBestRanks`, `endlessBestScore`, `settings`).
   - Two ranked boards via `createRankedRun(slug, ctx.owner, authState)`: `campaign` (score/stage clear) and `endless` (score/distance).
   - `midnightApexServerPlugin` enforces score bounds, `getMinRunDurationMs`, server-side cash reward (`computeAndApplyRunReward`), idempotent garage purchases (`validatePurchase` matching `GameServerPlugin` discriminated union), and monotonic `mergeStates`.

## Dependency Graph

```text
Task 1 (Audio Pack 53 cues) ──┐
Task 2 (updateLoopParams API) ─┼──► Task 9 (ApexScene + ApexAudio) ──┐
Task 3 (Pure Data Catalogs) ───┼──► Task 4 (60 Hz Simulation Core) ──┼──► Task 11 (PlayableGame) ──► Task 12 (E2E + OG + Audit)
                               │         ├──► Task 5 (Sim Unit Tests) │         ▲
                               │         └──► Task 6 (Save + Plugin) ─┤         │
                               └────────────► Task 7 (Catalog + Art) ─┴──► Task 8 (3D Factories) ──► Task 10 (Showroom UI)
```

## Task List

Detailed acceptance criteria, verification commands, and checkpoints live in [`tasks/midnight-apex-todo.md`](./midnight-apex-todo.md).

### Phase 1: Audio Pack, Shared Loop Hook & Pure Simulation Core

- [ ] Task 1: Convert and register `midnight-apex` 53-cue audio pack
- [ ] Task 2: Add `updateLoopParams` to `SideQuestAudioEngine`
- [ ] Task 3: Define pure domain types, constants, 10 cars, 10 upgrades, 6 districts & hazards
- [ ] Task 4: Implement pure 60 Hz simulation, Heat ★1–★5 AI, Boss duels & Run Perk Draft
- [ ] Task 5: Add pure simulation unit tests (`tests/unit/midnight-apex/`)

### Checkpoint 1: Foundation & Pure Simulation

### Phase 2: Persistence, Server Plugin & Platform Registration

- [ ] Task 6: Build versioned save descriptor, score helpers & `midnightApexServerPlugin`
- [ ] Task 7: Register catalog, client/server registries, thumbnail SVG & baked decal SVGs

### Checkpoint 2: Persistence & Platform Parity

### Phase 3: Vanilla Three.js (`0.187.0`) Renderer & Audio Bridge

- [ ] Task 8: Build procedural 3D factories (10 cars, traffic, police, bosses, pickups, instanced road/city)
- [ ] Task 9: Build `ApexScene` (lighting, warm-up, 3 cams, orbit, disposal) & `ApexAudio`

### Checkpoint 3: 3D Engine & Production Chunk Budget

### Phase 4: Showroom Dashboard, HUD & Game Controller

- [ ] Task 10: Build clean cyberpunk Showroom Dashboard, Garage, Tuning, Perk Draft & corner HUD
- [ ] Task 11: Wire `createMidnightApexGame()` (`PlayableGame` lifecycle, multi-input, ranked runs)

### Checkpoint 4: Game Build & Scoped Gate

### Phase 5: E2E, Visual Audit, OG Image & Release Gate

- [ ] Task 12: Playwright E2E, 5× leak check, 1200×630 OG image, visual audit & `npm run verify`

### Checkpoint 5: Complete & Verified

## Risks and Mitigations

| Risk                                                   | Impact | Mitigation                                                                                                                                                                      |
| ------------------------------------------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `three@0.187.0` API drift vs prototype's `r128`        | High   | Verify every geometry/material/renderer option strictly against installed `@types/three`; run `svelte-check` + `vite build` at Checkpoint 3                                     |
| Production JS chunk exceeding `500,000` B              | High   | Lazy-import `midnight-apex` in `client-registry.ts`; reuse existing `vendor-three` Rolldown split group in `vite.config.ts`; confirm `check:chunks`                             |
| Audio pack size / cold-load stall across 53 cues       | Med    | Compress with `libopus` `32k` BGM / `48k` SFX (~`709 KB` total `.ogg`); defer all 10 BGMs + non-essential loops in `DEFERRED_AUDIO_CUES`; test late-decode cancellation         |
| High draw calls / frame drops on mobile WebGL          | Med    | Use `InstancedMesh` for dashes, neon barrier strips, sparks, speed lines, and weather; cap DPR (`<= 1.5` mobile / `<= 2` desktop); zero shadow maps on low/mobile               |
| `innerHTML` / CSP violations / `Orbitron` font leakage | Med    | Pure `document.createElement` + `textContent`; zero external CDNs; strip `Orbitron` & `<filter>` from baked SVGs                                                                |
| Visual mismatch on "neon style" vs `AGENTS.md`         | Low    | Keep matte carbon + 1px hairline structure while putting rich neon glow inside the live 3D Three.js scene and crisp cyan/crimson/amber trim accents (confirm in Open Questions) |
| Missing local MongoDB (`TEST_MONGODB_URI` unset)       | Low    | Unit-test `midnightApexServerPlugin` exhaustively; clearly report live MongoDB persistence tests as skipped unless URI is supplied                                              |

## Open Questions

1. **Neon intensity on the Dashboard overlay:** Do you prefer the recommended **clean matte-carbon + crisp cyan/crimson/amber 1px hairline dashboard** (full `AGENTS.md` compliance, neon glow driven by the live 3D Three.js street scene behind it), or would you like slightly brighter **cyan/magenta hairline glow accents strictly scoped inside `/games/midnight-apex`**?
2. **Audio engine modulation:** Should we add the small backwards-compatible `updateLoopParams` helper to `platformAudio` (recommended — enables true dual-layer V6/V12/EV RPM crossfading, wind rush, siren distance fade, and chopper rotor pitch), or keep `platformAudio` untouched and use discrete loop switches + procedural synth?
3. **Catalog accent preset:** Should Midnight Apex reuse `GAME_ACCENT_PRESETS.teal` (`#136f75` / `#68c3c9`) on the `/` Game Hub card, or add a dedicated muted cyber-cyan preset (e.g., `cyan: #0e7490` / `#5ed2e6`) to `game-catalog.ts`?
4. **Car #1 Starter Cash / Progression Pace:** Confirm if keeping the Complete Kit economy verbatim (Car 1 free, Cars 2–9 `$4,500–$90,000`, Car 10 `Omega Apex-01` unlocked by beating Stage 6 Boss `Apex King`, upgrades `$1.3k–$28k`) feels right, or if you want tighter/faster early unlocks for short browser sessions.
