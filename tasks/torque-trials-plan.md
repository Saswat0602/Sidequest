# Implementation Plan: Torque Trials (`torque-trials`)

> **Source kit:** [`dev/torque-trials-and-flip-slice-complete-kit/`](../dev/torque-trials-and-flip-slice-complete-kit/) (`torque-trials/spec/PHYSICS_AND_GAME_DESIGN.md`, `vehicles-and-stages.json`, `torque-trials.types.ts`, **28 SVGs**, **24 WAV audio files**).
>
> **Task checklist:** [`tasks/torque-trials-todo.md`](./torque-trials-todo.md)

## Overview

Build **Torque Trials** (`/games/torque-trials`) as a crisp, _Drive Mad_-meets-stunt-trials 2D suspension driver in Side Quest, faithfully implementing the provided kit's **240 Hz sub-stepped spring-damper solver** (4× sub-steps inside `60 Hz`), **28 pre-baked vector assets** (verified zero `<filter>`, zero `<text>`, zero `Orbitron`), **24-cue audio pack** (4 BGM + 20 SFX including **dual-loop real-time RPM engine & tire skid loops**!), **4 Star-unlocked vehicles**, **6 surface types**, **collapsing timber bridges**, **physics seesaws**, **destructible crates & explosive barrels**, **helmet roof-impact fail sensor**, **ghost car replay (`20 Hz` `Float32Array`)**, and **12 handcrafted stages** (seeded from the kit's 3 authored stages) + **Endless mode**.

> **Scope update from kit:** Removed fuel-can starvation and the Bolts upgrade shop from the earlier draft — the kit cleanly focuses on **instant-retry (`< 100ms` `R`!) stunt trials** with **3-Star stage mastery** unlocking the 4 distinct vehicles (`0 / 6 / 14 / 24` stars).

## Architecture Decisions

- **Engine: HTML5 `<canvas>` 2D (`engine: 'canvas2d'`)** — Zero new npm dependencies. Fast cold load (`<< 500 kB`), DPR scaling (`<= 2` desktop / `<= 1.5` mobile), and **one-time boot SVG-to-OffscreenCanvas/bitmap baking** for all 28 kit SVGs (zero raw SVG parsing per frame!).
- **Fixed-Timestep Physics (`60 Hz`, 4× `240 Hz` Sub-Steps):** Outer `FixedStepAccumulator` (`FIXED_DT = 1/60`, `MAX_FRAME_DT = 0.05` from `#lib/platform/loop.js`); each tick executes **4 internal `subDt = 1/240` steps** so stiff coilover springs and high drops never tunnel through thin bridge planks or seesaws!
- **Hooke's Law + Velocity Damping Suspension (from Kit Spec):**
  - Suspension cast along local down `(-sin(angle), cos(angle))` to `restLength + wheelRadius`.
  - `F_spring = max(0, stiffness * compression - damping * vComp)`.
  - **Bottom-out protection** at `compression >= maxTravel * 0.96` → normal impulse stop + `suspension_bottom_out` SFX + spark burst + micro shake.
  - **Surface friction circle** with exact kit table: `road` (`1.0 / 0.015`), `wood` (`0.9 / 0.02`), `steel` (`0.95 / 0.012`), `mud` (`0.42 / 0.16`), `ice` (`0.18 / 0.004`), `boost` (`1.1 / 0.01`, `boostImpulse = 520`).
  - **Air pitch control** when `groundedWheelCount === 0`; **Flip detection** (`airtime > 0.25s`, `±320°` rotation, awarded **only** on clean wheel landing within `±35°` of slope angle!).
- **Dynamic Course Props (from Kit Spec):**
  - **Collapsing Timber Bridges:** Hinged plank array with `loadTimer` → `bridge_creak` → `bridge_snap` after `breakDelaySec`, then falls under gravity.
  - **Physics Seesaws:** Rigid beam pinned at `(pivotX, pivotY)` with inertia, angle clamp `[-maxAngleDeg, +maxAngleDeg]`, spring return torque, and `seesaw_clank` end stops.
  - **Crates & Explosive Barrels:** Shattering wooden crates (`crate_smash` + splinter pool) and radial-blast barrels (`barrel_explode` + `fx_explosion_ring`).
  - **Roof / Helmet Fail Sensor:** `driver_helmet` circle offset check OR upside-down (`|angle| > 115°`) low speed for `> 0.65s`.
- **Ghost Car Replay:** Record `(x, y, angle)` every 3 physics ticks (`20 Hz`) into compact `Float32Array`; persist personal best per stage (capped compactly!) and render translucent ghost silhouette on retries.
- **Audio Conversion Convention (Matching Side Quest):** Convert the 24 kit WAVs straight into `static/audio/torque-trials/` as **`.ogg` (primary) + `.mp3` (fallback)** using `/opt/homebrew/bin/ffmpeg` (do NOT leave `.m4a` files inside `dev/`). Register in `src/lib/platform/audio/manifest.ts` & `static/audio/audio_manifest.json` with looping BGMs and continuous engine/skid loops in `DEFERRED_AUDIO_CUES`.
- **Real-Time Dual-Loop RPM Audio:** Crossfade `engine_idle_loop` (`rate = 0.85 + rpm * 0.55`) and `engine_rev_loop` (`rate = 0.72 + rpm * 0.95`) smoothly based on `rpmRatio = clamp(|wheelSpeed|/maxWheelSpeed + (throttle ? 0.25 : 0), 0, 1)`, plus `tire_skid_loop` on wheel slip!
- **Server-Authoritative Persistence & Anti-Cheat:** Versioned `TorqueSaveV1` matching kit `torque-trials.types.ts` (`selectedVehicleId`, `unlockedVehicles`, `stageRecords`, `settings`; strip/cap ghost sample arrays in cloud sync to keep MongoDB documents compact!). `src/lib/server/games/torque-trials-plugin.ts` validates `campaign` (best times/stars) and `endless` (max distance) boards.
- **Visual Direction & Theme Parity:** `GAME_ACCENT_PRESETS.ochre` (`#a95826` / `#db8c5a`), Day (`#f5f5f2` sunlit desert) / Night (`#121211` quarry carbon) `--ka-*` tokens, clean flat 1px hairlines, and dynamic chase camera (look-ahead `clamp(vx * 0.45, -80, 260)` + speed/jump zoom-out `1.0 → 0.72`).

## Kit Asset Mapping

### 28 SVGs → `src/lib/games/torque-trials/renderer/assets/` (inline strings baked once at boot)

- **4 Chassis:** `chassis_buggy_mk1`, `chassis_crawler_titan`, `chassis_apex_rally`, `chassis_monster_rig`
- **3 Wheels:** `wheel_tread_standard`, `wheel_tread_heavy`, `wheel_tread_slick`
- **2 Rig Parts:** `suspension_strut`, `driver_helmet`
- **2 Bridges:** `bridge_plank_wood`, `bridge_steel_truss`
- **3 Ramps / Seesaws:** `ramp_launch`, `seesaw_beam`, `seesaw_pivot`
- **5 Props / Surfaces:** `prop_boost_pad`, `prop_mine_barrel`, `prop_crush_crate`, `prop_mud_patch`, `prop_ice_strip`
- **2 Gates:** `gate_checkpoint`, `gate_finish_flag`
- **4 VFX:** `fx_exhaust_flame`, `fx_dust_puff`, `fx_spark_burst`, `fx_explosion_ring`
- **3 UI Icons:** `ui_pedal_gas`, `ui_pedal_brake`, `ui_star_medal`

_(Audit result: **0** `<filter>` tags, **0** `<text>` tags, **0** `Orbitron` strings across all 28 SVGs.)_

### 24 Audio Cues → `static/audio/torque-trials/` (`.ogg` + `.mp3`)

| Cue                                            | Loop | Deferred | Role                             |
| :--------------------------------------------- | :--: | :------: | :------------------------------- |
| `bgm_menu`                                     | Yes  |   Yes    | Garage & Stage dashboard loop    |
| `bgm_gameplay_drive`                           | Yes  |   Yes    | Normal stages (1–7)              |
| `bgm_gameplay_stunt_rush`                      | Yes  |   Yes    | Hard/Expert stages (8–12)        |
| `bgm_crash_stinger`                            |  No  |    No    | Wreck stinger                    |
| `engine_idle_loop`                             | Yes  |   Yes    | RPM-modulated idle loop          |
| `engine_rev_loop`                              | Yes  |   Yes    | RPM-modulated rev loop           |
| `tire_skid_loop`                               | Yes  |   Yes    | Wheel-slip skid loop             |
| `airtime_whoosh`                               |  No  |    No    | Big air transition               |
| `barrel_explode`                               |  No  |    No    | Explosive barrel blast           |
| `bridge_creak`, `bridge_snap`                  |  No  |    No    | Collapsing plank warnings & snap |
| `chassis_scrape`                               |  No  |    No    | Low chassis ground scrape        |
| `checkpoint`                                   |  No  |    No    | Mid-course beacon activation     |
| `countdown_beep`, `countdown_go`               |  No  |    No    | Stage start countdown            |
| `crash_wreck`                                  |  No  |    No    | Helmet/roof wreck                |
| `crate_smash`                                  |  No  |    No    | Crate splinter burst             |
| `finish_fanfare`, `star_award`                 |  No  |    No    | Stage finish & star reveal       |
| `flip_complete`                                |  No  |    No    | Landed frontflip/backflip bonus  |
| `seesaw_clank`                                 |  No  |    No    | Seesaw angle-stop hit            |
| `suspension_compress`, `suspension_bottom_out` |  No  |    No    | Shock absorption & hard stop     |
| `turbo_boost`                                  |  No  |    No    | Boost pad surge                  |

## Planned Directory Layout

```text
src/lib/games/torque-trials/
├── game/
│   ├── constants.ts        # 240 Hz sub-step, surfacePhysics, flip/roof tolerances, pool caps
│   ├── types.ts            # Adapted torque-trials.types.ts + HUD snapshot & frame events
│   ├── vehicles.ts         # Exact 4 VehicleProfile definitions from vehicles-and-stages.json
│   ├── stages.ts           # 3 exact kit stages (tt_01..03) + 9 authored stages (tt_04..12) + Endless
│   ├── terrain.ts          # Heightfield/bridge/seesaw collision query helpers (O(1) active window)
│   ├── simulation.ts       # 240 Hz spring-damper solver, bridges, seesaws, props, flips, ghost recorder
│   └── rules.ts            # 3-star rating, min run duration & max plausible speed/distance bounds
├── progression/
│   ├── save.ts             # TorqueSaveV1, parse/merge/extractMetrics (cloud ghost cap), descriptor
│   └── scores.ts           # GameScoreSubmission builders (campaign & endless)
└── renderer/
    ├── assets/svg-sprites.ts # All 28 sanitized kit SVGs baked once to OffscreenCanvas/bitmap
    ├── torque-canvas.ts      # DPR Canvas 2D: parallax, surfaces, bridges, seesaws, struts, ghost, VFX
    ├── torque-audio.ts       # platformAudio + dual-loop RPM engine & tire skid modulation
    ├── torque-ui.ts          # Floating Dashboard, 12-stage map, 4-rig Garage, multi-touch pedals, HUD
    └── torque-game.ts        # PlayableGame lifecycle, RAF, keyboard/touch/gamepad, instant <100ms R retry

static/audio/torque-trials/   # 24 .ogg + 24 .mp3 cues (audio_manifest.json & ASSET_LICENSES.md)
static/og/torque-trials.png   # 1200×630 OG card
static/thumbnails/torque-trials.svg
src/lib/server/games/torque-trials-plugin.ts
tests/unit/torque-trials/{terrain,simulation,progression}.test.ts
tests/unit/server/torque-trials-plugin.test.ts
tests/e2e/torque-trials/torque-trials.spec.ts
```

## Phases & Milestones

- **Phase 1: Physics Core, Vehicles & Course Props** — Tasks 1–3 (`constants`/`types`/`vehicles`, `terrain` + 12 stages incl. kit `tt_01..03` + Endless, `240 Hz` `simulation` + bridges/seesaws/crates/barrels/flips/ghost)
- **Phase 2: Assets, RPM Audio & Canvas 2D Renderer** — Tasks 4–6 (convert 24 WAVs to `.ogg`+`.mp3` & manifest wiring, bake 28 SVGs + `torque-canvas.ts`, `torque-audio.ts` dual-loop RPM engine & skid)
- **Phase 3: Dashboard UI, Persistence & Platform Integration** — Tasks 7–9 (`torque-ui.ts` Dashboard + 4-rig Star Garage + dual multi-touch pedals, `save.ts` + `scores.ts` + `torque-trials-plugin.ts`, `torque-game.ts` + registries + OG/thumbnail/licenses)
- **Phase 4: E2E Verification & Release Gate** — Tasks 10–11 (Playwright E2E + visual audit + 5× leak check, institutional memory & `npm run verify`)

## Risks and Mitigations

| Risk                                                             | Impact | Mitigation                                                                                                                                                                                |
| :--------------------------------------------------------------- | :----: | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stiff spring suspension explodes or tunnels through thin planks  |  High  | **4× `240 Hz` sub-steps**, clamped max spring force, velocity damping, and bottom-out impulse stop; covered by a 6m vertical free-fall unit test.                                         |
| Large ghost arrays bloat MongoDB state sync documents            |  High  | Keep ghost replays in local `sessionStorage` / IndexedDB (or cap cloud payload to <= 120 sampled points per stage only on best run) in `progression/save.ts` & `torque-trials-plugin.ts`. |
| Engine/skid loops leak Web Audio nodes on exit or tab switch     |  High  | Centralize loop lifecycle in `torque-audio.ts` with explicit `stopLoops()` on pause, `visibilitychange`, and `destroy()`.                                                                 |
| Dual mobile touch pedals stick on overlapping finger transitions |  High  | Track active `pointerId` per pedal independently with `pointercancel` cleanup + clear on `window.blur`.                                                                                   |
| Stage 2/3 collapsing bridges leave player permanently stranded   | Medium | Reaching `checkpoint` respawns cleanly onto the checkpoint platform; pressing `R` resets all bridge plank timers/positions in `< 100ms` with zero carried velocity.                       |

## Open Questions

1. **Build Order:** Confirm whether to implement **Torque Trials** or **Flip Slice** first.
2. **Ghost Storage:** Keep ghost replays in **local browser storage** (zero MongoDB document bloat) while syncing `bestTimeSec` & `stars` to MongoDB, or sync downsampled ghosts too? _(Default: local browser storage for ghosts, MongoDB for `bestTimeSec`, `stars`, and unlocked rigs.)_
3. **Stages 4–12 Biomes:** Follow the kit's industrial/desert/cryo palette (Desert Mesa → Timber Gorge → Cryo Reactor → Steel Quarry) across all 12 stages? _(Default: Yes.)_
