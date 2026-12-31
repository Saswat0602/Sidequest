# Implementation Plan: Torque Trials — Finest Hill Climb Racing Overhaul

## Overview

Transform **Torque Trials** (`src/lib/games/torque-trials/`) from a short, slow-feeling 115 m suspension tech demo into Side Quest's flagship, buttery-smooth **Hill Climb Racing** experience — complete with punchy high-speed physics, smooth rolling multi-biome hills (`650–1,400 m+`), true streaming **Endless Adventure**, **Coins**, **Fuel**, **Powerups** (Turbo, Coin Magnet, Shield/Rollcage, Eco Fuel), **Stunt Bonuses**, **Upgrades Garage**, **Personal Best Flag & Ghost Delta**, **Spring-Damped Driver & Dynamic Coils**, **Dynamic RPM Audio**, **Full Rule/Skill Compliance** (`rules 00–14`, `fix-jitter-lag`, `performance-audit`), and zero new npm dependencies.

## Verified Root-Cause & Rule-Compliance Diagnosis

| Issue / Gap | Verified Source / Rule |
| --- | --- |
| **Runs too slow / heavy** | `src/lib/games/torque-trials/game/simulation.ts:606` hard-caps `maxFwdSpeed = Math.min(580, veh.maxWheelAngularSpeed * veh.wheelRadius * 0.54)` (`buggy_mk1` tops out at `492 px/s` ≈ `74 km/h`), with a linear taper cutting acceleration immediately from `0 px/s`. |
| **Finish arrives in ~7 s** | `src/lib/games/torque-trials/game/stages.ts:36-70`: Stage 1 is **`115 m`** (`finishX: 2900`), Stage 2 is `135 m`, Stage 3 is `165 m`. |
| **Flat engine audio** | `src/lib/games/torque-trials/renderer/torque-audio.ts:56-72` never calls the already-available `platformAudio.updateLoopParams(...)` (`src/lib/platform/audio/audio-engine.ts:302`) to modulate pitch (`playbackRate`) or crossfade volume with `rpmRatio`. |
| **Weak camera feel & clipped hills** | `src/lib/games/torque-trials/renderer/torque-canvas.ts:104-106` caps `speedFactor` at `760`, floors `targetZoom` at `0.74`, and clamps `targetY` to `[220, 440]` — clipping steep peaks and valleys. |
| **Linear terrain scan won't scale** | `src/lib/games/torque-trials/game/terrain.ts:38-55` scans every terrain segment linearly (`4 substeps × 2 wheels = 8 full scans/frame`). Needs O(log n) binary search / monotonic cursor + viewport culling. |
| **Missing core Hill Climb loop** | Zero coins, zero fuel tank/cans/Out-of-Fuel state, zero **powerups**, zero upgrade tracks, zero stunt coin breakdowns, zero PB distance flag, zero off-screen Fuel Can beacon. |
| **Oversized modules** | `simulation.ts` is **888L** and `torque-game.ts` is **564L** (both over `AGENTS.md`'s 500L limit). |
| **Rule 02 & 07 violations** | `torque-game.ts` captures `Escape` (rule 08 says leave `Escape` free in fullscreen; pause on `P`/shell button); verify `button.blur()` on every clicked HUD/menu button; avoid nested boxed modal/card clutter (use flat hairlines `divide-y` / `border-t`). |
| **Rule 08 violations** | Missing non-passive `wheel` & `contextmenu` suppression and `user-select: none` on play surface; missing real `pointerType === 'touch'` auto-touch detection + `prefers-reduced-motion: reduce` support. |
| **Rule 10 violations** | `torque-game.ts:46-61` ghost cache lacks `owner` scoping, schema version, and IndexedDB `replay-db.ts` backing for signed-in users; no server-authoritative wallet/upgrades/powerup bounds in `torque-trials-plugin.ts`. |
| **Rule 03 & 12 gaps** | Need explicit zero-GC hot-loop audit, `5×` SPA enter/exit leak check, failure-after-first-frame & resize-failure injection, delayed mount-abort test, delayed-audio-after-exit test, and DPR checks (`1.5` mobile / `2.0` desktop). |

## Architecture Decisions

### 1. Pure Simulation Decomposition (`< 500L` per module)
All modules under `src/lib/games/torque-trials/game/` remain 100% pure (zero DOM, zero rendering imports, deterministic in Node/Vitest):
- `upgrades.ts` — Upgrade tracks (`engine`, `suspension`, `tyres`, `fuel`, ranks `0..5`), stat multipliers, cost curves, and `computeEffectiveVehicle(base, ranks)` (plus powerup duration bonus curve).
- `pickups.ts` — Zero-alloc runtime pools/arrays for **Coins** (`5 / 25 / 100 / 500`), **Fuel Cans**, **Powerups** (`turbo`, `magnet`, `shield`, `eco_fuel`), coin arc/row spawners, magnet attraction pull, and guaranteed reachable Fuel Can placement.
- `stunts.ts` — Pure stunt & bonus tracker: **Air Time**, **Wheelie**, **Backflip / Frontflip** with combo multipliers, **Neck-Flip** danger state, **Distance Milestones** (`100 m`, `250 m`, `500 m`, `1,000 m`, ...), and **Best Distance** flag trigger.
- `terrain-gen.ts` — Smooth rolling sinusoidal / harmonic Hill Climb generator (`~40 px` spacing), 7 biome presets, ravine/bridge carving, seesaws/ramps, and deterministic streaming Endless chunk builder + pruning.
- `simulation.ts` — Lean core vehicle/suspension/coil/driver-bobble/bridge/seesaw/fuel/powerup integrator (**< 500L**, functions `<= 75L`).
- `terrain.ts` — O(log n) binary-search terrain query with zero allocations.
- `renderer/torque-biomes.ts`, `renderer/torque-garage.ts`, `renderer/torque-input.ts`, `renderer/torque-ghost.ts` — Keep `torque-canvas.ts`, `torque-ui.ts`, and `torque-game.ts` cleanly **< 500L** each.

### 2. Punchy Speed, Suspension & Hill Climb Feel
- **Unit clarity:** `24 px = 1 meter`.
- **Speed & torque curve:** Starter `buggy_mk1` rises from `492 px/s` (`74 km/h`) → **`760 px/s` (`114 km/h`)** rank 0 and **`~1,040 px/s` (`156 km/h`)** rank 5 (`apex_rally` up to `~1,160 px/s`). Replace the flat linear taper from `0` with strong low/mid-end pull up to ~65% speed followed by smooth progressive roll-off.
- **Responsive air pitch & wheelie:** Crisp mid-air Gas/Brake rotation so players can save nose-dives, hold wheelies, and chain backflips/frontflips over big crests.
- **Camera feel:** Remove tight `targetY` clamp (`[220, 440]`), widen dynamic zoom (`1.0 → 0.62`), add velocity look-ahead, frame-rate-independent smoothing (`1 - Math.exp(-k * dt)`), and subtle landing squash/hitstop.
- **Driver & coil craft:** Spring-damped driver helmet bobble (nods on braking, kicks back on launch, warns on ground proximity) + dynamically drawn coilover struts driven by live `wheel.compression` + surface-specific particle sprays (mud splatter, snow puffs, gravel dust, boost flames, barrel sparks, skid marks).

### 3. Coins, Fuel & Out-of-Fuel Tension
- **Coin tiers:** Bronze `5`, Silver `25`, Gold `100`, Gem `500` placed along rolling hill crests, jump arcs, bridge runs, and high-risk lines.
- **Fuel system:** Normalized tank `0..100` (capacity multiplier from `fuel` upgrade rank `0..5`). Base + throttle drain scaled by biome; **guaranteed Fuel Cans** spaced every `80–95 m` in early stages (validated by automated Vitest reachability invariant for rank-0 `buggy_mk1`!).
- **Low-fuel signifiers:** Below `25%` triggers pulsing Fuel bar, subtle red edge vignette (respecting `prefers-reduced-motion`), periodic synth double-beep, and an **off-screen Fuel Can directional beacon** (`FUEL 35m →`) when the next can approaches.
- **Out-of-Fuel save & end state:** At `0%` fuel, throttle cuts out while the rig coasts — rolling into a Fuel Can saves the run! Otherwise settling near `0` speed transitions to `'out_of_fuel'` (preserving all earned coins & distance!).

### 4. Powerups (4 Skill-Rewarding Hill Climb Boosts)
All powerups live in `pickups.ts` (zero-alloc fixed state slots, auto-activate on collect for frictionless 2-pedal play, scaled slightly by upgrade rank, never stacked on top of Fuel Cans, and respect `simulation` anti-cheat bounds):
1. **Turbo (`turbo`, `4.5 s`):** +40% torque/top speed, zero fuel drain during burn, dramatic exhaust flame plume, dynamic speed lines, rising boost roar.
2. **Coin Magnet (`magnet`, `8.0 s`):** Smoothly pulls nearby coins (`~260 px` radius) right into the chassis with escalating combo chimes. *(Does NOT pull Fuel Cans so fuel gameplay stays meaningful.)*
3. **Shield / Rollcage (`shield`, `1 hit` / `10.0 s`):** Absorbs one fatal roof-bonk or explosive barrel blast, bouncing the rig upright with spark flash + metallic clang.
4. **Eco Fuel (`eco_fuel`, `8.0 s`):** Instant `+25%` tank top-up + `0%` drain for `8 s` (green-gold rim glow + HUD badge).
- Active powerups show crisp **compact countdown pills** in the HUD (drawn with CSS transform `scaleX` — zero layout reflow!) and subtle world aura rings around the chassis.

### 5. Long Multi-Biome Stages (`650–1,400 m+`) & Streaming Endless
- Preserve **all 12 exact `stageId` keys** (`tt_01_proving_grounds`..`tt_12_*`) so existing stars/records/leaderboards stay intact.
- Expand lengths from `115–165 m` → **`650 m` (Stage 1) up to `1,400 m` (Stage 12)** across **7 distinct biomes**:
  - `countryside`, `timber_gorge`, `arctic_ice`, `desert_dunes`, `mudflat_ridge`, `moon_low_g` (`gravity: 300`, giant flip arcs — Stages 7 & 12), `quarry_volcano`.
- **Streaming Endless Adventure:** Deterministic `50 m` (`1,200 px`) chunks generated ahead (`chassis.x + 1,600 px`) and pruned behind (`chassis.x - 1,400 px`), rotating biomes every `250 m` with escalating hill steepness, guaranteed Fuel Cans, powerups, and milestones.

### 6. In-World Signifiers, PB Flag & Ghost Delta
- **Best Distance Flag:** Plant an iconic checkered/ochre **PB Flag** right on the terrain at your `bestEndlessMeters` (Endless) or finish/split markers (Campaign) — crossing it triggers a crisp popup & fanfare!
- **Distance Signs:** Terrain markers every `100 m` + start gantry + animated finish arch.
- **Ghost Racer & Storage (`rule 10` compliant):**
  - Store signed-in ghosts in IndexedDB (`src/lib/platform/storage/replay-db.ts`) with `schemaVersion` + `owner` scoping, cleared on logout.
  - Store guest ghosts strictly in owner-scoped ephemeral `sessionStorage` with in-memory fallback when storage getters throw or hit quota.
  - Render translucent PB ghost rig + subtle HUD delta badge (`-1.2s` / `+0.8s`).

### 7. Economy, `TorqueSaveV2` & Server Anti-Cheat (`rules 10, 13, 14`)
- Reuse `#lib/platform/progression/economy.js` and `GameServerPlugin.computeAndApplyRunReward` / `validatePurchase` (`src/lib/server/games/types.ts`).
- **Save v1 → v2 migration:** Preserve `stageRecords`, `bestEndlessMeters`, `unlockedVehicles`, `settings`; add `wallet`, per-vehicle `upgrades` (`0..5`), `recentPurchaseIds` (bounded FIFO of `30`), and `controls.touchMode` (`auto` | `always` | `off`). Handle storage denial/quota cleanly with owner-scoped in-memory fallback.
- **Anti-cheat bounds (`rules.ts` + `torque-trials-plugin.ts`):**
  - Raise `TORQUE_MAX_ENDLESS_METERS` to `10_000`; update `computeMaxPlausibleMeters` for Turbo + upgraded speeds (`~95 m/s` sustained cap + generous safety margin).
  - Add `computeMaxPlausibleRunCoins(durationMs, meters, flips, powerupsUsed)` cap inside `computeAndApplyRunReward`.
  - Enforce idempotent `purchaseId` (`PURCHASE_ID_REGEX`), exact server cost curves, rank cap `5`, and server-authoritative `wallet`/`upgrades` inside `mergeStates`.
  - Preserve HMAC-SHA256 `runToken` validation via `createRankedRun`.

### 8. Dynamic Audio, Day/Night Flat UI & Accessibility (`rules 07, 08`)
- **Dynamic Audio (`torque-audio.ts`):**
  - Modulate `engine_idle_loop` & `engine_rev_loop` continuously with `platformAudio.updateLoopParams('torque-trials', cue, { volume, playbackRate })` (plus subtle gear-shift pop at RPM thresholds & airtime free-rev!).
  - Zero-download `platformAudio.playSynthTone` cues for: coin pickup (ascending combo pitch!), fuel glug/chime, low-fuel double beep, **turbo ignite**, **magnet hum/pulse**, **shield absorb clang**, **eco-fuel chime**, **PB flag fanfare**, **upgrade buy chime**, **out-of-fuel sputter**, and **milestone chime**.
  - Respect background hidden silence, WebKit unlock recovery after interruption, explicit pause ducking, and post-exit cancellation ownership (delayed cue after exit stays silent & uncached).
- **UI & Controls (`torque-ui.ts` + `torque-garage.ts`):**
  - **Flat Hairline Hierarchy (`rule 07`):** Structure Garage, Settings, and Summary panels cleanly on open surfaces using `border-t` / `divide-y` hairlines (no nested bordered card-inside-card clutter!), Day/Night `--ka-*` tokens, and Torque Trials' terracotta ochre accent.
  - **Keyboard & Focus Safety (`rule 02, 08`):** Pause on **`P`** / Shell Pause (leave **`Escape`** free for browser fullscreen exit!). Call `e.currentTarget.blur()` on every clicked button. Non-passive `wheel` & `contextmenu` suppression + `touch-action: none` + `user-select: none` on `stageEl`.
  - **Touch Controls (`rule 08`):** Auto-show tactile Gas/Brake pedals after real `pointerType === 'touch'` events (with explicit `Auto / Always / Off` setting in menu); compact keycap hint bar for desktop keyboard players.
  - **Reduced Motion & A11y (`rule 08`):** Respect `prefers-reduced-motion: reduce` (dampen screen shake, speed lines, pulsing overlays); full ARIA roles (`dialog`, `alert`, `aria-live="polite"`), keyboard tab navigation, WCAG AA contrast in both Day and Night modes.

## Task List Summary

Detailed tasks, acceptance criteria, and verification commands live in [torque-trials-hill-climb-todo.md](file:///Users/saswatranjan/saswat-workspace/projects/Sidequest/tasks/torque-trials-hill-climb-todo.md):

- **Phase 1 — Speed, Smooth Hills & Core Modularity:** Tasks 1–3 + Checkpoint 1
- **Phase 2 — Coins, Fuel, Powerups & Stunts:** Tasks 4–7 + Checkpoint 2
- **Phase 3 — Long Multi-Biome Stages (`650–1,400 m+`) & Streaming Endless:** Tasks 8–9 + Checkpoint 3
- **Phase 4 — `TorqueSaveV2`, Economy, Owner-Scoped Ghosts & Server Anti-Cheat:** Tasks 10–12 + Checkpoint 4
- **Phase 5 — Biome Visuals, Driver/Coils, PB Flag, Dynamic Audio & Flat HUD/Garage:** Tasks 13–16 + Checkpoint 5
- **Phase 6 — Lifecycle Hardening, Full E2E, Perf/Leak Audit & Rule 12 Gate:** Tasks 17–19 + Final Checkpoint

## Risks and Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| **Fuel soft-locks** on steep hills | High | Automated Vitest reachability test across all 12 stages + seeded Endless chunks guaranteeing every Fuel Can gap ≤ rank-0 `buggy_mk1` reach with margin. |
| **High-speed wheel snagging or tunneling** | High | Smooth harmonic terrain (`~40 px` step), clamped impulse response, high-speed ramp/crest unit tests, optional `6` substeps only if benchmarked. |
| **Powerups trivializing fuel or anti-cheat** | Med | Magnet ignores Fuel Cans; Turbo/Eco durations capped and bounded in `computeMaxPlausibleMeters` & `computeMaxPlausibleRunCoins`. |
| **Long tracks (`35,000+ px`) or Endless memory growth** | Med | O(log n) binary-search lookup, strict viewport culling, zero-GC pools/scratch structs, and Endless chunk pruning behind camera. |
| **Save migration / ghost storage breaks** | High | Keep exact `stageId`s, non-destructive v1→v2 migration, schema-versioned owner-scoped ghosts (`replay-db.ts` signed-in / `sessionStorage` + in-memory fallback guest). |
| **Oversized files (> 500L)** | Med | Split `simulation.ts` → `upgrades.ts`, `pickups.ts`, `stunts.ts`, `terrain-gen.ts`; split renderer → `torque-biomes.ts`, `torque-garage.ts`, `torque-input.ts`, `torque-ghost.ts`. |
| **Audio/lifecycle leaks on rapid exit or error** | High | Test delayed cue after exit, mount-abort race, failure after first frame, resize failure, and `5×` SPA enter/exit leak check (`performance-audit`). |

## Open Questions (Confirm or Say "Go With Defaults")

1. **Upgrades scope:** Per-vehicle (`engine`, `suspension`, `tyres`, `fuel` per rig — **default**) or shared globally across all 4 rigs?
2. **Vehicle unlocks:** Keep star milestones + add optional coin unlock (**default**), or stars-only?
3. **Powerup activation:** Auto-activate immediately on pickup (**default**, best for 2-pedal mobile flow) or hold `Space` to manually trigger stored Turbo?
4. **Moon Low-G biome:** Stages 7 & 12 inside Campaign (**default**) or separate bonus/Endless biome only?
5. **Campaign length:** **`650–1,400 m`** (`35–85 s` per stage — **default**) or even longer (`1,000–2,000 m+`)?
