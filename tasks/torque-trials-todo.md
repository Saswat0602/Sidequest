# Torque Trials (`torque-trials`) — Task Breakdown

Source plan: [`tasks/torque-trials-plan.md`](./torque-trials-plan.md) · Kit: `dev/torque-trials-and-flip-slice-complete-kit/torque-trials/`

Use `npm run verify:game -- torque-trials --unit-only` after inner-loop tasks, `npm run verify:game -- torque-trials` at checkpoints, and `npm run verify:game -- torque-trials --all-browsers --with-hub` at final checkpoint. Commit each completed task locally (no push).

---

## Phase 1: Physics Core, Vehicles & Course Props

### Task 1: Constants, types, surface table & exact 4-vehicle catalog

**Description:** Port `vehicles-and-stages.json` (`surfacePhysics` + exact 4 `VehicleProfile` configs) and adapted `torque-trials.types.ts` contracts into pure TypeScript modules under `src/lib/games/torque-trials/game/`.

**Acceptance criteria:**

- [x] Zero DOM, Canvas, or Svelte imports in `game/`.
- [x] `constants.ts` defines `FIXED_DT = 1/60`, `PHYSICS_SUBSTEPS = 4` (`subDt = 1/240`), all 6 `surfacePhysics` entries (`road`, `wood`, `steel`, `mud`, `ice`, `boost`), flip (`±320°`, `±35°` landing), bottom-out (`0.96`), and roof-timeout (`0.65s`) thresholds.
- [x] `vehicles.ts` defines `buggy_mk1` (0★), `crawler_titan` (6★), `apex_rally` (14★), `monster_rig` (24★) matching exact kit mass/inertia/spring/torque values.

**Verification:**

- [x] `npm run check` passes with zero errors and zero `any` / `@ts-ignore` / `eslint-disable`.

**Dependencies:** None

**Files likely touched:**

- `src/lib/games/torque-trials/game/constants.ts` (new)
- `src/lib/games/torque-trials/game/types.ts` (new)
- `src/lib/games/torque-trials/game/vehicles.ts` (new)

**Estimated scope:** Small (3 files)

---

### Task 2: Terrain sampler, 12 stages (incl. kit `tt_01..03`) & Endless chunks

**Description:** Implement `terrain.ts` (polyline heightfield + active bridges/seesaws segment queries + Endless chunk stitcher) and `stages.ts` importing the exact 3 kit stages (`tt_01_proving_grounds`, `tt_02_timber_gorge`, `tt_03_cryo_reactor`) plus 9 escalating stages (`tt_04..12`, switching to `bgm_gameplay_stunt_rush` on Stages 8+).

**Acceptance criteria:**

- [x] `terrain.ts` queries only nearby X-segments (zero heap allocations).
- [x] Stages 1–3 match kit geometry, bridges, seesaws, props, par/gold times; Stages 4–12 escalate cleanly across mud, ice, seesaws, collapsing bridges, barrels, and launch ramps.
- [x] Terrain linter test verifies all 12 stages + 20 Endless chunks have valid monotonic spawns, bridges, checkpoints, and `finishX`.

**Verification:**

- [x] Tests pass: `npx vitest run tests/unit/torque-trials/terrain.test.ts`

**Dependencies:** Task 1

**Files likely touched:**

- `src/lib/games/torque-trials/game/terrain.ts` (new)
- `src/lib/games/torque-trials/game/stages.ts` (new)
- `tests/unit/torque-trials/terrain.test.ts` (new)

**Estimated scope:** Medium (3 files)

---

### Task 3: 240 Hz spring-damper simulation, props, flips & ghost recorder

**Description:** Build `simulation.ts` running 4× `240 Hz` sub-steps per `60 Hz` tick: Hooke's Law + damping suspension per wheel, bottom-out protection, surface friction/drag/boost, collapsing timber bridges (`creak → snap → fall`), hinged physics seesaws (`maxAngleDeg` + return spring + clank), destructible crates, explosive barrels, helmet/roof fail check, flip detection (`±320°` + clean `±35°` landing), `20 Hz` ghost `Float32Array` recorder, checkpoint respawn, `< 100ms` full reset, and `rules.ts` 3-star/anti-cheat helpers.

**Acceptance criteria:**

- [x] Identical inputs yield bit-identical state across 60/120/144 Hz frame rates.
- [x] 6-meter free-fall drop onto thin bridge planks or seesaw triggers bottom-out protection with zero tunneling or spring blowup.
- [x] Pressing restart leaves zero residual velocity, torque, or broken-bridge timers from previous attempt.
- [x] Flips only award when landing cleanly within `±35°` of terrain slope after `airtime > 0.25s`.

**Verification:**

- [x] Tests pass: `npx vitest run tests/unit/torque-trials/simulation.test.ts`

**Dependencies:** Task 2

**Files likely touched:**

- `src/lib/games/torque-trials/game/simulation.ts` (new)
- `src/lib/games/torque-trials/game/rules.ts` (new)
- `tests/unit/torque-trials/simulation.test.ts` (new)

**Estimated scope:** Medium (3 files)

---

## Checkpoint: After Tasks 1–3 (Phase 1)

- [x] Terrain, 240 Hz suspension, free-fall stability, bridges/seesaws, flips & rules unit tests pass
- [x] `npm run check` passes cleanly

---

## Phase 2: Assets, RPM Audio & Canvas 2D Renderer

### Task 4: Convert 24 WAV audio files to `.ogg` + `.mp3` & register manifest

**Description:** Batch-convert the 24 WAV files from `dev/torque-trials-and-flip-slice-complete-kit/torque-trials/{bgm,sfx}/` directly into `static/audio/torque-trials/` as `.ogg` + `.mp3` via `ffmpeg`, update `static/audio/audio_manifest.json` and `src/lib/platform/audio/manifest.ts` (looping BGMs & continuous engine/skid loops in `DEFERRED_AUDIO_CUES`), and log provenance in `ASSET_LICENSES.md`.

**Acceptance criteria:**

- [x] All 24 `.ogg` + 24 `.mp3` files exist in `static/audio/torque-trials/` (zero `.wav`/`.m4a` committed).
- [x] `tests/unit/platform/audio-manifest.test.ts` passes cleanly.

**Verification:**

- [x] Tests pass: `npx vitest run tests/unit/platform/audio-manifest.test.ts`

**Dependencies:** None (can run right after Task 1)

**Files likely touched:**

- `static/audio/torque-trials/*` (48 new files)
- `static/audio/audio_manifest.json`
- `src/lib/platform/audio/manifest.ts`
- `ASSET_LICENSES.md`

**Estimated scope:** Small (config + generated assets)

---

### Task 5: Bake all 28 kit SVGs & build Canvas 2D renderer

**Description:** Inline/bake all 28 sanitized kit SVGs once at boot (`renderer/assets/svg-sprites.ts`) and build `torque-canvas.ts` rendering parallax biomes (Day & Night `--ka-*` aware), textured surface zones (`road`, `wood`, `steel`, `mud`, `ice`, `boost`), collapsing planks, hinged seesaws, ramps, crates, barrels, checkpoints, finish flag, articulated 4-chassis rigs with animated `suspension_strut`, spinning treaded wheels, `driver_helmet`, translucent Ghost silhouette, dynamic chase camera (`vx * 0.45` look-ahead + `1.0 → 0.72` speed/jump zoom), and pooled dust/exhaust/sparks/explosion rings.

**Acceptance criteria:**

- [x] All 28 kit SVGs render from baked bitmaps (zero per-frame SVG parsing, zero `<filter>`/`<text>`).
- [x] Caps DPR at `<= 2` desktop / `<= 1.5` mobile; zero heap allocations inside `render()`.
- [x] Clear contrast in both Day (`#f5f5f2`) and Night (`#121211`) themes with `GAME_ACCENT_PRESETS.ochre`.

**Verification:**

- [x] `npm run check && npm run lint` pass.

**Dependencies:** Task 3

**Files likely touched:**

- `src/lib/games/torque-trials/renderer/assets/svg-sprites.ts` (new)
- `src/lib/games/torque-trials/renderer/torque-canvas.ts` (new)

**Estimated scope:** Small (2 files)

---

### Task 6: Build `torque-audio.ts` (dual-loop RPM engine, skid & BGM crossfade)

**Description:** Implement `torque-audio.ts` driving simultaneous `engine_idle_loop` + `engine_rev_loop` crossfaded & pitch-mapped by `rpmRatio`, `tire_skid_loop` on wheel slip, BGM switching (`bgm_menu` ↔ `bgm_gameplay_drive` ↔ `bgm_gameplay_stunt_rush`), and all 17 one-shot SFX with clean teardown on pause/`visibilitychange`/`destroy()`.

**Acceptance criteria:**

- [x] Zero orphan audio loops after pause, tab switch, or exiting to Hub.
- [x] RPM modulation responds smoothly to throttle, air revving, and landing speed.

**Verification:**

- [x] `npm run check && npm run lint` pass.

**Dependencies:** Task 4

**Files likely touched:**

- `src/lib/games/torque-trials/renderer/torque-audio.ts` (new)

**Estimated scope:** Small (1 file)

---

## Checkpoint: After Tasks 4–6 (Phase 2)

- [x] Audio manifest tests pass; all 28 SVGs bake cleanly; `check` + `lint` green

---

## Phase 3: Dashboard UI, Persistence & Platform Integration

### Task 7: Floating Dashboard, 12-stage map, 4-rig Garage & multi-touch pedals

**Description:** Build `torque-ui.ts` with a full-bleed floating Dashboard over the live canyon canvas (12-stage Campaign picker with star badges + Endless card + Total Stars pill + **4-rig Star Garage** showing baked chassis/wheel previews & unlock targets), edge-pinned Telemetry HUD (Progress, Timer/Par, Speed, Flips, Air Time), kit-styled `ui_pedal_brake` / `ui_pedal_gas` multi-touch pedals, and opaque Pause / Wreck (`R` Retry!) / Stage-Clear (`1–3 ★`, flip bonuses, time vs par/gold) overlays.

**Acceptance criteria:**

- [x] Pure `document.createElement` + `textContent` (zero `innerHTML`).
- [x] Multi-touch pedals track `pointerId` independently so overlapping Brake↔Gas swaps never stick.
- [x] Explicit `.hidden { display: none; }`, opaque modal backdrops, buttons blur on click, zero mobile overflow.

**Verification:**

- [x] `npm run check && npm run lint` pass.

**Dependencies:** Task 5

**Files likely touched:**

- `src/lib/games/torque-trials/renderer/torque-ui.ts` (new)

**Estimated scope:** Small (1 file)

---

### Task 8: `TorqueSaveV1`, score builders & server anti-cheat plugin

**Description:** Implement `progression/save.ts` matching kit `TorqueSaveV1` (`schemaVersion: 1`, `GameSaveDescriptor`; ghosts stay local/compact so MongoDB stays lean!), `progression/scores.ts`, and `src/lib/server/games/torque-trials-plugin.ts` validating `campaign` and `endless` boards, min run durations, plausible distances/times, and Star-unlock merges.

**Acceptance criteria:**

- [x] Corrupted saves fall back cleanly; merges keep min `bestTimeSec`, max `stars`, union of `unlockedVehicles`.
- [x] `torque-trials-plugin.ts` rejects invalid boardKeys, impossible clear times, and forged distances.

**Verification:**

- [x] Tests pass: `npx vitest run tests/unit/torque-trials/progression.test.ts tests/unit/server/torque-trials-plugin.test.ts`

**Dependencies:** Task 3

**Files likely touched:**

- `src/lib/games/torque-trials/progression/save.ts` (new)
- `src/lib/games/torque-trials/progression/scores.ts` (new)
- `src/lib/server/games/torque-trials-plugin.ts` (new)
- `tests/unit/torque-trials/progression.test.ts` (new)
- `tests/unit/server/torque-trials-plugin.test.ts` (new)

**Estimated scope:** Medium (5 files)

---

### Task 9: `PlayableGame` lifecycle controller, registries & OG/thumbnail

**Description:** Build `torque-game.ts` (`PlayableGame`), register `torque-trials` in `game-catalog.ts`, `client-registry.ts`, and `src/lib/server/games/registry.ts`, create `static/thumbnails/torque-trials.svg` and `static/og/torque-trials.png` (1200×630), and update `ASSET_LICENSES.md`.

**Acceptance criteria:**

- [x] Auto-pauses on `visibilitychange`, clears held pedals on `window.blur`, removes listeners/RAF/engine loops on `destroy()`.
- [x] `client-registry.test.ts`, `platform-catalog.test.ts`, and `sitemap-and-seo.test.ts` pass cleanly.

**Verification:**

- [x] Tests pass: `npx vitest run tests/unit/platform/client-registry.test.ts tests/unit/platform/platform-catalog.test.ts tests/unit/server/sitemap-and-seo.test.ts`
- [x] `npm run check && npm run build` pass.

**Dependencies:** Task 6, Task 7, Task 8

**Files likely touched:**

- `src/lib/games/torque-trials/renderer/torque-game.ts` (new)
- `src/lib/platform/game-catalog.ts`
- `src/lib/platform/registry/client-registry.ts`
- `src/lib/server/games/registry.ts`
- `static/thumbnails/torque-trials.svg` (new)
- `static/og/torque-trials.png` (new)

**Estimated scope:** Medium (6 files)

---

## Checkpoint: After Tasks 7–9 (Phase 3)

- [x] `/games/torque-trials` launches, drives across bridges/seesaws, saves stars/ghosts, plays RPM audio, and exits cleanly
- [x] `npm run check && npm run build && npm run check:chunks` pass

---

## Phase 4: E2E Verification & Release Gate

### Task 10: Playwright E2E suite, visual audit & 5× leak check

**Description:** Add `tests/e2e/torque-trials/torque-trials.spec.ts` verifying Hub launch, Guest/Auth gate, Dashboard (12 stages / Endless / 4-rig Garage), real driving input (`ArrowRight`/`ArrowLeft`), `< 100ms` `R` retry, Pause/Resume, mobile portrait & landscape multi-touch pedals, Day/Night screenshot inspection, and 5× Hub exit/re-entry teardown check.

**Acceptance criteria:**

- [x] All E2E assertions pass in Chromium, WebKit, and Mobile Chrome.
- [x] Zero console/page errors, crisp Day/Night visuals, zero overlapping HUD, largest chunk `< 500,000` bytes.

**Verification:**

- [x] `npm run verify:game -- torque-trials --all-browsers`

**Dependencies:** Task 9

**Files likely touched:**

- `tests/e2e/torque-trials/torque-trials.spec.ts` (new)

**Estimated scope:** Small (1 file)

---

### Task 11: Institutional memory & full verify gate

**Description:** Document Torque Trials 240 Hz sub-stepped suspension, dual-loop RPM audio, ghost storage boundary, and anti-cheat assumptions in `.agent/memory/decisions.md` and run `npm run verify`.

**Acceptance criteria:**

- [x] `npm run verify` passes with zero errors and zero warnings.
- [x] All completed tasks committed locally (no push).

**Verification:**

- [x] `npm run verify`

**Dependencies:** Task 10

**Files likely touched:**

- `.agent/memory/decisions.md`

**Estimated scope:** Small (1 file)

---

## Final Checkpoint

- [x] `npm run verify:game -- torque-trials --all-browsers` passes cleanly
- [x] `npm run verify` passes cleanly
- [x] Local commits only (no push)
