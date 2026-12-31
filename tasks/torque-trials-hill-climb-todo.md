# Task Breakdown: Torque Trials — Finest Hill Climb Racing Overhaul

Companion plan: [torque-trials-hill-climb-plan.md](file:///Users/saswatranjan/saswat-workspace/projects/Sidequest/tasks/torque-trials-hill-climb-plan.md)

Every task follows `.agent/rules/00–14` (`02` lifecycle, `03` zero-GC, `04` Canvas2D/DPR, `07` flat hairline Day/Night UI, `08` input/audio/mobile/a11y, `10` storage/anti-cheat, `12` verification gates), `fix-jitter-lag`, and `performance-audit`.

---

## Phase 1: Speed, Smooth Hills & Core Modularity

### Task 1: Add upgrade definitions and overhaul speed/torque curve
**Description:** Create pure `upgrades.ts` defining `engine`, `suspension`, `tyres`, and `fuel` upgrade tracks (ranks `0..5`), stat multipliers, cost curves, powerup duration scaling, and `computeEffectiveVehicle(base, ranks)`. Re-tune `vehicles.ts`, `constants.ts`, and `types.ts` so starter `buggy_mk1` climbs briskly and hits `>= 760 px/s` (`~114 km/h`) at rank 0 and `~1,040 px/s` (`~156 km/h`) at rank 5.

**Acceptance criteria:**
- [ ] Pure `upgrades.ts` exports tracks, cost curve, max rank (`5`), and `computeEffectiveVehicle` with zero DOM/rendering imports.
- [ ] Types define biomes, pickups, 4 powerups (`turbo`, `magnet`, `shield`, `eco_fuel`), stunt breakdown, and `out_of_fuel` phase cleanly with zero `any`.
- [ ] `constants.ts` and `vehicles.ts` stay concise (`< 300L`).

**Verification:**
- [ ] `npx vitest run tests/unit/torque-trials/upgrades.test.ts`
- [ ] `npm run check`

**Dependencies:** None

**Files likely touched:**
- `src/lib/games/torque-trials/game/upgrades.ts` (new)
- `src/lib/games/torque-trials/game/constants.ts`
- `src/lib/games/torque-trials/game/vehicles.ts`
- `src/lib/games/torque-trials/game/types.ts`
- `tests/unit/torque-trials/upgrades.test.ts` (new)

**Estimated scope:** Medium (5 files)

---

### Task 2: Build smooth rolling hill generator and O(log n) terrain queries
**Description:** Create pure `terrain-gen.ts` sampling smooth harmonic/sinusoidal Hill Climb terrain (`~40 px` spacing) across 7 biome profiles (`countryside`, `timber_gorge`, `arctic_ice`, `desert_dunes`, `mudflat_ridge`, `moon_low_g`, `quarry_volcano`) with ravine/bridge carving, seesaws, and ramps. Upgrade `terrain.ts` `querySurfaceAt` and `getTerrainFloorY` from linear full scans to binary-search / bounded-window lookup.

**Acceptance criteria:**
- [ ] Deterministically generates smooth monotonically-increasing `x` terrain slices (no vertex spikes outside carved gorges).
- [ ] Binary-search lookup in `terrain.ts` matches legacy results within `1e-4 px` with zero per-frame allocations.
- [ ] High-speed crest/ramp traversal causes zero snagging or vertical tunneling.

**Verification:**
- [ ] `npx vitest run tests/unit/torque-trials/terrain.test.ts`
- [ ] `npm run check`

**Dependencies:** Task 1

**Files likely touched:**
- `src/lib/games/torque-trials/game/terrain-gen.ts` (new)
- `src/lib/games/torque-trials/game/terrain.ts`
- `tests/unit/torque-trials/terrain.test.ts`

**Estimated scope:** Medium (3 files)

---

### Task 3: Tune punchy drive/air/driver physics & widen camera speed/zoom feel
**Description:** Update `simulation.ts` drive torque curve (full low/mid-end pull + smooth high-end roll-off), mid-air pitch responsiveness, landing squash/hitstop trigger, and spring-damped **driver helmet bobble** state (`headAngle`, `headAngVel`, `neckDanger`). Update `torque-canvas.ts` camera tracking to remove the cramped `targetY` `[220, 440]` clamp, widen dynamic zoom (`1.0 → 0.62`), and add crisp velocity look-ahead using `1 - Math.exp(-k * dt)`.

**Acceptance criteria:**
- [ ] `buggy_mk1` climbs steep 28–35° slopes smoothly, hits `>= 720 px/s` on flat ground, and executes clean front/back flips mid-air.
- [ ] Camera frames steep peaks and deep valleys without clipping the rig, zooming out smoothly on speed & airtime.
- [ ] Zero per-frame GC allocations in physics and camera loops (`rule 03`, `fix-jitter-lag`).

**Verification:**
- [ ] `npx vitest run tests/unit/torque-trials/simulation.test.ts`
- [ ] `npm run check`

**Dependencies:** Task 1, Task 2

**Files likely touched:**
- `src/lib/games/torque-trials/game/simulation.ts`
- `src/lib/games/torque-trials/renderer/torque-canvas.ts`
- `tests/unit/torque-trials/simulation.test.ts`

**Estimated scope:** Medium (3 files)

### Checkpoint 1: After Tasks 1–3
- [ ] `npx vitest run tests/unit/torque-trials/` passes
- [ ] `npm run check` clean (0 errors, 0 warnings)
- [ ] Rig feels fast, responsive, buoyant, and camera handles tall hills smoothly

---

## Phase 2: Coins, Fuel, Powerups & Stunt Bonuses

### Task 4: Create pure pickups, fuel & powerups module (`pickups.ts`)
**Description:** Add pure `pickups.ts` managing tiered **Coins** (`5`, `25`, `100`, `500`), **Fuel Cans** (`+100` tank), and **4 Powerups**:
- `turbo` (`4.5 s`: +40% torque/top speed, free fuel burn)
- `magnet` (`8.0 s`: pulls nearby coins `~260 px` radius — NOT Fuel Cans)
- `shield` (`10.0 s` / 1-hit rollcage saving one roof-bonk or barrel blast)
- `eco_fuel` (`8.0 s`: instant `+25%` top-up + zero drain)

Include deterministic hill-hugging / jump-arc coin spawners, guaranteed reachable Fuel Can intervals (`80–95 m`), non-overlapping powerup placement, and zero-alloc collection + magnet pull helpers.

**Acceptance criteria:**
- [ ] Coins follow terrain curves/jump arcs (never buried underground) and powerups never overlap Fuel Cans.
- [ ] Magnet pulls coins smoothly toward chassis position without allocating objects or pulling Fuel Cans.
- [ ] Fuel Can spacing invariant helper passes for rank-0 `buggy_mk1`.

**Verification:**
- [ ] `npx vitest run tests/unit/torque-trials/pickups.test.ts`
- [ ] `npm run check`

**Dependencies:** Task 2

**Files likely touched:**
- `src/lib/games/torque-trials/game/pickups.ts` (new)
- `src/lib/games/torque-trials/game/types.ts`
- `tests/unit/torque-trials/pickups.test.ts` (new)

**Estimated scope:** Medium (3 files)

---

### Task 5: Create pure stunt bonus & milestone module (`stunts.ts`)
**Description:** Extract stunt detection into pure `stunts.ts`: **Air Time** bonus (`>= 0.75 s`), **Wheelie** duration bonus (`>= 1.2 s`), distinct **Backflip / Frontflip** with combo multipliers, **Neck-Flip** danger state, **Distance Milestones** (`100 m`, `250 m`, `500 m`, `750 m`, `1,000 m`, ...), and **Best Distance** flag trigger.

**Acceptance criteria:**
- [ ] Pure deterministic logic with zero DOM/rendering imports and zero allocations inside `step()`.
- [ ] Tracks per-category bonus breakdown (`pickupCoins`, `airCoins`, `flipCoins`, `wheelieCoins`, `milestoneCoins`, `stageBonusCoins`).
- [ ] Fires one-shot `bestDistanceCrossed` event when beating prior record (`> 0 m`).

**Verification:**
- [ ] `npx vitest run tests/unit/torque-trials/stunts.test.ts`
- [ ] `npm run check`

**Dependencies:** Task 1

**Files likely touched:**
- `src/lib/games/torque-trials/game/stunts.ts` (new)
- `src/lib/games/torque-trials/game/types.ts`
- `tests/unit/torque-trials/stunts.test.ts` (new)

**Estimated scope:** Medium (3 files)

---

### Task 6: Integrate coins, fuel drain, Out-of-Fuel save/fail & powerups into `simulation.ts`
**Description:** Wire `upgrades.ts`, `pickups.ts`, and `stunts.ts` into `simulation.ts` while decomposing it cleanly **under 500 lines** (functions `<= 75L`). Implement fuel drain (base + throttle × biome ÷ fuel upgrade), zero drain during `turbo`/`eco_fuel`, **Out-of-Fuel coasting** (allows rolling onto a Fuel Can to recover!), `'out_of_fuel'` fail state, Shield absorbing one roof-bonk or barrel blast upright, and low-fuel warning event (`< 25%`).

**Acceptance criteria:**
- [ ] `simulation.ts` is **< 500 lines** and every function is `<= 75 lines`.
- [ ] Shield absorbs exactly one roof impact or barrel explosion and bounces rig safely upright with spark event.
- [ ] Turbo boosts torque/top speed without draining fuel; Magnet pulls coins; Eco Fuel tops up `+25%` and pauses drain.
- [ ] Empty fuel cuts throttle, permits coasting rescue onto a Fuel Can, and otherwise ends as `'out_of_fuel'` keeping earned coins & distance.

**Verification:**
- [ ] `npx vitest run tests/unit/torque-trials/`
- [ ] `npm run check`

**Dependencies:** Task 3, Task 4, Task 5

**Files likely touched:**
- `src/lib/games/torque-trials/game/simulation.ts`
- `src/lib/games/torque-trials/game/types.ts`
- `tests/unit/torque-trials/simulation.test.ts`

**Estimated scope:** Medium (3 files)

---

### Task 7: Add powerup/fuel/coin unit stress tests (zero-alloc & long-run invariants)
**Description:** Write focused deterministic tests covering 10-minute high-speed runs, simultaneous powerups (Turbo + Magnet + Shield), fuel coasting save right at `0%`, backflip combo chaining under `moon_low_g` gravity, and verifying `simulation.step` performs reliably across `FIXED_DT = 1/60` with zero `NaN`/`Infinity` poses.

**Acceptance criteria:**
- [ ] Tests prove all 4 powerups expire cleanly, never leak negative timers, and reset properly on `loadStage`/`respawnAtCheckpoint`.
- [ ] Zero `NaN` / `Infinity` chassis/wheel/helmet coordinates over extended seeded runs.
- [ ] Fuel rescue right after hitting `0%` restores throttle cleanly.

**Verification:**
- [ ] `npx vitest run tests/unit/torque-trials/simulation.test.ts tests/unit/torque-trials/pickups.test.ts`

**Dependencies:** Task 6

**Files likely touched:**
- `tests/unit/torque-trials/simulation.test.ts`
- `tests/unit/torque-trials/pickups.test.ts`

**Estimated scope:** Small (2 files)

### Checkpoint 2: After Tasks 4–7
- [ ] All Torque Trials unit tests pass
- [ ] `simulation.ts` line count `< 500`
- [ ] `npm run check` clean

---

## Phase 3: Long Multi-Biome Stages & Streaming Endless

### Task 8: Expand all 12 Campaign stages to 650–1,400 m+ across 7 biomes
**Description:** Rebuild all 12 stages in `stages.ts` using `terrain-gen.ts` + `pickups.ts`, keeping **exact existing `stageId` keys** (`tt_01_proving_grounds`..`tt_12_*`). Scale Stage 1 from `115 m` → **`~650 m`** up to Stage 12 at **`~1,400 m`** across `countryside`, `timber_gorge`, `arctic_ice`, `desert_dunes`, `mudflat_ridge`, `moon_low_g` (`gravity: 300`, Stages 7 & 12), and `quarry_volcano`. Place coins, guaranteed Fuel Cans, powerups, checkpoints, bridges, seesaws, and ramps; recalibrate `parTimeSec` & `goldTimeSec`.

**Acceptance criteria:**
- [ ] Every stage preserves its exact `stageId` and measures `650 m` to `1,450 m` (`finishX - spawn[0] >= 15,600 px`).
- [ ] All 7 biomes are playable with distinct gravity/traction/terrain rhythm.
- [ ] Automated invariant test confirms no consecutive Fuel Can gap exceeds safe rank-0 `buggy_mk1` reachability on any stage.

**Verification:**
- [ ] `npx vitest run tests/unit/torque-trials/terrain.test.ts tests/unit/torque-trials/pickups.test.ts`
- [ ] `npm run check`

**Dependencies:** Task 2, Task 4, Task 6

**Files likely touched:**
- `src/lib/games/torque-trials/game/stages.ts`
- `tests/unit/torque-trials/terrain.test.ts`

**Estimated scope:** Small (2 files)

---

### Task 9: Implement true streaming Endless Adventure with biome rotation & pruning
**Description:** Upgrade Endless mode inside `terrain-gen.ts` / `simulation.ts` to stream deterministic `50 m` (`1,200 px`) chunks ahead of `chassis.x + 1,600 px` and prune old vertices, props, coins, fuel cans, and powerups behind `chassis.x - 1,400 px`. Rotate biomes every `250 m`, escalate hill steepness gradually, and place guaranteed Fuel Cans + varied powerups on every cycle.

**Acceptance criteria:**
- [ ] Simulated Endless run past `2,500 m` keeps terrain vertex & pickup arrays strictly bounded (zero unbounded growth).
- [ ] Identical seed yields identical terrain, coins, fuel cans, and powerups across chunks.
- [ ] Biome rotation helper returns smooth biome IDs at every distance threshold.

**Verification:**
- [ ] `npx vitest run tests/unit/torque-trials/terrain.test.ts tests/unit/torque-trials/simulation.test.ts`
- [ ] `npm run check`

**Dependencies:** Task 6, Task 8

**Files likely touched:**
- `src/lib/games/torque-trials/game/terrain-gen.ts`
- `src/lib/games/torque-trials/game/simulation.ts`
- `tests/unit/torque-trials/terrain.test.ts`

**Estimated scope:** Medium (3 files)

### Checkpoint 3: After Tasks 8–9
- [ ] All 12 Campaign stages `>= 650 m` with guaranteed Fuel Can spacing
- [ ] Endless streams past `2,500 m` with bounded memory
- [ ] `npm run check` and `npx vitest run tests/unit/torque-trials/` pass

---

## Phase 4: `TorqueSaveV2`, Economy, Owner-Scoped Ghosts & Server Anti-Cheat

### Task 10: Migrate save schema to `TorqueSaveV2` & update `rules.ts` / `scores.ts`
**Description:** Upgrade `progression/save.ts` to `schemaVersion: 2` adding `wallet` (`xp`, `level`, `coins`, `lifetimeCoins` via `#lib/platform/progression/economy.js`), per-vehicle `upgrades` (`0..5`), `recentPurchaseIds` (bounded FIFO of `30`), and `settings.touchMode` (`'auto' | 'always' | 'off'`). Preserve all v1 progress non-destructively (`stageRecords`, `bestEndlessMeters`, `unlockedVehicles`, `settings`). Update `rules.ts` with `computeMaxPlausibleMeters` (accounting for Turbo + upgraded speeds) and `computeMaxPlausibleRunCoins`.

**Acceptance criteria:**
- [ ] Any valid v1 payload migrates cleanly without losing stars, best times, `bestEndlessMeters`, or unlocked rigs.
- [ ] Corrupt/tampered payloads recover cleanly; upgrade ranks clamp to `0..5`; `recentPurchaseIds` stays bounded at `30`.
- [ ] `scores.ts` includes bounded coin/stunt/powerup run telemetry without exposing secrets or exceeding size caps.

**Verification:**
- [ ] `npx vitest run tests/unit/torque-trials/progression.test.ts`
- [ ] `npm run check`

**Dependencies:** Task 1, Task 8

**Files likely touched:**
- `src/lib/games/torque-trials/progression/save.ts`
- `src/lib/games/torque-trials/progression/scores.ts`
- `src/lib/games/torque-trials/game/rules.ts`
- `tests/unit/torque-trials/progression.test.ts`

**Estimated scope:** Medium (4 files)

---

### Task 11: Add rule-10 compliant owner-scoped ghost persistence (`torque-ghost.ts`)
**Description:** Extract ghost loading/saving into `renderer/torque-ghost.ts` following `.agent/rules/10-security-and-scores.md`:
- Signed-in users: store schema-versioned ghosts (`{ schemaVersion: 1, stageId, bestTimeSec, samples }`) in IndexedDB via `src/lib/platform/storage/replay-db.ts` (cleared on logout!).
- Guests: store ephemeral schema-versioned ghosts strictly in owner-scoped `sessionStorage` with in-memory tab fallback when storage getters throw or hit quota.
- Guard all reads/writes/removals and cap replay length strictly.

**Acceptance criteria:**
- [ ] Zero `localStorage` usage; guest vs signed-in ghosts stay strictly isolated by `owner`.
- [ ] Handles denied storage getters, quota errors, and corrupt/old payloads without throwing.
- [ ] Unit tests cover denied storage, quota errors, owner isolation, and schema validation.

**Verification:**
- [ ] `npx vitest run tests/unit/torque-trials/ghost.test.ts`
- [ ] `npm run check`

**Dependencies:** Task 10

**Files likely touched:**
- `src/lib/games/torque-trials/renderer/torque-ghost.ts` (new)
- `tests/unit/torque-trials/ghost.test.ts` (new)

**Estimated scope:** Small (2 files)

---

### Task 12: Wire server-authoritative coins & upgrades in `torque-trials-plugin.ts`
**Description:** Implement `computeAndApplyRunReward` and `validatePurchase` on `src/lib/server/games/torque-trials-plugin.ts` using `#lib/platform/progression/economy.js`. Update `validateScore` bounds for `TORQUE_MAX_ENDLESS_METERS = 10_000` and Turbo/upgrade speed caps, reject fabricated coin spikes via `computeMaxPlausibleRunCoins`, handle idempotent `purchaseId` replays (`duplicate: true`), and keep `wallet`/`upgrades` strictly server-authoritative during `mergeStates`.

**Acceptance criteria:**
- [ ] `computeAndApplyRunReward` awards bounded coins/XP and rejects impossible coin totals.
- [ ] `validatePurchase` handles upgrade purchases (`engine`, `suspension`, `tyres`, `fuel`) and optional coin vehicle unlocks atomically with idempotent `purchaseId` replay (`400`/`409` on invalid/insufficient/maxed).
- [ ] `mergeStates` never lets untrusted client payloads inflate `wallet` or `upgrades`.

**Verification:**
- [ ] `npx vitest run tests/unit/server/torque-trials-plugin.test.ts` (or matching plugin test path)
- [ ] `npm run check`

**Dependencies:** Task 10

**Files likely touched:**
- `src/lib/server/games/torque-trials-plugin.ts`
- `src/lib/games/torque-trials/game/constants.ts`
- `tests/unit/torque-trials/torque-trials-plugin.test.ts` (or matching server test path)

**Estimated scope:** Medium (3 files)

### Checkpoint 4: After Tasks 10–12
- [ ] v1 → v2 save migration, ghost storage failure, and server anti-cheat/purchase tests all pass
- [ ] `npm run check` clean

---

## Phase 5: Biome Visuals, Driver/Coils, PB Flag, Dynamic Audio & Flat HUD/Garage

### Task 13: Add coin/fuel/powerup SVG sprites & biome palette module (`torque-biomes.ts`)
**Description:** Add crisp non-neon SVG sprites in `svg-sprites.ts` for `pickup_coin_bronze`, `pickup_coin_silver`, `pickup_coin_gold`, `pickup_coin_gem`, `pickup_fuel_can`, `powerup_turbo`, `powerup_magnet`, `powerup_shield`, and `powerup_eco_fuel`. Create `renderer/torque-biomes.ts` holding Day/Night-aware palettes (sky gradient, far/mid parallax ridges, soil/top-surface colors, tuft/rock props, ambient clouds/stars) for all 7 biomes — zero neon blue-slate slop.

**Acceptance criteria:**
- [ ] Every sprite renders cleanly with proper `dispose()` bitmap cleanup on teardown.
- [ ] All 7 biomes have harmonious Day and Night palettes matching `--ka-*` design tokens.
- [ ] No new external asset downloads required (keep `ASSET_LICENSES.md` clean).

**Verification:**
- [ ] `npm run check && npx eslint src/lib/games/torque-trials/renderer/`

**Dependencies:** Task 4, Task 8

**Files likely touched:**
- `src/lib/games/torque-trials/renderer/assets/svg-sprites.ts`
- `src/lib/games/torque-trials/renderer/torque-biomes.ts` (new)

**Estimated scope:** Small (2 files)

---

### Task 14: Upgrade Canvas rendering (coils, driver bobble, PB flag, powerup auras, beacons, culling)
**Description:** Polish `torque-canvas.ts` (`< 500L`) with:
- Dynamically stretched/compressed **coilover springs** between chassis mounts & wheel hubs.
- Spring-damped **driver helmet bobble** + amber ground-proximity warning flash.
- Surface-specific **particles** (mud splatter, snow puffs, gravel dust, exhaust flames, shield sparks) + translucent **PB Ghost rig**.
- **In-world signifiers**: start gate, `100 m` distance signs, planted **Best Distance PB Flag**, animated finish arch, bobbing pickups + active **powerup aura rings** (magnet pulse, shield dome, eco shimmer, turbo flame), high-speed wind streaks, and pulsing low-fuel vignette (respecting `prefers-reduced-motion`).
- Strict viewport culling, cached gradients outside RAF, and zero per-frame allocations (`rule 03`, `rule 04`).

**Acceptance criteria:**
- [ ] `torque-canvas.ts` is **< 500 lines**, respects `getCappedDevicePixelRatio()` (desktop `<= 2`, mobile `<= 1.5`), and allocates zero objects/gradients/Path2Ds inside `render()`.
- [ ] All terrain, props, pickups, and signs are viewport-culled for silky 60+ FPS on `1,400 m` stages.
- [ ] Reduced-motion mode suppresses intense shake, wind streaks, and aggressive pulsing.

**Verification:**
- [ ] `npm run check && npx eslint src/lib/games/torque-trials/renderer/`

**Dependencies:** Task 3, Task 6, Task 11, Task 13

**Files likely touched:**
- `src/lib/games/torque-trials/renderer/torque-canvas.ts`

**Estimated scope:** Small (1 file)

---

### Task 15: Upgrade dynamic RPM audio, powerup cues & post-exit cancellation safety
**Description:** Upgrade `torque-audio.ts` to continuously call `platformAudio.updateLoopParams('torque-trials', cue, { volume, playbackRate })` so `engine_idle_loop` and `engine_rev_loop` crossfade and pitch-shift smoothly with wheel RPM, load, airtime free-rev, and out-of-fuel sputter. Add zero-download `platformAudio.playSynthTone` cues for coins (combo pitch climb!), fuel glug, low-fuel double beep, `turbo` ignite, `magnet` chime, `shield` absorb clang, `eco_fuel` chime, `bestDistance` fanfare, upgrade buy chime, and milestone chime. Verify ownership guards prevent delayed cues from playing/caching after exit (`rule 02`, `rule 08`, `rule 12`).

**Acceptance criteria:**
- [ ] Engine pitch visibly climbs on Gas/airtime/Turbo and drops on lift-off or empty fuel.
- [ ] All cues/loops silence immediately on hidden tab, pause, mute, crash, out-of-fuel, finish, or `destroy()`.
- [ ] Delayed preload/cue completing after `destroy()` stays silent and uncached.

**Verification:**
- [ ] `npm run check && npx eslint src/lib/games/torque-trials/renderer/torque-audio.ts`

**Dependencies:** Task 6

**Files likely touched:**
- `src/lib/games/torque-trials/renderer/torque-audio.ts`

**Estimated scope:** Small (1 file)

---

### Task 16: Redesign flat-hairline HUD, active Powerup pills, off-screen Fuel Beacon & Garage UI
**Description:** Upgrade `torque-ui.ts` and extract `renderer/torque-garage.ts` (both `< 500L`) following `.agent/rules/07-svelte-ui.md` and `08`:
- **HUD:** Compact Fuel bar (pulsing `< 25%`), Coins counter, Distance/Progress bar (transform `scaleX`), **Speed (`km/h`) + compact RPM arc**, **PB delta badge** (`-1.2s`/`+0.8s`), **active Powerup timer pills** (CSS `scaleX`), **off-screen Fuel Can arrow beacon** (`FUEL 35m →`), and Pause button.
- **Controls:** Tactile Gas/Brake pedals with dual hints (`BRAKE / BACK`, `GAS / LEAN`); auto-show after real `pointerType === 'touch'` event, with `Auto / Always / Off` touch toggle in menu. Call `.blur()` on every clicked button!
- **Flat-Hairline Garage & Summary:** Zero nested bordered card-inside-card boxes (use open canvas + `border-t` / `divide-y` hairlines). Show live rig stat bars + **upgrade delta previews** (`Engine`, `Suspension`, `Tyres`, `Fuel` ranks `0..5`), Biome/Length tags on Campaign stages, and full **Run Summary** (`STAGE CLEAR` / `OUT OF FUEL` / `CRASHED` with coin breakdown + 1-click `Retry` / `Garage` / `Next Stage`).
- Full ARIA labels (`role="dialog"`, `role="alert"`, `aria-live="polite"`), keyboard tab navigation, `prefers-reduced-motion`, and Day/Night `--ka-*` contrast.

**Acceptance criteria:**
- [ ] Zero viewport overflow at `390×844` portrait, landscape mobile, and `1280×720` desktop.
- [ ] Every clicked button calls `.blur()` immediately; WCAG AA contrast holds in both Day and Night modes.
- [ ] `torque-ui.ts` and `torque-garage.ts` stay `< 500L` each with throttled `~20 Hz` DOM updates (only mutating changed values).

**Verification:**
- [ ] `npm run check && npx eslint src/lib/games/torque-trials/renderer/`

**Dependencies:** Task 6, Task 10, Task 13, Task 14

**Files likely touched:**
- `src/lib/games/torque-trials/renderer/torque-garage.ts` (new)
- `src/lib/games/torque-trials/renderer/torque-ui.ts`

**Estimated scope:** Medium (2 files)

### Checkpoint 5: After Tasks 13–16
- [ ] `npm run check` and scoped ESLint clean
- [ ] Visual check confirms Day/Night flat-hairline HUD, Fuel/Beacon, Powerup pills, Coils, Driver bobble, PB Flag, Garage delta bars, and dynamic audio

---

## Phase 6: Lifecycle Hardening, Full E2E, Perf/Leak Audit & Final Gate

### Task 17: Split `torque-game.ts` (`< 500L`) & harden input/lifecycle/purchase wiring
**Description:** Extract input polling (`Keyboard`, `Gamepad`, real `pointerType === 'touch'` tracking, non-passive `wheel` & `contextmenu` suppression, `user-select: none`) into `renderer/torque-input.ts`. Update `torque-game.ts`:
- Leave **`Escape`** free for browser fullscreen exit (`rule 08`); bind pause to **`P`** and Shell Pause button.
- Wire `torque-ghost.ts`, Garage upgrades (local save for guests; idempotent `/api/games/torque-trials/purchase` for signed-in accounts), post-run reward sync, `'out_of_fuel'` save/submission, and `prefers-reduced-motion` detection.
- Harden mount/abort/destroy ownership so late asset/audio/save completions after unmount or replacement are ignored cleanly, and wrap `resize()` / callbacks in recovery `ctx.reportFailure?.(err)`.

**Acceptance criteria:**
- [ ] `torque-game.ts` is **< 500 lines** and `torque-input.ts` is clean & reusable within Torque Trials.
- [ ] `Escape` is NOT hijacked during active play; `P` toggles pause cleanly; `wheel` and `contextmenu` are blocked strictly on `stageEl`.
- [ ] Upgrading a rig immediately updates physics on next run and persists across reload.
- [ ] Safe idempotent `destroy()` cleans up RAF, observers, listeners, audio, sprites, renderer, and pending work.

**Verification:**
- [ ] `npm run check`
- [ ] `npx vitest run tests/unit/torque-trials/`

**Dependencies:** Task 9, Task 11, Task 12, Task 14, Task 15, Task 16

**Files likely touched:**
- `src/lib/games/torque-trials/renderer/torque-input.ts` (new)
- `src/lib/games/torque-trials/renderer/torque-game.ts`

**Estimated scope:** Medium (2 files)

---

### Task 18: Expand E2E, mobile DPR, fault-injection & 5× leak checks
**Description:** Upgrade `tests/e2e/torque-trials/torque-trials.spec.ts` to verify:
1. Guest entry → Stage 1 launch → Gas drives forward fast, Fuel drains, Coins increment, Pause (`P`) / Resume works.
2. Garage drawer opens, purchasing an upgrade spends coins and updates rank bar, persists across remount.
3. Endless mode starts cleanly with PB flag & Fuel/Powerup HUD.
4. Mobile `390×844` portrait + landscape layout (zero overflow, effective canvas DPR `<= 1.5` on DPR-3 emulation, desktop DPR `<= 2`).
5. `pointerType === 'touch'` auto-touch visibility + fine-pointer default behavior (`rule 08`, `rule 12`).
6. Lifecycle resilience: rapid exit during init, failure-after-first-frame/resize recovery UI, and `5×` `/` ↔ `/games/torque-trials` SPA enter/exit leak check (`performance-audit`).

**Acceptance criteria:**
- [ ] All Chromium E2E assertions pass with zero console errors and zero uncaught page errors.
- [ ] Cold-load & `5×` enter/exit heap/resource counts stay flat (no growing listeners, canvases, or loops).
- [ ] DPR caps (`1.5` mobile / `2.0` desktop) verified programmatically.

**Verification:**
- [ ] `npm run verify:game -- torque-trials --all-browsers --with-hub`

**Dependencies:** Task 17

**Files likely touched:**
- `tests/e2e/torque-trials/torque-trials.spec.ts`

**Estimated scope:** Small (1 file)

---

### Task 19: Hot-loop zero-GC audit, memory docs & final verification gate
**Description:** Run targeted grep audit across `src/lib/games/torque-trials/` confirming zero allocations (`{}`, `[]`, `.map`, `.filter`, spread, `new CanvasGradient`, `Path2D`) inside 60 Hz simulation or render hot loops, confirm every file is `< 500L` and every function `<= 75L`, record architectural decisions in `.agent/memory/decisions.md` and pitfalls fixed in `.agent/memory/known-issues.md`, and run final scoped + full verification gates (reporting exact commands, counts, warnings, and any unverified device/WebKit items honestly per `rule 12`).

**Acceptance criteria:**
- [ ] Zero hot-loop GC allocations, zero `any` / `@ts-ignore` / `eslint-disable`, every Torque Trials file `< 500L`.
- [ ] `npm run verify:game -- torque-trials` passes with 0 errors and 0 warnings.
- [ ] `.agent/memory/decisions.md` and `.agent/memory/known-issues.md` updated cleanly.

**Verification:**
- [ ] `npm run verify:game -- torque-trials`
- [ ] `npm run verify` (final check before commit/push)

**Dependencies:** Task 18

**Files likely touched:**
- `.agent/memory/decisions.md`
- `.agent/memory/known-issues.md`

**Estimated scope:** Small (2 files)

### Checkpoint: Complete
- [ ] All 19 tasks checked `[x]`
- [ ] `npm run verify:game -- torque-trials --all-browsers --with-hub` passed (or exact gaps noted honestly)
- [ ] `npm run verify` and `npm run build` clean; ready to commit & push
