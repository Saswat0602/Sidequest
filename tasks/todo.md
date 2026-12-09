# Kerb Racing — Phase-Wise Task Breakdown

> Work strictly **one phase at a time** in dependency order. Update checkboxes as each task and checkpoint is verified.

---

## Phase 1: Foundation, Testing Harness & 3D Viewport

### Task 1: Configure Vitest & Playwright Verification Harness

**Description:** Install `vitest` and `@playwright/test`, configure unit and headless WebGL E2E runners, and wire `test:unit`, `test:e2e`, and `verify` npm scripts.

**Acceptance criteria:**

- [x] `npm run test:unit` runs Vitest against `tests/unit/**/*.test.ts` and passes a smoke test.
- [x] `npm run test:e2e` runs Playwright headless Chromium (with WebGL SwiftShader flags) against the app.
- [x] `npm run verify` executes `check`, `lint`, `test:unit`, and `build` sequentially.

**Verification:**

- [x] Tests pass: `npm run test:unit`
- [x] Build succeeds: `npm run check && npm run lint && npm run build`
- [x] Manual check: Confirm Playwright launches Chromium without missing browser binaries.

**Dependencies:** None

**Files likely touched:**

- `package.json`
- `vitest.config.ts`
- `playwright.config.ts`
- `tests/unit/smoke.test.ts`

**Estimated scope:** Small (3–4 config/test files)

---

### Task 2: Deterministic Fixed-Timestep Loop & Closed Spline Math

**Description:** Implement a fixed-timestep accumulator (`FIXED_DT = 1 / 60`, max delta clamping) and a closed 3D Catmull-Rom spline evaluator with arc-length lookup table, tangents, normals, and curvature calculation.

**Acceptance criteria:**

- [x] Fixed-timestep loop produces deterministic step counts across variable frame deltas and clamps large tab-switch pauses.
- [x] Closed spline maps normalized progress `s` in `[0, 1)` smoothly around loop closure with continuous tangents and curvature values.
- [x] Zero Three.js or DOM imports in `loop.ts` or `spline.ts`.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/spline-and-loop.test.ts`
- [x] Build succeeds: `npm run check && npm run lint`
- [x] Manual check: Review curvature output on a closed oval and chicane test fixture.

**Dependencies:** Task 1

**Files likely touched:**

- `src/lib/game/loop.ts`
- `src/lib/track/spline.ts`
- `tests/unit/spline-and-loop.test.ts`

**Estimated scope:** Medium (3 files)

---

### Task 3: Three.js WebGL Viewport Host & Resource Disposal

**Description:** Create the Three.js WebGL viewport host (`WebGLRenderer`, perspective camera, directional + hemisphere lights, resize observer, HiDPI cap <= 2, full `dispose()`) and Svelte 5 canvas host component.

**Acceptance criteria:**

- [x] Viewport fills `100dvh` with zero horizontal/vertical page overflow.
- [x] Resizing updates camera aspect ratio and renderer size cleanly.
- [x] Unmounting `GameCanvas.svelte` disposes renderer and scene resources without console or WebGL errors.

**Verification:**

- [x] Tests pass: `npm run test:e2e` (canvas mount + zero console error smoke check)
- [x] Build succeeds: `npm run check && npm run lint && npm run build`
- [ ] Manual check: Resize browser window and verify crisp viewport rendering.

**Dependencies:** Task 2

**Files likely touched:**

- `src/lib/renderer/viewport.ts`
- `src/lib/ui/GameCanvas.svelte`
- `src/routes/+page.svelte`
- `tests/e2e/viewport.spec.ts`

**Estimated scope:** Medium (3–4 files)

---

### Checkpoint 1: Foundation Complete (After Tasks 1–3)

- [x] `npm run verify` passes (`check`, `lint`, `test:unit`, `build`)
- [x] `npm run test:e2e` confirms WebGL canvas mounts cleanly with zero console errors
- [ ] Review with user before starting Phase 2

---

## Phase 2: Track Geometry, Sim-Cade Physics & Drivable Slice (Level 1)

### Task 4: Track Schema, Kerb Zones & Spatial Surface Lookup

**Description:** Define typed track schemas (`TrackDefinition`, `KerbSegment`, `SurfaceType`: `asphalt`, `kerb_flat`, `kerb_rumble`, `grass`, `gravel`), implement spatial point-to-track projection returning lateral offset, `s`, elevation, grip, and drag, and author Level 1 ("Club Circuit").

**Acceptance criteria:**

- [x] `projectPointToTrack(x, z)` returns accurate progress `s`, lateral offset `d`, surface type, grip multiplier, and drag coefficient.
- [x] Inner and outer apex kerb intervals classify `kerb_flat` and `kerb_rumble` deterministically.
- [x] Level 1 ("Club Circuit") passes closed-loop geometry validation.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/track-surface.test.ts`
- [x] Build succeeds: `npm run check && npm run lint`
- [x] Manual check: Verify kerb intervals align with Club Circuit corners.

**Dependencies:** Task 2

**Files likely touched:**

- `src/lib/track/types.ts`
- `src/lib/track/surface.ts`
- `src/lib/track/circuits/club-circuit.ts`
- `tests/unit/track-surface.test.ts`

**Estimated scope:** Medium (4 files)

---

### Task 5: Procedural Three.js Track & Environment Mesh Builder

**Description:** Build procedural Three.js road ribbon, alternating red/white inner/outer kerb meshes, barrier walls, start/finish gantry, and ground plane from any `TrackDefinition`, with complete resource disposal.

**Acceptance criteria:**

- [x] Road ribbon and barriers close seamlessly at `s = 0` with consistent face winding.
- [x] Kerb segments render at exact lateral/longitudinal coordinates matching `surface.ts`.
- [x] `disposeTrackMeshes()` frees all geometries and materials cleanly.

**Verification:**

- [x] Tests pass: `npm run test:unit`
- [x] Build succeeds: `npm run check && npm run lint && npm run build`
- [ ] Manual check: Inspect Club Circuit from overview camera in browser for seams or z-fighting.

**Dependencies:** Task 3, Task 4

**Files likely touched:**

- `src/lib/renderer/track-mesh.ts`
- `src/lib/renderer/materials.ts`

**Estimated scope:** Small (2 files)

---

### Task 6: Deterministic Sim-Cade Vehicle Physics Model

**Description:** Implement deterministic sim-cade vehicle dynamics (`stepVehicle`): engine torque/gears, braking with front/rear weight transfer, speed-sensitive steering, lateral tyre grip & slip-angle drift/recovery, surface grip/drag modifiers, kerb rumble bump impulse, and tangential barrier collision response.

**Acceptance criteria:**

- [x] Straight-line acceleration and braking distances behave smoothly and deterministically at `FIXED_DT = 1 / 60`.
- [x] Riding `kerb_rumble` produces measurable vertical/roll disturbance without destabilizing the car; off-track grass/gravel slows the car noticeably.
- [x] Car cannot tunnel through or get wedged inside track barriers.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/vehicle-physics.test.ts`
- [x] Build succeeds: `npm run check && npm run lint`
- [x] Manual check: Review telemetry numbers (top speed, braking G, slip angle) in unit test output.

**Dependencies:** Task 4

**Files likely touched:**

- `src/lib/physics/types.ts`
- `src/lib/physics/constants.ts`
- `src/lib/physics/vehicle.ts`
- `tests/unit/vehicle-physics.test.ts`

**Estimated scope:** Medium (4 files)

---

### Task 7: Procedural Car Mesh & Dynamic Chase Camera

**Description:** Build a stylized procedural motorsport car mesh (chassis, aero wings, cockpit/halo, 4 rotating/steering wheels, active brake lights, suspension pitch/roll tilt) and a spring-damped chase camera with speed-linked FOV and subtle kerb vibration.

**Acceptance criteria:**

- [x] Front wheels turn visually with steer angle; all wheels rotate proportionally to vehicle speed.
- [x] Car body pitches forward on braking, squats on acceleration, and rolls in corners; brake lights glow on brake input.
- [x] Chase camera follows car heading smoothly with zero gimbal snap across `±π` yaw wraparound.

**Verification:**

- [x] Tests pass: `npm run test:unit`
- [x] Build succeeds: `npm run check && npm run lint && npm run build`
- [ ] Manual check: Drive slalom and brake hard in browser to verify visual car & camera feel.

**Dependencies:** Task 5, Task 6

**Files likely touched:**

- `src/lib/renderer/car-mesh.ts`
- `src/lib/renderer/camera.ts`

**Estimated scope:** Small (2 files)

---

### Task 8: Unified Input Abstraction & Drivable Level 1 Integration

**Description:** Implement `InputFrame` polling for Keyboard (`WASD`/Arrows, `Space` handbrake, `R` reset, `C` camera, `Esc` pause) and Gamepad API, and wire the simulation loop + Three.js renderer into a playable Level 1 Free Drive slice.

**Acceptance criteria:**

- [x] Keyboard and Gamepad inputs map cleanly into clamped `InputFrame` values.
- [x] Reset (`R`) places the car cleanly back onto the nearest centerline point facing forward.
- [x] Player can drive full laps around Level 1 ("Club Circuit") smoothly at 60 FPS.

**Verification:**

- [x] Tests pass: `npm run test:unit`
- [x] Build succeeds: `npm run check && npm run lint && npm run build`
- [ ] Manual check: Playtest Club Circuit lap in browser using keyboard controls.

**Dependencies:** Task 7

**Files likely touched:**

- `src/lib/input/types.ts`
- `src/lib/input/controller.ts`
- `src/lib/game/session.ts`
- `src/routes/+page.svelte`

**Estimated scope:** Medium (4 files)

---

### Checkpoint 2: Drivable Level 1 Prototype (After Tasks 4–8)

- [x] All Phase 2 unit tests (`track-surface`, `vehicle-physics`) and `npm run verify` pass
- [x] Browser E2E confirms Level 1 renders and car responds to driving inputs with zero errors
- [ ] Review driving feel and kerb response with user before starting Phase 3

---

## Phase 3: Lap Timing, Telemetry HUD & Procedural Web Audio

### Task 9: Checkpoint-Validated Lap & Sector Timing Engine

**Description:** Implement ordered 3-sector gate validation (`s` sectors 1–3) so reverse crossings cannot forge laps, and compute current lap time, sector splits, best lap time, and live delta vs personal best.

**Acceptance criteria:**

- [x] Crossing the start/finish line in reverse does not increment lap count.
- [x] Completing sectors 1 -> 2 -> 3 -> finish records deterministic lap time (`steps * FIXED_DT`).
- [x] Computes accurate live delta against stored best-lap sector benchmarks.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/timing.test.ts`
- [x] Build succeeds: `npm run check && npm run lint`
- [ ] Manual check: Drive backwards over start/finish in browser and confirm lap stays at 1.

**Dependencies:** Task 8

**Files likely touched:**

- `src/lib/game/timing.ts`
- `tests/unit/timing.test.ts`

**Estimated scope:** Small (2 files)

---

### Task 10: Race Telemetry HUD, Minimap & Pause Overlay

**Description:** Create throttled reactive HUD state bridge (`hud-state.svelte.ts`), telemetry HUD (km/h speedometer, gear, RPM bar, lap/sector timer, delta badge, surface/kerb indicator), live SVG track minimap, and Pause/Restart modal.

**Acceptance criteria:**

- [x] HUD renders cleanly inside viewport on desktop (`1280x720`) and mobile (`390x844`) with zero overflow.
- [x] Pressing `Esc` or Pause freezes simulation steps and shows Resume / Restart / Exit controls.
- [x] Minimap shows full circuit outline and real-time player dot position.

**Verification:**

- [x] Tests pass: `npm run test:unit`
- [x] Build succeeds: `npm run check && npm run lint && npm run build`
- [ ] Manual check: Verify Pause freezes car & timer, and Resume continues cleanly.

**Dependencies:** Task 9

**Files likely touched:**

- `src/lib/game/hud-state.svelte.ts`
- `src/lib/ui/RaceHud.svelte`
- `src/lib/ui/Minimap.svelte`
- `src/lib/ui/PauseModal.svelte`

**Estimated scope:** Medium (4 files)

---

### Task 11: Procedural Web Audio API Soundscape

**Description:** Build a procedural Web Audio API sound engine synthesizing engine RPM harmonics with gear-shift pitch changes, slip-angle-driven tyre screech, kerb rumble pulses on `kerb_rumble`, barrier impact thud, and lap/countdown chimes with mute & volume controls.

**Acceptance criteria:**

- [x] AudioContext initializes safely on first user gesture and handles browser autoplay restrictions gracefully.
- [x] Engine pitch tracks RPM/gear; kerb rumble plays strictly while tires contact rumble kerbs.
- [x] Mute toggle silences master gain cleanly and pauses audio nodes when race is paused.

**Verification:**

- [x] Tests pass: `npm run test:unit`
- [x] Build succeeds: `npm run check && npm run lint && npm run build`
- [ ] Manual check: Listen to engine shifts, tyre squeal in corners, kerb rumble, and mute toggle.

**Dependencies:** Task 8

**Files likely touched:**

- `src/lib/audio/types.ts`
- `src/lib/audio/sound-engine.ts`
- `src/lib/game/session.ts`

**Estimated scope:** Medium (3 files)

---

### Checkpoint 3: Time Trial Loop Complete (After Tasks 9–11)

- [x] `npm run verify` passes with timing unit tests
- [x] Full solo Time Trial loop (drive -> sectors -> lap completion -> pause/restart -> audio) works end-to-end
- [ ] Review with user before starting Phase 4

---

## Phase 4: Multi-Level Circuits, Career Progression & Menus

### Task 12: Elevation-Aware Embankments, Instanced Scenery & Levels 2–4 Circuits

**Description:** Add embankment skirts for elevated terrain, instanced biome scenery (grandstands & pine trees on Level 1/3, coastal palm trees & chevrons on Level 2 per `dummy2.html`, dusk/night skyline monoliths & dual-color portal arches on Level 4 per `dummy.html`/`dummy2.html`), and author Level 2 ("Azure Bay"), Level 3 ("Stelvio Park"), and Level 4 ("Kerbstone GP") in a unified catalog.

**Acceptance criteria:**

- [x] All 4 circuits pass automated geometry validation (no self-intersecting road widths, continuous closure, valid kerb intervals, valid grid spacing).
- [x] Uphill/downhill elevation affects vehicle longitudinal gravity cleanly on Level 3, with embankment skirts blending hills into the ground.
- [x] Biome scenery uses `InstancedMesh` batching and `disposeTrackMeshes()` frees every resource cleanly on track switch.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/track-catalog.test.ts`
- [x] Build succeeds: `npm run check && npm run lint && npm run build`
- [ ] Manual check: Test-drive all 4 circuits in browser and inspect elevation & lighting palettes.

**Dependencies:** Task 5, Task 10

**Files likely touched:**

- `src/lib/track/circuits/azure-bay.ts`
- `src/lib/track/circuits/stelvio-park.ts`
- `src/lib/track/circuits/kerbstone-gp.ts`
- `src/lib/track/catalog.ts`
- `tests/unit/track-catalog.test.ts`

**Estimated scope:** Medium (5 files)

---

### Task 13: Car Classes, Handling Presets, Career Medals & Validated Persistence

**Description:** Define selectable car specs (`Apex GT3`, `S15 Drift`, `Formula V10`), 6 liveries, and handling presets (`Assist`, `Sport`, `Pro` with opposite-lock steering & ESC tuning inspired by `dummy.html`), plus Career unlock rules, Bronze/Silver/Gold medals, personal bests, and schema-validated `localStorage` persistence.

**Acceptance criteria:**

- [x] Car spec and handling preset measurably alter top speed, acceleration, grip, and drift slip behavior in `stepVehicle`.
- [x] Meeting Level `N` unlock target unlocks Level `N + 1` and awards appropriate Bronze/Silver/Gold medal.
- [x] Corrupted or incompatible `localStorage` JSON falls back cleanly to default save state without throwing.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/progression.test.ts`
- [x] Build succeeds: `npm run check && npm run lint`
- [ ] Manual check: Corrupt `localStorage` key in DevTools and verify clean recovery.

**Dependencies:** Task 12

**Files likely touched:**

- `src/lib/physics/constants.ts`
- `src/lib/progression/types.ts`
- `src/lib/progression/career.ts`
- `src/lib/progression/storage.ts`
- `tests/unit/progression.test.ts`

**Estimated scope:** Medium (5 files)

---

### Task 14: Main Menu (Live Orbit Showcase), Level/Garage Select & Post-Race Results UI

**Description:** Build Main Menu overlaid on a live 3D orbit showcase camera, 4-Level Circuit & Garage Select screen (track silhouette SVG, difficulty, grid size, par times, medals, lock badge, car cards with Speed/Handling/Drift stat bars per `dummy2.html`, livery/handling picker, personal best), and Post-Race Podium/Results screen with Retry / Next Level / Menu actions.

**Acceptance criteria:**

- [x] Locked levels clearly display unlock requirements; unlocked levels launch directly with the chosen car, livery, and handling preset.
- [x] Post-Race Results screen displays lap breakdown, medal earned, new PB/unlock callouts, and Next Level flow.
- [x] Full keyboard navigation and zero viewport overflow across desktop and mobile sizes.

**Verification:**

- [x] Tests pass: `npm run test:unit`
- [x] Build succeeds: `npm run check && npm run lint && npm run build`
- [ ] Manual check: Navigate Menu -> Level Select -> Complete Time Trial -> Results -> Reload page.

**Dependencies:** Task 13

**Files likely touched:**

- `src/lib/ui/MainMenu.svelte`
- `src/lib/ui/LevelSelect.svelte`
- `src/lib/ui/RaceResults.svelte`
- `src/routes/+page.svelte`

**Estimated scope:** Medium (4 files)

---

### Checkpoint 4: Multi-Level Progression Complete (After Tasks 12–14)

- [x] `npm run verify` passes (`track-catalog` and `progression` tests included)
- [x] All 4 levels are playable in Time Trial with persistent medals and progression unlocks
- [ ] Review with user before starting Phase 5

---

## Phase 4.5: Multi-Game Platform & Arcade Hub Restructure

### Task R1: Shared Platform Layer (`src/lib/platform/`)

**Description:** Extract shared fixed-timestep loop, Keyboard/Gamepad input polling, safe JSON storage utilities, and a central `GAME_CATALOG` manifest into `src/lib/platform/` for all games.

**Acceptance criteria:**

- [x] `GAME_CATALOG` registers playable games with typed `route`, `slug`, `genre`, and highlights.
- [x] `loop.ts` and `json-storage.ts` have zero Three.js, DOM, or Svelte UI imports.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/platform/platform-catalog.test.ts`
- [x] Build succeeds: `npm run check && npm run lint`

---

### Task R2: Isolate Kerb Racing Under `src/lib/games/kerb-racing/` & `/games/kerb-racing`

**Description:** Move all Kerb Racing simulation, renderer, audio, progression, and UI modules into `src/lib/games/kerb-racing/` and host the game at `/games/kerb-racing`, adding Return to Hub links in `MainMenu.svelte` and `PauseModal.svelte`.

**Acceptance criteria:**

- [x] Zero cross-game couplings; all Kerb Racing imports resolve cleanly via `#lib/games/kerb-racing/...` and `#lib/platform/...`.
- [x] Returning to `/` from Kerb Racing disposes WebGL & Web Audio resources cleanly.

**Verification:**

- [x] Tests pass: `npm run test:unit`
- [x] Build succeeds: `npm run check && npm run lint && npm run build`

---

### Task R3: Game Hub Launcher at `/` & Routing E2E Verification

**Description:** Build `GameHub.svelte` and `GameCard.svelte` at `/` so players choose which game to launch on initial load, with live career stats summary and an extensible slot for future games.

**Acceptance criteria:**

- [x] `/` loads the Game Hub with zero horizontal overflow on desktop and mobile (`390x844`).
- [x] Launching Kerb Racing navigates to `/games/kerb-racing` and returning to `/` works with zero console/page errors.

**Verification:**

- [x] Tests pass: `npm run test:e2e` (`hub.spec.ts` + `kerb-racing/*.spec.ts`)
- [x] Build succeeds: `npm run verify`

---

### Task R4: Clean Initial Landing Screen & Disciplined Neutral Color Palette

**Description:** Replace generic dark-navy/neon styling across the entire app with a crisp, restrained neutral token palette (`src/routes/layout.css` + `AGENTS.md`), upgrade `/` into a true player-facing initial landing screen (`GameHub.svelte` + `GameCard.svelte`), and apply Neutral Matte Carbon + Racing Crimson styling across all Kerb Racing HUD/menus/modals and favicon.

**Acceptance criteria:**

- [x] `/` opens as a clean initial landing screen with Warm Alabaster (`#F5F5F2`) / pure card surfaces, header nav, above-the-fold Launch CTA, platform qualities strip, Game Library cards, and zero developer boilerplate copy.
- [x] Zero blue-slate radial glows, neon `box-shadow` glowing dots, or multi-color rainbow bars remain across platform and Kerb Racing UI.
- [x] `AGENTS.md`, `tasks/plan.md`, and `tasks/todo.md` document the clean color palette and landing screen standards.

**Verification:**

- [x] Tests pass: `npm run test:unit && npm run test:e2e`
- [x] Build succeeds: `npm run verify`

**Files likely touched:**

- `AGENTS.md`
- `src/routes/layout.css`
- `src/routes/+layout.svelte`
- `src/lib/assets/favicon.svg`
- `src/lib/platform/game-catalog.ts`
- `src/lib/platform/ui/GameHub.svelte`
- `src/lib/platform/ui/GameCard.svelte`
- `src/lib/games/kerb-racing/ui/*.svelte`

---

### Task R5: Platform Day/Night Mode, 3D Track Atmosphere & Per-Game Color Variation

**Description:** Add global Day/Night theme switching across the `/` landing screen and game UIs (`src/lib/platform/theme.svelte.ts` + `layout.css`), add per-game accent palette variation (`GameThemeTokens` in `game-catalog.ts` & `GameCard.svelte`) so different games never share identical color styling, and add selectable `Auto / Day / Night` 3D track lighting in Kerb Racing (`viewport.ts`, `LevelSelect.svelte`, `MainMenu.svelte`, `PauseModal.svelte`).

**Acceptance criteria:**

- [x] Day / Night toggle switches `/` and Kerb Racing UI cleanly between Warm Alabaster and Neutral Matte Carbon and persists across reloads.
- [x] `GameManifest` defines structured per-game `theme` tokens (`accent`, `accentHover`, etc.) with curated non-neon variations so each game has distinct visual identity.
- [x] Kerb Racing supports `Auto / Day / Night` 3D track atmosphere across all 4 circuits with clean resource management.
- [x] Unit tests and Playwright E2E tests verify theme persistence, Day/Night toggle, and zero console errors.

**Verification:**

- [x] Tests pass: `npm run test:unit && npm run test:e2e`
- [x] Build succeeds: `npm run verify`

---

### Checkpoint 4.5: Multi-Game Platform Ready (After Tasks R1–R5)

- [x] `npm run verify` passes with platform & Kerb Racing unit tests
- [x] `npm run test:e2e` passes all hub and Kerb Racing E2E suites

---

## Phase 5: AI Opponents, Grid Starts & Race Standings _(Kerb Racing)_

### Task 15: AI Racing Line Curvature Profiler & Driver Controller

**Description:** Generate lookahead curvature speed profiles per circuit and implement an AI driver controller emitting `InputFrame` commands for the shared deterministic `stepVehicle` physics, including skill variance, lateral overtaking offsets, and stuck-recovery logic.

**Acceptance criteria:**

- [x] AI racers brake smoothly before corners, target apexes, and accelerate cleanly on exits.
- [x] Headless Vitest simulation confirms AI completes 3 full laps on all 4 circuits without getting stuck on barriers.
- [x] Zero Three.js or DOM imports in `src/lib/ai/`.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/ai-driver.test.ts`
- [x] Build succeeds: `npm run check && npm run lint`
- [x] Manual check: Watch AI pack lap Club Circuit and Stelvio Park cleanly.

**Dependencies:** Task 6, Task 12

**Files likely touched:**

- `src/lib/games/kerb-racing/ai/racing-line.ts`
- `src/lib/games/kerb-racing/ai/driver.ts`
- `tests/unit/kerb-racing/ai-driver.test.ts`

**Estimated scope:** Medium (3 files)

---

### Task 16: Car-to-Car Soft Collisions, Slipstream & Race Standings

**Description:** Implement car-to-car bounding-circle impulse/separation physics, straight-line slipstream drag reduction behind leading cars, and live race standings sorting (`finished`, `finishTime`, `lap`, `s`).

**Acceptance criteria:**

- [x] Colliding cars separate cleanly with realistic velocity exchange and zero infinite overlap or extreme launch spikes.
- [x] Trailing closely behind another car grants measurable slipstream acceleration bonus.
- [x] Standings sort accurately during overtakes and lock final order once each car crosses the finish line.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/standings-and-collisions.test.ts`
- [x] Build succeeds: `npm run check && npm run lint`
- [x] Manual check: Verify position HUD flips cleanly during side-by-side overtakes.

**Dependencies:** Task 15

**Files likely touched:**

- `src/lib/games/kerb-racing/physics/collisions.ts`
- `src/lib/games/kerb-racing/game/standings.ts`
- `tests/unit/kerb-racing/standings-and-collisions.test.ts`

**Estimated scope:** Medium (3 files)

---

### Task 17: F1 Launch-Control Countdown, AI Rendering & Race Mode Integration

**Description:** Integrate staggered starting grids (4/6/8 cars per level), F1-style 5-red-light `LIGHTS OUT` countdown with throttle RPM launch window (`PERFECT LAUNCH` / `GOOD LAUNCH` / `WHEELSPIN` from `dummy.html` reference), distinct AI car liveries in Three.js, live Position (`P1 / 6`) + Gap HUD, and Race vs Time Trial mode selection.

**Acceptance criteria:**

- [x] Cars hold grid position until lights out; revving inside the green launch RPM band grants a clean launch boost without wheelspin.
- [x] Player can race 4–8 AI opponents across all 4 levels, finish the race, and unlock next levels by finishing position or medal time.
- [x] All AI car meshes are disposed cleanly on exit/restart.

**Verification:**

- [x] Tests pass: `npm run test:unit`
- [x] Build succeeds: `npm run check && npm run lint && npm run build`
- [x] Manual check: Complete a full 4-car race on Level 1 and 6-car race on Level 2.

**Dependencies:** Task 14, Task 16

**Files likely touched:**

- `src/lib/games/kerb-racing/game/session.ts`
- `src/lib/games/kerb-racing/ui/CountdownOverlay.svelte`
- `src/lib/games/kerb-racing/ui/RaceHud.svelte`
- `src/lib/games/kerb-racing/ui/LevelSelect.svelte`

**Estimated scope:** Medium (4 files)

---

### Checkpoint 5: Full Racing Game Complete (After Tasks 15–17)

- [x] `npm run verify` passes with AI, collision, and standings tests
- [x] Full 4–8 car grid races work across all 4 levels with competitive overtaking and career unlocks
- [x] Review race pacing and AI difficulty with user before starting Phase 6

---

## Phase 6: Ghost Car, Camera Modes, Touch Controls & E2E Polish

### Task 18: Time Trial Ghost Car Playback & 3-Second Rewind Ring Buffer

**Description:** Record compact sampled lap transforms (`s`, `x`, `y`, `z`, `yaw`) during Time Trial for translucent cyan 3D ghost playback, plus a fixed-capacity 3-second Rewind ring buffer (`Backspace`, ~30 Hz snapshots) in Time Trial / Free Practice per `dummy.html` reference.

**Acceptance criteria:**

- [x] Setting a new personal best updates the saved ghost; subsequent Time Trial runs replay it smoothly via linear/angle interpolation.
- [x] Holding Rewind (`Backspace`) smoothly steps back along the ring buffer without heap allocations or timer corruption.
- [x] Ghost recorder, interpolator, and rewind ring buffer pass unit tests.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/ghost.test.ts`
- [x] Build succeeds: `npm run check && npm run lint && npm run build`
- [x] Manual check: Complete 2 Time Trial laps against ghost and test Rewind recovery after an off-track excursion.

**Dependencies:** Task 13, Task 17

**Files likely touched:**

- `src/lib/games/kerb-racing/game/ghost.ts`
- `src/lib/games/kerb-racing/renderer/car-mesh.ts`
- `tests/unit/kerb-racing/ghost.test.ts`

**Estimated scope:** Small (3 files)

---

### Task 19: Camera Angles, Render Alpha Interpolation & Instanced Particles/Skids

**Description:** Add `prevState` -> `currState` render interpolation by `alpha` for jitter-free 60/120/144+ Hz motion, camera angle cycling (`C` key / HUD toggle: Chase, Hood, Elevated) with impact micro-shake, radial car contact shadows (`dummy2.html`), GPU-composited `scaleX` RPM/redline & speed-line HUD polish, pre-allocated `InstancedMesh` ring buffers for tyre smoke, kerb dust, sparks, and road skid marks (`PARTICLE_CAP = 80`, `SKID_CAP = 160`), and car headlights on dusk/night Level 4.

**Acceptance criteria:**

- [x] Camera modes (`Chase`, `Hood`, `Elevated`) switch smoothly without car mesh clipping or NaN transforms.
- [x] Render interpolation eliminates visible sub-frame step stutter while particle and skid pools stay strictly zero-allocation.

**Verification:**

- [x] Tests pass: `npm run test:unit`
- [x] Build succeeds: `npm run check && npm run lint && npm run build`
- [x] Manual check: Cycle all 3 camera views and drift across kerbs to verify skid marks, dust particles, and night headlights.

**Dependencies:** Task 17

**Files likely touched:**

- `src/lib/games/kerb-racing/renderer/camera.ts`
- `src/lib/games/kerb-racing/renderer/particles.ts`
- `src/lib/games/kerb-racing/renderer/car-mesh.ts`

**Estimated scope:** Medium (3 files)

---

### Task 20: Mobile Touch Controls, Accessibility & Full E2E Suite

**Description:** Add responsive mobile touch overlay (`TouchControls.svelte` with left/right steer + brake/throttle pedals auto-detected on coarse pointers or toggleable), verify keyboard accessibility/ARIA labels across menus, and implement the comprehensive Playwright E2E suite.

**Acceptance criteria:**

- [x] Touch controls respond to multi-touch (steering while holding throttle/brake simultaneously) with zero viewport overflow at `390x844`.
- [x] Playwright E2E tests verify Menu -> Level Select -> Grid Countdown -> Driving Inputs -> Pause -> Restart -> Persistence across all core flows.
- [x] Full `npm run verify` and `npm run test:e2e` pass with zero errors.

**Verification:**

- [x] Tests pass: `npm run test:unit && npm run test:e2e`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Test mobile viewport emulation (`390x844`) and keyboard-only menu navigation.

**Dependencies:** Task 18, Task 19

**Files likely touched:**

- `src/lib/games/kerb-racing/ui/TouchControls.svelte`
- `src/lib/platform/input/controller.ts`
- `src/lib/games/kerb-racing/ui/RaceHud.svelte`
- `tests/e2e/kerb-racing/kerb-racing.spec.ts`

**Estimated scope:** Medium (4 files)

---

### Checkpoint 6: Release Ready (After Tasks 18–20)

- [x] `npm run check`, `npm run lint`, `npm run test:unit`, `npm run test:e2e`, and `npm run build` all pass cleanly
- [x] Create final `walkthrough.md` summary and confirm release readiness with user

## Platform Persistence Follow-up

- [x] Inventory the configured MongoDB collections for legacy Kerb Racing data.
- [x] Retire the empty legacy persistence path and derive public standings from accepted score records.
- [x] Make progress restore and personal-best writes safe under concurrent requests.
- [x] Verify the revised writes against a disposable MongoDB database.
- [x] Verify the account-scoped score outbox and reconnection retries.
- [ ] Add durable account-scoped offline career saves and decide how guest progress is kept.
- [ ] Add server-verifiable runs for competitive leaderboards.
- [ ] Choose the deployment adapter, validate production secrets, and move index setup to deployment.
- [x] Onboard Ping Pong through the shared platform and verify account restore, guest play, and arcade controls.

## Neon Dash

- [x] Port both rhythm stages and verify full clears at 60 and 144 Hz display rates.
- [x] Add the accessible stage picker, playfield, controls, and hub entry.
- [x] Verify account progress, public stage rankings, and retry-safe personal bests with disposable MongoDB.
- [x] Pass the verification gate and full browser suite.
