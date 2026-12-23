# Implementation Plan: Kerb Racing 2.0 Overhaul

[Multi-game polish roadmap](multi-game-polish-plan.md) covers the six-game expansion and final visual review.

## 40-game readiness remediation

Follow the [readiness tracker](../audit/side-quest-40-game-readiness.md) in order. Close P0 resource leaks and data consistency findings before starting P1 lifecycle and scale work, then verify P2 input, display, and storage changes. The tracker records the acceptance criteria and evidence for each finding.

**Goal:** Elevate **Kerb Racing** (`/games/kerb-racing`) from a 4-track clone prototype with rigid setup and bare-bones night sightlines into a rich, responsive, high-craft sim-cade circuit racer while preserving pure 60 Hz deterministic simulation, strict Three.js GPU disposal, Day/Night non-neon `--ka-*` UI, and server anti-cheat integrity.

**Completed Prior Plans:**

- Game #7 (**Nebula Dash**): Archived at [`tasks/archive/game-7-nebula-dash-plan.md`](./archive/game-7-nebula-dash-plan.md) & [`tasks/archive/game-7-nebula-dash-todo.md`](./archive/game-7-nebula-dash-todo.md)

---

## Grounded Audit Summary (Why It Feels Limited Today)

1. **Duplicate Circuit Silhouettes**: `club-circuit.ts`, `azure-bay.ts`, `stelvio-park.ts`, and `kerbstone-gp.ts` trace almost the exact same clockwise loop pattern `(0,20) -> (0,-100) -> (+65,-165) -> (+170,-145) -> (+220,-60) -> (+160,-30) -> (+225,+45) -> (+185,+150) -> (+95,+175) -> (+20,+120)` with minor scaling and elevation tweaks.
2. **Rigid Setup & Progression Gating**: `track/types.ts` hardcodes `targetLaps` (`3/3/4/5`) and `gridSize` (`4/6/6/8`). `LevelSelect.svelte` lacks lap count (`1/3/5/10`), AI difficulty (`Rookie/Club/Pro/Ace`), grid size (`0–11`), reverse direction, racing-line assist, and manual vs auto transmission (`Q`/`E` paddles), and locks circuits behind Bronze medals even for Free Play.
3. **Scalar-Only Car Differentiation**: `physics/constants.ts` and `physics/catalog.ts` share identical `wheelbase`, `gearTopSpeeds`, `engineAccel`, `brakeDecel`, and `cornerStiffness` across `gt3`, `drift`, and `v10`. No DRS/boost straight zones, distinct brake bias/weight transfer, manual gear shifting, or tyre-slip/temperature feedback exist.
4. **Night Sightlines & Palette Drift**: `renderer/scenery.ts:34-35` drops corner chevron braking boards completely at night (`if (ctx.definition.lighting.night) return;`). `kerbstone-gp.ts:42-49` uses `#060a14` blue-slate sky and `#06b6d4` neon cyan barriers instead of the platform's matte carbon palette. Start/Finish gantry lacks live 5-red-lights sync, braking boards (`150m/100m/50m`) are missing, and surface particles lack distinct gravel/grass/kerb tuning.
5. **Menu & HUD Gaps**: `MainMenu.svelte` and `LevelSelect.svelte` still use `shadow-2xl` card-inside-card boxes rather than flat hairline layouts. `LapTimer` (`game/timing.ts:18`) already computes `lastSectorSplits` / `bestSectorSplits`, yet `RaceHud.svelte` never shows sector deltas, live throttle/brake/steer input bars, or a projected dynamic asphalt braking/racing line. `ChaseCameraRig.updateOrbit` (`renderer/camera.ts:71`) already exists and can power a live 3D garage preview on the setup screen.

---

## Architecture Decisions

- **Reverse Variant Without Geometry Duplication**: Derive reversed `TrackDefinition` cleanly via `buildDirectedTrack(track, direction)` (reversing `controlPoints`, mirroring kerb `startS`/`endS` and `left`/`right` sides, swapping start/finish tangent) so every circuit instantly supports **Forward & Reverse** with zero extra spline data.
- **Additive, Backwards-Compatible `CareerSaveData` (`version: 1`)**: Add optional fields (`raceLaps`, `aiDifficulty`, `gridRivals`, `trackDirection`, `racingLineEnabled`, `transmission`) with safe defaults in `parseCareerSave` so existing MongoDB saves and unit tests never break.
- **Distinct Chassis Profiles Over Scalar Multipliers**: Move per-car `wheelbase`, `gearTopSpeeds`, `engineAccel`, `brakeDecel`, `cornerStiffness`, `weightTransferPitch`, `weightTransferRoll`, and `brakeBias` onto `CarSpec`, preserving pure Node/Vitest determinism at `FIXED_DT = 1 / 60`.
- **Anti-Cheat Integrity**: Keep `kerb-racing-plugin.ts` validating `boardKey = "${track.id}:${mode}"` (plus optional `direction: 'forward' | 'reverse'` meta and `lapCount`), recomputing `getMinLapMs` from each car's true top gear speed and circuit length. Add new circuits cleanly to `TRACK_CATALOG` and `game-catalog.ts` leaderboard options.
- **Zero-Allocation Hot Loop & Flat Hairline UI**: Project the dynamic racing/braking line via a pre-allocated vertex-colored `THREE.Mesh` / `THREE.Line` built once per track mount (updating color tint cleanly without per-frame allocation). Use flat `--ka-*` tokens and 1px hairlines (`border-t`, `divide-y`, `lg:border-l`) on `MainMenu.svelte` and `LevelSelect.svelte`, keeping all modules `<= 450` lines.

---

## Phase & Task Index (Detailed Checklists in [`tasks/todo.md`](./todo.md))

### Phase 1: Diverse Circuit Layouts, Reverse Generator & Matte Carbon Night Palette

- [x] **Task 1.1**: Redesign the 4 existing circuit silhouettes & fix `kerbstone-gp` matte carbon palette (`track/circuits/*.ts`, `track/validate` tests) _(M)_
- [x] **Task 1.2**: Add 2 brand-new distinct circuits (`monza-straights`, `suzuka-esses` -> **6 total circuits**) + `buildDirectedTrack(track, 'forward' | 'reverse')` _(M)_
- [x] **Checkpoint 1**: All 6 tracks (Forward & Reverse) pass spline/clearance/anti-cheat validation and `npm run verify`

### Phase 2: Race Configuration Model, Free Play & AI Difficulty Scaling

- [x] **Task 2.1**: Extend `CareerSaveData` & `RaceConfig` (laps `1/3/5/10`, AI difficulty `rookie/club/pro/ace`, grid rivals `0–11`, direction, racing line, transmission) + `parseCareerSave` backwards compatibility _(M)_
- [x] **Task 2.2**: Wire `RaceConfig` into `RaceSession`, `ai/driver.ts` difficulty scaling, expanded `AI_ROSTER` (`11` rivals), and `kerb-racing-plugin.ts` server validation _(M)_
- [x] **Checkpoint 2**: Unit tests prove config parsing, AI scaling, reverse lap timing, Free Play unlock mode, and anti-cheat parity

### Phase 3: Deep Vehicle Physics, Manual Shifting & DRS/Boost Straight Zones

- [x] **Task 3.1**: Upgrade `CarSpec` with distinct chassis physics (`wheelbase`, `gearTopSpeeds`, `engineAccel`, `brakeDecel`, `cornerStiffness`, `brakeBias`, weight transfer) + tyre slip/heat tracking _(M)_
- [x] **Task 3.2**: Add manual transmission (`Q`/`E` shift paddles + shift-light cue) & track **DRS/Boost straight zones** (`track/types.ts`, `physics/vehicle.ts`, `game/session.ts`) _(M)_
- [x] **Checkpoint 3**: Physics tests verify `gt3`/`drift`/`v10` divergence, manual shifting bounds, DRS straight boost, and zero per-frame allocations

### Phase 4: Night Braking Sightlines, Dynamic Racing Line, Gantry Lights & Surface FX

- [ ] **Task 4.1**: Restore illuminated night corner chevrons, add `150m/100m/50m` braking boards, apex bollards, and live **Start/Finish gantry 5-red-lights** (`renderer/scenery.ts`, `renderer/gantry.ts`) _(M)_
- [ ] **Task 4.2**: Add projected **dynamic asphalt racing/braking line** (green/amber/crimson vs braking target speed), DRS zone strip visuals, and tuned surface particles (gravel spray, grass dust, kerb sparks, skid fade) _(M)_
- [ ] **Checkpoint 4**: Renderer disposal tests + `npm run check && npm run lint && npm run build` confirm zero GPU leaks and clean draw-call budget

### Phase 5: Editorial Flat Setup UI, Live 3D Turntable & Telemetry HUD

- [ ] **Task 5.1**: Refactor `MainMenu.svelte` & `LevelSelect.svelte` to flat hairline `--ka-*` design with all new race setup selectors + **live 3D rotating car/livery preview** (`camera.ts` `updateOrbit`) _(M)_
- [ ] **Task 5.2**: Upgrade `RaceHud.svelte` with **sector split deltas (`S1/S2/S3`)**, live **throttle/brake/steer input bars**, tyre-slip heat indicator, manual shift light, DRS badge, and `game-catalog.ts` board parity _(M)_
- [ ] **Checkpoint 5**: Visual inspection of desktop (`1280×720`) & mobile (`390×844`) Day/Night setup & racing screens passes cleanly

### Phase 6: E2E Regression Suite, Leak Check & Release Gate

- [ ] **Task 6.1**: Update & expand `tests/e2e/kerb-racing/*` (6 tracks, reverse toggle, lap/AI/grid config, manual shift, night chevrons, dynamic racing line, `5× ?perf=1` leak check) _(M)_
- [ ] **Task 6.2**: Update `.agent/memory/{decisions,known-issues}.md` and pass `MONGODB_URI='' SMTP_HOST='' DISABLED_GAMES='' npm run verify:full` _(S)_
- [ ] **Checkpoint 6**: All unit, API, build, audit, Chromium/WebKit/Mobile Chrome E2E & leak gates pass cleanly

---

## Risks & Mitigations

| Risk                                                                               | Impact | Mitigation                                                                                                                                               |
| :--------------------------------------------------------------------------------- | :----- | :------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Redesigned track control points self-intersect or violate minimum clearance        | High   | Run `validateTrackDefinition` (`track-catalog.test.ts`) for every circuit (Forward & Reverse) with strict non-adjacent clearance checks                  |
| Existing `tests/e2e/kerb-racing/*` tests assert old Bronze unlock lock or 4 tracks | Medium | Confirm Free Play vs Career gating decision below before Phase 2; update E2E assertions atomically alongside each phase                                  |
| Extra scenery/gantry/racing-line meshes bloat mobile draw calls                    | Medium | Use `InstancedMesh` for chevrons/bollards/braking boards and a single vertex-colored mesh for the racing line; skip extra shadows on coarse/mobile tiers |
| Recomputed `CarSpec.gearTopSpeeds` shifts `getMinLapMs` anti-cheat floor           | High   | Derive `getMinLapMs` in `kerb-racing-plugin.ts` directly from each car's true `gearTopSpeeds[last] * topSpeedScale` + circuit spline length              |

---

## Open Questions (Confirm Before Starting Phase 1)

1. **Free Play Circuit Unlocking**: Should **all 6 circuits** be unlocked immediately in Free Play (keeping Gold/Silver/Bronze medals & records as progression milestones), or keep sequential Bronze unlocking?
2. **Leaderboard Scope for New Tracks & Reverse Layouts**: Should the Hub Leaderboard expose tabs for **all 6 tracks** (Forward only on public boards, with Reverse recorded in personal bests), or also separate Forward/Reverse boards?
3. **Keybinding Preference for Manual Shifting**: Confirm **`Q` (Downshift) / `E` (Upshift)** when Manual transmission is toggled on (leaving `P` Pause, `R` Restart, `M` Mute, `F` Fullscreen, `C` Camera, `Space` Handbrake untouched).
