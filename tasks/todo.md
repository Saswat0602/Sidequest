# Kerb Racing 2.0 Overhaul — Task Breakdown

[Multi-game polish checklist](multi-game-polish-todo.md) covers the six-game expansion and final visual review.

> **Execution Rule:** Work strictly **one phase (and one task) at a time** in dependency order, committing cleanly after each task/subphase passes verification. Do not start Phase `N + 1` until Phase `N`'s Checkpoint passes completely.
> **Completed History:**
>
> - [`tasks/archive/game-7-nebula-dash-todo.md`](./archive/game-7-nebula-dash-todo.md)

## 40-game readiness checkpoints

- [x] [P0-1](../audit/side-quest-40-game-readiness.md#p0-1) Verify Nebula Dash releases renderers after cancelled and failed initialization.
- [x] [P0-2](../audit/side-quest-40-game-readiness.md#p0-2) Verify atomic score writes and receipt-based recovery on a replica set.
- [x] [P0-3](../audit/side-quest-40-game-readiness.md#p0-3) Verify bounded Kerb Racing ghost recording and legacy replay loading.
- [x] [P0-4](../audit/side-quest-40-game-readiness.md#p0-4) Verify recoverable account deletion and transaction fences against concurrent saves and scores.
- [x] [P0-5](../audit/side-quest-40-game-readiness.md#p0-5) Verify independent score retries and queue isolation across account switches.
- [x] [P0-6](../audit/side-quest-40-game-readiness.md#p0-6) Verify account saves survive upload failures, tab closure, and acknowledgement retries.
- [x] [P0-7](../audit/side-quest-40-game-readiness.md#p0-7) Verify recovery and cleanup after active frame and resize failures.
- [x] [P0-8](../audit/side-quest-40-game-readiness.md#p0-8) Verify independent progress increments across devices.
- [x] [P0-9](../audit/side-quest-40-game-readiness.md#p0-9) Verify browser-test database isolation.
- [x] [P1-1](../audit/side-quest-40-game-readiness.md#p1-1) Verify WebGL loss, restoration, and context retirement.
- [x] [P1-2](../audit/side-quest-40-game-readiness.md#p1-2) Verify shared Pixi lifecycles and idle frame counts.
- [x] [P1-3](../audit/side-quest-40-game-readiness.md#p1-3) Verify pooled Shooter and Skyhook rendering and HUD cadence.
- [x] [P1-4](../audit/side-quest-40-game-readiness.md#p1-4) Verify Nebula's bitmap combat labels and glyph reuse.
- [x] [P1-5](../audit/side-quest-40-game-readiness.md#p1-5) Verify parallel startup, separate Skyhook WASM, and epoch-safe audio preloading.
- [x] [P1-6](../audit/side-quest-40-game-readiness.md#p1-6) Verify high-refresh Canvas motion and obstacle lookup.
- [x] [P1-7](../audit/side-quest-40-game-readiness.md#p1-7) Verify per-attempt score tokens across restarts and board changes.
- [x] [P1-8](../audit/side-quest-40-game-readiness.md#p1-8) Verify exact ties, rank continuity and repeated rank costs.
- [x] [P1-9](../audit/side-quest-40-game-readiness.md#p1-9) Verify streamed exports, rename ordering, save limits and telemetry under load.
- [x] [P1-10](../audit/side-quest-40-game-readiness.md#p1-10) Verify bounded Neon Dash replays and identify summary-only rows.
- [x] [P1-11](../audit/side-quest-40-game-readiness.md#p1-11) Verify live ownership after five Pixi exits and frame percentiles.
- [x] [P1-12](../audit/side-quest-40-game-readiness.md#p1-12) Verify stale publications and cleanup after runtime replacement.
- [x] [P1-13](../audit/side-quest-40-game-readiness.md#p1-13) Verify concurrent availability refreshes, outage policy and recovery.
- [x] [P1-14](../audit/side-quest-40-game-readiness.md#p1-14) Verify the shipped migration command against interrupted legacy data.
- [x] [P1-15](../audit/side-quest-40-game-readiness.md#p1-15) Verify linear native key reads for bulk storage cleanup.
- [x] [P1-16](../audit/side-quest-40-game-readiness.md#p1-16) Verify warm session failures and owner recovery.
- [x] [P1-17](../audit/side-quest-40-game-readiness.md#p1-17) Align release checks with the build, database, and deployment contracts.
- [x] [P1](../audit/side-quest-40-game-readiness.md#p1--lifecycle-frame-pacing-and-scale) Verify lifecycle, frame pacing, and scale fixes.
- [x] [P2-1](../audit/side-quest-40-game-readiness.md#p2-1) Track pointer ownership through release and capture loss.
- [x] [P2-2](../audit/side-quest-40-game-readiness.md#p2-2) Refresh DPR and match pointer mapping to the render transform.
- [x] [P2-3](../audit/side-quest-40-game-readiness.md#p2-3) Prefer the newest valid ghost and close late IndexedDB handles.
- [x] [P2-4](../audit/side-quest-40-game-readiness.md#p2-4) Stop background work and guard stale account and leaderboard requests.
- [x] [P2-5](../audit/side-quest-40-game-readiness.md#p2-5) Keep requests for personalized ranks out of the shared cache.
- [x] [P2-6](../audit/side-quest-40-game-readiness.md#p2-6) Version audio manifests and media together across deployments.
- [x] [P2](../audit/side-quest-40-game-readiness.md#p2--input-display-and-storage) Verify input, display, and storage fixes.

---

## Phase 1: Diverse Circuit Layouts, Reverse Generator & Matte Carbon Night Palette

### Task 1.1: Redesign Existing 4 Circuit Silhouettes & Fix `kerbstone-gp` Palette

**Description:** Replace the near-duplicate clockwise loop control points across `club-circuit.ts`, `azure-bay.ts`, `stelvio-park.ts`, and `kerbstone-gp.ts` with 4 genuinely distinct track archetypes (classic academy club circuit, sweeping coastal figure-S, dramatic alpine hairpin switchback, and fast championship GP circuit with twin straights and stadium sector). Replace `kerbstone-gp.ts`'s neon cyan `#06b6d4` / blue-slate `#060a14` palette with a restrained matte carbon `#121211` / steel-crimson / warm-ivory floodlit night aesthetic, and recalibrate `parTimes` against each spline's true length.

**Acceptance criteria:**

- [x] Each of the 4 circuits has a distinct geometric silhouette, corner rhythm, and calibrated `parTimes` (gold/silver/bronze).
- [x] `kerbstone-gp.ts` uses zero neon cyan or blue-slate tints (`#060a14` / `#06b6d4` removed).
- [x] Every track passes `validateTrackDefinition` with zero self-intersections and safe barrier clearances.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/kerb-racing/track-catalog.test.ts tests/unit/kerb-racing/track-surface.test.ts`
- [x] Build succeeds: `npm run check && npm run lint`
- [x] Manual check: Visually inspect SVG track silhouettes rendered in `LevelSelect.svelte` to confirm 4 unmistakably different shapes.

**Dependencies:** Plan approval (Open Questions 1–3)

**Files likely touched:**

- `src/lib/games/kerb-racing/track/circuits/club-circuit.ts`
- `src/lib/games/kerb-racing/track/circuits/azure-bay.ts`
- `src/lib/games/kerb-racing/track/circuits/stelvio-park.ts`
- `src/lib/games/kerb-racing/track/circuits/kerbstone-gp.ts`
- `tests/unit/kerb-racing/track-catalog.test.ts`

**Estimated scope:** Medium (5 files)

---

### Task 1.2: Add 2 New Circuits & Reverse Track Direction Generator

**Description:** Add 2 distinct new circuits (`monza-straights` — high-speed twin straights & heavy chicanes; `suzuka-esses` — flowing rhythmic S-curves & spoon hairpin) bringing `TRACK_CATALOG` to **6 circuits**, update `TrackDefinition.levelNumber` to `number` (`1..6`), and implement a pure `buildDirectedTrack(track, direction)` helper in `track/direction.ts` that cleanly generates reversed splines, mirrored kerb intervals/sides, and flipped start/finish tangents without duplicating track definitions.

**Acceptance criteria:**

- [x] `TRACK_CATALOG` exposes 6 unique, validated circuits with distinct biomes, silhouettes, and DRS straight metadata slots.
- [x] `buildDirectedTrack(track, 'reverse')` produces an identically-lengthed, reversed, self-intersection-free track with mirrored kerb sides.
- [x] `game-catalog.ts` leaderboard track options & `kerb-racing-plugin.ts` recognize all 6 circuits cleanly.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/kerb-racing/track-catalog.test.ts tests/unit/server/anti-cheat.test.ts`
- [x] Build succeeds: `npm run check && npm run lint`
- [x] Manual check: Verify `getTrackById` and `buildDirectedTrack` handle unknown IDs and reverse wrap-around cleanly.

**Dependencies:** Task 1.1

**Files likely touched:**

- `src/lib/games/kerb-racing/track/types.ts`
- `src/lib/games/kerb-racing/track/direction.ts`
- `src/lib/games/kerb-racing/track/circuits/monza-straights.ts`
- `src/lib/games/kerb-racing/track/circuits/suzuka-esses.ts`
- `src/lib/games/kerb-racing/track/catalog.ts`

**Estimated scope:** Medium (5 files)

---

### Checkpoint 1: Tracks & Reverse Variants Verified

- [x] `npm run check && npm run lint && npm run test:unit` passes with `0` errors
- [x] All 6 circuits pass validation in both Forward and Reverse directions

---

## Phase 2: Race Configuration Model, Free Play & AI Difficulty Scaling

### Task 2.1: Extend `CareerSaveData` & `RaceConfig` (Backwards-Compatible)

**Description:** Add clean types for `AiDifficultyId` (`rookie | club | pro | ace`), `TrackDirection` (`forward | reverse`), `TransmissionMode` (`auto | manual`), and `RaceConfig` (`laps`: `1|3|5|10`, `aiDifficulty`, `gridRivals`: `0..11`, `direction`, `racingLineEnabled`, `transmission`). Extend `CareerSaveData` with optional defaults parsed safely in `parseCareerSave` (keeping `version: 1` for MongoDB compatibility) and expose Free Play circuit access while keeping Bronze/Silver/Gold medals as progression records.

**Acceptance criteria:**

- [x] Legacy v1 `CareerSaveData` JSON payloads parse cleanly with sensible defaults (`laps = track.targetLaps`, `aiDifficulty = 'club'`, `transmission = 'auto'`, etc.).
- [x] Out-of-range lap counts, grid counts, or invalid enum values are strictly clamped/sanitized.
- [x] Existing progression & merge invariants remain intact.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/kerb-racing/progression.test.ts`
- [x] Build succeeds: `npm run check && npm run lint`
- [x] Manual check: Verify `createDefaultCareerSave` stays clean and deterministic.

**Dependencies:** Checkpoint 1

**Files likely touched:**

- `src/lib/games/kerb-racing/progression/types.ts`
- `src/lib/games/kerb-racing/progression/career.ts`
- `src/lib/games/kerb-racing/progression/storage.ts`
- `tests/unit/kerb-racing/progression.test.ts`

**Estimated scope:** Medium (4 files)

---

### Task 2.2: Wire `RaceConfig`, 11-Rival Roster, AI Difficulty & Server Validation

**Description:** Expand `AI_ROSTER` in `ai/driver.ts` from 7 to **11 rivals** (non-neon editorial liveries) and scale AI pace/braking/aggression cleanly by `AiDifficultyId` (`rookie 0.80×`, `club 0.90×`, `pro 0.99×`, `ace 1.07×`). Update `RaceSession` to accept `RaceConfig` (honoring chosen lap count, rival count `0..11`, reverse track via `buildDirectedTrack`), and update `kerb-racing-plugin.ts` to validate all 6 tracks, optional `direction` / `laps` metadata, and accurate `getMinLapMs`.

**Acceptance criteria:**

- [x] Selecting `0` rivals runs a pure solo race/time-trial; selecting `11` spawns a clean 12-car staggered grid with zero overlapping spawn poses.
- [x] `ace` AI finishes laps measurably faster than `rookie` AI in headless Vitest simulation.
- [x] Server plugin rejects forged times/invalid tracks while accepting valid runs across all 6 tracks.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/kerb-racing/ai-driver.test.ts tests/unit/kerb-racing/race-session.test.ts tests/unit/server/anti-cheat.test.ts`
- [x] Build succeeds: `npm run check && npm run lint`
- [x] Manual check: Confirm zero heap allocations added inside `stepAiControl`.

**Dependencies:** Task 2.1

**Files likely touched:**

- `src/lib/games/kerb-racing/ai/driver.ts`
- `src/lib/games/kerb-racing/game/session.ts`
- `src/lib/games/kerb-racing/game/session-types.ts`
- `src/lib/server/games/kerb-racing-plugin.ts`
- `tests/unit/kerb-racing/ai-driver.test.ts`

**Estimated scope:** Medium (5 files)

---

### Checkpoint 2: Configurable Racing Engine Verified

- [x] `npm run check && npm run lint && npm run test:unit` passes cleanly
- [x] Server anti-cheat plugin accepts valid runs on all 6 circuits and rejects tampered payloads

---

## Phase 3: Deep Vehicle Physics, Manual Shifting & DRS/Boost Straight Zones

### Task 3.1: Distinct Per-Car Chassis Specs & Tyre Slip/Heat Model

**Description:** Upgrade `CarSpec` in `physics/catalog.ts` so `gt3`, `drift`, and `v10` own distinct `wheelbase`, `gearTopSpeeds`, `engineAccel`, `brakeDecel`, `cornerStiffness`, `brakeBias`, and pitch/roll weight-transfer rates instead of sharing scalar constants. Add normalized `tyreSlip` / `tyreHeat` (`0..1`) telemetry to `VehicleState` driven by sustained lateral slip and braking lock, modestly softening peak grip if severely overheated.

**Acceptance criteria:**

- [x] `v10`, `gt3`, and `drift` produce distinctly different acceleration curves, steering response, drift sustain, and braking distances in Vitest.
- [x] `tyreHeat` rises under hard slides/braking and cools on straights without NaN or unbounded growth.
- [x] `kerb-racing-plugin.ts` computes `getMinLapMs` from the car's actual `gearTopSpeeds[last]`.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/kerb-racing/vehicle-physics.test.ts`
- [x] Build succeeds: `npm run check && npm run lint`
- [x] Manual check: Confirm `stepVehicle` stays allocation-free.

**Dependencies:** Checkpoint 2

**Files likely touched:**

- `src/lib/games/kerb-racing/physics/catalog.ts`
- `src/lib/games/kerb-racing/physics/types.ts`
- `src/lib/games/kerb-racing/physics/vehicle.ts`
- `tests/unit/kerb-racing/vehicle-physics.test.ts`

**Estimated scope:** Medium (4 files)

---

### Task 3.2: Manual Transmission (`Q`/`E`) & DRS/Boost Straight Zones

**Description:** Add `drsZones?: readonly { startS: number; endS: number }[]` to `TrackDefinition` (populated on main straights & `monza-straights`), implement DRS drag reduction + top-speed lift inside active zones (when trailing or in Time Trial straights, surfacing `drsActive` on `VehicleState`), and support `auto` vs `manual` transmission with `Q` (downshift) / `E` (upshift) inputs plus optimal-shift rev-band indicator (`shiftLight`).

**Acceptance criteria:**

- [x] Manual mode clamps gears strictly to `1..gearTopSpeeds.length`, respects rev-limiter acceleration drop when redlining, and ignores invalid shifts safely.
- [x] Entering an active DRS zone lowers aero drag and flags `drsActive = true` cleanly on both Forward and Reverse tracks.
- [x] `Q`/`E` do not collide with `<GameShell>` (`P`/`R`/`M`/`F`), `C` camera, or `Space` handbrake.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/kerb-racing/vehicle-physics.test.ts tests/unit/kerb-racing/race-session.test.ts`
- [x] Build succeeds: `npm run check && npm run lint`
- [x] Manual check: Verify `input` polls `KeyQ`/`KeyE` edge-triggered cleanly with zero stuck keys on pause/blur.

**Dependencies:** Task 3.1

**Files likely touched:**

- `src/lib/games/kerb-racing/track/types.ts`
- `src/lib/games/kerb-racing/track/direction.ts`
- `src/lib/games/kerb-racing/physics/vehicle.ts`
- `src/lib/games/kerb-racing/game/session.ts`
- `src/lib/games/kerb-racing/game/hud-state.svelte.ts`

**Estimated scope:** Medium (5 files)

---

### Checkpoint 3: Physics & Transmission Verified

- [x] `npm run check && npm run lint && npm run test:unit` passes cleanly
- [x] Distinct car handling, manual gears, tyre heat, and DRS straight boost verified in headless tests

---

## Phase 4: Night Braking Sightlines, Dynamic Racing Line, Gantry Lights & Surface FX

### Task 4.1: Illuminated Night Chevrons, Braking Boards, Bollards & Live Start Gantry

**Description:** Remove the night chevron hide rule in `renderer/scenery.ts` so reflective corner chevrons guide players clearly at night. Add instanced `150m / 100m / 50m` braking distance boards ahead of heavy-braking zones, apex bollards, and a dedicated `renderer/gantry.ts` **Start/Finish gantry** with 5 physical emissive red light pods synced live to `session.lightsLit` and extinguished on lights out.

**Acceptance criteria:**

- [x] Corner chevrons and braking distance boards remain clearly readable under both Day and Night lighting.
- [x] Start/Finish gantry lights match the countdown (`0..5` lit, then off on GO!) and dispose cleanly on track change/unmount.
- [x] Scenery stays instanced with zero draw-call explosion on mobile.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/kerb-racing/renderer-disposal.test.ts`
- [x] Build succeeds: `npm run check && npm run lint && npm run build`
- [x] Manual check: Inspect `gantry.ts` and `scenery.ts` disposal loops for every geometry/material/texture.

**Dependencies:** Checkpoint 3

**Files likely touched:**

- `src/lib/games/kerb-racing/renderer/scenery.ts`
- `src/lib/games/kerb-racing/renderer/gantry.ts`
- `src/lib/games/kerb-racing/renderer/scene-lifecycle.ts`
- `tests/unit/kerb-racing/renderer-disposal.test.ts`

**Estimated scope:** Medium (4 files)

---

### Task 4.2: Dynamic Asphalt Racing/Braking Line, DRS Strip & Surface Particles

**Description:** Create `renderer/racing-line-mesh.ts` generating a single pre-allocated vertex-colored ribbon slightly above the asphalt (`polygonOffset` safe, zero z-fighting) that smoothly shifts colors between **emerald (accelerate), amber (lift), and crimson (brake)** relative to the player's current speed vs the optimal racing-line target speed. Render crisp DRS zone marker strips on the tarmac and tune `particles.ts` emitters for distinct **gravel spray**, **grass dust**, **kerb sparks**, and **overheated tyre smoke**.

**Acceptance criteria:**

- [x] Toggling `racingLineEnabled` shows/hides the ribbon instantaneously without rebuilding the track.
- [x] Colors update in place inside the pre-allocated color buffer with zero per-frame object allocations.
- [x] Gravel, grass, kerb, and asphalt skid/particle colors read clearly in both Day and Night modes and dispose cleanly.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/kerb-racing/renderer-disposal.test.ts`
- [x] Build succeeds: `npm run check && npm run lint && npm run build`
- [x] Manual check: Inspect `racing-line-mesh.ts` buffer cleanup on route unmount.

**Dependencies:** Task 4.1

**Files likely touched:**

- `src/lib/games/kerb-racing/renderer/racing-line-mesh.ts`
- `src/lib/games/kerb-racing/renderer/particles.ts`
- `src/lib/games/kerb-racing/renderer/scene-lifecycle.ts`
- `src/lib/games/kerb-racing/ui/GameCanvas.svelte`

**Estimated scope:** Medium (4 files)

---

### Checkpoint 4: Visuals & Track Readability Verified

- [x] `npm run check && npm run lint && npm run test:unit && npm run build` passes cleanly
- [x] Night braking boards, 5-light gantry, DRS strips, surface FX, and racing line dispose cleanly with zero leaks

---

## Phase 5: Editorial Flat Setup UI, Live 3D Turntable & Telemetry HUD

### Task 5.1: Flat Hairline `MainMenu` & `LevelSelect` + Live 3D Garage Preview

**Description:** Refactor `MainMenu.svelte` and `LevelSelect.svelte` away from `shadow-2xl` nested card boxes onto clean flat `--ka-*` surfaces separated by 1px hairlines (`border-t`, `divide-y`, `lg:border-l`). Wire all new `RaceConfig` selectors (**6 tracks with crisp SVG silhouettes, Forward/Reverse toggle, Laps `1/3/5/10`, AI Difficulty `Rookie/Club/Pro/Ace`, Grid Rivals `0–11`, Racing Line toggle, Auto/Manual Transmission**) alongside a **live 3D rotating camera preview** (`camera.ts` `updateOrbit`) that updates car livery and track sky instantly.

**Acceptance criteria:**

- [x] Zero `shadow-2xl` card-inside-card nesting; respects both Day and Night `--ka-*` themes cleanly.
- [x] Every new selector updates state & persists cleanly in `CareerSaveData`, and the 3D preview rotates behind/beside the setup panel without obscuring controls.
- [x] Fits cleanly on `390×844` mobile and `1280×720` desktop with zero horizontal overflow.

**Verification:**

- [x] Tests pass: `npm run check && npm run lint`
- [x] Build succeeds: `npm run build`
- [x] Manual check: Visually inspect Day/Night desktop & mobile menu/setup screenshots.

**Dependencies:** Checkpoint 4

**Files likely touched:**

- `src/lib/games/kerb-racing/ui/MainMenu.svelte`
- `src/lib/games/kerb-racing/ui/LevelSelect.svelte`
- `src/lib/games/kerb-racing/ui/KerbRacingApp.svelte`
- `src/lib/games/kerb-racing/ui/GameCanvas.svelte`

**Estimated scope:** Medium (4 files)

---

### Task 5.2: Telemetry-Rich `RaceHud.svelte` & Platform Catalog Parity

**Description:** Surface `LapTimer`'s already-computed `lastSectorSplits` / `bestSectorSplits` as compact **`S1 / S2 / S3` split chips** (green personal best, amber slower), add live **throttle/brake/steer input bars**, a compact **tyre-heat gauge**, a **manual shift light**, and a **`DRS`** indicator in `RaceHud.svelte`. Sync `src/lib/platform/game-catalog.ts` leaderboard track options & control hints (`Q/E` Manual Shift) with all 6 circuits.

**Acceptance criteria:**

- [x] HUD renders live sector split deltas, input bars, tyre heat, DRS status, and shift indicator cleanly at throttled Svelte rune cadence.
- [x] Zero overlap between `RaceHud` and touch controls on `390×844` / `844×390` mobile screens.
- [x] `game-catalog.ts` lists all 6 tracks and passes `platform-catalog.test.ts` + `sitemap-and-seo.test.ts`.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/platform/platform-catalog.test.ts tests/unit/kerb-racing/timing.test.ts`
- [x] Build succeeds: `npm run check && npm run lint && npm run build`
- [x] Manual check: Visually inspect desktop & mobile racing HUD screenshots.

**Dependencies:** Task 5.1

**Files likely touched:**

- `src/lib/games/kerb-racing/game/hud-state.svelte.ts`
- `src/lib/games/kerb-racing/ui/RaceHud.svelte`
- `src/lib/platform/game-catalog.ts`
- `tests/unit/platform/platform-catalog.test.ts`

**Estimated scope:** Medium (4 files)

---

### Checkpoint 5: UI & Telemetry Complete

- [x] `npm run format && npm run verify` passes with `0` errors
- [x] Desktop & mobile Day/Night screenshots verified visually — reviewed `kerb-racing-{desktop,mobile}-{night,day}.png` and `kerb-level-select-desktop.png` in `/Users/saswatranjan/.gemini/antigravity/brain/941a6233-bf85-4f65-aa3e-d0a17aa5ed2f/scratch/shots/qa/` (`0` overflow, `0` console/page errors).

---

## Phase 6: E2E Regression Suite, Leak Audit & Full Release Gate

### Task 6.1: Expand Kerb Racing Playwright E2E Suite & `5×` Leak Verification

**Description:** Update `tests/e2e/kerb-racing/*` to verify all 6 circuits, Forward/Reverse toggle, lap/AI/grid setup persistence, Manual `Q`/`E` shifting, Dynamic Racing Line toggle, Night braking sightlines (`kerbstone-gp`), sector splits & input bars in `RaceHud`, and pass the `5× ?perf=1` enter/exit WebGL leak stress cycle with zero monotonic geometry/texture growth.

**Acceptance criteria:**

- [x] Chromium, WebKit, and `390×844` Mobile Chrome Kerb Racing E2E tests pass cleanly.
- [x] `5× ?perf=1` leak check confirms `G` and `T` return cleanly to baseline after switching tracks/directions.
- [x] Zero console/page errors and zero horizontal overflow.

**Verification:**

- [x] Tests pass: `MONGODB_URI='' SMTP_HOST='' DISABLED_GAMES='' npx playwright test tests/e2e/kerb-racing/`
- [x] Build succeeds: `npm run check && npm run lint`
- [x] Manual check: Inspect real Chromium screenshots for `club-circuit`, `kerbstone-gp` night, and `monza-straights` — reviewed `kerb-club-circuit.png`, `kerb-kerbstone-gp-night.png`, and `kerb-monza-straights.png` in `/Users/saswatranjan/.gemini/antigravity/brain/941a6233-bf85-4f65-aa3e-d0a17aa5ed2f/scratch/shots/qa/` (distinct minimap silhouettes, matte carbon night palette with crimson/ivory edges & headlights, physical 5-light gantry, dynamic racing line, telemetry HUD, `0` overflow, `0` errors).

**Dependencies:** Checkpoint 5

**Files likely touched:**

- `tests/e2e/kerb-racing/progression-and-menus.spec.ts`
- `tests/e2e/kerb-racing/timing-and-hud.spec.ts`
- `tests/e2e/kerb-racing/kerb-racing.spec.ts`

**Estimated scope:** Medium (3 files)

---

### Task 6.2: Memory Updates & Full `verify:full` Release Gate

**Description:** Record Kerb Racing 2.0 architectural decisions & pitfalls in `.agent/memory/decisions.md` and `.agent/memory/known-issues.md`, and pass the full `verify:full` release gate.

**Acceptance criteria:**

- [x] `.agent/memory/{decisions,known-issues}.md` updated concisely.
- [x] `MONGODB_URI='' SMTP_HOST='' DISABLED_GAMES='' npm run verify:full` exits `0`.
- [x] Clean working tree (`git status`) with atomic commits per task/subphase on `master`.

**Verification:**

- [x] Tests pass: `MONGODB_URI='' SMTP_HOST='' DISABLED_GAMES='' npm run verify:full`
- [x] Build succeeds: `npm run build`
- [x] Manual check: Final diff review confirms zero `any`, `@ts-ignore`, `eslint-disable`, or unintended edits outside Kerb Racing / catalog.

**Dependencies:** Task 6.1

**Files likely touched:**

- `.agent/memory/decisions.md`
- `.agent/memory/known-issues.md`

**Estimated scope:** Small (2 files)

---

### Checkpoint 6: Kerb Racing 2.0 Production Ship Ready

- [x] `npm run format && npm run verify:full` passes across Chromium, WebKit, and Mobile Chrome
- [x] All 6 circuits, reverse mode, race config, car differentiation, night sightlines, racing line, gantry lights & telemetry HUD verified
