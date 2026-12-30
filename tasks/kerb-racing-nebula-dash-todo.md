# Task Checklist: Kerb Racing & Nebula Dash Improvements

Plan document: [`tasks/kerb-racing-nebula-dash-plan.md`](./kerb-racing-nebula-dash-plan.md)

> **Execution contract:** Work strictly one task at a time (S/M scope, ≤ 5 files). Verify after each task, commit atomically, and do not advance past a checkpoint until every gate is green.

---

## Part A — Kerb Racing (`src/lib/games/kerb-racing/`)

### Phase A1: Integrity, Contracts & Frame-Pacing Fixes (P0)

#### Task 1: Resolve Free Play UI vs server `isTrackUnlocked` mismatch

**Description:** Align `LevelSelect.svelte` and `src/lib/server/games/kerb-racing-plugin.ts` on one explicit unlock policy (either Free Play allows all 6 circuits server-side, or `LevelSelect.svelte` displays locks and gates selection to match `isTrackUnlocked`). Default: honor `"All 6 circuits open in Free Play"` in Free Play while keeping Career/Progression medals intact.

**Acceptance criteria:**

- [ ] Selecting and finishing tracks 2–6 in Free Play no longer silently resets `selectedTrackId` to `club-circuit` or clamps `completedLaps` to `0`.
- [ ] Career progress medals and XP/coin awards still validate accurately on server reconciliation.

**Verification:**

- [ ] `npx vitest run tests/unit/kerb-racing/progression.test.ts tests/unit/server/kerb-racing-economy.test.ts`
- [ ] `npm run check`

**Dependencies:** None

**Files likely touched:**

- `src/lib/server/games/kerb-racing-plugin.ts`
- `src/lib/games/kerb-racing/ui/LevelSelect.svelte`
- `tests/unit/server/kerb-racing-economy.test.ts`
- `tests/unit/kerb-racing/progression.test.ts`

**Estimated scope:** Medium (4 files)

---

#### Task 2: Harden `kerb-racing-plugin.ts` anti-cheat & segment `boardKey`

**Description:** Multiply `getMinRunDurationMs` by `targetLaps` for `race-finish` submissions, tighten `getMinLapMs` per track using realistic par/curve bounds instead of `0.92` of top-gear speed, and split `boardKey` so forward/reverse and stock/tuned runs do not pollute the same leaderboard.

**Acceptance criteria:**

- [ ] Submitting a `race-finish` claiming `targetLaps: 10` on a 1-lap duration is rejected.
- [ ] Forged unrealistically fast laps below physical track bounds are rejected.
- [ ] Forward vs reverse and stock vs tuned boards are validated cleanly.

**Verification:**

- [ ] `npx vitest run tests/unit/server/kerb-racing-economy.test.ts tests/unit/kerb-racing/run-tokens.test.ts`
- [ ] `npm run check`

**Dependencies:** Task 1

**Files likely touched:**

- `src/lib/server/games/kerb-racing-plugin.ts`
- `src/lib/games/kerb-racing/progression/storage.ts`
- `src/lib/platform/game-catalog.ts`
- `tests/unit/server/kerb-racing-economy.test.ts`

**Estimated scope:** Medium (4 files)

---

#### Task 3: Flag rewound Time Trial laps & add wrong-way / off-track rules

**Description:** Track `lapRewound` in `session.ts` whenever Backspace rewind executes during Time Trial so rewound laps cannot unlock medals, overwrite PB ghosts, or submit to leaderboards. Add wrong-way heading detection with HUD banner and sustained `grass`/`gravel` corner-cut detection (lap invalidation in TT, warning/slowdown in Race).

**Acceptance criteria:**

- [ ] Using rewind marks the current Time Trial lap invalid for PB/ghost/medal/leaderboard submission; starting a fresh clean lap clears the flag.
- [ ] Driving backward past threshold displays a clear Wrong Way warning.
- [ ] Sustained off-track corner cutting triggers invalidation (TT) or brief penalty flag (Race).

**Verification:**

- [ ] `npx vitest run tests/unit/kerb-racing/race-session.test.ts tests/unit/kerb-racing/timing.test.ts`
- [ ] `npm run check`

**Dependencies:** Task 2

**Files likely touched:**

- `src/lib/games/kerb-racing/game/session.ts`
- `src/lib/games/kerb-racing/game/session-types.ts`
- `src/lib/games/kerb-racing/game/timing.ts`
- `src/lib/games/kerb-racing/ui/RaceHud.svelte`
- `tests/unit/kerb-racing/race-session.test.ts`

**Estimated scope:** Medium (5 files)

---

#### Task 4: Fix `handleNextLevel` double-restart, `particles.ts` damping & `RaceHud` `scaleX`

**Description:** Fix `KerbRacingApp.svelte:318-322` so Next Level loads the new track cleanly once (no stale track restart before `$effect`). Replace per-frame `pVel *= 0.95` in `particles.ts:247` with `Math.exp(-k * dt)` damping. Switch the tyre-heat bar in `RaceHud.svelte:404` from `style="width: ..."` to GPU-composited `transform: scaleX(...)`.

**Acceptance criteria:**

- [ ] Clicking Next Level transitions directly to the next circuit in a single mount.
- [ ] Particle velocity after 1 second matches within 1% at 60 Hz vs 120 Hz `dt`.
- [ ] Zero `width` style mutations on HUD progress bars during racing.

**Verification:**

- [ ] `npx vitest run tests/unit/kerb-racing/`
- [ ] `npm run check`

**Dependencies:** None _(can follow Task 3 cleanly)_

**Files likely touched:**

- `src/lib/games/kerb-racing/ui/KerbRacingApp.svelte`
- `src/lib/games/kerb-racing/renderer/particles.ts`
- `src/lib/games/kerb-racing/ui/RaceHud.svelte`
- `tests/unit/kerb-racing/renderer-disposal.test.ts`

**Estimated scope:** Medium (4 files)

---

#### Checkpoint A1: Kerb Racing P0 Fixes

- [ ] `npx vitest run tests/unit/kerb-racing/ tests/unit/server/kerb-racing-economy.test.ts` passes
- [ ] `npm run check` passes with 0 errors and 0 warnings

---

### Phase A2: Physics, AI Racecraft & Rendering Performance (P1)

#### Task 5: Replace launch velocity teleport & refine `brakeBias` / differential feel

**Description:** Replace the instant velocity jump in `session-ai.ts:163-167` (`20 m/s` player vs `0 m/s` AI) with a smooth timed traction-boost curve applied fairly to both player and AI, and fix the `wheelspin` > `standard` paradox. Make `brakeBias` continuous (instead of binary `> 0.5`) and widen tyre-heat grip distinction slightly so heat management matters.

**Acceptance criteria:**

- [ ] No car teleports from 0 to 72 km/h on lights-out; `standard` start never loses to poor `wheelspin` input.
- [ ] Continuous `brakeBias` smoothly shifts front/rear stability under braking.
- [ ] GT3, Drift, and V10 retain distinct tested acceleration/cornering envelopes.

**Verification:**

- [ ] `npx vitest run tests/unit/kerb-racing/vehicle-physics.test.ts tests/unit/kerb-racing/race-session.test.ts`
- [ ] `npm run check`

**Dependencies:** Task 3

**Files likely touched:**

- `src/lib/games/kerb-racing/game/session-ai.ts`
- `src/lib/games/kerb-racing/game/session-types.ts`
- `src/lib/games/kerb-racing/physics/vehicle.ts`
- `tests/unit/kerb-racing/vehicle-physics.test.ts`

**Estimated scope:** Medium (4 files)

---

#### Task 6: Upgrade AI racecraft (`aggression`, per-car line profiles & side-by-side radar)

**Description:** Wire the currently unused `AI_ROSTER.aggression` trait into overtaking/defensive aggressiveness. Build `RacingLineProfile` from actual car specs (`maxSpeed`, `latAccel`, `brakeDecel`) instead of hardcoded constants (`safeLatAccel: 14.5`, `maxStraightSpeed: 62`). Add side-by-side radar (`-2.5m..+2.5m`) and forward-obstacle braking so AI never merges blindly or stalls in packs.

**Acceptance criteria:**

- [ ] V10 AI uses higher corner/straight speeds than GT3 AI instead of braking identically early.
- [ ] AI checks cars overlapped between `0m` and `0.6m` and yields/brakes when boxed in.
- [ ] Full 12-car race completes without stuck-looping or excessive pile-ups.

**Verification:**

- [ ] `npx vitest run tests/unit/kerb-racing/ai-driver.test.ts tests/unit/kerb-racing/standings-and-collisions.test.ts`
- [ ] `npm run check`

**Dependencies:** Task 5

**Files likely touched:**

- `src/lib/games/kerb-racing/ai/racing-line.ts`
- `src/lib/games/kerb-racing/ai/driver.ts`
- `src/lib/games/kerb-racing/game/session.ts`
- `tests/unit/kerb-racing/ai-driver.test.ts`

**Estimated scope:** Medium (4 files)

---

#### Task 7: Car-following shadow frustum, shared contact-shadow, merged strips & Night prop fix

**Description:** Replace the whole-circuit shadow camera frustum (`viewport.ts:130-135`) with a texel-snapped car-following frustum (~60×60 m) for crisp vehicle shadows at 1024×1024. Share one contact-shadow `CanvasTexture` across all cars (`car-mesh.ts:29,311`). Merge kerb and DRS strips per material in `track-mesh.ts`, and update scenery material colors on runtime Day↔Night atmosphere override.

**Acceptance criteria:**

- [ ] Only 1 contact-shadow `CanvasTexture` is allocated for a 12-car grid.
- [ ] Track kerb/DRS draw calls drop significantly with zero visual gaps or disposal leaks.
- [ ] Toggling Day→Night atmosphere override updates braking boards, chevrons, and bollards immediately.

**Verification:**

- [ ] `npx vitest run tests/unit/kerb-racing/renderer-disposal.test.ts`
- [ ] `npm run check`

**Dependencies:** Task 4

**Files likely touched:**

- `src/lib/games/kerb-racing/renderer/viewport.ts`
- `src/lib/games/kerb-racing/renderer/car-mesh.ts`
- `src/lib/games/kerb-racing/renderer/track-mesh.ts`
- `src/lib/games/kerb-racing/renderer/scenery.ts`
- `tests/unit/kerb-racing/renderer-disposal.test.ts`

**Estimated scope:** Medium (5 files)

---

#### Task 8: Zero-alloc `timing.ts` snapshots & AI proximity smoke/skid FX

**Description:** Remove repeated `[...this.currentSectors]` array spreads on every 20 Hz telemetry read in `timing.ts:156-167` / `session.ts:522` (reuse pre-allocated arrays or copy into caller buffer). Emit bounded tire smoke/dust/sparks for nearby AI rivals inside `GameCanvas.svelte:213` without exceeding the existing particle pool.

**Acceptance criteria:**

- [ ] `LapTimer.readSnapshot(out)` allocates zero arrays inside hot sync calls.
- [ ] Nearby drifting/braking AI cars emit visible skid marks/smoke while respecting pool bounds and `prefers-reduced-motion`.

**Verification:**

- [ ] `npx vitest run tests/unit/kerb-racing/timing.test.ts tests/unit/kerb-racing/race-session.test.ts`
- [ ] `npm run check`

**Dependencies:** Task 7

**Files likely touched:**

- `src/lib/games/kerb-racing/game/timing.ts`
- `src/lib/games/kerb-racing/game/session.ts`
- `src/lib/games/kerb-racing/ui/GameCanvas.svelte`
- `tests/unit/kerb-racing/timing.test.ts`

**Estimated scope:** Medium (4 files)

---

#### Checkpoint A2a: Kerb Racing P1 Complete

- [ ] `npx vitest run tests/unit/kerb-racing/` passes
- [ ] `npm run check` and scoped ESLint pass with 0 errors

---

### Phase A3: Visuals, Audio, HUD & Touch Polish (P1–P2)

#### Task 9: Distinct car silhouettes, sky dome & biome-authentic track scenery

**Description:** Give `gt3`, `drift`, and `v10` visibly distinct procedural silhouettes in `car-mesh.ts` (open-wheel front/rear wings for V10, ducktail/drift coupe for S15, widebody splitter/wing for GT3) plus brake-disc glow and DRS flap animation. Add a lightweight sky dome/gradient + textured grass/gravel runoff in `materials.ts`, coastal water for `azure-bay`, alpine peaks for `stelvio-park`, and real palm frond crowns.

**Acceptance criteria:**

- [ ] All 3 car classes are instantly recognizable in chase camera and garage turntable.
- [ ] Day & Night skies show clean atmospheric gradient (no flat solid-color box).
- [ ] `azure-bay` and `stelvio-park` exhibit distinct biome silhouettes while staying within draw-call/disposal budgets.

**Verification:**

- [ ] `npx vitest run tests/unit/kerb-racing/renderer-disposal.test.ts`
- [ ] `npm run check`

**Dependencies:** Task 7

**Files likely touched:**

- `src/lib/games/kerb-racing/renderer/car-mesh.ts`
- `src/lib/games/kerb-racing/renderer/materials.ts`
- `src/lib/games/kerb-racing/renderer/scenery.ts`
- `src/lib/games/kerb-racing/renderer/viewport.ts`

**Estimated scope:** Medium (4 files)

---

#### Task 10: Off-road crunch, shift pop, car-to-car thud & per-car engine timbre

**Description:** Enhance `audio/sound-engine.ts` with distinct harmonic profiles per car (`gt3` deep rumble, `drift` turbo whine, `v10` high scream), filtered **grass/gravel off-track crunch**, gearshift pop/crackle, metallic car-to-car collision thud separate from barrier thud, DRS/slipstream wind rush, and rhythmic kerb thumps driven by `suspensionHeave`.

**Acceptance criteria:**

- [ ] Grass and gravel produce audible off-road crunch scaled by speed; asphalt stays clean.
- [ ] Car-to-car hits sound distinct from barrier hits; mute and volume sliders control all new nodes cleanly.
- [ ] Zero leaked Web Audio nodes on stop/unmount.

**Verification:**

- [ ] `npx vitest run tests/unit/kerb-racing/sound-engine.test.ts`
- [ ] `npm run check`

**Dependencies:** Task 5

**Files likely touched:**

- `src/lib/games/kerb-racing/audio/sound-engine.ts`
- `src/lib/games/kerb-racing/audio/types.ts`
- `tests/unit/kerb-racing/sound-engine.test.ts`

**Estimated scope:** Small-Medium (3 files)

---

#### Task 11: Live timing tower, directional minimap, analog touch steering & E2E coverage

**Description:** Add a compact toggleable live timing tower (top rivals + gap to car ahead/behind via real sector-interpolated gap math in `standings.ts`). Add directional heading chevron, DRS zone highlights, and reverse-start arrow to `Minimap.svelte`. Upgrade `TouchControls.svelte` L/R buttons to a smooth sliding-thumb steering pad so touch users can sweep across Left↔Right seamlessly. Expand E2E to finish a full multi-lap race into `RaceResults`, test Q/E shifting, and verify Day/Night override + reverse layout.

**Acceptance criteria:**

- [ ] Sliding a thumb across the touch steering pad transitions smoothly from `-1` → `0` → `+1` without dropped pointer capture.
- [ ] Minimap shows player heading arrow and DRS highlight segments accurately in both forward & reverse.
- [ ] Full multi-lap race completes into `RaceResults` cleanly in Playwright Chromium.

**Verification:**

- [ ] `npm run verify:game -- kerb-racing`

**Dependencies:** Tasks 6, 8, 9, 10

**Files likely touched:**

- `src/lib/games/kerb-racing/game/standings.ts`
- `src/lib/games/kerb-racing/ui/RaceHud.svelte`
- `src/lib/games/kerb-racing/ui/Minimap.svelte`
- `src/lib/games/kerb-racing/ui/TouchControls.svelte`
- `tests/e2e/kerb-racing/kerb-racing.spec.ts`

**Estimated scope:** Medium (5 files)

---

#### Checkpoint A2b: Kerb Racing Complete

- [ ] `npm run verify:game -- kerb-racing` exits 0 (`svelte-check`, Prettier, ESLint, Vitest, Playwright Chromium, `check:chunks`)
- [ ] Commit final Kerb Racing task before beginning Part B

---

## Part B — Nebula Dash (`src/lib/games/nebula-dash/`)

### Phase B1: P0 Correctness, Text Glyphs & Server Parity

#### Task 12: Fix Ultimate pooled bullet `spriteKey`/`specialTag` reset & `'hyper_beam'` union

**Description:** Update `spawnSpecialBullet()` (`game/weapon-specials.ts:44-76`) to explicitly reset `spriteKey`, `specialTag`, and any weapon-specific fields on every acquired pool slot so Ultimate projectiles never inherit stale visuals or triggers (`sonic_eraser`, `gravity_well`, `tesla_chain`, `armor_melt`, `burn_dot`). Add `'hyper_beam'` to `BulletSlot.specialTag` in `game/types.ts:232`.

**Acceptance criteria:**

- [ ] Firing any Ultimate after polluting the bullet pool with `sonic`/`gravity`/`tesla`/`rail` shots renders the correct Ultimate sprite and triggers zero stale special effects.
- [ ] `'hyper_beam'` typechecks cleanly across `weapon-specials.ts`, `combat.ts`, and `types.ts`.

**Verification:**

- [ ] `npx vitest run tests/unit/nebula-dash/weapons-and-enemies.test.ts`
- [ ] `npm run check`

**Dependencies:** None

**Files likely touched:**

- `src/lib/games/nebula-dash/game/weapon-specials.ts`
- `src/lib/games/nebula-dash/game/types.ts`
- `tests/unit/nebula-dash/weapons-and-enemies.test.ts`

**Estimated scope:** Small-Medium (3 files)

---

#### Task 13: Fix Hangar draft +1 rank off-by-one & add missing `BitmapFont` glyphs

**Description:** Fix `nebula-hangar.ts:219-223` to pass `player.modules[id]` (current rank) into `MODULES[id].describe(...)` instead of `nextRank`, eliminating inflated descriptions on all 9 draft cards. Extend `pixi-labels.ts:15` `BitmapFont` `chars` with `!◈·/:%.×` so `GRAZE!`, `PARRY!`, crit damage `!`, and `+1 ◈ SHD` render every glyph.

**Acceptance criteria:**

- [ ] Rank 0→1 Split Plasma advertises `+2` barrels (not `+4`), Drones `1` (not `2`), Cryo `28%` (not `40%`).
- [ ] Every character emitted by `spawnFloatingText` in `src/lib/games/nebula-dash/` is present in `BitmapFont` `chars` (enforced by unit test).

**Verification:**

- [ ] `npx vitest run tests/unit/nebula-dash/combat-labels.test.ts tests/unit/nebula-dash/player-and-hangar.test.ts`
- [ ] `npm run check`

**Dependencies:** None

**Files likely touched:**

- `src/lib/games/nebula-dash/renderer/nebula-hangar.ts`
- `src/lib/games/nebula-dash/renderer/pixi-labels.ts`
- `tests/unit/nebula-dash/combat-labels.test.ts`
- `tests/unit/nebula-dash/player-and-hangar.test.ts`

**Estimated scope:** Medium (4 files)

---

#### Task 14: Fix `reconcileNebulaRecords` data loss & Daily Op `creditMagnetRank` parity

**Description:** Preserve `mouseFollow`, `selectedOrdnance`, and per-difficulty `bestRank` inside `reconcileNebulaRecords()` (`src/lib/server/games/nebula-dash-plugin.ts:77-154`). Zero `creditMagnetRank` on the server when `validated.meta.dailyMode === true` (`:222`) to match client guest payouts (`nebula-economy-bridge.ts:233`). Also fail closed in `armory-catalog.ts:144` when `durationMs` is missing instead of defaulting to `20_000`.

**Acceptance criteria:**

- [ ] Server reconciliation preserves `mouseFollow`, `selectedOrdnance`, and `bestRank` across round-trips.
- [ ] Daily Op payout matches identically between server plugin and guest client regardless of `credit_magnet` rank.
- [ ] Missing `durationMs` does not accidentally pass the anti-farm gate.

**Verification:**

- [ ] `npx vitest run tests/unit/server/nebula-dash-plugin.test.ts tests/unit/nebula-dash/progression-economy.test.ts`
- [ ] `npm run check`

**Dependencies:** None

**Files likely touched:**

- `src/lib/server/games/nebula-dash-plugin.ts`
- `src/lib/games/nebula-dash/game/armory-catalog.ts`
- `tests/unit/server/nebula-dash-plugin.test.ts`
- `tests/unit/nebula-dash/progression-economy.test.ts`

**Estimated scope:** Medium (4 files)

---

#### Checkpoint B1: Nebula Dash P0 Fixes

- [ ] `npx vitest run tests/unit/nebula-dash/ tests/unit/server/nebula-dash-plugin.test.ts` passes
- [ ] `npm run check` passes with 0 errors and 0 warnings

---

### Phase B2: Combat Integrity, Dead Passives & Zero-GC Hot Paths (P0–P1)

#### Task 15: Wire dead ship & Armory passives (`critChance`, `phaseDodge`, `executeBonus`, `deathAoeRatio`)

**Description:** Wire all 4 currently inert advertised passives in `combat.ts`, `resolution.ts`, and `engine-progression.ts`:

- `critChance` (`fleet-catalog.ts` + `perm.optics * 0.04`) → deterministic PRNG roll for bonus crit DMG + golden `dmg!` popup.
- `phaseDodge` → evades incoming hit with `"PHASE!"` popup and brief i-frame.
- `executeBonus` → bonus damage against enemies below 40% HP.
- `deathAoeRatio` → radial blast damage on kill.

**Acceptance criteria:**

- [ ] Unit tests prove `optics`, `MK-IV Phantom` (`phaseDodge`), `MK-VIII Eclipse` (`executeBonus`), and `MK-III Striker` (`deathAoeRatio`) each alter simulated combat outcomes deterministically.
- [ ] Daily Op uses stock ship without Armory `optics` crit boost.
- [ ] Uses simulation PRNG (zero `Math.random()`).

**Verification:**

- [ ] `npx vitest run tests/unit/nebula-dash/weapons-and-enemies.test.ts tests/unit/nebula-dash/simulation.test.ts`
- [ ] `npm run check`

**Dependencies:** Task 13

**Files likely touched:**

- `src/lib/games/nebula-dash/game/combat.ts`
- `src/lib/games/nebula-dash/game/resolution.ts`
- `src/lib/games/nebula-dash/game/engine-progression.ts`
- `tests/unit/nebula-dash/weapons-and-enemies.test.ts`

**Estimated scope:** Medium (4 files)

---

#### Task 16: Clear boss beams on phase shift, per-boss anchors & unified hurtbox/drone blocking

**Description:** Clear active `pools.beams` inside `cancelEnemyBulletsForBoss()` (`bosses.ts:103-147`) so beams never persist through `PHASE_TRANSITION`. Add per-boss `turretOffsets` and `beamOrigins` matching boss widths (`176..248px`). Unify boss-beam and enemy-body collision to `PLAYER_HURTBOX_RADIUS * (player.hitboxScale ?? 1.0)`. Include `permanentDrones` and weapon-L3 drones in bullet interception (`combat.ts:399`).

**Acceptance criteria:**

- [ ] Transitioning boss P1→P2 immediately extinguishes active sweeping beams.
- [ ] All 4 bosses' turret hitboxes and beam emitters align with their rendered hulls.
- [ ] Permanent & WPN-L3 drones block enemy bullets identically to drafted drones (capped at 4).

**Verification:**

- [ ] `npx vitest run tests/unit/nebula-dash/boss-rush.test.ts tests/unit/nebula-dash/player-and-hangar.test.ts`
- [ ] `npm run check`

**Dependencies:** Task 15

**Files likely touched:**

- `src/lib/games/nebula-dash/game/bosses.ts`
- `src/lib/games/nebula-dash/game/combat.ts`
- `src/lib/games/nebula-dash/game/engine-waves.ts`
- `tests/unit/nebula-dash/boss-rush.test.ts`

**Estimated scope:** Medium (4 files)

---

#### Task 17: Swept player bullets, homing invulnerability guard & zero-GC combat loops

**Description:** Add swept segment-vs-circle checks for fast `rail`/`void_rail` player bullets and `hitBossTurret`. Skip `ENTERING`/`PHASE_TRANSITION` invulnerable bosses in `steerHomingBullet`. Eliminate per-tick closures and temporary `status` objects in `combat.ts:259,272,297,406,412` and `engine-waves.ts:309`.

**Acceptance criteria:**

- [ ] Fast `rail`/`void_rail` projectiles cannot tunnel through small enemies or boss turrets at max velocity.
- [ ] Homing missiles ignore invulnerable boss states and pick live threats instead.
- [ ] Zero fresh closure or status-object allocations inside `stepPlayerBullets`, `stepEnemyBulletsAndBeams`, and `stepWavesAndEnemies`.

**Verification:**

- [ ] `npx vitest run tests/unit/nebula-dash/simulation.test.ts tests/unit/nebula-dash/weapons-and-enemies.test.ts`
- [ ] `npm run check`

**Dependencies:** Task 16

**Files likely touched:**

- `src/lib/games/nebula-dash/game/combat.ts`
- `src/lib/games/nebula-dash/game/engine-waves.ts`
- `src/lib/games/nebula-dash/game/spatial-grid.ts`
- `tests/unit/nebula-dash/simulation.test.ts`

**Estimated scope:** Medium (4 files)

---

#### Checkpoint B2a: Nebula Dash Combat & Zero-GC Complete

- [ ] `npx vitest run tests/unit/nebula-dash/` passes
- [ ] `npm run check` and scoped ESLint pass with 0 errors

---

### Phase B3: Renderer, Content Variety, Audio & Theme Alignment (P1–P2)

#### Task 18: Explicit `shockwave.kind`, `dashCooldownMax` gauge & single cold-load skin bake

**Description:** Add explicit `kind: 'ring' | 'explosion'` on `ShockwaveSlot` so `pixi-fx.ts:465` never confuses shield breaks, turret kills, or bay swaps with explosion frames (and renders swarmer explosions accurately). Pass `stats.dashCooldownMax` to the side-of-ship dash gauge (`pixi-fx.ts:197`) instead of hardcoded `1.4`. Pass `initialSkin` into `scene.init()` (`nebula-economy-bridge.ts:392`) and update `appliedSkin` only after `await scene.setSkin()` succeeds.

**Acceptance criteria:**

- [ ] Non-factory skin cold load bakes the player atlas **once** instead of twice.
- [ ] Rejected `setSkin()` does not poison `appliedSkin`.
- [ ] Dash cooldown bar fills accurately for ships/upgrades across `0.85s..2.68s`.

**Verification:**

- [ ] `npx vitest run tests/unit/nebula-dash/`
- [ ] `npm run check`

**Dependencies:** Task 17

**Files likely touched:**

- `src/lib/games/nebula-dash/game/types.ts`
- `src/lib/games/nebula-dash/renderer/pixi-fx.ts`
- `src/lib/games/nebula-dash/renderer/pixi-scene.ts`
- `src/lib/games/nebula-dash/renderer/nebula-economy-bridge.ts`
- `src/lib/games/nebula-dash/renderer/nebula-game.ts`

**Estimated scope:** Medium (5 files)

---

#### Task 19: Boss Rush `leviathan`, Sector 5–6 rosters, distinct audio & gamepad Bomb/Ult

**Description:** Include `leviathan` (Sector 5 boss) in `BOSS_RUSH_SECTORS` (4-boss gauntlet, keeping replay digest compatible). Re-introduce `dart`, `sentinel`, and `minelayer` into Sectors 5–6 `CAMPAIGN_SCRIPTS` (`stage-scripts.ts:116-148`) so late campaign keeps full enemy variety. Add distinct weapon/Bomb/Ultimate/Parry/Shard SFX mappings in `nebula-audio.ts`, bind Bomb/Ultimate on Gamepad (`nebula-input.ts:272-283`), and fix Boss Rush clearing bonus (`engine.ts:199-223`) so Untouched rewards reflect boss fights cleanly.

**Acceptance criteria:**

- [ ] Sectors 5–6 spawn `dart`/`sentinel`/`minelayer` alongside late-tier waves.
- [ ] Boss Rush includes all 4 campaign bosses (`vanguard` → `citadel` → `leviathan` → `omega`) with updated tests.
- [ ] Gamepad buttons trigger Bomb (`B`) and Ultimate (`X`) cleanly; distinct audio cues fire without spamming.

**Verification:**

- [ ] `npx vitest run tests/unit/nebula-dash/boss-rush.test.ts tests/unit/nebula-dash/config-and-sectors.test.ts tests/unit/server/nebula-dash-plugin.test.ts`
- [ ] `npm run check`

**Dependencies:** Task 16

**Files likely touched:**

- `src/lib/games/nebula-dash/game/sectors.ts`
- `src/lib/games/nebula-dash/game/stage-scripts.ts`
- `src/lib/games/nebula-dash/renderer/nebula-audio.ts`
- `src/lib/games/nebula-dash/renderer/nebula-input.ts`
- `tests/unit/nebula-dash/boss-rush.test.ts`

**Estimated scope:** Medium (5 files)

---

#### Task 20: Clean unused SVGs/glowHalo, unique `enemy_swarmer` SVG & layer fix

**Description:** Either wire `vfx_muzzle_flash`, `env_boss_warning`, and `haz_warp_portal` into live rendering or prune them alongside unused `glowHalo` (`sprites.ts:13,265,344`). Author a unique silhouette for `enemy_swarmer` instead of aliasing `enemy_dart` (`svg-defs.ts:38`). Move pure skin definitions out of `renderer/assets/skins.ts` into `game/` or `progression/` so `progression/economy.ts:17` never imports from `renderer/`. Replace hardcoded caps (`30`, `3`, `/35`) with shared catalog constants and fix `nebula-dashboard.ts:227-231` dead ternary.

**Acceptance criteria:**

- [ ] `progression/` has zero imports from `renderer/`.
- [ ] Zero unreferenced atlas entries remain; `enemy_swarmer` has its own distinct SVG path.
- [ ] All SVG hygiene assertions in `tests/unit/nebula-dash/assets.test.ts` pass.

**Verification:**

- [ ] `npx vitest run tests/unit/nebula-dash/assets.test.ts`
- [ ] `npm run check`

**Dependencies:** None _(run after Task 18)_

**Files likely touched:**

- `src/lib/games/nebula-dash/renderer/sprites.ts`
- `src/lib/games/nebula-dash/renderer/svg-defs.ts`
- `src/lib/games/nebula-dash/game/skins.ts` _(moved from `renderer/assets/skins.ts`)_
- `src/lib/games/nebula-dash/progression/economy.ts`
- `tests/unit/nebula-dash/assets.test.ts`

**Estimated scope:** Medium (5 files)

---

#### Task 21: Align `nebula-theme.ts` with matte `--ka-*` tokens & expand Hangar/Sector E2E

**Description:** Replace blue-slate radial gradients and heavy drop shadows in `nebula-theme.ts` with Side Quest's neutral matte carbon `--ka-*` tokens (`#121211`/`#1A1A18`), flat 1px hairlines, and crisp Day/Night contrast (matching `AGENTS.md` / rule 07). Add missing `data-testid` attributes to `nebula-modals.ts:285-345`. Extend `tests/e2e/nebula-dash/nebula-dash.spec.ts` to cover in-run Hangar draft + Engineering Bay, Sector 1→2 transition, and Day-mode contrast checks.

**Acceptance criteria:**

- [ ] Zero blue-slate `#071324`/`#102137` radial glow backgrounds or heavy card box-shadows remain in `nebula-theme.ts`.
- [ ] E2E verifies Hangar draft card description matches actual effect, Engineering Bay purchase, and Sector 1→2 flow in Day & Night.

**Verification:**

- [ ] `npm run verify:game -- nebula-dash`

**Dependencies:** Tasks 13, 18, 19, 20

**Files likely touched:**

- `src/lib/games/nebula-dash/renderer/nebula-theme.ts`
- `src/lib/games/nebula-dash/renderer/nebula-modals.ts`
- `src/lib/games/nebula-dash/renderer/nebula-pause-modal.ts`
- `tests/e2e/nebula-dash/nebula-dash.spec.ts`

**Estimated scope:** Medium (4 files)

---

#### Checkpoint B2b: Nebula Dash Complete

- [ ] `npm run verify:game -- nebula-dash` exits 0 (`svelte-check`, Prettier, ESLint, Vitest, Playwright Chromium, `check:chunks`)
- [ ] Commit final Nebula Dash task

---

## Checkpoint C: Cross-Platform Verification

- [ ] `npm run verify` passes (`check`, `lint`, `test:unit`, `build`, `check:chunks`)
- [ ] Update `.agent/memory/decisions.md` and `.agent/memory/known-issues.md` with resolved anti-cheat/physics/pool decisions
- [ ] Report passed/skipped gates and commit SHAs
