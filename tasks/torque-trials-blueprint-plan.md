# Implementation Plan: Torque Trials — Full Blueprint & 143-SVG Asset Kit Overhaul

Source specs:

- [hill-climb-racing---complete-technical-game-design-blueprint.md](file:///Users/saswatranjan/saswat-workspace/projects/Sidequest/dev/hill-climb-racing---complete-technical-game-design-blueprint.md)
- [Hill Climb Racing - Complete SVG Asset Kit & Rig Studio (1).html](<file:///Users/saswatranjan/saswat-workspace/projects/Sidequest/dev/Hill%20Climb%20Racing%20-%20Complete%20SVG%20Asset%20Kit%20%26%20Rig%20Studio%20(1).html>) _(primary superset: **143 SVGs**, **12 modular rigs**, exact anchor table; supersedes the older 52-SVG `.html` file)_

> **Planning Mode Note:** Zero `src/` or `tests/` files were modified during planning. Six obsolete completed plan files (`flip-slice-plan.md`, `shooter-v2-plan.md`, `skyhook-neon-dash-plan.md`, `midnight-apex-plan.md`, `torque-trials-plan.md`, `torque-trials-hill-climb-plan.md`) were removed from `tasks/`. Active checklists (`todo.md`, `kerb-racing-nebula-dash-todo.md`, `midnight-apex-43-cars-todo.md`) remain intact.

---

## Executive Gap Analysis (Complete Audit: Blueprint + `(1).html` + Platform Chrome)

**Current baseline:** `7,034` lines across 25 files (`src/lib/games/torque-trials/` + `torque-trials-plugin.ts`), `21/21` Vitest tests, `3/3` Playwright Chromium tests passing, plus `25` compressed `.ogg`/`.mp3` cues in `static/audio/torque-trials/` (note `countdown_beep` and `countdown_go` are already shipped on disk!).

| Area                                                      | Blueprint & `(1).html` Asset Kit Spec                                                                                                                                                                                                                                                                                                                                                                                                            | Current Torque Trials                                                                                                                                                                                            | Gap Severity                                                                                                       |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **1. Game State Machine & Over Effect**                   | `GAME_OVER_TRANSITION` (1.5–2.0 s slow-mo / camera zoom-in on Driver Down or Out of Fuel before Results) + `countdown` launch window for Start Boost                                                                                                                                                                                                                                                                                             | Instant snap straight to `'crashed'` / `'out_of_fuel'` modal; unused `countdown_beep`/`countdown_go` audio cues sitting on disk                                                                                  | **Med**                                                                                                            |
| **2. Multi-Body Physics, Asymmetric Wheels & Downforce**  | Angled suspension struts (`15–20°`), **asymmetric rear/front wheel radii** (`tractor: 0.84 / 0.52`, `hovercraft: hideWheels`), **aero drag** ($-c_d v                                                                                                                                                                                                                                                                                            | v                                                                                                                                                                                                                | $) + **speed downforce** ($c_{\text{down}} v_x^2$), **Driver Torso + Bobblehead joint**, **head-to-ground sensor** | Single `wheelRadius` for both axles; linear drag only (missing $v^2$ aero drag & Formula downforce!); no visible driver torso/arms; `simulation.ts` is **1,046L** | **High** |
| **3. Rig & SVG Asset Kit (`143` SVGs)**                   | **12 standardized `240×120` chassis** + **6 `100×100` tires** + **torso + 3 heads** (Red Cap, Racing, Astronaut) + **neck brace** + **rollcage** + **wings** + **thruster** + exact anchor table (`rearX, frontX, wheelY, wScaleR/F, torsoX/Y, headX/Y, rcOffY, wingX/Y, springY, thrustX/Y, thrustRot, hideWheels`), **32 signs/props**, **16 power-up badges**, **32 HUD/pedal/dial SVGs**, **13 FX/banners**, **11 biome swatches**           | **4 legacy `220×96` chassis** with mismatched pivot dots, 3 wheels, 1 helmet (clipped inside crawler cab!), 0 torso, 0 addons, 0 road signs, 0 biome scenery, 0 analog dials, 0 pressed pedals                   | **Critical**                                                                                                       |
| **4. Terrain Splines, 11 Biomes, Caves & Hazards**        | **Catmull-Rom smooth splines**, bounded $A(D) = A_{\text{base}} + A_{\text{max}}(1 - e^{-kD})$, **11 biomes** (`countryside`, `desert`, `arctic`, `moon`, `volcano`, `highway`, `forest`, `canyon`, `cave`, `mars`, `mud`), **Cave low ceilings + stalactites**, **oil slicks**, **lava pits**, **falling rocks**, **slope fairness verifier**                                                                                                   | Harmonic waves, **7 biomes**, NO Cave low ceiling/stalactites, NO `highway`/`forest`/`canyon`/`mars`, NO `oil_slick` / `lava_pit` / `falling_rocks`, NO warning signs, NO automated slope-climbability invariant | **High**                                                                                                           |
| **5. Fuel System, Gems, Chests & Countdown**              | **5 s Out-of-Fuel countdown** when speed `< 0.5 m/s` (downhill rescue!), **stretching fuel interval** $\Delta D = 90 + \min(60, D/100)$, separate **Gems** counter, **Wood & Gold Treasure Chests**, **EV Battery** fuel visual on Moonlander/Hovercraft                                                                                                                                                                                         | `1.6 s` stop timer (too short!), fixed fuel interval (`86–94 m`), **Gems** folded into coins, no Chests, no EV Battery skin                                                                                      | **Med**                                                                                                            |
| **6. Stunts, Start Boost & Banner FX**                    | **Start Boost** (launch rev window), **Air Time (`> 1.5 s`)**, **Backflip / Frontflip (`+1,000` scale)**, **Neck Flip / Close Call** (head within `0.2 m` then recovers!), **Landing Boost** (parallel touchdown), **SVG stunt banners** (`AIR TIME!`, `FLIP +1000`, `NECK FLIP!`, `PERFECT LANDING!`, `DRIVER DOWN`, `LOW FUEL`)                                                                                                                | No Start Boost, no Neck Flip bonus, no Landing Boost, plain text popups instead of crisp FX banners                                                                                                              | **Med**                                                                                                            |
| **7. Lv.1–20 Upgrades, 4th Pillar & All 16 Tuning Parts** | **4 pillars Lv.1 → 20** ($\text{BaseCost} \times 1.28^{L-1}$), **vehicle-specific 4th pillar** (`4WD` / `Downforce` / `Fuel`), **3 equipable Tuning Part slots** covering `(1).html`'s **16 badges** (`magnet`, `overcharged_turbo`, `landing_boost`, `wings`, `rollcage`, `winter_chains`, `jump_shocks`, `coin_boost`, `fuel_boost`, `fume_boost`, `start_boost`, `afterburner`, `thrusters`, `heavyweight`, `flip_boost`, `overcharged_grip`) | Ranks `0..5` only, no vehicle-specific `4WD`/`Downforce` pillar, **0 equipable Tuning Parts** (only 4 stage pickups)                                                                                             | **High**                                                                                                           |
| **8. Analog HUD, Pressed Pedals, Audio & Haptics**        | **Top-Left**: Fuel (flashes `<20%`), Coins, Gems. **Top-Right**: Pause, Dist/PB. **Bottom-Center**: **Analog RPM Tachometer dial + live needle + Boost gauge**. **Bottom-L/R**: default/pressed pedal SVGs. **Haptics (`navigator.vibrate`)**. **Engine low-pass filter / Cave muffle** modulation                                                                                                                                               | Digital `km/h` + tiny linear RPM bar; no analog dial/needle or Boost gauge; no Gem counter; no pressed pedal SVG swap; no haptics; no Cave/RPM low-pass audio feel                                               | **Med**                                                                                                            |
| **9. Settings, Cosmetics & Platform Catalog Parity**      | Full Settings (**Music/SFX vol, Shake, Touch Mode, Haptics, Ghost Off/On**), **Paint Can** / vehicle livery tint cosmetics (using `pickup-paint-can` or deferred cleanly), updated **`game-catalog.ts`** (`12` rigs, `11` biomes, `P` pause — currently says `"P / Esc"` violating Rule 08!) & `torque-trials-plugin.ts` bounds (`gems`, `parts`, `12` rigs, `14` stages)                                                                        | `game-catalog.ts:619-628` still advertises `"4 Star-unlocked rigs"`, `"Endless Canyon"`, and **`"P / Esc"`**; no volume sliders, haptics, or Ghost toggle in UI; no `paint` livery selector                      | **Med**                                                                                                            |
| **10. Code Modularity & Rule Hygiene**                    | Soft `< 500L` per file, zero-GC hot loops, zero `any`/suppressions, rule `02/08/10/12` full compliance                                                                                                                                                                                                                                                                                                                                           | `simulation.ts` **1,046L**, `torque-canvas.ts` **741L**, `torque-ui.ts` **677L**, `torque-game.ts` **666L**                                                                                                      | **High**                                                                                                           |

_(Explicitly **deferred V2 backlog** so we don't inflate bundle size with unused mechanics: `pickup-blueprint`, `pickup-scrap`, and `pickup-toolkit` crafting loop — omit those 3 SVGs until a crafting phase is requested. `sign-loop-360` physical inverted loop track is approximated via a high-launch Loop Ramp stunt jump unless requested as a dedicated spline loop solver.)_

---

## Key Architecture Decisions

1. **Keep Side Quest's pure deterministic 240 Hz TypeScript physics (Zero Box2D / Matter.js / Planck.js npm deps):** Matches `00-core-behavior.md`; runs deterministically in Vitest & browsers with zero GC. Adds **asymmetric wheel radii**, **$v^2$ aero drag**, **speed downforce**, **4WD split**, **Cave low ceiling**, **Glider Wings**, **Jump Shocks**, **Rollcage arc**, **Landing Boost**, **Heavyweight slam**, **Thrusters**, and **driver torso + bobblehead**.
2. **Source exclusively from `(1).html` (143 SVGs, lazy-loaded inside Torque Trials chunk only):**
   - Split across `sprites-vehicles.ts`, `sprites-world.ts`, `sprites-ui.ts` (`< 500L` each where practical, minified, unique `<defs>` IDs, zero unused crafting SVGs, verified via `npm run check:chunks`).
   - Drive every rig strictly from `game/rig-anchors.ts` (exact `rearX, frontX, wheelY, wScaleR/F, torsoX/Y, headX/Y, rcOffY, wingX/Y, springY, thrustX/Y, thrustRot, hideWheels` from `(1).html`).
   - Preserve the **4 existing `VehicleId`s** (`buggy_mk1` → `dunebuggy`, `crawler_titan` → `diesel`, `apex_rally` → `rally`, `monster_rig` → `monster`) and add **8 new rigs** (`jeep_classic`, `moto_dirt`, `formula_open`, `moonlander`, `tractor_farm`, `snowmobile_arctic`, `tank_armored`, `hovercraft`).
3. **Preserve exact `stageId` keys (`tt_01_proving_grounds`..`tt_12`) + add 2 Cave stages (`tt_13_cave`, `tt_14_volcano_cave`) & 11 biomes:** Existing records/leaderboards stay 100% compatible.
4. **Upgrade Scale `0..5 → 1..20` (`1.28^(L-1)`) + All 16 Data-Driven Tuning Parts + Safe `v3` Save Migration:**
   - Migrate `v1`/`v2` → `schemaVersion: 3` non-destructively (rank `0..5` → `1 + rank * 3`).
   - Track `gems`, `ownedParts`, `equippedParts` (max **3** slots), `selectedPaints` (optional clean vehicle livery tints), and `settings` (`musicVol`, `sfxVol`, `screenShake`, `touchMode`, `haptics`, `showGhost`).
   - **All 16 Tuning Parts** from `(1).html` implemented as clean, testable numeric modifiers in pure `game/tuning-parts.ts` (grouped cleanly by tier: Core, Boost, Utility — zero giant switch statements!).
   - Keep `wallet`, `gems`, `upgrades (1..20)`, `ownedParts`, `equippedParts`, and `12`-rig unlocks strictly server-authoritative in `torque-trials-plugin.ts` (`validatePurchase` supports `kind: 'upgrade' | 'vehicle' | 'part' | 'paint'`).
5. **Reuse shipped `countdown_beep.ogg` / `countdown_go.ogg` + Audio Polish:** Wire a crisp `1.2 s` launch countdown (`READY -> GO!`) enabling **Start Boost**, reuse `countdown_beep` on the final 3 seconds of the **5 s Out-of-Fuel countdown**, and route Music/SFX volume sliders through `torque-audio.ts` / `platformAudio`.
6. **Hard Modularity Targets (`< 500L` per file):**
   - `simulation.ts` (`1,046L` → `< 460L`) + `rig-physics.ts` + `hazard-physics.ts`
   - `torque-canvas.ts` (`741L` → `< 420L`) + `torque-vehicle-draw.ts` + `torque-world-draw.ts`
   - `torque-ui.ts` (`677L` → `< 440L`) + `torque-hud-gauges.ts` + `torque-settings.ts`
   - `torque-game.ts` (`666L` → `< 440L`) + `torque-economy-ctrl.ts`

## Dependency Graph

```text
Phase 1: (1).html Rig Kit, Modular Simulation & Vehicle Renderer
  Task 1 (rig-anchors.ts + modular SVG sprites from (1).html)
    └── Task 2 (Split simulation.ts < 460L + rig-physics.ts: asymmetric wheels, aero drag, downforce, 4WD, 5s fuel grace)
          └── Task 3 (torque-vehicle-draw.ts: 240x120 rigs, torso, head, neck brace, rollcage, wings, thruster, ghost)

Phase 2: 11 Biomes, Cave Ceilings, Hazards, Signs & Slow-Mo End
  Task 4 (terrain-gen.ts: Catmull-Rom, A(D), stretching fuel, 11 biomes, Cave low ceilings + slope fairness test)
    └── Task 5 (torque-world-draw.ts: warning signs, scenery props, Cave stalactites, oil slick, lava pit)
          └── Task 6 (hazard-physics.ts: oil slick, lava pit, falling rocks, Cave ceiling + 1.6s slow-mo GAME_OVER_TRANSITION)

Phase 3: Gems, Chests, Start Boost, Neck Flip, Landing Boost & Banner FX
  Task 7 (pickups.ts + stunts.ts: Gems, Wood/Gold Chests, EV Battery, Neck Flip, Landing Boost, Start Boost)
    └── Task 8 (SVG stunt banners, pressed/default pedals, Start Boost countdown cues, audio vol sliders & haptics)

Phase 4: Lv.1–20 Upgrades, 16 Tuning Parts, Paint Cosmetics & Save v3
  Task 9 (upgrades.ts Lv.1–20 + vehicle 4th pillar + tuning-parts.ts with all 16 parts)
    └── Task 10 (save.ts v2->v3 + rules.ts + torque-trials-plugin.ts server authority for gems/parts/paints/14 stages/12 rigs)

Phase 5: 12-Vehicle Roster, Analog Gauges HUD & Full Settings
  Task 11 (vehicles.ts: expand 4 -> 12 rigs with asymmetric wheels, helmets, paints & unlock paths)
    └── Task 12 (torque-hud-gauges.ts: Analog RPM dial/needle, Boost gauge, Gem pill, Fuel icon)
          └── Task 13 (torque-garage.ts + torque-settings.ts: 3 Tuning Part slots, Lv.1–20 bars, Haptics, Ghost, Audio sliders)

Phase 6: Controller Slim-Down, Catalog Parity, E2E & Zero-GC Audit
  Task 14 (torque-economy-ctrl.ts + slim torque-game.ts < 460L + wire Start Boost/Parts/12 rigs/Paints)
    └── Task 15 (Update game-catalog.ts & SEO/parity tests: 12 rigs, 11 biomes, P-only pause)
          └── Task 16 (Expand E2E + DPR/landscape + fault-injection + 5x leak + zero-GC audit + memory docs + cleanup)
```

## Task List Summary

Detailed **28 atomic single-responsibility tasks** (1–3 files each, 7 phases, explicit checkpoints) live in [torque-trials-blueprint-todo.md](file:///Users/saswatranjan/saswat-workspace/projects/Sidequest/tasks/torque-trials-blueprint-todo.md):

- **Phase 1 — Modular `(1).html` Asset Kit & Rig Anchors:** Tasks 1–4 + Checkpoint 1
- **Phase 2 — Physics Decomposition & Core Driving Feel:** Tasks 5–8 + Checkpoint 2
- **Phase 3 — Modular Vehicle & World Renderers:** Tasks 9–11 + Checkpoint 3
- **Phase 4 — 11 Biomes, Catmull-Rom Terrain & Hazards:** Tasks 12–15 + Checkpoint 4
- **Phase 5 — Gems, Chests, Stunts, FX Banners & Audio:** Tasks 16–19 + Checkpoint 5
- **Phase 6 — Lv.1–20 Upgrades, All 16 Tuning Parts, Save v3 & 12 Rigs:** Tasks 20–23 + Checkpoint 6
- **Phase 7 — Analog Gauges, Garage, Settings, Slim Controller, Catalog & Verification:** Tasks 24–28 + Final Checkpoint

## Risks and Mitigations

| Risk                                                           | Impact | Mitigation                                                                                                                                                                                    |
| -------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Save migration v2 → v3 loses upgrades/stars**                | High   | Preserve all 4 existing `VehicleId`s and `tt_01..tt_12`; map rank `0..5 → 1 + rank * 3`; test v1→v3 and v2→v3 explicitly.                                                                     |
| **140 SVG strings exceed `500 KB` JS chunk limit**             | High   | Minify SVGs, omit deferred crafting icons (`blueprint`/`scrap`/`toolkit`), lazy-load strictly inside Torque Trials chunk, check `npm run check:chunks` at Checkpoints 1, 3, and Final.        |
| **Cave low ceiling / falling rocks soft-lock tall rigs**       | High   | Enforce ceiling clearance `>= 2.6 × rigHeight` + automated Vitest clearance & slope-climbability invariants across all 11 biomes.                                                             |
| **16 Tuning Parts interact unpredictably or cheat anti-cheat** | High   | Define parts via bounded numeric modifiers in `tuning-parts.ts`; validate ownership server-side; update `computeMaxPlausibleMeters` / `computeMaxPlausibleRunCoins` for Turbo+Thruster+Wings. |
| **`game-catalog.ts` change affects Hub/SEO tests**             | Med    | Re-run `tests/unit/platform/sitemap-and-seo.test.ts` and `client-registry.test.ts` + `--with-hub` E2E on Task 15/16.                                                                          |
| **Oversized files (> 500L) regrow**                            | Med    | Check `wc -l` at every checkpoint; hard-split physics, draw, gauges, settings, and economy into focused domain modules.                                                                       |

## Open Questions (Confirm or Say "Go With Defaults")

1. **Older `dev/` kit file:** Keep the older 52-SVG `.html` in `dev/` as backup (default), or delete it?
2. **Vehicle roster:** Ship all **12 rigs** (4 existing IDs + 8 new — default) or a tighter **8-rig** roster?
3. **Tuning Parts scope:** Ship all **16 `(1).html` parts** data-driven (default, clean numeric modifiers, max 3 equipped) or start with the **core 6** (`Magnet`, `Overcharged Turbo`, `Landing Boost`, `Rollcage`, `Winter Chains`, `Glider Wings`)?
4. **Upgrade ceiling:** **Lv.1 → Lv.20** with `1.28^(L-1)` curve (default) or faster **Lv.1 → Lv.10**?
5. **Cave Low-Ceiling:** Add 2 new stages (`tt_13_cave`, `tt_14_volcano_cave`) + Endless biome (default, preserves `tt_01..tt_12`) or replace 2 existing stages?
