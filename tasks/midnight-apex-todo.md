# Midnight Apex 3D — Task Breakdown

Source plan: [`tasks/midnight-apex-plan.md`](./midnight-apex-plan.md)

Use `npm run verify:game -- midnight-apex --unit-only` during inner loops, `npm run verify:game -- midnight-apex` at checkpoints, and full `npm run verify` at release. **Local commits only — NO `git push`.**

---

## Phase 1: Audio Pack, Shared Loop Hook & Pure Simulation Core

### Task 1: Convert and register `midnight-apex` 53-cue audio pack

**Description:** Batch-convert all 53 WAV files (10 BGMs + 43 SFX) from `dev/apex3d/midnight-apex-3d-audio-pack/` to compressed `.ogg` (`libopus`: `32k` BGM, `48k` SFX) and Safari `.mp3` fallback (`libmp3lame -q:a 5`) under `static/audio/midnight-apex/`. Create `static/audio/midnight-apex/manifest.json`, merge into `static/audio/audio_manifest.json`, register `midnight-apex` in `src/lib/platform/audio/manifest.ts` with deferred BGM/loop cues, update `tests/unit/platform/audio-manifest.test.ts` (`totalFiles: 297`, pack `.ogg` budget), and document provenance in `ASSET_LICENSES.md`.

**Acceptance criteria:**

- [x] All 53 `.ogg` + 53 `.mp3` files exist under `static/audio/midnight-apex/{bgm,sfx}/` (zero `.wav` copied to `static/`).
- [x] Total `.ogg` pack size `<= 850_000` bytes; `static/audio/midnight-apex/manifest.json` matches `audio_manifest.json['midnight-apex']` 1:1.
- [x] All 10 BGMs + ambient/pursuit loops (`rain`, `wind`, `siren`, `chopper`, `nitro_burn`, `tire_drift`, engine loops) listed in `DEFERRED_AUDIO_CUES['midnight-apex']`.
- [x] `ASSET_LICENSES.md` records `midnight-apex` audio pack provenance.

**Verification:**

- [x] `npm run test:unit -- tests/unit/platform/audio-manifest.test.ts` passes (`totalFiles === 297`).
- [x] Check `du -sk static/audio/midnight-apex/` reports expected compact size.

**Dependencies:** None

**Files likely touched:**

- `static/audio/midnight-apex/**`
- `static/audio/audio_manifest.json`
- `src/lib/platform/audio/manifest.ts`
- `tests/unit/platform/audio-manifest.test.ts`
- `ASSET_LICENSES.md`

**Estimated scope:** Medium (5 manifest/code/doc targets + generated static assets)

---

### Task 2: Add `updateLoopParams` to `SideQuestAudioEngine`

**Description:** Add an optional, backwards-compatible `updateLoopParams(packId, cue, { volume?, rate? })` method on `PlatformAudioHandle` / `SideQuestAudioEngine` using `setTargetAtTime` so looping engine layers (V6/V12/EV), wind rush, nitro burn, police siren attenuation, and chopper rotor audio can modulate pitch and volume smoothly at runtime while staying fully governed by platform mute, visibility-silence, and `releasePack()` cleanup.

**Acceptance criteria:**

- [x] `updateLoopParams` safely no-ops when the loop isn't active, muted, hidden-silenced, or after `releasePack()`.
- [x] Playback rate clamped `>= 0.4` and volume clamped `[0, 1]`; zero allocations on call.
- [x] Existing `playLoop`, `stopLoop`, `stopLoopsForPack`, and all game audio tests stay 100% green.

**Verification:**

- [x] `npm run test:unit -- tests/unit/platform/audio-engine.test.ts` passes with new tests covering live rate/volume ramp, clamping, and post-release no-op.
- [x] `npm run check` passes.

**Dependencies:** None

**Files likely touched:**

- `src/lib/platform/audio/types.ts`
- `src/lib/platform/audio/voice-utils.ts`
- `src/lib/platform/audio/audio-engine.ts`
- `tests/unit/platform/audio-engine.test.ts`

**Estimated scope:** Medium (4 files)

---

### Task 3: Define pure domain types, constants, 10 cars, 10 upgrades, 6 districts & hazards

**Description:** Port the Complete Kit's structured data into pure, strict TypeScript modules under `src/lib/games/midnight-apex/game/` with zero DOM, Three.js, or Svelte imports. Include all 10 cars (`Class C/B/A/S/X` + perks + `CarMesh3DSpec` + engine profile map `v6`/`v12`/`ev`), 6 liveries, 10 upgrade/perk cards (costs, scaling, rarities), 6 campaign districts (palettes, weather, curve caps, boss rivals, rewards) + Endless mode descriptor, Heat ★1–★5 matrix, and 10 pickup/hazard definitions.

**Acceptance criteria:**

- [x] Zero `any`, `@ts-ignore`, or `eslint-disable`; strict readonly types throughout.
- [x] Zero imports from `three`, `window`, `document`, or Svelte in `src/lib/games/midnight-apex/game/`.
- [x] All 10 cars, 10 upgrade cards, 6 levels, 5 Heat tiers, 6 liveries, and 10 pickup/hazard defs match `Complete Kit.html` and `audio-manifest.json` `carEngineProfileMap`.

**Verification:**

- [x] `npm run check` passes with 0 errors/warnings.

**Dependencies:** None

**Files likely touched:**

- `src/lib/games/midnight-apex/game/types.ts`
- `src/lib/games/midnight-apex/game/constants.ts`
- `src/lib/games/midnight-apex/game/cars.ts`
- `src/lib/games/midnight-apex/game/upgrades.ts`
- `src/lib/games/midnight-apex/game/levels.ts`

**Estimated scope:** Medium (5 files)

---

### Task 4: Implement pure 60 Hz simulation, Heat ★1–★5 AI, Boss duels & Run Perk Draft

**Description:** Build the decoupled fixed-timestep simulation engine covering curved horizon projection (`curveOffset(z) = curve * z^2 * 0.00072`), steering/drift/centrifugal pull, nitro/brake/gearbox (Gear 1–6 + Gear 7 Mythic ECU), guardrail scrapes, near-miss combo multiplier (up to x12, x20 on Ronin-RX), nitro plow traffic smashes, active gadgets (`[E]` EMP Pulse / Phase Cloak / etc.), Run Perk Draft picker (3 distinct choices between stages), Heat ★1–★5 pursuit AI (Patrol, SWAT, Black-Ops, Laser Roadblocks, Spike Strips, Overhead Chopper + telegraphed EMP Mines), Boss Rival duels (Stages 2–6 including 2-phase `Apex King`), Rank Grade (`S/A/B/C`), and fixed-capacity pooled arrays emitting frame event flags for audio/VFX.

**Acceptance criteria:**

- [x] Runs identically in Node/Vitest at `FIXED_DT = 1/60` (`MAX_FRAME_DT = 0.05` via `FixedStepAccumulator`).
- [x] Zero per-frame object/array allocations in `step()` hot path (pre-allocated pools for traffic, cops, pickups, hazards, roadblocks, mines, sparks).
- [x] Boss Rival enters cleanly at 75% district distance, tracks HP/lead distance, triggers 2-phase transition on `Apex King`, and unlocks `car_10_omega_apex` on Stage 6 clear.
- [x] Pause, resume, instant retry, and active gadget cooldowns behave deterministically with zero stuck states.

**Verification:**

- [x] `npm run check` passes.
- [x] Pure boundary check: grep confirms zero `three`/`window`/`document`/`svelte` imports under `game/`.

**Dependencies:** Task 3

**Files likely touched:**

- `src/lib/games/midnight-apex/game/spawner.ts`
- `src/lib/games/midnight-apex/game/ai-pursuit.ts`
- `src/lib/games/midnight-apex/game/simulation.ts`

**Estimated scope:** Medium (3 files)

---

### Task 5: Add pure simulation unit tests

**Description:** Write focused Vitest unit tests verifying catalog integrity, fixed-timestep determinism, curved highway physics, near-miss combo + Ronin-RX x20 cap, nitro plow rules (coupe smash vs hauler block vs Interceptor X SUV immunity), Heat ★1–★5 unit escalation, roadblock/spike/EMP mine telegraphs, Boss Rival duel completion & Stage 6 unlock, Run Perk Draft uniqueness, and Rank Grade calculation.

**Acceptance criteria:**

- [x] Determinism test proves identical inputs produce identical `(score, distanceKm, roadX, combo)` across simulated 30/60/144 Hz frame splits.
- [x] Covers `Apex King` 2-phase burst damage transition without skipping phase or soft-locking.
- [x] Covers zero-allocation fixed pool reuse when spawning/recycling 200+ traffic/hazards.

**Verification:**

- [x] `npm run test:unit -- tests/unit/midnight-apex/` passes 100%.

**Dependencies:** Task 3, Task 4

**Files likely touched:**

- `tests/unit/midnight-apex/catalog.test.ts`
- `tests/unit/midnight-apex/simulation.test.ts`
- `tests/unit/midnight-apex/pursuit-boss.test.ts`

**Estimated scope:** Medium (3 files)

---

### Checkpoint 1: Foundation & Pure Simulation

- [x] `npm run test:unit -- tests/unit/platform/audio-manifest.test.ts tests/unit/platform/audio-engine.test.ts tests/unit/midnight-apex/` passes
- [x] `npm run check && npm run lint` passes (0 errors/warnings)
- [x] Commit Phase 1 cleanly locally

---

## Phase 2: Persistence, Server Plugin & Platform Registration

### Task 6: Build versioned save descriptor, score helpers & `midnightApexServerPlugin`

**Description:** Implement `MidnightApexSaveV1` (owner-scoped `GameSaveDescriptor` matching Complete Kit's `SaveStateV2` fields, safe parse/migration, corruption fallback, settings persistence), ranked score submission builders (`campaign` & `endless`), and `midnightApexServerPlugin` enforcing `validateState`, `mergeStates`, `validateScore`, `getMinRunDurationMs`, `computeAndApplyRunReward`, idempotent `validatePurchase` (unlocking cars, upgrading tiers, buying liveries using exact `GameServerPlugin` discriminated union), and `computeRankingContribution`.

**Acceptance criteria:**

- [x] Corrupted/missing save payloads fall back safely to starter state (`car_01_apex_gtr` unlocked, `$0` cash, Stage 1 open).
- [x] `validatePurchase` rejects insufficient funds, locked prerequisites, max-tier upgrades, and invalid IDs with `{ ok: false, status: 400 | 409, error }`, and returns idempotent `duplicate: true` on repeated request IDs.
- [x] `validateScore` rejects negative/NaN/impossibly high scores, invalid boards, and too-fast run durations.

**Verification:**

- [x] `npm run test:unit -- tests/unit/midnight-apex/save.test.ts tests/unit/server/midnight-apex-plugin.test.ts` passes.
- [x] `npm run check` passes.

**Dependencies:** Task 3, Task 4

**Files likely touched:**

- `src/lib/games/midnight-apex/progression/save.ts`
- `src/lib/games/midnight-apex/progression/scores.ts`
- `src/lib/server/games/midnight-apex-plugin.ts`
- `tests/unit/midnight-apex/save.test.ts`
- `tests/unit/server/midnight-apex-plugin.test.ts`

**Estimated scope:** Medium (5 files)

---

### Task 7: Register catalog, client/server registries, thumbnail SVG & sanitized SVG decals

**Description:** Wire `midnight-apex` into Side Quest's catalog (`game-catalog.ts`), lazy `client-registry.ts`, static `server/games/registry.ts`, update `tests/unit/platform/platform-catalog.test.ts`, create `static/thumbnails/midnight-apex.svg` (non-neon editorial cyberpunk highway icon matching Hub style), and add `renderer/assets/svg-assets.ts` containing sanitized SVG strings (zero `<filter>`, zero `Orbitron`/external fonts) for hood decals (`decal_apex_wings`, `decal_cyber_stripes`) and finish arch banner baked once into `THREE.CanvasTexture`.

**Acceptance criteria:**

- [x] `client-registry.ts` lazily imports `createMidnightApexGame` and `midnightApexSaveDescriptor` (zero Three.js bytes on Hub `/`).
- [x] `server/games/registry.ts` stays purely static (no DB/env imports).
- [x] `static/thumbnails/midnight-apex.svg` renders cleanly without external fonts or filters.

**Verification:**

- [x] `npm run test:unit -- tests/unit/platform/platform-catalog.test.ts tests/unit/platform/client-registry.test.ts tests/unit/platform/sitemap-and-seo.test.ts` (note: catalog test passes; `og/midnight-apex.png` generated in Task 12 or placeholder verified cleanly).
- [x] `npm run check` passes.

**Dependencies:** Task 6

**Files likely touched:**

- `src/lib/platform/game-catalog.ts`
- `src/lib/platform/registry/client-registry.ts`
- `src/lib/server/games/registry.ts`
- `static/thumbnails/midnight-apex.svg`
- `src/lib/games/midnight-apex/renderer/assets/svg-assets.ts`
- `tests/unit/platform/platform-catalog.test.ts`

**Estimated scope:** Medium (6 small files — split thumbnail/SVG if needed)

---

### Checkpoint 2: Persistence & Platform Parity

- [x] `tests/unit/midnight-apex/`, `tests/unit/server/midnight-apex-plugin.test.ts`, and `tests/unit/platform/` all pass
- [x] `npm run check && npm run lint` passes
- [x] Commit Phase 2 cleanly locally

---

## Phase 3: Vanilla Three.js (`0.187.0`) Renderer & Audio Bridge

### Task 8: Build procedural 3D factories (10 cars, traffic, police, bosses, pickups & instanced world)

**Description:** Create `renderer/car-factory.ts` and `renderer/world-factory.ts` using installed `three@^0.187.0` with zero external URLs. Support all 10 distinct `CarMesh3DSpec` proportions/spoilers (`none`/`ducktail`/`gt`/`f1`), 6 livery palettes, spinning neon-rimmed wheels, headlight volumetric cones, Aegis shield bubble, twin nitro flames, hood decal `CanvasTexture`, traffic (coupe, SUV, mega hauler), police (cruiser, SWAT van, Black-Ops, laser roadblock, overhead chopper w/ spinning rotor & spotlight), Boss Rivals, glowing pickups/hazards (turbo pad, spike strip, EMP mine), plus `InstancedMesh` pools for lane dashes, neon edge strips, speed streaks, spark debris, and biome weather particles (rain / embers / starfield).

**Acceptance criteria:**

- [x] Zero `any`, zero deprecated `r128` Three.js APIs.
- [x] Every created geometry, material, texture, and `InstancedMesh` is tracked inside a structured disposal list for deterministic teardown.
- [x] District biome swap updates sky color, `FogExp2`, gantry neon strips, road roughness (wet sheen in Stage 2 Shinjuku), and weather particle mode without reallocating the world.

**Verification:**

- [x] `npm run check && npm run lint` passes.

**Dependencies:** Task 3, Task 7

**Files likely touched:**

- `src/lib/games/midnight-apex/renderer/car-factory.ts`
- `src/lib/games/midnight-apex/renderer/world-factory.ts`

**Estimated scope:** Small (2 files)

---

### Task 9: Build `ApexScene` (lighting, shader warm-up, camera, disposal) & `ApexAudio`

**Description:** Implement `renderer/apex-scene.ts` wrapping `WebGLRenderer`, `PerspectiveCamera`, 1 `HemisphereLight` + 1 `DirectionalLight` (minimal lighting budget, optional shadows `<= 1024`), DPR capping via `getCappedDevicePixelRatio`, `renderer.compile(scene, camera)` shader warm-up, `ResizeObserver`, `webglcontextlost`/`restored` handling, 3 camera modes (`Chase` / `Hood` / `Low Pro`) with exponential smoothing + mouse-drag orbit + FOV warp (`60° → 86°`), zero-allocation `syncFrame(sim)` loop, and complete GPU disposal. Pair with `renderer/apex-audio.ts` wiring all 53 cues via `platformAudio` (`playBgm` city + Heat ★4–★5 crossfade, dual-layer V6/V12/EV RPM via `updateLoopParams`, nitro/drift/wind/rain/siren/chopper loops, 5-step near-miss chain, takedown slow-mo ducking, full `releasePack` teardown).

**Acceptance criteria:**

- [x] Zero per-frame `new THREE.Vector3()` / array / object allocations inside `syncFrame()`.
- [x] `dispose()` disposes every owned `BufferGeometry`, `Material`, `Texture`, `InstancedMesh`, and `WebGLRenderer`.
- [x] `ApexAudio` checks `destroyed` guard before every async call and releases all loops + pack buffers on `destroy()`.
- [x] Renderer init errors are caught and surfaced cleanly to `GameShell` fallback (`reportFailure`).

**Verification:**

- [x] `npm run check && npm run lint && npm run build` passes.
- [x] `check:chunks` confirms `three` stays split and largest chunk `< 500,000` bytes.

**Dependencies:** Task 1, Task 2, Task 4, Task 8

**Files likely touched:**

- `src/lib/games/midnight-apex/renderer/apex-scene.ts`
- `src/lib/games/midnight-apex/renderer/apex-audio.ts`

**Estimated scope:** Small (2 files)

---

### Checkpoint 3: 3D Engine & Production Chunk Budget

- [x] `npm run check && npm run lint && npm run build` passes
- [x] Confirm Hub `/` chunk size does NOT grow with `three`
- [x] Commit Phase 3 cleanly locally

---

## Phase 4: Showroom Dashboard, HUD & Game Controller

### Task 10: Build clean cyberpunk Showroom Dashboard, Garage, Tuning, Perk Draft & HUD

**Description:** Create `renderer/apex-ui.ts` and `renderer/apex-ui.css` using pure DOM (`document.createElement` + `textContent`, zero `innerHTML`). Style a restrained, razor-sharp **Cyberpunk Street-Pursuit Showroom Dashboard** honoring Day/Night `--ka-*` tokens with matte carbon frosted panels, crisp 1px hairlines, and muted electric-cyan/crimson/amber accents framing the live rotating 3D supercar center. Include:

- Top bar (`Showroom` / `Garage (10)` / `Tuning (7)` / `Settings`) + Cash readout + Campaign Rank progress
- **Showroom view:** Transparent center spotlighting 3D car + symmetrical `3×2` District grid + full-width Endless Pursuit banner + Launch CTA
- **Garage view:** Class filter (`All/C/B/A/S/X`), 10 car cards w/ aligned CTAs (`margin-top: auto`), 6 livery swatches, unlock/equip buttons, telemetry bars vs starter
- **Tuning view:** 7 persistent 5-tier upgrade cards + Mythic `Apex Overclock ECU`
- **Active HUD:** Corner-pinned Chassis/Heat ★1–★5 (top-left), Boss Rival HP bar (top-center, hidden otherwise), Score/Combo pill (top-right), Nitro/KM/Takedowns (bottom-left), Tachometer/Gear (bottom-right), Active Gadget `[E]` & Cam `[C]` pills, center action callouts, mobile touch pedals
- **Overlays:** Pause modal, Between-Stage 3-card Run Perk Draft, Run Summary (`S/A/B/C` Rank, Cash earned, Best, Top Speed, Near-Miss/Takedowns, Retry/Garage), WebGL error fallback (`role="alert"`)

**Acceptance criteria:**

- [x] Zero `innerHTML`, zero Tailwind CDN classes, explicit `.ma-hidden { display: none !important; }` beating Tailwind v4 layers.
- [x] Every clicked HUD/menu button calls `.blur()` so `Space` never accidentally activates focused UI.
- [x] Zero viewport overflow on `1280×720` desktop and `390×844` mobile; cards align CTAs horizontally across every row.
- [x] Full Day & Night mode contrast (`--ka-*` tokens) with crisp electric-cyan/crimson/amber hairline trim.

**Verification:**

- [x] `npm run check && npm run lint` passes.

**Dependencies:** Task 3, Task 6, Task 9

**Files likely touched:**

- `src/lib/games/midnight-apex/renderer/apex-ui.ts`
- `src/lib/games/midnight-apex/renderer/apex-ui.css`

**Estimated scope:** Small (2 files)

---

### Task 11: Wire `createMidnightApexGame()` (`PlayableGame` lifecycle, inputs & ranked runs)

**Description:** Create `renderer/apex-game.ts` connecting `FixedStepAccumulator`, `ApexSimulation`, `ApexScene`, `ApexAudio`, `ApexUI`, `createAccountStateController`, and `createRankedRun(slug, ctx.owner, authState)`. Bind keyboard (`A/D`/Arrows steer, `W/Up` throttle assist or `S/Down` brake, `Space/Shift` Nitro, `E` Gadget, `C` Camera, `P/Esc` Pause, `R` Retry), canvas mouse/touch drag 3D camera orbit, multi-touch `pointerId` pedals, `visibilitychange` auto-pause & `window.blur` key clear, `AbortSignal` mount ownership, late async cancellation, `GameShellControlsBridge`, and `reportFailure` crash recovery.

**Acceptance criteria:**

- [x] Aborting/unmounting mid-`init()` disposes all listeners, timers, `ApexScene`, `ApexAudio`, and never mutates detached DOM.
- [x] Pressing `Space` on Showroom launches race; pressing `Space` in-run triggers Nitro; restarting cancels stale run token cleanly.
- [x] Completing a District triggers Perk Draft → next District (or Stage 6 victory unlocking `Omega Apex-01`), persisting save & submitting ranked score (`campaign` / `endless`).
- [x] Returns `GameRenderMetrics` (`drawCalls`, `geometries`, `textures`) to `GameShell` `?perf=1` overlay.

**Verification:**

- [x] `npm run verify:game -- midnight-apex --unit-only && npm run build` passes.

**Dependencies:** Task 4, Task 6, Task 7, Task 9, Task 10

**Files likely touched:**

- `src/lib/games/midnight-apex/renderer/apex-game.ts`

**Estimated scope:** Small (1 file)

---

### Checkpoint 4: Game Build & Scoped Gate

- [x] `npm run verify:game -- midnight-apex --unit-only && npm run build` passes
- [x] `check:chunks` confirms all chunks `< 500,000` bytes
- [x] Commit Phase 4 cleanly locally

---

## Phase 5: E2E Verification, Visual Audit, OG Image & Release Gate

### Task 12: Playwright E2E, 5× leak check, OG image, visual audit & full verification

**Description:** Write `tests/e2e/midnight-apex/midnight-apex.spec.ts` covering Hub launch, Showroom/Garage/Tuning/Settings navigation, Day/Night toggle, real keyboard driving + Nitro + Camera cycle + Pause/Resume + Restart, mobile viewport touch controls, delayed-audio exit cancellation, and 5× mount/unmount `?perf=1` WebGL return stability. Capture 1200×630 `static/og/midnight-apex.png`, document it in `ASSET_LICENSES.md`, inspect Playwright screenshots visually (Showroom Night/Day, Garage 10 Cars, Tuning Cards, Active 3D Pursuit, Mobile) fixing any spacing/alignment defects, update `.agent/memory/decisions.md`, and run the full repository verification gate.

**Acceptance criteria:**

- [x] `tests/e2e/midnight-apex/midnight-apex.spec.ts` passes with zero console/page errors.
- [x] 5× mount/exit cycle leaks zero listeners, audio voices, or growing WebGL geometries/textures.
- [x] `static/og/midnight-apex.png` exists at exact `1200×630` and is recorded in `ASSET_LICENSES.md`.
- [x] Visual screenshot audit confirms aligned CTAs, legible contrast in Day & Night, clear 3D car showcase, and zero horizontal overflow on mobile.
- [x] Full `npm run verify` passes 100% exit 0 (report skipped live MongoDB / Safari checks explicitly).

**Verification:**

- [x] `npm run verify:game -- midnight-apex` passes.
- [x] `npm run verify` passes (`svelte-check`, Prettier, ESLint, Vitest, production build, `check:chunks`).

**Dependencies:** Task 1–11

**Files likely touched:**

- `tests/e2e/midnight-apex/midnight-apex.spec.ts`
- `static/og/midnight-apex.png`
- `ASSET_LICENSES.md`
- `.agent/memory/decisions.md`

**Estimated scope:** Medium (4 files)

---

### Checkpoint 5: Complete & Verified

- [x] All acceptance criteria met across Tasks 1–12
- [x] `npm run verify:game -- midnight-apex` and `npm run verify` pass
- [x] Final summary documents verified results, skipped checks (live MongoDB / physical Safari), and zero pushes made
