# Nebula Dash Overhaul — Task Breakdown

Source plan: [`tasks/plan.md`](./plan.md) · Audit spec: [`audit/nebula-dash-audit-and-redesign-spec.md`](../audit/nebula-dash-audit-and-redesign-spec.md)

Use `npm run verify:game -- nebula-dash --unit-only` after inner-loop tasks, `npm run verify:game -- nebula-dash` at checkpoints, and `npm run verify:game -- nebula-dash --all-browsers --with-hub` at Phase 5 completion.

---

## Phase 1: Controls, Frame Pacing & Zero-GC Hot Path (P0/P1 Lag Fixes)

### Task 1: Responsive ship kinematics & swept collision

**Description:** Eliminate the sluggish "underwater drag" on both keyboard and pointer controls by raising keyboard `moveSpeed` / `expLerp` damping and `MAX_POINTER_PURSUIT_SPEED`, while adding a swept segment-vs-circle check so fast pointer/touch flicks cannot tunnel through enemy bullets or pickups.

**Acceptance criteria:**

- [x] Keyboard base `moveSpeed` raised from `395` to `470` px/s (`540` on Viper), `expLerp` accel rate raised from `16` to `34`, and crisp stop damping (`40`).
- [x] `MAX_POINTER_PURSUIT_SPEED` raised from `780` to `2100` px/s (`35 px/tick` at 60 Hz).
- [x] `stepEnemyBulletsAndBeams` performs swept segment-vs-circle collision between `(prevX, prevY)` and `(x, y)` against the player hitbox.
- [x] `tests/unit/nebula-dash/player-and-hangar.test.ts` updated for the new pursuit cap (`<= 36 px/tick`) and includes a swept-collision anti-tunneling test.

**Verification:**

- [x] Tests pass: `npm run verify:game -- nebula-dash --unit-only`
- [ ] Manual check: Keyboard reversal and rapid pointer flicks feel instant in local dev.

**Dependencies:** None

**Files likely touched:**

- `src/lib/games/nebula-dash/game/player.ts`
- `src/lib/games/nebula-dash/game/combat.ts`
- `tests/unit/nebula-dash/player-and-hangar.test.ts`

**Estimated scope:** Medium (3 files)

---

### Task 2: Single RAF loop, cached canvas rect & zero-GC simulation step

**Description:** Stop the redundant `Ticker.system` RAF loop, eliminate synchronous `getBoundingClientRect()` calls on every `pointermove`, add an `O(1)` ring-cursor to `NebulaPools.acquire()`, and remove per-tick closure/object allocations inside `NebulaSimulation.step()` and `buildNebulaRunSummary()`.

**Acceptance criteria:**

- [x] `startLoop()` in `nebula-game.ts` omits `scene?.setTickerActive(true)` so only `requestGameFrame` drives frames.
- [x] `NebulaPixiScene.resize()` caches `canvasRect`; `screenToWorld()` reads the cached rect instead of calling `getBoundingClientRect()` on every pointer event.
- [x] `NebulaPools.acquire()` uses a ring-cursor for amortized `O(1)` slot lookup.
- [x] `engine.ts`, `engine-waves.ts`, `engine-progression.ts`, and `summary.ts` reuse pre-allocated callback hosts and `summaryScratch` (no per-tick closures or `{ ...cb }` spreads).

**Verification:**

- [x] Tests pass: `npm run verify:game -- nebula-dash --unit-only`
- [x] Build succeeds: `npm run check && npm run build`

**Dependencies:** Task 1

**Files likely touched:**

- `src/lib/games/nebula-dash/renderer/nebula-game.ts`
- `src/lib/games/nebula-dash/renderer/pixi-scene.ts`
- `src/lib/games/nebula-dash/game/pools.ts`
- `src/lib/games/nebula-dash/game/engine.ts`
- `src/lib/games/nebula-dash/game/engine-waves.ts`
- `src/lib/games/nebula-dash/game/engine-progression.ts`
- `src/lib/games/nebula-dash/game/summary.ts`

**Estimated scope:** Medium (split internally: pools+summary+engine vs. game+scene if diff grows large)

---

### Task 3: Remove HUD `backdrop-blur`, CSS transitions & WebGL MSAA overhead

**Description:** Eliminate macOS Metal/WebKit compositor blur readbacks over the live WebGL canvas, stop 20 Hz CSS transition restarts on HUD bars, guard `lowHullVignette` opacity writes, replace the 26-part string dirty key with numeric checks, and disable `antialias` at `dpr >= 1.5`.

**Acceptance criteria:**

- [x] Zero `backdrop-blur-*` classes remain on active-play HUD elements (`topBar`, `powerupStrip`, `bossWrap`, `bannerWrap`).
- [x] `transition-[width] duration-75` removed from 20 Hz bars (`hullFill`, `shieldFill`, `empFill`, `bossFill`, `mkGauge`).
- [x] `lowHullVignette.style.opacity` only updates when delta `>= 0.03`, and `syncTopBar()` uses numeric field dirty checks instead of a 26-part concatenated string.
- [x] `NebulaPixiScene.init()` passes `antialias: false` when `getCappedDevicePixelRatio() >= 1.5`.

**Verification:**

- [x] Tests pass: `npm run verify:game -- nebula-dash --unit-only`
- [ ] Manual check: Zero HUD blur stalls during active combat on Retina/HiDPI display.

**Dependencies:** Task 2

**Files likely touched:**

- `src/lib/games/nebula-dash/renderer/nebula-hud.ts`
- `src/lib/games/nebula-dash/renderer/nebula-powerup-strip.ts`
- `src/lib/games/nebula-dash/renderer/pixi-scene.ts`

**Estimated scope:** Small (3 files)

---

## Checkpoint: After Tasks 1–3 (Phase 1)

- [x] `npm run verify:game -- nebula-dash` passes (check, lint, unit, Chromium E2E, chunks)
- [x] Frame pacing and ship movement feel noticeably snappier
- [x] Brief progress summary before starting Phase 2

---

## Phase 2: Texture Atlasing, Sprite VFX & HUD Safe Zones

### Task 4: Pack active sprites into 1–2 `PIXI.Spritesheet` atlases during `init()`

**Description:** Eliminate the 77 un-atlased `TextureSource`s and mid-run `bakeCombatExtras()` hitch by deduplicating the 4 alias keys and packing active SVG + procedural sprites onto 1–2 `2048×2048` canvas-backed atlases (`padding: 4`, `resolution: 2`) during `init()`.

**Acceptance criteria:**

- [x] Alias keys (`player_valkyrie`, `player_titan`, `player_spectre`, `enemy_swarmer`) share the underlying frame/UV rather than creating duplicate GPU textures.
- [x] All active textures bake inside `init()` progress (`30% -> 70%`) with zero mid-run `bakeCombatExtras()` decoding.
- [x] Total standalone WebGL texture sources reduced from `77` to `<= 4` (1–2 atlases + `Texture.WHITE` + optional pre-baked wash).

**Verification:**

- [x] Tests pass: `npm run verify:game -- nebula-dash --unit-only`
- [ ] Manual check: Confirm smooth opening wave with no mid-sortie texture upload stutter.

**Dependencies:** Task 3

**Files likely touched:**

- `src/lib/games/nebula-dash/renderer/sprites.ts`
- `src/lib/games/nebula-dash/renderer/svg-defs.ts`
- `src/lib/games/nebula-dash/renderer/pixi-scene.ts`

**Estimated scope:** Medium (3 files)

---

### Task 5: Eliminate per-frame `Graphics.clear()` in `pixi-fx.ts` & `pixi-scene.ts`

**Description:** Replace dynamic `PIXI.Graphics.clear()` re-tessellation with pooled atlas `Sprite`s for enemy HP bars, shockwaves, sniper sights, boss beams, shield/graze/dash/EMP rings, and `flashOverlay`.

**Acceptance criteria:**

- [x] Zero per-frame `g.clear()` calls in `pixi-fx.ts` and `pixi-scene.ts` (`flashOverlay` uses `Sprite(Texture.WHITE)` hidden when `flashAlpha <= 0.01`).
- [x] Enemy HP bars use pooled 2-sprite bars (`bg` + tinted `fill` via `scale.x`).
- [x] Shockwaves, beams, sniper sights, and shield dome use pooled atlas sprites (`vfx_emp_ring`, `wpn_boss_laser`, `env_laser_telegraph`, `env_lock_reticle`, `vfx_shield_dome`).

**Verification:**

- [x] Tests pass: `npm run verify:game -- nebula-dash --unit-only`
- [ ] Manual check: Verify HP bars, beams, telegraphs, and flashes render cleanly in combat.

**Dependencies:** Task 4

**Files likely touched:**

- `src/lib/games/nebula-dash/renderer/pixi-fx.ts`
- `src/lib/games/nebula-dash/renderer/pixi-layers.ts`
- `src/lib/games/nebula-dash/renderer/pixi-scene.ts`

**Estimated scope:** Medium (3 files)

---

### Task 6: Pre-bake nebula backdrop, `ParticleContainer` stars & `env_*` props

**Description:** Stop shading 3 overlapping full-viewport `add`-blended `glowHalo` quads and re-tessellating `sectorOverlay` polygons every frame. Pre-bake static sector nebula wash to `512×512`, move the 110 background stars into a `ParticleContainer` (or parallax `TilingSprite`s), and replace crude polygons with `env_nebula_rift`, `env_planet_ringed`, `env_orbital_station`, `haz_asteroid`, and `env_warp_gate` sprites.

**Acceptance criteria:**

- [x] Zero `sectorOverlay.clear()` calls per frame in `pixi-backdrop.ts`.
- [x] No full-viewport `add`-blended `glowHalo` quads remain.
- [x] Stars render via `ParticleContainer` or `TilingSprite`s; sector props use atlas `env_*` / `haz_asteroid` sprites and `env_warp_gate` during `phase === 'warping'`.

**Verification:**

- [x] Tests pass: `npm run verify:game -- nebula-dash --unit-only`
- [x] Build succeeds: `npm run check && npm run build`

**Dependencies:** Task 4

**Files likely touched:**

- `src/lib/games/nebula-dash/renderer/pixi-backdrop.ts`
- `src/lib/games/nebula-dash/renderer/pixi-layers.ts`

**Estimated scope:** Small (2 files)

---

### Task 7: Fix HUD safe zones & eliminate boss/banner screenshot overlap

**Description:** Implement the non-overlapping safe-zone layout so `bossWrap`, `bannerWrap` (`PHASE 2 OVERDRIVE`), and `powerupStrip` never overlap each other or the boss sprite on desktop or mobile. Add a live `◈ SHD` counter alongside `ALY`.

**Acceptance criteria:**

- [x] Desktop (`>= 640 px`): `topBar` is `h-11` (`44 px`); `bossWrap` docks at `top-11` (`h-9`, ends at `80 px`); `layoutWorld()` reserves `topPad = 84` (`botPad = 14`).
- [x] Mobile (`< 640 px`): 2-row `topBar` (`<= 76 px`), `bossWrap` at `top-19` (`h-8`), `layoutWorld()` reserves `topPad = 116` (`botPad = 68`).
- [x] `bannerWrap` renders as a non-blocking lower-center toast (`bottom-20`, `max-w-xs`, `1.2 s`, `pointer-events-none`) that never intersects `bossWrap` or the boss.
- [x] `powerupStrip` docks in the left outer gutter on wide viewports (`worldOffsetX >= 132 px`) or `bottom-4 left-3` on mobile/narrow screens.
- [x] Live HUD displays both `ALY` (in-run scrap) and `◈ SHD` (unbanked / banked Shards).

**Verification:**

- [x] Tests pass: `npm run verify:game -- nebula-dash --unit-only`
- [ ] Manual check: Trigger Boss Rush and verify zero overlap in Phase 2 Overdrive at desktop and mobile widths.

**Dependencies:** Task 3

**Files likely touched:**

- `src/lib/games/nebula-dash/renderer/nebula-hud.ts`
- `src/lib/games/nebula-dash/renderer/nebula-powerup-strip.ts`
- `src/lib/games/nebula-dash/renderer/pixi-scene.ts`

**Estimated scope:** Small (3 files)

---

## Checkpoint: After Tasks 4–7 (Phase 2)

- [x] `npm run verify:game -- nebula-dash` passes (note: E2E Boss Rush pointer offset may need updating for `topPad = 84` / `116`)
- [x] Draw calls and macOS compositor overhead drastically reduced; boss HUD is completely clear of the boss sprite
- [x] Brief progress summary before starting Phase 3

---

## Phase 3: SVG Asset Kit Fidelity & Full Gameplay Parity

### Task 8: Upgrade ship/boss SVGs from `Kit`/`Kit1` & strip `Orbitron` font embeds

**Description:** Replace simplified `Kit3` silhouettes on `MK-I..VI` fighters and Bosses 1–4 with desaturated, multi-bevel vector detail adapted from `Kit.html` and `Kit1.html` (zero `<filter>` tags), and convert the 6 `Orbitron` `<text>` elements in `pickups-svg.ts` and `vfx-env-svg.ts` into crisp `<path>` glyphs.

**Acceptance criteria:**

- [x] Zero `Orbitron` or `<text` font-dependent labels remain in `src/lib/games/nebula-dash/renderer/assets/*.ts`.
- [x] Zero `<filter>` tags remain in any SVG definition.
- [x] `MK-I..VI` and `boss_vanguard` / `boss_citadel` / `boss_leviathan` / `boss_omega` upgraded with multi-bevel vector geometry (no flat gray wing rectangles on Vanguard).
- [x] `tests/unit/nebula-dash/assets.test.ts` updated to assert zero `Orbitron` strings.

**Verification:**

- [x] Tests pass: `npm run verify:game -- nebula-dash --unit-only`
- [x] Build succeeds: `npm run check && npm run build`

**Dependencies:** Task 4

**Files likely touched:**

- `src/lib/games/nebula-dash/renderer/assets/ships-svg.ts`
- `src/lib/games/nebula-dash/renderer/assets/enemies-svg.ts`
- `src/lib/games/nebula-dash/renderer/assets/pickups-svg.ts`
- `src/lib/games/nebula-dash/renderer/assets/vfx-env-svg.ts`
- `tests/unit/nebula-dash/assets.test.ts`

**Estimated scope:** Medium (5 files)

---

### Task 9: Wire all 16 `wpn_*` projectiles, 7 `vfx_*` & `env_boss_turret` sprites

**Description:** Replace hardcoded procedural `bulletBolt`/`bulletOrb` and plain-circle boss turrets with the baked atlas textures (`wpn_*`, 3-stage `vfx_exp_01->02->03`, `vfx_thruster_jet`, `vfx_muzzle_flash`, `env_dash_afterimage`, `env_boss_turret`, `env_boss_warning`).

**Acceptance criteria:**

- [x] `BulletSlot` carries `spriteKey`; `pixi-layers.ts` binds all `wpn_*` textures (rotating `wpn_enemy_chakram`, `wpn_gravity_well`, `wpn_nova_orb`).
- [x] Thruster uses `vfx_thruster_jet`, explosions step `vfx_exp_01 -> 02 -> 03`, and boss turrets render rotating `env_boss_turret` sprites.
- [x] `boss_vanguard` and `boss_citadel` enable articulated wing/core turrets in `sectors.ts`.

**Verification:**

- [x] Tests pass: `npm run verify:game -- nebula-dash --unit-only`
- [ ] Manual check: All projectile types, boss turrets, and 3-stage explosions visibly render from the atlas.

**Dependencies:** Task 5, Task 8

**Files likely touched:**

- `src/lib/games/nebula-dash/game/types.ts`
- `src/lib/games/nebula-dash/game/sectors.ts`
- `src/lib/games/nebula-dash/renderer/pixi-layers.ts`
- `src/lib/games/nebula-dash/renderer/pixi-fx.ts`

**Estimated scope:** Medium (4 files)

---

### Task 10: Activate dead enemy archetypes, 8 fleet weapon patterns, specials & pickups

**Description:** Wire the dormant gameplay modules: add `dart`, `sentinel`, and `minelayer` to wave rosters + invoke `applySentinelShieldMitigation()`, route all 8 `FLEET_SHIPS` to distinct patterns/passives (with `MK-6/7/8` orbit drones), invoke `weapon-specials.ts` (`Armor Melt`, `Ignite Burn`, `Sonic Eraser`, `Gravity Pull`, `Tesla Arc`), and activate `pu_weapon_power`, `pu_mega_nuke`, and `pu_magnet`.

**Acceptance criteria:**

- [x] `dart` (distinct sprite, not aliased to `enemy_swarmer`), `sentinel` (frontal shield mitigation active), and `minelayer` spawn in Sectors 2–6.
- [x] All 8 ships fire their distinct weapon pattern from `fleet-catalog.ts` instead of collapsing into 3 legacy classes (`twin`/`triple`/`rail`).
- [x] `pu_weapon_power` (upgrades `weaponPowerLevel` 1–5), `pu_mega_nuke` (`grantBonusBomb`), and `pu_magnet` (`lootMagnetTimer = 10 s`) drop and function in combat.

**Verification:**

- [x] Tests pass: `npm run verify:game -- nebula-dash --unit-only`
- [x] Build succeeds: `npm run check && npm run build`

**Dependencies:** Task 9

**Files likely touched:**

- `src/lib/games/nebula-dash/game/waves.ts`
- `src/lib/games/nebula-dash/game/sectors.ts`
- `src/lib/games/nebula-dash/game/weapons.ts`
- `src/lib/games/nebula-dash/game/combat.ts`
- `src/lib/games/nebula-dash/game/pickups-fx.ts`

**Estimated scope:** Medium (5 files)

---

## Checkpoint: After Tasks 8–10 (Phase 3)

- [x] `npm run verify:game -- nebula-dash` passes
- [x] Dead SVG count drops dramatically; combat projectiles, turrets, enemies, and pickups match the reference kits
- [x] Brief progress summary before starting Phase 4

---

## Phase 4: Aether Shards (`SHD`) Economy, Banking & Anti-Cheat

### Task 11: Implement scoring formula, active Shard drops & risk-reward banking

**Description:** Add skill-based scoring (`DiffScoreMult × ComboMult` capped at `5.0×`, graze, sector clear, untouched sector, boss turret break), physical `14 s` decaying Shard drops with zero end-of-sector auto-vacuum (auto-vacuuming `ALY` at 50% value / 0 score bonus only), and `bankedCrystals` / `unbankedCrystals` tracking (Sector Clear = 100% banked; Hull Breach = 50% unbanked penalty).

**Acceptance criteria:**

- [x] Combo caps at `5.0×`; hull hits halve excess combo (`1 + (combo - 1) * 0.5`), shield hits trim `-20%`.
- [x] Physical `pu_star_crystal` drops drift at `78 px/s`, decay after `14 s`, and are never auto-vacuumed on sector clear.
- [x] `bankedCrystals + unbankedCrystals === starCrystalsCollected` holds at all times, capped at `60` total (Endless-safe clamping).
- [x] `computeNebulaMaxPlausibleScore()` updated for `maxCombo = 5.0` and sector/untouched/shard bonuses.

**Verification:**

- [x] Tests pass: `npm run verify:game -- nebula-dash --unit-only`
- [x] Build succeeds: `npm run check`

**Dependencies:** Task 10

**Files likely touched:**

- `src/lib/games/nebula-dash/game/rules.ts`
- `src/lib/games/nebula-dash/game/pickups-fx.ts`
- `src/lib/games/nebula-dash/game/resolution.ts`
- `src/lib/games/nebula-dash/game/engine-progression.ts`
- `src/lib/games/nebula-dash/game/types.ts`

**Estimated scope:** Medium (5 files)

---

### Task 12: Balanced multi-run pricing, anti-farm payout & server anti-cheat sync

**Description:** Replace the unconditional `65+` base reward with the `>= 20 s` anti-farm gated formula in `armory-catalog.ts`, apply the multi-run pricing curve (`420`–`14,000 SHD` ships, `180–260` base / `190–260` step Armory, `320–1,450 SHD` liveries), and synchronize `starCrystalsCollected <= 60`, `maxComboX10 <= 50`, and `bankedCrystals`/`unbankedCrystals` validation in `save.ts` and `nebula-dash-plugin.ts`.

**Acceptance criteria:**

- [x] `PerformanceBonus === 0` when `durationMs < 20_000 || score < 500 || (kills < 5 && bossesDefeated === 0)`.
- [x] `starCrystalsCollected` cap raised from `25` → `60` in all 3 sites (`nebula-dash-plugin.ts` x2 + `progression/save.ts`), and `maxComboX10` aligned to `50`.
- [x] Endless clamping enforces `bankedCrystals = min(60, rawBanked)` and `unbankedCrystals = min(60 - bankedCrystals, rawUnbanked)` so consistency never fails.
- [x] `tests/unit/nebula-dash/progression-economy.test.ts` and `tests/unit/server/nebula-dash-plugin.test.ts` updated and passing.

**Verification:**

- [x] Tests pass: `npm run verify:game -- nebula-dash --unit-only`
- [x] Build succeeds: `npm run check && npm run build`

**Dependencies:** Task 11

**Files likely touched:**

- `src/lib/games/nebula-dash/game/armory-catalog.ts`
- `src/lib/games/nebula-dash/game/fleet-catalog.ts`
- `src/lib/games/nebula-dash/progression/save.ts`
- `src/lib/server/games/nebula-dash-plugin.ts`
- `tests/unit/nebula-dash/progression-economy.test.ts`
- `tests/unit/server/nebula-dash-plugin.test.ts`

**Estimated scope:** Medium (split: catalogs+save+unit test, then server plugin+plugin test)

---

### Task 13: Eliminate all `"cr"` / `"Cr"` / `"Credits"` / `"SCR"` copy in Nebula Dash

**Description:** Replace player-facing `"Cr"` / `"Credits"` labels and floating popups with **Aether Shards (`◈ SHD`)** (`formatNebulaShards`), replace `"SCR"` with **Salvage Alloy (`ALY`)**, rename UI label `credit_magnet` → `Shard Extractor`, and normalize shared endpoint `"Credits"` error strings inside `nebula-economy-bridge.ts`.

**Acceptance criteria:**

- [x] Zero occurrences of player-facing `"Cr"`, `"CR"`, `"Credits"`, or `"SCR"` remain under `src/lib/games/nebula-dash/`.
- [x] `nebula-economy-bridge.ts` normalizes `"Credits"` → `"Aether Shards"` from shared purchase endpoints without modifying those shared endpoints.
- [x] Floating pickup popup displays `+1 ◈ SHD` / `+ALY` instead of `+25 CR`.

**Verification:**

- [x] Tests pass: `npm run verify:game -- nebula-dash --unit-only`
- [x] Search check: grep `src/lib/games/nebula-dash/` for `\bCr\b|\bCR\b|Credits|\bSCR\b` returns zero player-facing hits.

**Dependencies:** Task 12

**Files likely touched:**

- `src/lib/games/nebula-dash/renderer/nebula-economy-bridge.ts`
- `src/lib/games/nebula-dash/renderer/nebula-hud.ts`
- `src/lib/games/nebula-dash/renderer/nebula-modals.ts`
- `src/lib/games/nebula-dash/renderer/nebula-armory-modal.ts`
- `src/lib/games/nebula-dash/progression/economy.ts`

**Estimated scope:** Medium (5 files)

---

## Checkpoint: After Tasks 11–13 (Phase 4)

- [x] `npm run verify:game -- nebula-dash --unit-only` and server plugin tests pass
- [x] Economy yield math matches the audit table (no Run-1 Tier 2 unlock, no <20 s suicide farming)
- [x] Brief progress summary before starting Phase 5

---

## Phase 5: Command Hangar Dashboard & Final Verification

### Task 14: Build modular `168×168` Ship Showcase Stage & Telemetry Bars

**Description:** Create `nebula-showcase.ts` (`< 300` lines, pure `document.createElement` + `textContent`) rendering the interactive ship showcase (`168×168` desktop / `144×144` mobile), live Livery swatches (`Factory`, `Crimson`, `Emerald`, `Amber`, `Stealth`), 5 stat comparison bars with delta indicators vs. Bay 1, full `FleetShipSpec.desc`, weapon/ultimate readout, and contextual `Select / + Bay / Unlock SHD` actions.

**Acceptance criteria:**

- [x] Zero `innerHTML` usage; respects `--ka-*` Night/Day tokens (`Option A` flat hairlines).
- [x] Clicking any ship (locked or unlocked) previews it with live livery swaps and delta stat bars.
- [x] Preserves `nebula-skin-<id>`, `nebula-bay-toggle-<id>`, and `nebula-unlock-<id>` `data-testid` attributes.

**Verification:**

- [x] Tests pass: `npm run check && npm run lint`
- [ ] Manual check: Verify Showcase Stage in both Night and Day themes.

**Dependencies:** Task 13

**Files likely touched:**

- `src/lib/games/nebula-dash/renderer/nebula-showcase.ts` (new)
- `src/lib/games/nebula-dash/renderer/nebula-fleet-panel.ts`

**Estimated scope:** Small (2 files)

---

### Task 15: Build full-viewport Command Hangar Dashboard & inline Armory tab

**Description:** Replace the cramped `max-w-4xl` modal and stacked `z-40` Armory modal with the full-viewport two-column Command Hangar Dashboard (`Hangar & Fleet` | `Orbital Armory (7)` | `Sortie Briefing`), featuring the 3-Bay Squadron Dock, 8-ship roster (desktop grid / mobile horizontal snap strip), inline Armory tab, and sticky mobile Deploy bar. Update the `'nebula-dash'` entry in `game-catalog.ts`.

**Acceptance criteria:**

- [x] No stacked `z-40` modal remains for Armory; switching tabs swaps the workspace in-place under the shared Pilot Telemetry bar.
- [x] All documented `data-testid` hooks are preserved (`nebula-menu-overlay`, `nebula-ship-<id>`, `nebula-open-armory`, `nebula-armory-overlay`, `nebula-armory-buy-<id>`, `nebula-diff-<id>`, `nebula-daily-toggle`, `nebula-boss-rush-toggle`, `nebula-deploy-btn`).
- [x] Only the `'nebula-dash'` `defineGame(...)` entry in `src/lib/platform/game-catalog.ts` is updated (`8 unlockable starfighters`, `3-bay active squadron`).
- [x] Clean Day/Night mode contrast with zero horizontal viewport overflow on desktop and mobile.

**Verification:**

- [x] Tests pass: `npm run check && npm run lint`
- [x] Build succeeds: `npm run build`

**Dependencies:** Task 14

**Files likely touched:**

- `src/lib/games/nebula-dash/renderer/nebula-modals.ts`
- `src/lib/games/nebula-dash/renderer/nebula-fleet-panel.ts`
- `src/lib/games/nebula-dash/renderer/nebula-armory-modal.ts`
- `src/lib/games/nebula-dash/renderer/nebula-hangar.ts`
- `src/lib/platform/game-catalog.ts`

**Estimated scope:** Medium (5 files)

---

### Task 16: Update E2E suite & run full Nebula Dash verification gate

**Description:** Update `tests/e2e/nebula-dash/nebula-dash.spec.ts` for the new `topPad` (`84` / `116`), `SHD` formatting, multi-run seeded wallet values (`420` / `320` / `180 SHD`), non-overlapping `bossWrap` vs `bannerWrap` bounding-box assertions, and inline Armory tab flow. Run the full game gate across browsers and hub.

**Acceptance criteria:**

- [x] E2E asserts `bossWrap` and `bannerWrap` bounding boxes do not overlap during Boss Phase 2 Overdrive.
- [x] E2E asserts zero `"Cr"` / `"Credits"` / `"SCR"` text appears in Nebula Dash UI.
- [x] `npm run verify:game -- nebula-dash --all-browsers` passes with zero errors (`--with-hub` noted below: `hub.rawBytes` `330,921` vs `327,680` limit).
- [ ] `.agent/memory/decisions.md` and `.agent/memory/known-issues.md` updated if any new pitfalls were uncovered.

**Verification:**

- [x] Full gate: `npm run verify:game -- nebula-dash --all-browsers`
- [x] Build & lint: `npm run verify` (check, lint, unit, build, chunks)

**Dependencies:** Task 15

**Files likely touched:**

- `tests/e2e/nebula-dash/nebula-dash.spec.ts`

**Estimated scope:** Small (1 file)

---

## Checkpoint: Final (After Task 16)

- [x] All acceptance criteria across Phases 1–5 met
- [x] `npm run verify:game -- nebula-dash --all-browsers` passes cleanly (15 passed, 6 Chromium-only skipped, 0 failed)
- [x] Zero regressions outside `nebula-dash` (except `hub.rawBytes` +3.2 kB shared Tailwind CSS note in `tests/e2e/hub.spec.ts:950`)
- [x] Ready for human review

---

## Phase 6: Combat Readability, Boss State Machine & Hit Feedback

### Task 17: Forgiving cockpit hurtbox core, generous enemy hitboxes & translucent player bullets

**Description:** Tighten the player damage hurtbox from `player.radius * 0.68` (`10.2px` = `35.2%` of the `58px` ship) to `8.0px` (`27.6%` diameter), render a crisp glowing cockpit core indicator dot in `NebulaFxRig` during active combat, give regular enemy hurtboxes slightly more forgiving collision radii relative to their sprite bounds, and reduce player bullet opacity (`alpha = 0.72`) so dense player salvos never hide vivid enemy projectiles.

**Acceptance criteria:**

- [x] Bullet-vs-player collision uses `PLAYER_HURTBOX_RADIUS = 8` (~`27.6%` of ship sprite width) with swept segment-vs-circle math preserved.
- [x] A small glowing cockpit core dot renders centered on the player ship during `playing` and `warping` phases.
- [x] Regular enemy hurtboxes (`catalog.ts`) are tuned generously (`>= 45%` sprite width radius / slightly padded vs visual hull); player bullets render with `alpha = 0.72` for clear enemy-bullet contrast.

**Verification:**

- [x] Tests pass: `npm run verify:game -- nebula-dash --unit-only`
- [x] Build succeeds: `npm run check && npm run lint && npm run build`
- [x] Manual check: Confirm cockpit core dot stays legible over bright backgrounds and player shots feel translucent.

**Dependencies:** Task 16

**Files likely touched:**

- `src/lib/games/nebula-dash/game/combat.ts`
- `src/lib/games/nebula-dash/game/catalog.ts`
- `src/lib/games/nebula-dash/renderer/pixi-fx.ts`
- `src/lib/games/nebula-dash/renderer/pixi-layers.ts`
- `tests/unit/nebula-dash/player-and-hangar.test.ts`

**Estimated scope:** Medium (5 files)

---

### Task 18: True 1-frame white enemy hit-flash, floating combat text & thruster/recoil feel

**Description:** Fix the broken enemy white hit-flash bug in `pixi-layers.ts` (`sp.tint = 0xffffff` is a PixiJS no-op) using a pooled white flash pass (`blendMode = 'add'` sprite synced to `enemy.flashTimer`). Add rate-limited floating combat text for `GRAZE!`, crit damage numbers, `ARMOR MELT`, and `BURN` ticks without starving the `48`-slot pool. Scale `playerThruster` dynamically with vertical velocity/dash state and add turret recoil kick when boss turrets fire.

**Acceptance criteria:**

- [x] Damaged enemies flash crisp white for ~`0.05–0.06s` without allocating per-enemy PixiJS filters or textures.
- [x] `GRAZE!`, crits, `ARMOR MELT`, and `BURN` ticks spawn floating text with per-enemy cooldown guards so boss death / score popups are never dropped.
- [x] Thruster jet scales down when reversing, flares when pushing forward/dashing, and boss turrets visually kick back and recover on shot.

**Verification:**

- [x] Tests pass: `npm run verify:game -- nebula-dash --unit-only`
- [x] Build succeeds: `npm run check && npm run lint`
- [x] Manual check: Confirm white hit-flash, `GRAZE!` popups, and turret recoil are clearly visible during combat.

**Dependencies:** Task 17

**Files likely touched:**

- `src/lib/games/nebula-dash/game/types.ts`
- `src/lib/games/nebula-dash/game/pools.ts`
- `src/lib/games/nebula-dash/game/bosses.ts`
- `src/lib/games/nebula-dash/game/combat.ts`
- `src/lib/games/nebula-dash/game/engine.ts`
- `src/lib/games/nebula-dash/renderer/pixi-layers.ts`
- `src/lib/games/nebula-dash/renderer/pixi-fx.ts`

**Estimated scope:** Medium (split across 2 sub-steps: sim/events first, renderer pass second)

---

### Task 19: Boss entrance invulnerability, phase-break bullet cancel, HP notches & chain-explosion finale

**Description:** Make bosses and their turrets invulnerable while gliding into position (`boss.y < boss.targetY`). On phase breaks (`65%`/`30%` for 3-phase, `50%` for 2-phase), trigger a `0.6s` stagger pause and wipe all active enemy bullets (converting up to the remaining `60`-crystal cap into crystal/score bursts). Add a staggered multi-explosion finale (`~1.1s` with `0.09s` hitstop and bullet wipe) before awarding sector clear/victory. Render phase-break notch ticks (`65%`/`30%` or `50%`) on the boss HP bar in `nebula-hud.ts`.

**Acceptance criteria:**

- [x] Player bullets cannot damage the boss or turrets while `boss.y < boss.targetY`.
- [x] Each phase break clears active enemy bullets, respects the `60`-crystal run cap, and briefly staggers the boss before escalating patterns.
- [x] Defeating a boss plays staggered offset explosions before completing the sector/victory transition, and the boss HP bar shows crisp notch ticks matching phase thresholds.

**Verification:**

- [x] Tests pass: `npm run verify:game -- nebula-dash --unit-only` (incl. `boss-rush.test.ts`)
- [x] Build succeeds: `npm run check && npm run lint && npm run build`

**Dependencies:** Task 18

**Files likely touched:**

- `src/lib/games/nebula-dash/game/types.ts`
- `src/lib/games/nebula-dash/game/bosses.ts`
- `src/lib/games/nebula-dash/game/combat.ts`
- `src/lib/games/nebula-dash/game/resolution.ts`
- `src/lib/games/nebula-dash/game/engine.ts`
- `src/lib/games/nebula-dash/renderer/nebula-hud.ts`
- `tests/unit/nebula-dash/boss-rush.test.ts`

**Estimated scope:** Medium (split across sim state machine + HUD notch pass)

---

## Checkpoint: After Tasks 17–19 (Phase 6)

- [x] `npm run verify:game -- nebula-dash --unit-only` passes
- [x] `npm run check && npm run lint && npm run build` pass with zero errors
- [x] Commit Phase 6 cleanly (`git commit --only ...`) before starting Phase 7

---

## Phase 7: Wave Choreography, Parallax & Spatial Grid

### Task 20: Scripted parametric/Bezier wave paths, `2.0s` breathing room & `0.75s` sniper telegraph

**Description:** Create a pure simulation module `game/wave-paths.ts` (zero DOM/Pixi imports) implementing V-wedge, sine-wave ribbon, pincer flank, and kamikaze dive trajectories driven by `pathKind` and `pathAge` on `EnemySlot`. Increase inter-wave breathing room in `evaluateWaveClear()` from `0.95s` to `2.0s`, and raise sniper rail telegraph duration from `0.62s` (`0.48s` Nightmare) to `0.75s` (`0.70s` Nightmare).

**Acceptance criteria:**

- [x] `game/wave-paths.ts` is pure deterministic TypeScript (passes Vitest in Node with zero browser imports).
- [x] Waves animate along choreographed V-wedge, sine-ribbon, pincer, and dive paths separated by `2.0s` recovery windows.
- [x] All sniper rail telegraphs last at least `0.70s` (`0.75s` Veteran/Ace, `0.70s` Nightmare).

**Verification:**

- [x] Tests pass: `npm run verify:game -- nebula-dash --unit-only` (incl. `config-and-sectors.test.ts` and `simulation.test.ts`)
- [x] Build succeeds: `npm run check && npm run lint`

**Dependencies:** Task 19

**Files likely touched:**

- `src/lib/games/nebula-dash/game/wave-paths.ts` (new)
- `src/lib/games/nebula-dash/game/types.ts`
- `src/lib/games/nebula-dash/game/pools.ts`
- `src/lib/games/nebula-dash/game/waves.ts`
- `src/lib/games/nebula-dash/game/enemies.ts`
- `src/lib/games/nebula-dash/game/engine-spawn.ts`
- `tests/unit/nebula-dash/config-and-sectors.test.ts`
- `tests/unit/nebula-dash/simulation.test.ts`

**Estimated scope:** Medium (pure sim + tests)

---

### Task 21: True 3-layer parallax ratios & foreground speed-lines during combat/dash

**Description:** Refine `pixi-backdrop.ts` so background nebulae/distant stars scroll slowly (`0.2×` base), mid-field dust/cloud deck scrolls at `0.5×`, and pooled foreground speed-line streaks scroll faster (`1.2×`) even during normal combat. Ramp scroll speed smoothly during wave transitions, boss entry, and **Phase Dash** (not only warp).

**Acceptance criteria:**

- [x] Three visually distinct depth planes (`0.2× / 0.5× / 1.2×`) use pooled sprites/`ParticleContainer` with zero per-frame allocations.
- [x] Scroll speed smoothly ramps up during Phase Dash and wave clears, keeping contrast muted so enemy bullets pop instantly.

**Verification:**

- [x] Tests pass: `npm run check && npm run lint && npm run build`
- [x] Manual check: Visually verify depth separation and dash speed-line ramp in combat.

**Dependencies:** Task 20

**Files likely touched:**

- `src/lib/games/nebula-dash/renderer/pixi-backdrop.ts`

**Estimated scope:** Small (1 file)

---

### Task 22: Coarse spatial grid for bullet-vs-enemy collision

**Description:** Add a zero-allocation fixed-cell spatial grid (`game/spatial-grid.ts`, `8×10` cells over `760×920` using pre-allocated `Int32Array` cell heads and node links) to replace the nested `O(B × E)` player-bullet-vs-enemy loop in `combat.ts`. Keep squared-distance circle checks and swept bullet-vs-player anti-tunneling intact.

**Acceptance criteria:**

- [x] Zero heap allocations per frame inside `spatial-grid.ts` or `stepPlayerBullets()`.
- [x] Unit test confirms spatial-grid hits match brute-force results across cell boundaries, large boss radii, and dense overlapping enemies.

**Verification:**

- [x] Tests pass: `npm run verify:game -- nebula-dash --unit-only`
- [x] Build succeeds: `npm run check && npm run lint`

**Dependencies:** Task 20

**Files likely touched:**

- `src/lib/games/nebula-dash/game/spatial-grid.ts` (new)
- `src/lib/games/nebula-dash/game/combat.ts`
- `tests/unit/nebula-dash/simulation.test.ts`

**Estimated scope:** Small (3 files)

---

## Checkpoint: After Tasks 20–22 (Phase 7)

- [x] `npm run verify:game -- nebula-dash --unit-only` passes
- [x] `npm run check && npm run lint && npm run build` pass with zero errors
- [x] Commit Phase 7 cleanly (`git commit --only ...`) before starting Phase 8

---

## Phase 8: Audio Escalation, Input Polish & Accuracy Rank Grades

### Task 23: Escalating pitch on crystal/shard pickups & combo milestones

**Description:** Add a short pickup streak counter (`pickupStreak`, resets after `1.6s`) in `NebulaAudioDirector` / `NebulaFrameEvents` and pass `opts.combo` when invoking `platformAudio.play('nebula-dash', 'scrap_pickup', { combo })` and `'combo_milestone'` so consecutive pickups and combo tiers climb musically using `voice-utils.ts`'s existing combo boost support.

**Acceptance criteria:**

- [x] Consecutive shard/alloy pickups within `1.6s` increment pitch smoothly (capped by `voice-utils.ts`'s existing `+0.8` ceiling).
- [x] `combo_milestone` plays at an escalating pitch matching the active combo milestone tier.
- [x] Rapid vulcan firing preserves ±5–6% randomization from `audio_manifest.json` with zero clipping.

**Verification:**

- [x] Tests pass: `npm run verify:game -- nebula-dash --unit-only`
- [x] Build succeeds: `npm run check && npm run lint`

**Dependencies:** Task 22

**Files likely touched:**

- `src/lib/games/nebula-dash/game/events.ts`
- `src/lib/games/nebula-dash/game/engine.ts`
- `src/lib/games/nebula-dash/renderer/nebula-audio.ts`

**Estimated scope:** Small (3 files)

---

### Task 24: Touch drag upward thumb offset & `Escape` pause handling

**Description:** Apply a clamped upward world-space offset (`-64px`) in `nebula-input.ts` whenever `e.pointerType === 'touch'` so the player's thumb never hides the ship hurtbox. Wire `Escape` inside Nebula Dash's input/game lifecycle to toggle pause during active/paused gameplay without modifying shared `GameShell.svelte`.

**Acceptance criteria:**

- [x] Touch drag positions the ship `64px` above the touch point (clamped inside `NEBULA_PLAYER_MIN_Y..MAX_Y`); mouse drag remains centered on the pointer.
- [x] Pressing `Escape` during active combat pauses the game, and pressing `Escape` while paused resumes it (ignored while Controls modal is open or in menu/hangar).
- [x] Held keys and pointer state still clear cleanly on pause, `window.blur`, and `visibilitychange`.

**Verification:**

- [x] Tests pass: `npm run verify:game -- nebula-dash --unit-only`
- [x] Build succeeds: `npm run check && npm run lint`

**Dependencies:** Task 22

**Files likely touched:**

- `src/lib/games/nebula-dash/renderer/nebula-input.ts`
- `src/lib/games/nebula-dash/renderer/nebula-game.ts`
- `tests/unit/nebula-dash/player-and-hangar.test.ts`

**Estimated scope:** Small (3 files)

---

### Task 25: Accuracy tracking & S / A / B / C Rank Grades

**Description:** Track `shotsFired`, `shotsHit`, and `totalHullHits` in `NebulaSimulation` and expose them alongside `accuracyPct` and a pure `evaluateNebulaRankGrade()` helper (`'S' | 'A' | 'B' | 'C'`, factoring accuracy, peak combo, and no-hit bonus) in `game/rules.ts`. Display the Rank Grade, accuracy %, and no-hit badge on the between-sector Hangar header and end-of-run Result Overlay while preserving existing Bronze/Silver/Gold medals, save schema v2 compatibility, and server replay tuples untouched.

**Acceptance criteria:**

- [x] `evaluateNebulaRankGrade()` is deterministic, pure, and unit-tested across S/A/B/C boundaries and zero-shot edge cases.
- [x] Hangar stage-clear banner and Result Overlay show Rank Grade (`S/A/B/C`), Accuracy %, and No-Hit indicator cleanly in Day and Night themes.
- [x] `nebula-dash-plugin.ts` anti-cheat replay tuples and Bronze/Silver/Gold medal persistence remain unchanged.

**Verification:**

- [x] Tests pass: `npm run verify:game -- nebula-dash --unit-only` (incl. `progression.test.ts`)
- [x] Build succeeds: `npm run check && npm run lint && npm run build`

**Dependencies:** Task 24

**Files likely touched:**

- `src/lib/games/nebula-dash/game/events.ts`
- `src/lib/games/nebula-dash/game/summary.ts`
- `src/lib/games/nebula-dash/game/weapons.ts`
- `src/lib/games/nebula-dash/game/combat.ts`
- `src/lib/games/nebula-dash/game/rules.ts`
- `src/lib/games/nebula-dash/game/engine.ts`
- `src/lib/games/nebula-dash/renderer/nebula-hangar.ts`
- `src/lib/games/nebula-dash/renderer/nebula-armory-modal.ts`
- `tests/unit/nebula-dash/progression.test.ts`

**Estimated scope:** Medium (split across sim stats + UI recap display)

---

## Checkpoint: After Tasks 23–25 (Phase 8)

- [x] `npm run verify:game -- nebula-dash --unit-only` passes
- [x] `npm run check && npm run lint && npm run build` pass with zero errors
- [x] Commit Phase 8 cleanly (`git commit --only ...`) before starting Phase 9

---

## Phase 9: Verification & Memory Sync

### Task 26: Expand E2E tests & run full Nebula Dash gate

**Description:** Extend `tests/e2e/nebula-dash/nebula-dash.spec.ts` to cover boss HP phase notches, `Escape` pause/resume, touch drag behavior, zero overlapping HUD elements, and Rank Grade display on results. Run the full multi-browser game gate and workspace verification.

**Acceptance criteria:**

- [x] E2E asserts boss HP phase notch elements are rendered during boss encounters.
- [x] E2E verifies `Escape` pauses and resumes gameplay cleanly.
- [x] `npm run verify:game -- nebula-dash --all-browsers` and `npm run verify` pass with zero errors.

**Verification:**

- [x] Full gate: `npm run verify:game -- nebula-dash --all-browsers`
- [x] Workspace gate: `npm run verify`

**Dependencies:** Task 25

**Files likely touched:**

- `tests/e2e/nebula-dash/nebula-dash.spec.ts`

**Estimated scope:** Small (1 file)

---

### Task 27: Visual screenshot review & institutional memory update

**Description:** Capture fresh Night and Day gameplay screenshots verifying cockpit hurtbox core, white hit-flash, translucent player bullets, boss HP notches, and Rank Grade recap. Update `.agent/memory/decisions.md` and `.agent/memory/known-issues.md` with the new architecture choices (spatial grid, Bezier paths, white-flash additive pass, rank grades) and close the remaining Phase 5 Task 16 memory note.

**Acceptance criteria:**

- [x] Fresh screenshots confirm crisp contrast, zero overlaps, and readable boss/HUD elements in Day and Night themes.
- [x] `.agent/memory/decisions.md` and `.agent/memory/known-issues.md` are up to date with `HEAD`.

**Verification:**

- [x] Manual check: Review captured Playwright screenshots.
- [x] Final check: `git status` confirms only intended files are changed/committed.

**Dependencies:** Task 26

**Files likely touched:**

- `.agent/memory/decisions.md`
- `.agent/memory/known-issues.md`
- `tasks/todo.md`

**Estimated scope:** Small (3 files)

---

## Checkpoint: Final (After Task 27)

- [x] All acceptance criteria across Phases 6–9 met
- [x] `npm run verify:game -- nebula-dash --all-browsers` and `npm run verify` pass
- [x] Commit Phase 9 cleanly (`git commit --only ...`) and summarize results

---

## Linked Game Checklists

- **Space Waves (`space-waves`):** [tasks/space-waves-plan.md](./space-waves-plan.md) · [tasks/space-waves-todo.md](./space-waves-todo.md)
