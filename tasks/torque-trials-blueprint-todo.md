# Task Breakdown: Torque Trials — Full Blueprint & 143-SVG Asset Kit Overhaul

Companion plan: [torque-trials-blueprint-plan.md](file:///Users/saswatranjan/saswat-workspace/projects/Sidequest/tasks/torque-trials-blueprint-plan.md)
Source specs:
- [hill-climb-racing---complete-technical-game-design-blueprint.md](file:///Users/saswatranjan/saswat-workspace/projects/Sidequest/dev/hill-climb-racing---complete-technical-game-design-blueprint.md)
- [Hill Climb Racing - Complete SVG Asset Kit & Rig Studio (1).html](file:///Users/saswatranjan/saswat-workspace/projects/Sidequest/dev/Hill%20Climb%20Racing%20-%20Complete%20SVG%20Asset%20Kit%20%26%20Rig%20Studio%20(1).html)

Every task is **atomic (single responsibility, 1–3 files)**, follows `.agent/rules/00–14` (zero `any` / `@ts-ignore` / `eslint-disable`, pure simulation inside `game/`, zero-GC hot loops, Day/Night `--ka-*` tokens, rule-08 input/audio/mobile/a11y, rule-10 storage/anti-cheat, rule-12 verification gates), keeps files `< 500L`, and commits cleanly as its own task.

> **Verification Cadence (Time & Token Saving):** Do **NOT** run Vitest, Playwright, or full `svelte-check` after every individual subtask. Commit each atomic subtask cleanly, run focused `npm run check` + `vitest` **only at Major Phase Checkpoints**, and run the full `npm run verify:game -- torque-trials --all-browsers --with-hub` + `npm run verify` **once at the Final Checkpoint** after all 28 tasks complete.

---

## Phase 1: Modular `(1).html` Asset Kit & Rig Anchors

### Task 1: Add pure `game/rig-anchors.ts` (12-rig `(1).html` mount table)
**Description:** Create pure `src/lib/games/torque-trials/game/rig-anchors.ts` encoding the exact per-rig anchor table directly from `(1).html` (`chassis`, `rearX`, `frontX`, `wheelY`, `wScaleR`, `wScaleF`, `torsoX`, `torsoY`, `headX`, `headY`, `rcOffY`, `wingX`, `wingY`, `springY`, `thrustX`, `thrustY`, `thrustRot`, `hideWheels`) for all 12 standardized `240×120` vehicles (`jeep`, `bike`, `monster`, `diesel`, `formula`, `moonlander`, `tractor`, `tank`, `dunebuggy`, `rally`, `snowmobile`, `hovercraft`), plus explicit mappings from our 4 legacy `VehicleId`s (`buggy_mk1 → dunebuggy`, `crawler_titan → diesel`, `apex_rally → rally`, `monster_rig → monster`).

**Acceptance criteria:**
- [ ] Pure TypeScript module with zero DOM, Canvas, Svelte, or external rendering imports.
- [ ] Exports exact anchor specs for all 12 standardized `(1).html` rigs and a lookup helper `getRigAnchor(id)`.
- [ ] Automated unit check verifies all coordinates are finite numbers, `frontX > rearX`, `wScaleR > 0`, `wScaleF > 0`, and all 4 legacy `VehicleId`s resolve cleanly.

**Verification:**
- [ ] Tests pass: `npx vitest run tests/unit/torque-trials/`
- [ ] Typecheck clean: `npm run check`
- [ ] Manual check: Compare `tractor` (`0.84 / 0.52`), `moonlander` (`thrustRot: -90`), and `hovercraft` (`hideWheels: true`) against `(1).html`.

**Dependencies:** None

**Files likely touched:**
- `src/lib/games/torque-trials/game/rig-anchors.ts` (new)
- `tests/unit/torque-trials/rig-anchors.test.ts` (new)

**Estimated scope:** Small (2 files)

---

### Task 2: Extract vehicle, driver, tire & addon SVGs into `sprites-vehicles.ts`
**Description:** Extract the 26 vehicle, driver, tire, and modular addon SVG definitions from `(1).html` (`12` chassis at `viewBox="0 0 240 120"`, `6` tires at `100×100`, `torso` + `3` heads at `80×80`, `neck-brace` at `80×50`, `addon-rollcage` at `240×120`, `addon-wings` at `180×70`, `suspension-spring` at `40×84`, and `fx-thruster-flame`) into a compact, minified TypeScript module `src/lib/games/torque-trials/renderer/assets/sprites-vehicles.ts`.

**Acceptance criteria:**
- [ ] Every SVG string keeps its exact standardized `viewBox`, stripped of unnecessary comments/whitespace to minimize JS chunk size.
- [ ] All `<defs>` gradient/filter IDs are unique across the sprite dictionary so zero ID collisions happen when rasterized or inspected.
- [ ] Strictly typed with `as const` and zero `any` / suppressions.

**Verification:**
- [ ] Typecheck clean: `npm run check`
- [ ] Lint clean: `npx eslint src/lib/games/torque-trials/renderer/assets/sprites-vehicles.ts`
- [ ] Manual check: Confirm zero duplicate `id="..."` values inside `sprites-vehicles.ts`.

**Dependencies:** None

**Files likely touched:**
- `src/lib/games/torque-trials/renderer/assets/sprites-vehicles.ts` (new)

**Estimated scope:** XS (1 file)

---

### Task 3: Extract pickup, sign, prop & hazard SVGs into `sprites-world.ts`
**Description:** Extract world-space SVG definitions from `(1).html` into minified `src/lib/games/torque-trials/renderer/assets/sprites-world.ts`: Pickups (`pickup-fuel`, `coin-5/25/100/500`, `pickup-gem`, `pickup-battery`, `pickup-chest-wood`, `pickup-chest-gold`, `pickup-paint-can` — explicitly omitting deferred crafting icons `blueprint`, `scrap`, `toolkit`), Road Warning Signs (`steep-hill`, `flip-danger`, `ice`, `low-ceiling`, `jump-ramp`, `bridge-ahead`, `fuel-ahead`, `falling-rocks`, `mud-pit`, `best`, `milestone-500m`, `milestone-1000m`, `start-flag`), and Biome Scenery & Hazards (`bridge-plank`, `pine-tree`, `cactus`, `boulder`, `stalactite`, `wooden-ramp`, `barrel-explosive`, `crate-wood`, `snowman`, `lunar-flag`, `lava-pit`, `windmill`, `street-lamp`, `pyramid`, `traffic-cone`, `road-barrier`, `mud-splash`, `oil-slick`).

**Acceptance criteria:**
- [ ] Contains zero unused/deferred crafting SVGs (`blueprint`, `scrap`, `toolkit`).
- [ ] Minified strings with valid `viewBox` and unique `<defs>` IDs across all world icons.
- [ ] Strictly typed with `as const` and zero `any` / suppressions.

**Verification:**
- [ ] Typecheck clean: `npm run check`
- [ ] Lint clean: `npx eslint src/lib/games/torque-trials/renderer/assets/sprites-world.ts`
- [ ] Manual check: Verify `pickup-chest-wood`, `pickup-chest-gold`, `pickup-gem`, `pickup-battery`, and `prop-stalactite` are present.

**Dependencies:** None

**Files likely touched:**
- `src/lib/games/torque-trials/renderer/assets/sprites-world.ts` (new)

**Estimated scope:** XS (1 file)

---

### Task 4: Extract UI, badge, pedal, dial & banner SVGs into `sprites-ui.ts` and wire `svg-sprites.ts`
**Description:** Extract all 16 Power-Up Badges (`pu-magnet` through `pu-overcharged-grip`), default + pressed Pedal SVGs (`ctrl-gas`, `ctrl-gas-pressed`, `ctrl-brake`, `ctrl-brake-pressed`), Analog HUD dials & needle (`hud-rpm-gauge`, `hud-needle`, `hud-boost-gauge`, `hud-speedometer`, `hud-fuel-bar`, `ui-fuel-icon`), Upgrade icons (`upg-engine`, `upg-suspension`, `upg-tires`, `upg-4wd`), and FX/Banners (`fx-exhaust-puff`, `fx-dust-cloud`, `fx-spark-burst`, `fx-explosion`, `fx-banner-airtime`, `fx-banner-flip`, `fx-banner-neckflip`, `fx-banner-perfect`, `fx-alert-driverdown`, `fx-alert-lowfuel`) into `renderer/assets/sprites-ui.ts`. Merge all 3 sprite modules inside `svg-sprites.ts` keeping existing legacy keys mapped cleanly during renderer migration so nothing breaks between tasks.

**Acceptance criteria:**
- [ ] `bakeTorqueSprites()` rasterizes all combined sprites cleanly with `AbortSignal` safety and `dispose()` zeroes every offscreen bitmap canvas.
- [ ] Existing renderers continue working unchanged through preserved alias keys until Phases 3 & 7 migrate them.
- [ ] `npm run check:chunks` reports largest client JS file strictly `< 500,000` bytes (zero Hub bundle bloat).

**Verification:**
- [ ] Typecheck clean: `npm run check`
- [ ] Chunk check: `npm run check:chunks`
- [ ] Unit tests: `npx vitest run tests/unit/torque-trials/`

**Dependencies:** Tasks 2–3

**Files likely touched:**
- `src/lib/games/torque-trials/renderer/assets/sprites-ui.ts` (new)
- `src/lib/games/torque-trials/renderer/assets/svg-sprites.ts`

**Estimated scope:** Small (2 files)

### Checkpoint 1: Asset Kit Foundation (After Tasks 1–4)
- [ ] All 4 modular asset files pass `npm run check` and scoped ESLint
- [ ] `npm run check:chunks` strictly `< 500,000` bytes
- [ ] `npx vitest run tests/unit/torque-trials/` passes with zero regressions
- [ ] All 4 tasks committed individually

---

## Phase 2: Physics Decomposition & Core Driving Feel

### Task 5: Add asymmetric wheel radii (`rearWheelRadius` / `frontWheelRadius`)
**Description:** Extend `VehicleProfile` in `game/types.ts` and `game/vehicles.ts` with optional `rearWheelRadius` and `frontWheelRadius` (falling back to `wheelRadius` when omitted), and update `simulation.ts` so rear and front axle contact distance, suspension compression, wheel rotation delta, and equilibrium spawn height each use their own axle radius.

**Acceptance criteria:**
- [ ] Rear and front wheel contacts solve independently using `rearWheelRadius` vs `frontWheelRadius`.
- [ ] Equilibrium spawn height aligns both axles cleanly on flat ground even for asymmetric Tractor sizing (`0.84` rear / `0.52` front).
- [ ] Zero `NaN`, `Infinity`, or terrain sinking across existing + asymmetric test rigs.

**Verification:**
- [ ] Tests pass: `npx vitest run tests/unit/torque-trials/simulation.test.ts`
- [ ] Typecheck clean: `npm run check`

**Dependencies:** Task 1

**Files likely touched:**
- `src/lib/games/torque-trials/game/types.ts`
- `src/lib/games/torque-trials/game/vehicles.ts`
- `src/lib/games/torque-trials/game/simulation.ts`

**Estimated scope:** Medium (3 files)

---

### Task 6: Extract pure `game/rig-physics.ts` (shrink `simulation.ts` `< 480L`)
**Description:** Extract chassis suspension spring/damper math, wheel contact force resolution, bridge/seesaw impulses, drive/brake/coast curves, and driver bobblehead spring equations out of `simulation.ts` (`1,046L` → **`< 480L`**) into pure `src/lib/games/torque-trials/game/rig-physics.ts` with zero behavior regressions and zero allocations inside `step()`.

**Acceptance criteria:**
- [ ] `simulation.ts` is strictly **`< 480 lines`** and `rig-physics.ts` is strictly **`< 460 lines`**.
- [ ] Every function stays `<= 75 lines` with nesting `<= 3` levels; zero DOM/rendering imports.
- [ ] All existing Torque Trials simulation tests pass with identical deterministic outcomes.

**Verification:**
- [ ] Line count check: `wc -l src/lib/games/torque-trials/game/simulation.ts src/lib/games/torque-trials/game/rig-physics.ts`
- [ ] Tests pass: `npx vitest run tests/unit/torque-trials/`
- [ ] Typecheck clean: `npm run check`

**Dependencies:** Task 5

**Files likely touched:**
- `src/lib/games/torque-trials/game/rig-physics.ts` (new)
- `src/lib/games/torque-trials/game/simulation.ts`

**Estimated scope:** Small (2 files)

---

### Task 7: Add $v^2$ aero drag, speed downforce & 4WD torque split
**Description:** Implement blueprint aerodynamic forces and drivetrain split inside `game/rig-physics.ts`: quadratic air drag ($F_{\text{drag}} = -c_d \cdot v \cdot |v|$), chassis-normal speed downforce ($F_{\text{down}} = c_{\text{down}} \cdot v_x^2$) giving Formula/Rally high-speed stability, and variable `4WD` torque split (`0.0` pure RWD → `0.5` balanced AWD) driven by the vehicle's profile and upgrade rank.

**Acceptance criteria:**
- [ ] High-speed downforce measurably increases grounded tire normal load and climb/corner stability without causing spring blowup.
- [ ] Quadratic air drag smoothly caps free-fall and top-speed coasting naturally with zero sudden clamping jerks.
- [ ] Unit tests prove `4WD` split routes drive force to the front axle while `0.0` keeps torque strictly rear-wheel.

**Verification:**
- [ ] Tests pass: `npx vitest run tests/unit/torque-trials/simulation.test.ts`
- [ ] Typecheck clean: `npm run check`

**Dependencies:** Task 6

**Files likely touched:**
- `src/lib/games/torque-trials/game/rig-physics.ts`
- `tests/unit/torque-trials/simulation.test.ts`

**Estimated scope:** Small (2 files)

---

### Task 8: Add `5 s` Out-of-Fuel countdown, Rollcage arc & Glider Wings lift
**Description:** Update `constants.ts` and `rig-physics.ts` to match blueprint feel:
- Raise `TORQUE_OUT_OF_FUEL_STOP_SEC` from `1.6 s` → **`5.0 s`** once speed drops below `0.5 m/s` (`12 px/s`), exposing live countdown seconds (`outOfFuelCountdownSec`) so players get tense downhill rescue saves!
- Add physical **Rollcage arc** flag (`rollcageActive`): absorbs 1 fatal head or ceiling impact, shattering with sparks + bounce-upright impulse.
- Add airborne **Glider Wings** (`wingsDeployed`): holding **`Gas + Brake`** mid-air deploys wings, cutting downward gravity pull by `-38%` and stabilizing glide pitch.

**Acceptance criteria:**
- [ ] Empty tank at rest counts down `5.0 s` before transitioning to `out_of_fuel` and cancels cleanly on Fuel Can pickup.
- [ ] Holding `Gas + Brake` airborne with Wings equipped visibly extends airtime vs no wings.
- [ ] Rollcage absorbs exactly 1 fatal head/ceiling hit and clears `rollcageActive = false` afterward.

**Verification:**
- [ ] Tests pass: `npx vitest run tests/unit/torque-trials/simulation.test.ts`
- [ ] Typecheck clean: `npm run check`

**Dependencies:** Task 6

**Files likely touched:**
- `src/lib/games/torque-trials/game/constants.ts`
- `src/lib/games/torque-trials/game/rig-physics.ts`
- `tests/unit/torque-trials/simulation.test.ts`

**Estimated scope:** Medium (3 files)

### Checkpoint 2: Physics & Modularity (After Tasks 5–8)
- [ ] `simulation.ts` `< 480L`, `rig-physics.ts` `< 460L`
- [ ] `npx vitest run tests/unit/torque-trials/` and `npm run check` pass
- [ ] Zero GC allocations inside `step()` / `rig-physics.ts`

---

## Phase 3: Modular Vehicle & World Renderers

### Task 9: Extract `renderer/torque-vehicle-draw.ts` (`240×120` modular rig assembly)
**Description:** Create `src/lib/games/torque-trials/renderer/torque-vehicle-draw.ts` drawing vehicles strictly from `game/rig-anchors.ts`: angled coilover struts connecting exact chassis `springY` mounts directly to rear & front wheel hubs (supporting asymmetric `wScaleR` / `wScaleF` radii!), separate **Driver Torso + Flannel Arms**, spring-damped **Head / Racing Helmet / Astronaut Helmet** bobble + **Neck Brace**, **Rollcage arc** (drawn while intact), deployable **Glider Wings**, **Thruster flame plume** at `(thrustX, thrustY, thrustRot)`, subtle **Paint tint** overlay, compact power-up aura brackets, near-car warning pills (`LOW FUEL`, `EMPTY!`, `⚠ TILT!`), and sleek wheel-complete opt-in **PB ghost** (`showGhost` default off).

**Acceptance criteria:**
- [ ] Zero floating struts, zero clipped helmets, and pixel-accurate wheel placement across every rig anchor preset.
- [ ] Hovercraft cleanly hides wheels (`hideWheels: true`); Tank renders armored sprocket wheel layout.
- [ ] `torque-vehicle-draw.ts` is `< 380L` with zero per-frame object/gradient allocations.

**Verification:**
- [ ] Typecheck & lint clean: `npm run check && npx eslint src/lib/games/torque-trials/renderer/`
- [ ] Manual check: Spot-check open-top Jeep/Buggy, Diesel, Tractor, Formula, and Hovercraft alignment visually.

**Dependencies:** Tasks 1, 4, 5

**Files likely touched:**
- `src/lib/games/torque-trials/renderer/torque-vehicle-draw.ts` (new)
- `src/lib/games/torque-trials/renderer/torque-canvas.ts`

**Estimated scope:** Small (2 files)

---

### Task 10: Extract `renderer/torque-world-draw.ts` (signs, scenery, grounded seesaws)
**Description:** Extract world-space rendering from `torque-canvas.ts` into `src/lib/games/torque-trials/renderer/torque-world-draw.ts`: solid turf cap over dark soil lip (zero center split line!), `100m`/`500m`/`1000m` distance signs, `BEST` distance flag, grounded seesaw footings anchored down into `getTerrainFloorY`, collapsing bridges, pickups (coins, gems, Wood/Gold chests, EV Battery / Fuel Can, power-ups), **road warning signs** (`steep hill`, `flip danger`, `ice`, `low ceiling`, `jump ramp`, `bridge ahead`, `fuel ahead`, `falling rocks`, `mud pit`), and **biome scenery props** (pine trees, cacti, windmills, street lamps, pyramids, snowmen, lunar flags, boulders).

**Acceptance criteria:**
- [ ] Every element is strictly viewport-culled (`viewLeft..viewRight`) with zero allocations inside the draw loop.
- [ ] Crisp contrast in both Day and Night modes using non-neon biome palettes.
- [ ] `torque-world-draw.ts` is `< 460L`.

**Verification:**
- [ ] Typecheck & lint clean: `npm run check && npx eslint src/lib/games/torque-trials/renderer/`

**Dependencies:** Tasks 3, 4

**Files likely touched:**
- `src/lib/games/torque-trials/renderer/torque-world-draw.ts` (new)
- `src/lib/games/torque-trials/renderer/torque-canvas.ts`

**Estimated scope:** Small (2 files)

---

### Task 11: Slim `torque-canvas.ts` (`< 420L`) + render Cave ceilings & oil/lava hazards
**Description:** Complete delegating vehicle and world draw passes from `torque-canvas.ts` so it drops cleanly **`< 420L`**. Add **Cave low-ceiling roof + hanging stalactite** rendering matching physics ceiling bounds 1:1, **oil slick** & **lava pit** surface hazard drawing (with heat embers), plus speed lines and pulsing low-fuel edge vignette honoring `prefers-reduced-motion`.

**Acceptance criteria:**
- [ ] `torque-canvas.ts` is strictly `< 420L` with zero unused imports or dead helpers.
- [ ] Cave roof polyline & stalactites visually match the ceiling collision height 1:1.
- [ ] Oil slicks and lava pits stand out clearly against ground turf in Day & Night themes.

**Verification:**
- [ ] Line count check: `wc -l src/lib/games/torque-trials/renderer/torque-canvas.ts src/lib/games/torque-trials/renderer/torque-vehicle-draw.ts src/lib/games/torque-trials/renderer/torque-world-draw.ts`
- [ ] Typecheck & lint clean: `npm run check && npx eslint src/lib/games/torque-trials/renderer/`

**Dependencies:** Tasks 9–10

**Files likely touched:**
- `src/lib/games/torque-trials/renderer/torque-canvas.ts`
- `src/lib/games/torque-trials/renderer/torque-world-draw.ts`

**Estimated scope:** Small (2 files)

### Checkpoint 3: Modular Rendering (After Tasks 9–11)
- [ ] `torque-canvas.ts` `< 420L`, `torque-vehicle-draw.ts` `< 380L`, `torque-world-draw.ts` `< 460L`
- [ ] `npm run verify:game -- torque-trials` passes cleanly
- [ ] Zero floating struts, clipped helmets, or center-split turf lines

---

## Phase 4: 11 Biomes, Catmull-Rom Terrain & Hazards

### Task 12: Upgrade `terrain-gen.ts` to Catmull-Rom splines, exponential $A(D)$ & stretching fuel
**Description:** Replace raw harmonic peaks in `terrain-gen.ts` with smooth **Catmull-Rom spline** interpolation across control points (`2–5 m` spacing) for `C1`-continuous curves that never snag wheels. Apply blueprint bounded exponential hill amplitude $A(D) = A_{\text{base}} + A_{\text{max}}(1 - e^{-kD})$ and stretching Fuel Can interval $\Delta D_{\text{fuel}} = 90 + \min(60, D / 100)$ safety-clamped against base tank reach so runs feel fair yet increasingly intense past `1,000 m`.

**Acceptance criteria:**
- [ ] Control points interpolate smoothly via Catmull-Rom splines with monotonically increasing `x` (outside carved gorges).
- [ ] Amplitude grows smoothly from gentle hills at `0 m` to steep bounded ridges past `3,000 m`.
- [ ] Same seed generates identical geometry & fuel positions across runs.

**Verification:**
- [ ] Tests pass: `npx vitest run tests/unit/torque-trials/terrain.test.ts`
- [ ] Typecheck clean: `npm run check`

**Dependencies:** Task 6

**Files likely touched:**
- `src/lib/games/torque-trials/game/terrain-gen.ts`
- `tests/unit/torque-trials/terrain.test.ts`

**Estimated scope:** Small (2 files)

---

### Task 13: Add 4 new biomes (11 total) & Day/Night palettes in `torque-biomes.ts`
**Description:** Expand `TorqueBiomeId`, `BIOME_PRESETS`, and `torque-biomes.ts` from `7` → **`11` biomes** matching `(1).html` terrain swatches: add `highway` (fast high-grip asphalt), `forest` (mossy timber roots), `canyon` (red sandstone + rock hazards), `cave_low_ceiling` (low rock roof + stalactites), and `mars` (low-gravity red oxide `gravity: 372`), keeping all existing 7 biomes tuned cleanly with harmonious non-neon Day & Night palettes.

**Acceptance criteria:**
- [ ] All 11 biomes declare distinct gravity, friction, fuel drain, hill feel, and Day/Night color palettes.
- [ ] `ENDLESS_BIOME_ORDER` rotates seamlessly through all 11 biomes.
- [ ] Zero neon blue-slate colors anywhere in `torque-biomes.ts`.

**Verification:**
- [ ] Tests pass: `npx vitest run tests/unit/torque-trials/terrain.test.ts`
- [ ] Typecheck clean: `npm run check`

**Dependencies:** Task 12

**Files likely touched:**
- `src/lib/games/torque-trials/game/types.ts`
- `src/lib/games/torque-trials/game/terrain-gen.ts`
- `src/lib/games/torque-trials/renderer/torque-biomes.ts`

**Estimated scope:** Medium (3 files)

---

### Task 14: Add `tt_13_cave` & `tt_14_volcano_cave` + slope fairness & clearance invariants
**Description:** Add deterministic **Cave ceiling polyline + stalactite** generation inside `terrain-gen.ts` guaranteeing vertical clearance **`>= 2.6 × rigHeight`** above terrain floor everywhere. Register `tt_13_cave` (`cave_low_ceiling`) and `tt_14_volcano_cave` (`quarry_volcano` + ceiling sections) inside `stages.ts` while leaving **`tt_01_proving_grounds`..`tt_12`** `stageId` keys completely untouched. Add automated Vitest invariants checking Fuel Can reachability, slope climbability fairness (no non-ramped cliff wall!), and Cave ceiling clearance across all 14 stages.

**Acceptance criteria:**
- [ ] `tt_01..tt_12` preserve exact `stageId` keys; `tt_13_cave` and `tt_14_volcano_cave` ship playable with stalactite roofs.
- [ ] Automated tests verify zero impossible cliffs, zero Fuel Can soft-locks, and `>= 2.6 × rigHeight` clearance in every Cave segment.

**Verification:**
- [ ] Tests pass: `npx vitest run tests/unit/torque-trials/terrain.test.ts`
- [ ] Typecheck clean: `npm run check`

**Dependencies:** Task 13

**Files likely touched:**
- `src/lib/games/torque-trials/game/terrain-gen.ts`
- `src/lib/games/torque-trials/game/stages.ts`
- `tests/unit/torque-trials/terrain.test.ts`

**Estimated scope:** Medium (3 files)

---

### Task 15: Add pure `game/hazard-physics.ts` & `1.6 s` slow-mo `GAME_OVER_TRANSITION`
**Description:** Create pure `src/lib/games/torque-trials/game/hazard-physics.ts` handling: **oil slick** low-grip spin-out patches, **lava pit** heat hazard (Shield/Rollcage saveable!), **falling rocks** in Canyon/Cave (telegraphed & avoidable), and **Cave low-ceiling** head/rollcage collision. Add blueprint **`'game_over_transition'`** state in `simulation.ts` running **`1.6 s`** of smooth `0.32×` slow-motion + camera zoom on `Driver Down` or `Out of Fuel` before opening Results (instant-skippable by tap/`R`/`Space`; bypassed cleanly under `prefers-reduced-motion`).

**Acceptance criteria:**
- [ ] Oil slick, lava pit, falling rocks, and Cave ceiling collisions are deterministic and respect Shield/Rollcage protection.
- [ ] `Driver Down` and `Out of Fuel` transition smoothly through slow-mo zoom and allow instant skip.
- [ ] `simulation.ts` stays strictly `< 480L`.

**Verification:**
- [ ] Tests pass: `npx vitest run tests/unit/torque-trials/simulation.test.ts`
- [ ] Typecheck clean: `npm run check`

**Dependencies:** Tasks 6, 14

**Files likely touched:**
- `src/lib/games/torque-trials/game/hazard-physics.ts` (new)
- `src/lib/games/torque-trials/game/simulation.ts`
- `src/lib/games/torque-trials/game/types.ts`

**Estimated scope:** Medium (3 files)

### Checkpoint 4: Biomes & Hazards (After Tasks 12–15)
- [ ] 11 biomes, 14 Campaign stages, Cave ceiling clearance, hazards, and slow-mo game over all pass
- [ ] `npm run verify:game -- torque-trials` passes cleanly

---

## Phase 5: Gems, Chests, Stunts, FX Banners & Audio

### Task 16: Add separate `gems` counter, Wood/Gold Treasure Chests & EV Battery
**Description:** Update `game/pickups.ts` and `game/types.ts` so **Ruby Gems** track in a dedicated `gems` counter separate from `coins` (awarded from rare high-risk gems, milestones, and stage clears). Add **Wood Treasure Chest** (`+350 ¢ + 3 ◆`) and **Gold Treasure Chest** (`+1,200 ¢ + 10 ◆`) pickups spawning on dramatic peaks/late distances, plus an EV Battery fuel visual flag for electric/space rigs (`moonlander`, `hovercraft`).

**Acceptance criteria:**
- [ ] `coins` and `gems` track independently inside `TorqueHudSnapshot` and stunt breakdown.
- [ ] Wood & Gold Chests collect strictly once and emit typed pickup events.
- [ ] Fuel Can refill behavior stays identical whether drawn as Jerrycan or EV Battery.

**Verification:**
- [ ] Tests pass: `npx vitest run tests/unit/torque-trials/pickups.test.ts`
- [ ] Typecheck clean: `npm run check`

**Dependencies:** Task 6

**Files likely touched:**
- `src/lib/games/torque-trials/game/pickups.ts`
- `src/lib/games/torque-trials/game/types.ts`
- `tests/unit/torque-trials/pickups.test.ts`

**Estimated scope:** Medium (3 files)

---

### Task 17: Add Start Boost launch window, Neck Flip recovery & Landing Boost
**Description:** Upgrade `game/stunts.ts` and `game/simulation.ts`:
- **Start Boost**: add a brisk `1.2 s` launch countdown (`READY -> GO!`) firing an instant forward launch surge if Gas is timed cleanly inside the green window.
- **Neck Flip / Close Call**: detect when the driver's head passes within `0.2 m` (`~5 px`) of terrain while inverted and recovers to a safe landing (`+500 ¢` banner!).
- **Landing Boost**: detect clean parallel wheel touchdowns (`angleDiff <= 14°` after `>= 0.45 s` airtime) firing a forward velocity burst + `PERFECT LANDING!`.

**Acceptance criteria:**
- [ ] Neck Flip awards strictly on safe close-call recovery — never on a crash.
- [ ] Start Boost triggers only when Gas timing matches the launch window.
- [ ] Landing Boost triggers forward burst only on clean parallel landings.

**Verification:**
- [ ] Tests pass: `npx vitest run tests/unit/torque-trials/stunts.test.ts`
- [ ] Typecheck clean: `npm run check`

**Dependencies:** Task 6

**Files likely touched:**
- `src/lib/games/torque-trials/game/stunts.ts`
- `src/lib/games/torque-trials/game/simulation.ts`
- `tests/unit/torque-trials/stunts.test.ts`

**Estimated scope:** Medium (3 files)

---

### Task 18: Add SVG stunt banners & pressed/default pedal art swap
**Description:** Render crisp `(1).html` FX banners (`AIR TIME!`, `FLIP +1000`, `NECK FLIP!`, `PERFECT LANDING!`, `DRIVER DOWN`, `LOW FUEL`) cleanly above the action without cluttering the center play lane, and swap pedal icons live between default and pressed SVG states (`ctrl-gas` / `ctrl-gas-pressed`, `ctrl-brake` / `ctrl-brake-pressed`) for both touch/mouse and keyboard inputs.

**Acceptance criteria:**
- [ ] Pedals visibly swap between default & pressed SVGs on keyboard (`A/D`, `←/→`) and pointer press/release.
- [ ] Banners animate strictly via GPU transforms (`opacity` / `transform`), clear on restart, and respect `prefers-reduced-motion`.

**Verification:**
- [ ] Typecheck & lint clean: `npm run check && npx eslint src/lib/games/torque-trials/renderer/`

**Dependencies:** Tasks 4, 17

**Files likely touched:**
- `src/lib/games/torque-trials/renderer/torque-canvas.ts`
- `src/lib/games/torque-trials/renderer/torque-ui.ts`

**Estimated scope:** Small (2 files)

---

### Task 19: Wire countdown audio cues, volume sliders & guarded mobile haptics
**Description:** Reuse already-shipped `static/audio/torque-trials/countdown_beep.ogg` and `countdown_go.ogg` inside `renderer/torque-audio.ts` for the Start Boost launch countdown and the final `3 s` of the **5 s Out-of-Fuel countdown** (zero new audio downloads!). Wire Music & SFX volume scaling cleanly, and add guarded `navigator.vibrate?.(...)` haptics for coin streaks, heavy landings, Rollcage breaks, and chest opens (opt-out via Settings + reduced-motion safe).

**Acceptance criteria:**
- [ ] Zero new audio files added to `static/audio/`.
- [ ] Haptics fail silently on desktop/unsupported browsers and never trigger when disabled or muted.
- [ ] All loops, countdown cues, and pending timers stop immediately on pause, hidden tab, mute, or `destroy()`.

**Verification:**
- [ ] Typecheck & lint clean: `npm run check && npx eslint src/lib/games/torque-trials/renderer/torque-audio.ts`

**Dependencies:** Tasks 8, 17

**Files likely touched:**
- `src/lib/games/torque-trials/renderer/torque-audio.ts`

**Estimated scope:** XS (1 file)

### Checkpoint 5: Economy Feel & Juice (After Tasks 16–19)
- [ ] Gems, Chests, Start Boost, Neck Flip, Landing Boost, Banners, Pedals, Audio & Haptics verified
- [ ] `npm run check && npm run check:chunks` pass

---

## Phase 6: Lv.1–20 Upgrades, All 16 Tuning Parts, Save v3 & 12 Rigs

### Task 20: Scale `upgrades.ts` to Lv.1–20 (`1.28^(L-1)`) & vehicle 4th pillar
**Description:** Upgrade `src/lib/games/torque-trials/game/upgrades.ts` from ranks `0..5` → **`1..20`** using blueprint exponential curve `Math.round((baseCost * Math.pow(1.28, level - 1)) / 10) * 10`. Support a vehicle-specific **4th pillar** (`4wd` for off-roaders, `downforce` for race cars, `fuel` general tank) so upgrading a Crawler, Buggy, or Formula car feels meaningfully distinct.

**Acceptance criteria:**
- [ ] Upgrade costs increase monotonically from Lv.1 to Lv.20 and return `null` at Lv.20.
- [ ] `computeEffectiveVehicle` maps the rig's 4th pillar cleanly onto torque split (`4wd`), aero downforce (`downforce`), or tank capacity (`fuel`).
- [ ] Pure TS with zero DOM/rendering imports.

**Verification:**
- [ ] Tests pass: `npx vitest run tests/unit/torque-trials/upgrades.test.ts`
- [ ] Typecheck clean: `npm run check`

**Dependencies:** Task 7

**Files likely touched:**
- `src/lib/games/torque-trials/game/upgrades.ts`
- `tests/unit/torque-trials/upgrades.test.ts`

**Estimated scope:** Small (2 files)

---

### Task 21: Add pure `game/tuning-parts.ts` with all 16 `(1).html` Tuning Parts
**Description:** Create pure `src/lib/games/torque-trials/game/tuning-parts.ts` implementing all **16 `(1).html` Tuning Parts** as clean, bounded numeric modifiers (max **3 active equipped slots** per run): `magnet`, `overcharged_turbo` (`2.5 s` full-gas charge + burst), `landing_boost`, `wings`, `rollcage`, `winter_chains`, `jump_shocks`, `coin_boost`, `fuel_boost`, `fume_boost` (`< 15%` fuel clutch burst), `start_boost`, `afterburner`, `thrusters`, `heavyweight`, `flip_boost`, and `overcharged_grip`.

**Acceptance criteria:**
- [ ] Enforces max `3` equipped slots, rejects duplicates/invalid IDs, and defines Coin/Gem unlock prices cleanly.
- [ ] Unit tests prove `winter_chains` negates ice slip penalty, `fume_boost` activates `< 15%` fuel, `overcharged_turbo` triggers after `2.5 s` full gas, and `heavyweight` raises drop velocity.
- [ ] Pure TS with zero DOM/rendering imports.

**Verification:**
- [ ] Tests pass: `npx vitest run tests/unit/torque-trials/upgrades.test.ts`
- [ ] Typecheck clean: `npm run check`

**Dependencies:** Tasks 8, 17

**Files likely touched:**
- `src/lib/games/torque-trials/game/tuning-parts.ts` (new)
- `tests/unit/torque-trials/upgrades.test.ts`

**Estimated scope:** Small (2 files)

---

### Task 22: Migrate save `v2 → v3` & expand server plugin authority
**Description:** Upgrade `progression/save.ts` to `schemaVersion: 3` adding `gems`, `ownedParts`, `equippedParts` (max `3`), `selectedPaints`, and `settings` (`musicVol`, `sfxVol`, `screenShake`, `touchMode`, `haptics`, `showGhost`) with non-destructive **`v1 → v3`** and **`v2 → v3`** migrations (mapping old rank `0..5 → 1 + rank * 3` so zero paid progress is lost!). Update `game/rules.ts` and `src/lib/server/games/torque-trials-plugin.ts` for `14` stages, `12` rigs, Turbo/Thruster/Wings bounds, and idempotent `validatePurchase` supporting `kind: 'upgrade' | 'vehicle' | 'part' | 'paint'`.

**Acceptance criteria:**
- [ ] Loading any v1 or v2 save preserves stars, best times, `bestEndlessMeters`, `wallet`, and `unlockedVehicles` while mapping upgrades safely to `1..20`.
- [ ] `mergeStates` keeps `coins`, `gems`, `upgrades`, `ownedParts`, and `unlockedVehicles` strictly server-authoritative.
- [ ] Duplicate `purchaseId` replays return `duplicate: true` with zero double-debit.

**Verification:**
- [ ] Tests pass: `npx vitest run tests/unit/torque-trials/progression.test.ts tests/unit/server/torque-trials-plugin.test.ts`
- [ ] Typecheck clean: `npm run check`

**Dependencies:** Tasks 20–21

**Files likely touched:**
- `src/lib/games/torque-trials/progression/save.ts`
- `src/lib/games/torque-trials/game/rules.ts`
- `src/lib/server/games/torque-trials-plugin.ts`
- `tests/unit/torque-trials/progression.test.ts`

**Estimated scope:** Medium (4 files)

---

### Task 23: Expand vehicle roster from 4 → 12 rigs mapped to `(1).html`
**Description:** Keep all 4 legacy `VehicleId`s (`buggy_mk1 → dunebuggy`, `crawler_titan → diesel`, `apex_rally → rally`, `monster_rig → monster`) and add the 8 new unlockable rigs from `(1).html` (`jeep_classic`, `moto_dirt`, `formula_open`, `moonlander`, `tractor_farm`, `snowmobile_arctic`, `tank_armored`, `hovercraft`) with distinct mass, inertia, wheelbase, asymmetric wheel radii, suspension Hz, 4th pillar, tire sprite, helmet style (`classic` / `racing` / `astronaut`), paint presets, and star OR coin unlock paths.

**Acceptance criteria:**
- [ ] All 12 rigs load cleanly in simulation and match `rig-anchors.ts` 1:1.
- [ ] All 4 legacy `VehicleId`s remain 100% save-compatible.
- [ ] Tractor uses asymmetric radii; Hovercraft hides wheels; Moonlander & Hovercraft flag EV Battery fuel art.

**Verification:**
- [ ] Tests pass: `npx vitest run tests/unit/torque-trials/upgrades.test.ts tests/unit/torque-trials/simulation.test.ts`
- [ ] Typecheck clean: `npm run check`

**Dependencies:** Tasks 1, 5, 22

**Files likely touched:**
- `src/lib/games/torque-trials/game/vehicles.ts`
- `src/lib/games/torque-trials/game/types.ts`
- `tests/unit/torque-trials/upgrades.test.ts`

**Estimated scope:** Medium (3 files)

### Checkpoint 6: Deep Progression & 12-Rig Roster (After Tasks 20–23)
- [ ] v1/v2 → v3 migration, Lv.1–20 curve, all 16 Tuning Parts, 12 rigs, and server plugin authority tests pass
- [ ] `npm run check` clean

---

## Phase 7: Analog Gauges, Garage, Settings, Slim Controller & Verification

### Task 24: Extract `renderer/torque-hud-gauges.ts` (Analog RPM dial, Boost gauge, Gem pill)
**Description:** Extract `(1).html` **Analog RPM Tachometer dial + live rotating needle**, **Boost Pressure gauge** (tracking `Overcharged Turbo` / `Afterburner`), **Gem counter pill**, and **mini Fuel warning icon** into `src/lib/games/torque-trials/renderer/torque-hud-gauges.ts`, trimming `torque-ui.ts` cleanly **`< 440L`**.

**Acceptance criteria:**
- [ ] Needle rotation and boost fill animate strictly via CSS `transform` (`rotate` / `scaleX`) with zero DOM layout reflow.
- [ ] Center playfield stays crystal clear with zero viewport overflow on `390×844` portrait, landscape mobile, and `1280×720` desktop.
- [ ] `torque-hud-gauges.ts` `< 280L` and `torque-ui.ts` `< 440L`.

**Verification:**
- [ ] Typecheck & lint clean: `npm run check && npx eslint src/lib/games/torque-trials/renderer/`

**Dependencies:** Tasks 4, 16

**Files likely touched:**
- `src/lib/games/torque-trials/renderer/torque-hud-gauges.ts` (new)
- `src/lib/games/torque-trials/renderer/torque-ui.ts`

**Estimated scope:** Small (2 files)

---

### Task 25: Extract `renderer/torque-settings.ts` (Audio, Haptics, Ghost, Touch, Shake)
**Description:** Extract a clean flat-hairline `src/lib/games/torque-trials/renderer/torque-settings.ts` panel exposing **Music Volume**, **SFX Volume**, **Screen Shake**, **Touch Mode (`auto / always / off`)**, **Haptics (`on / off`)**, and **PB Ghost (`off / on`)**, with immediate `button.blur()` safety, Day/Night `--ka-*` tokens, and keyboard/ARIA accessibility.

**Acceptance criteria:**
- [ ] Every setting persists via `TorqueSaveV3.settings` and applies immediately without reloading.
- [ ] Flat hairline hierarchy (`border-t` / `divide-y`, zero nested card clutter) in both Day and Night modes.

**Verification:**
- [ ] Typecheck & lint clean: `npm run check && npx eslint src/lib/games/torque-trials/renderer/`

**Dependencies:** Tasks 19, 22

**Files likely touched:**
- `src/lib/games/torque-trials/renderer/torque-settings.ts` (new)
- `src/lib/games/torque-trials/renderer/torque-ui.ts`

**Estimated scope:** Small (2 files)

---

### Task 26: Upgrade `renderer/torque-garage.ts` (12 rigs, Lv.1–20, 3 Part slots, Paints)
**Description:** Upgrade `src/lib/games/torque-trials/renderer/torque-garage.ts` with the **12-rig selector** (preserving lock preview & disabled upgrades on locked rigs), **Lv.1–20 upgrade bars** displaying the vehicle-specific 4th pillar label (`4WD` / `Downforce` / `Fuel`), **3 equipable Tuning Part slots** (buy/equip/unequip across all 16 parts), and **Paint swatches** with live preview.

**Acceptance criteria:**
- [ ] Locked rigs preview cleanly with upgrades disabled; locked parts/paints show clear Coin/Gem prices.
- [ ] Max 3 active Tuning Part slots are unmistakable with 1-click equip/swap.
- [ ] `torque-garage.ts` stays strictly `< 460L`.

**Verification:**
- [ ] Typecheck & lint clean: `npm run check && npx eslint src/lib/games/torque-trials/renderer/torque-garage.ts`

**Dependencies:** Tasks 21, 22, 23

**Files likely touched:**
- `src/lib/games/torque-trials/renderer/torque-garage.ts`

**Estimated scope:** XS (1 file)

---

### Task 27: Extract `renderer/torque-economy-ctrl.ts` & slim `torque-game.ts` (`< 460L`)
**Description:** Extract guest/server purchase, reward, gem, paint, and Tuning Part equip orchestration into `src/lib/games/torque-trials/renderer/torque-economy-ctrl.ts` so `torque-game.ts` drops cleanly from `666L` → **`< 460L`**. Wire **Start Boost countdown**, **3 Tuning Parts**, **12 rigs**, **Paint tints**, **Ghost toggle**, **Haptics**, **Audio sliders**, **slow-mo game over skip**, and rule-02 mount/abort/destroy ownership safety.

**Acceptance criteria:**
- [ ] `torque-game.ts` `< 460L` and `torque-economy-ctrl.ts` `< 280L`.
- [ ] Both Guest (ephemeral `sessionStorage`) and Signed-In (MongoDB server-authoritative) flows execute cleanly with zero offline breakage.
- [ ] Late async completions after unmount or replacement are ignored cleanly.

**Verification:**
- [ ] Line count check: `wc -l src/lib/games/torque-trials/renderer/torque-game.ts src/lib/games/torque-trials/renderer/torque-economy-ctrl.ts`
- [ ] Tests pass: `npx vitest run tests/unit/torque-trials/`
- [ ] Typecheck clean: `npm run check`

**Dependencies:** Tasks 15, 24, 25, 26

**Files likely touched:**
- `src/lib/games/torque-trials/renderer/torque-economy-ctrl.ts` (new)
- `src/lib/games/torque-trials/renderer/torque-game.ts`

**Estimated scope:** Small (2 files)

---

### Task 28: Update `game-catalog.ts`, expand E2E/audit, update memory & delete todo
**Description:** Update `src/lib/platform/game-catalog.ts` (`version: '2.0.0'`, tagline, highlights for **12 rigs**, **14 stages / 11 biomes**, **Lv.1–20 & 16 Tuning Parts**, and fix **`['P', 'Esc']` → `['P']`** per Rule 08). Expand `tests/e2e/torque-trials/torque-trials.spec.ts` covering 12-rig lock preview, 3 Tuning Part slots, Lv.1–20 upgrade buy, Settings (`Ghost`, `Haptics`, `Audio`), Stage locks, Start Boost + analog RPM needle + fuel drain + gem/coin counters, slow-mo `GAME_OVER_TRANSITION` skip, mobile `390×844` portrait + landscape DPR `<= 1.5`, real `pointerType === 'touch'`, and `5×` Hub exit/re-entry cycles. Audit `wc -l` (`< 500L` target) & zero-GC hot loops, update `.agent/memory/decisions.md` and `known-issues.md`, delete `tasks/torque-trials-blueprint-todo.md`, and run final verification gates.

**Acceptance criteria:**
- [ ] `npm run verify:game -- torque-trials --all-browsers --with-hub` passes (or exact browser gaps reported honestly).
- [ ] `npm run verify` passes cleanly, `check:chunks` `< 500,000` bytes, zero `any` / `@ts-ignore` / `eslint-disable`.
- [ ] Completed `tasks/torque-trials-blueprint-todo.md` removed & committed cleanly.

**Verification:**
- [ ] Scoped gate: `npm run verify:game -- torque-trials --all-browsers --with-hub`
- [ ] Full gate: `npm run verify`
- [ ] Suppression audit: zero hits across `src/lib/games/torque-trials/`

**Dependencies:** Task 27

**Files likely touched:**
- `src/lib/platform/game-catalog.ts`
- `tests/e2e/torque-trials/torque-trials.spec.ts`
- `.agent/memory/decisions.md`
- `.agent/memory/known-issues.md`

**Estimated scope:** Medium (4 files)

### Checkpoint: Complete
- [ ] All 28 atomic tasks checked `[x]`
- [ ] Every Torque Trials source file `< 500L`
- [ ] Full verification green & completed todo file deleted
