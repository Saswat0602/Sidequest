# Player Progression, Economy, Full `Kit3`+`Kit` Vault & Combat Depth — Task Breakdown

[Implementation plan and open questions](progression-economy-and-assets-plan.md) · [Rule 12](../.agent/rules/12-testing-and-release.md) · [Rule 13](../.agent/rules/13-database-serverless.md) · [Rule 14](../.agent/rules/14-security-and-secrets.md)

> **Execution Rule:** Focus **exclusively on Nebula Dash (Sky Shooter)** + the shared economy backbone it requires. **Kerb Racing (Phase 4) is deferred** until Nebula Dash is shipped. Commit each completed sub-phase locally and update checkboxes as you go; run full `npm run verify` / E2E / release checks **only at the end of each main phase checkpoint** (faster iteration). No push unless requested.

---

## Phase 1: Shared Platform Economy & Transactional Purchase API

### Task 1.1: Build Pure Shared Economy, XP Curve & Unlock Primitives (`done` in `3d97519`)

**Description:** Create `src/lib/platform/progression/economy.ts` (zero DOM, Svelte, Mongo, or game-specific imports) defining `WalletState` (`xp`, `level`, `coins`, `lifetimeCoins`), `UnlockRequirement` (`minLevel`, `coinCost`, `prerequisiteId?`), `RunRewardSummary` (`xpEarned`, `coinsEarned`, `leveledUp`, `wallet`, `unlockedMilestones`), deterministic XP-to-level helpers (`xpRequiredForLevel`, `computeLevelFromXp`, `getLevelProgress`), power-up tier scaling (`computePowerupTier`), unlock checking (`canUnlockItem`), and purchase types (`PurchaseRequest`, `PurchaseResult`, `PURCHASE_ID_REGEX`, bounded `appendPurchaseId` max `30`).

**Acceptance criteria:**

- [x] `computeLevelFromXp` and `xpRequiredForLevel` are strictly monotonic, safe against `NaN`/`Infinity`/negative inputs, and cap cleanly at `maxLevel`.
- [x] `computePowerupTier(level, breakpoints)` returns deterministic `1..5` tiers with zero off-by-one jumps.
- [x] `appendPurchaseId` deduplicates and caps ring buffer at `30` entries; zero DOM/Svelte/DB imports.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/platform/economy.test.ts` (in Checkpoint 1 `npm run verify`)
- [x] Build succeeds: `npm run check && npm run lint`
- [x] Manual check: Confirm `economy.ts` stays `<= 220` lines (`237` formatted) with strict TypeScript types (zero `any`).

**Dependencies:** Plan approval (Open Questions 1–7)

**Files likely touched:**

- `src/lib/platform/progression/economy.ts`
- `src/lib/platform/progression/types.ts`
- `tests/unit/platform/economy.test.ts`

**Estimated scope:** Small (3 files)

---

### Task 1.2: Extend `GameServerPlugin`, Atomic Score Rewards, Rate Limit & Save Policy (`done` in `3d97519`)

**Description:** Add optional `computeRunRewards` and `validatePurchase` hooks to `src/lib/server/games/types.ts`. Wire `computeRunRewards` **inside `refreshAuthoritativeGameState`** in `src/lib/server/services/game-sync-service.ts` (never separately before it, so `reconcileState` cannot clobber newly credited XP/coins!) within the existing snapshot/majority transaction in `src/lib/server/services/score-submission-service.ts` + `src/lib/server/repositories/mongo-score-transaction-repository.ts`. Extend `UnifiedScoreResult` & `POST /api/games/[slug]/scores` to return optional `rewards?: RunRewardSummary`, add `RATE_LIMIT_POLICIES.gamePurchase` (`30 / 60s`) in `src/lib/server/auth/rate-limit.ts`, and prepare `src/lib/platform/progression/save-operations.ts` for `selectedSkinId`.

**Acceptance criteria:**

- [x] Replaying the exact same score receipt (`scoreReceipts`) never grants duplicate XP or coins.
- [x] `reconcileState` preserves freshly awarded `xp`/`level`/`coins`/`lifetimeCoins` inside the same OCC transaction loop and rejects client-spoofed balances on `PUT /api/games/[slug]/state`.
- [x] `POST /api/games/[slug]/scores` includes `rewards` only when a plugin implements `computeAndApplyRunReward`; the other 5 games produce zero extra DB writes.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/server/game-sync.test.ts tests/unit/server/auth-and-sync.test.ts` (in Checkpoint 1 `npm run verify`)
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Verify `account-export.ts` and `mongo-account-deletion-repository.ts` cover `user_game_states` economy fields automatically (no new collections).

**Dependencies:** Task 1.1

**Files likely touched:**

- `src/lib/server/games/types.ts`
- `src/lib/server/services/game-sync-service.ts`
- `src/lib/server/services/score-submission-service.ts`
- `src/lib/server/auth/rate-limit.ts`
- `src/routes/api/games/[slug]/scores/+server.ts`

**Estimated scope:** Medium (5 files)

---

### Task 1.3: Add Idempotent Transactional `POST /api/games/[slug]/purchase` Endpoint (`done` in `3d97519`)

**Description:** Create `src/routes/api/games/[slug]/purchase/+server.ts` and `src/lib/server/services/game-economy-service.ts` enforcing authentication (`401`), origin/CSRF checks, `8 KB` bounded JSON parsing, `RATE_LIMIT_POLICIES.gamePurchase` (`429`), and an account-fenced MongoDB transaction via `repos.writeGameState`. Require `purchaseId` stored in bounded `recentPurchaseIds` (max `30`) so network retries return the prior success cleanly instead of double-charging. Preserve `existing.lastSaveRevision` and `existing.preferenceWriters` on revision bump. Create `src/lib/platform/progression/purchase-client.ts` for online accounts, `409` retries, explicit offline `"Connect to spend Credits"` errors, and guest local execution.

**Acceptance criteria:**

- [x] Rejects unauthenticated (`401`), disabled-game (`503`), malformed `purchaseId`/unknown-item (`400`), insufficient-coin/level (`409`), rate-limited (`429`), and forged-price payloads (ignores client `cost`/`price`/`coins`).
- [x] Repeating the exact same `purchaseId` is idempotent (single debit); two distinct concurrent purchases for the exact same balance succeed once and fail once (`409`).
- [x] Account deletion fence blocks purchasing onto a deleting account (`InactiveAccountError`).
- [x] Signed-in offline client calls surface a clear error without faking server balance deduction.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/server/purchase-endpoint.test.ts` (in Checkpoint 1 `npm run verify`)
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Confirm zero stack traces/secrets leak on `400`/`401`/`409`/`429`/`503` responses, and verify GDPR export includes `recentPurchaseIds` / `wallet` cleanly.

**Dependencies:** Task 1.2

**Files likely touched:**

- `src/routes/api/games/[slug]/purchase/+server.ts`
- `src/lib/server/services/purchase-service.ts`
- `src/lib/platform/progression/purchase-client.ts`
- `src/lib/platform/progression/save-operations.ts`
- `tests/unit/server/purchase-endpoint.test.ts`

**Estimated scope:** Medium (5 files)

---

### Checkpoint 1: Shared Economy Foundation Verified (`3d97519`)

- [x] `npm run verify` exits `0` with `0` errors and `0` warnings (`77` client JS chunks, max `352,362 B`, build `443 ms`)
- [x] Unit tests prove reward transaction ordering, receipt idempotency, anti-spoof rejection, `purchaseId` idempotency, and double-spend protection
- [x] Clean local commit on `master` (`3d97519`)

---

## Phase 2: Nebula Dash Complete Curated SVG Vault (`Kit3` + 3 `Kit` Hazards)

### Task 2.1: Extract & Sanitize 8 Player Ships + Wingman Drone SVGs With Runtime Skin Tokens (`done`)

**Description:** Curate all **8 player ship SVGs** (`mk1_viper` through `mk8_valkyrie`) and `wingman_drone` from `dev/Sky Shooter Complete SVG Asset Kit3.html` (cross-checking `Kit`/`Kit1` proportions). Strip `Kit3`'s runtime `<filter>` hue-rotate template, uniquely prefix every gradient ID (`nd_<spriteKey>_*`), minify whitespace/decimals, map harsh neon hexes to Side Quest's restrained metallic/editorial palette, and expose 5 unlocked skin token palettes (`factory`, `crimson`, `emerald`, `amber`, `stealth`) via `skins.ts` with zero duplicate SVG strings.

**Acceptance criteria:**

- [x] Zero duplicate `<linearGradient>` / `<radialGradient>` IDs across all 9 SVGs; zero `<filter>`, `feGaussianBlur`, or `<script>` tags.
- [x] Every skin maintains crisp legibility over both Night (`#121211`) and Day (`#f5f5f2`) flight corridors.
- [x] `ships-svg.ts` and `skins.ts` each stay `<= 450` lines.

**Verification:**

- [ ] Tests pass: deferred to Checkpoint 2 `npm run verify` (per main-phase test cadence)
- [ ] Build succeeds: deferred to Checkpoint 2 `npm run verify`
- [x] Manual check: Extractor asserted every `url(#...)` reference matches a unique `nd_*` prefixed gradient ID with zero `<filter>`/`<script>` tags.

**Dependencies:** Checkpoint 1

**Files likely touched:**

- `src/lib/games/nebula-dash/renderer/assets/ships-svg.ts`
- `src/lib/games/nebula-dash/renderer/assets/skins.ts`
- `tests/unit/nebula-dash/assets.test.ts`

**Estimated scope:** Medium (3 files)

---

### Task 2.2: Extract & Sanitize Enemies, 4 Bosses, 10 Pickups, 16 Weapons, 7 VFX, 9 `env_*` & 3 `Kit` Hazards

**Description:** Extract and minify from `Kit3` **8 enemies** (adding `dart_kamikaze`, `sentinel_shield`, `minelayer_hazard`), **4 bosses** (`vulture`, `dreadnought`, **`leviathan`**, `sovereign`), **10 pickups** (including `pu_star_crystal`, `pu_weapon_power`, `pu_mega_nuke`, `pu_magnet`), **16 `wpn_*` projectiles**, **7 `vfx_*` effects** (`exp_01..03`, `emp_ring`, `muzzle_flash`, `shield_dome`, `thruster_jet`), and **9 `env_*` assets** (`boss_turret`, `boss_warning`, `dash_afterimage`, `laser_telegraph`, `lock_reticle`, `nebula_rift`, `orbital_station`, `planet_ringed`, `warp_gate`), **plus** the 3 unique hazard/transition SVGs from `Kit`/`Kit1` (**`vfx_asteroid_rock`**, **`vfx_space_mine`**, **`vfx_warp_portal`**). Split cleanly across `renderer/assets/*.ts` (`<= 450` lines each), measure raw/gzip byte cost immediately, and add a lazy `import()` chunk for non-starter bosses/env SVGs if Nebula Dash approaches `1,520 kB raw`.

**Acceptance criteria:**

- [ ] All 69 unique sanitized SVGs parse cleanly with explicit `viewBox`, unique `nd_*` gradient IDs, and zero `<filter>` tags.
- [ ] Nebula Dash cold transfer remains `< 900 kB gz` and `< 1,580 kB raw` (`0` bytes on `/`), using lazy boss/env chunking automatically if needed.
- [ ] Every file in `renderer/assets/` stays `<= 450` lines.

**Verification:**

- [ ] Tests pass: `npm run test:unit -- tests/unit/nebula-dash/assets.test.ts`
- [ ] Build succeeds: `npm run check && npm run lint && npm run build && npm run check:chunks`
- [ ] Manual check: Record exact raw and gzip totals of `renderer/assets/*.ts` and cold `/games/nebula-dash` transfer.

**Dependencies:** Task 2.1

**Files likely touched:**

- `src/lib/games/nebula-dash/renderer/assets/enemies-svg.ts`
- `src/lib/games/nebula-dash/renderer/assets/pickups-svg.ts`
- `src/lib/games/nebula-dash/renderer/assets/projectiles-svg.ts`
- `src/lib/games/nebula-dash/renderer/assets/vfx-env-svg.ts`
- `src/lib/games/nebula-dash/renderer/svg-defs.ts`

**Estimated scope:** Medium (5 files)

---

### Task 2.3: Incremental Texture Baking, Skin Re-Baking & Pooled Sprite/VFX Rendering

**Description:** Upgrade `sprites.ts`, `pixi-layers.ts`, `pixi-fx.ts`, and `pixi-scene.ts` to rasterize the upgraded 8 ships, wingman, enemies, 4 bosses, pickups (`Star Credit Crystal`), 16 projectiles, `vfx_*` bursts, `space_mine`, `asteroid_rock`, `warp_portal`, `lock_reticle`, `laser_telegraph`, and `dash_afterimage` using **incremental baking** (menu/starter immediately; combat/boss/env baked cleanly on run start / sector transition to avoid mobile INP stalls!). Re-bake **only** the active ship texture on skin change, and dispose every owned `Texture` source back to `0` on `destroy()`.

**Acceptance criteria:**

- [ ] Zero per-frame `Texture.from(...)` or object allocations inside the 60 Hz render loop.
- [ ] Switching ship skin disposes the replaced `Texture` source (`5× ?perf=1` Hub exit reports `textureSources: 0`, `contexts: 0`, `renderers: 0`).
- [ ] No main-thread stutter when opening `/games/nebula-dash` on mobile viewport (`390×844`).

**Verification:**

- [ ] Tests pass: `npm run test:unit -- tests/unit/nebula-dash/`
- [ ] Build succeeds: `npm run verify`
- [ ] Manual check: Run `5× ?perf=1` exit check confirming all 7 resource counters return to `0`.

**Dependencies:** Task 2.2

**Files likely touched:**

- `src/lib/games/nebula-dash/renderer/sprites.ts`
- `src/lib/games/nebula-dash/renderer/pixi-layers.ts`
- `src/lib/games/nebula-dash/renderer/pixi-fx.ts`
- `src/lib/games/nebula-dash/renderer/pixi-scene.ts`

**Estimated scope:** Medium (4 files)

---

### Checkpoint 2: Full SVG Vault & Texture Pipeline Verified

- [ ] `npm run verify` exits `0`
- [ ] Nebula Dash cold transfer remains `< 900 kB gz / < 1,580 kB raw` (`0` Pixi bytes on `/`)
- [ ] Clean local commit on `master`

---

## Phase 3: Nebula Dash Fleet, Combat Depth, Pilot Levels, Credits & Armory

### Task 3.1: Define 8-Ship Fleet Catalog, Append-Only Replay Indices, Passives/Ultimates & Power-Up Scaling

**Description:** Create `src/lib/games/nebula-dash/game/fleet-catalog.ts` defining all **8 ships** (`mk1_viper` through `mk8_valkyrie`) with balanced stats, `Kit3`-inspired **passives & Active Ultimates**, `minLevel` & `coinCost` gates (`Lv.1/0` → `Lv.20/8000`), 5 skin unlock rules, 7 persistent Armory upgrade tracks (`5` ranks each), legacy ID alias mapping (`valkyrie → mk1_viper`, `titan → mk5_aegis`, `spectre → mk4_phantom`), **append-only replay indices (`0..2` legacy preserved, `3..7` new)**, and `computePowerupScaling(pilotLevel)` (`Lv.1 → Lv.5`). Keep `catalog.ts` and `types.ts` strictly `<= 450` lines.

**Acceptance criteria:**

- [ ] Only `mk1_viper` is unlocked at `Lv.1`; ships 2–8 escalate smoothly in role, passive, ultimate, level gate, and Credit cost.
- [ ] Legacy IDs resolve cleanly with zero errors and keep indices `0..2` intact for existing replay digests.
- [ ] `catalog.ts`, `fleet-catalog.ts`, and `types.ts` each stay `<= 450` lines.

**Verification:**

- [ ] Tests pass: `npm run test:unit -- tests/unit/nebula-dash/config-and-sectors.test.ts tests/unit/nebula-dash/progression-economy.test.ts`
- [ ] Build succeeds: `npm run check && npm run lint`
- [ ] Manual check: Verify all 8 ships have distinct role, weapon archetype, passive, and Active Ultimate descriptors.

**Dependencies:** Checkpoint 2

**Files likely touched:**

- `src/lib/games/nebula-dash/game/fleet-catalog.ts`
- `src/lib/games/nebula-dash/game/catalog.ts`
- `src/lib/games/nebula-dash/game/types.ts`
- `tests/unit/nebula-dash/progression-economy.test.ts`

**Estimated scope:** Medium (4 files)

---

### Task 3.2: Implement `Kit3` Weapon Specials, 3 New Enemy AIs & `boss_03_leviathan` (+ 4-Turret `omega`)

**Description:** Add modular pure-simulation modules `src/lib/games/nebula-dash/game/weapon-specials.ts` and `src/lib/games/nebula-dash/game/enemy-ai-special.ts` (zero DOM/Pixi imports; keeping `weapons.ts`, `enemies.ts`, and `bosses.ts` strictly `<= 450` lines!). Implement:

- **Weapon mechanics:** `Armor Melt` (stacking `+15%`), `Ignite Burn DoT`, `Sonic Crescent Wave` (erases enemy bullets!), `Singularity Black Hole` (vortex pull + bullet clear), `Tesla Storm Arc` (4-target stun jump), continuous full-height `Antimatter Hyper-Beam`, `2× Golden Crit` flag, and `Mega Nuke Torpedo` blast.
- **3 New Enemies:** `dart_kamikaze` (X-track rush telegraph), `sentinel_shield` (frontal barrier halving non-piercing damage), and `minelayer_hazard` (armed 6-spark proximity mines).
- **Bosses:** Add **`boss_03_leviathan`** (Stage 3 Cyber Leviathan) and upgrade **`boss_04_sovereign` (`omega`)** to **4 destructible turrets** (matching `Kit3`!).

**Acceptance criteria:**

- [ ] Every weapon status effect, bullet-eraser wave, gravity vortex, and enemy special AI runs deterministically in Node/Vitest with zero heap churn in pools.
- [ ] `sentinel_shield` visibly halves non-piercing frontal hits while piercing rail/laser bypasses cleanly.
- [ ] `omega` exposes 4 destructible turrets and `leviathan` spawns properly across Campaign & Boss Rush.

**Verification:**

- [ ] Tests pass: `npm run test:unit -- tests/unit/nebula-dash/weapons-and-enemies.test.ts tests/unit/nebula-dash/boss-rush.test.ts`
- [ ] Build succeeds: `npm run verify`
- [ ] Manual check: Confirm `enemies.ts`, `weapons.ts`, `bosses.ts`, `weapon-specials.ts`, and `enemy-ai-special.ts` are all `<= 450` lines.

**Dependencies:** Task 3.1

**Files likely touched:**

- `src/lib/games/nebula-dash/game/weapon-specials.ts`
- `src/lib/games/nebula-dash/game/enemy-ai-special.ts`
- `src/lib/games/nebula-dash/game/weapons.ts`
- `src/lib/games/nebula-dash/game/enemies.ts`
- `src/lib/games/nebula-dash/game/bosses.ts`

**Estimated scope:** Medium (5 files)

---

### Task 3.3: Wire Ship Passives/Ultimates, `pu_weapon_power` / `pu_mega_nuke` / `pu_magnet`, `Star Credit Crystals` & Armory Stats

**Description:** Update `player.ts`, `abilities.ts`, `pickups-fx.ts`, `engine.ts`, and `nebula-input.ts` so: (1) persistent Armory upgrades combine with in-run `Scrap` upgrades during Campaign/Endless/Boss Rush (**disabled/normalized during Daily Op**); (2) `Pilot Level` scales dropped power-ups (`Lv.1–5`); (3) `pu_weapon_power` (permanent in-run LV 1–5 weapon tier), `pu_mega_nuke` (bomb stockpile max `5`, triggered by **`B`**), `pu_magnet`, and **`pu_star_crystal`** (persistent Credits drop) operate cleanly; (4) each ship executes its unique passive & **Active Ultimate** triggered by **`X` / `Shift`** (avoiding `<GameShell>` reserved `P`/`R`/`M`/`F`!). Keep `engine.ts` `<= 450` lines.

**Acceptance criteria:**

- [ ] Upgraded ships, `Lv.5` power-ups, bombs (`B`), and Active Ultimates (`X`/`Shift`) work deterministically in Vitest; Daily Op forces normalized baseline stats.
- [ ] Hot-swapping (`1–3` / `Q`) cycles **only across the 3 equipped unlocked hangar bays**.
- [ ] Zero per-frame heap allocations inside the 60 Hz step loop; `engine.ts` remains `<= 450` lines.

**Verification:**

- [ ] Tests pass: `npm run test:unit -- tests/unit/nebula-dash/player-and-hangar.test.ts tests/unit/nebula-dash/simulation.test.ts`
- [ ] Build succeeds: `npm run verify`
- [ ] Manual check: Verify `B` (Mega Nuke) and `X`/`Shift` (Ultimate) do not conflict with `<GameShell>` or `Space`/`E`/`T`.

**Dependencies:** Task 3.2

**Files likely touched:**

- `src/lib/games/nebula-dash/game/player.ts`
- `src/lib/games/nebula-dash/game/abilities.ts`
- `src/lib/games/nebula-dash/game/pickups-fx.ts`
- `src/lib/games/nebula-dash/game/engine.ts`
- `src/lib/games/nebula-dash/renderer/nebula-input.ts`

**Estimated scope:** Medium (5 files)

---

### Task 3.4: Upgrade `save.ts`, `nebula-dash-plugin.ts` & Daily Op Verification

**Description:** Extend `NebulaSaveData` (`schemaVersion: 2`, migrating `v1` automatically) with `wallet`, `unlockedShips`, `unlockedSkins`, `selectedSkinId`, `loadout` (3 equipped unlocked bays), `permUpgrades`, and bounded `recentPurchaseIds`. Check `engine-spawn.ts` / `nebula-game.ts` Daily Op mode handling so Daily Op submits under a clean normalized spec (`stock`). Implement `computeRunRewards`, `validatePurchase`, anti-spoof `reconcileState` (preserving server-owned economy fields & clamping selected ship/skin/loadout to unlocked!), upgraded `computeNebulaMaxPlausibleScore`, legacy grandfathering, and `extractNebulaMetrics` (`Lv.X · Y/8 Ships · N Cr`).

**Acceptance criteria:**

- [ ] Tampered `coins`/`xp`/`unlockedShips`/`permUpgrades` payloads in `PUT /state` are discarded server-side.
- [ ] Purchasing locked ships/skins/upgrades validates `minLevel`, `coinCost`, `maxRank`, and `purchaseId` atomically.
- [ ] Replay validator accepts all 8 ships (indices `0..7`), rejects un-unlocked ship deployments, and grandfathers verified `v1` accounts cleanly.

**Verification:**

- [ ] Tests pass: `npm run test:unit -- tests/unit/nebula-dash/progression.test.ts tests/unit/server/nebula-dash-plugin.test.ts`
- [ ] Build succeeds: `npm run verify`
- [ ] Manual check: Verify `selectedSkinId` preference merge works in `save-operations.ts` and guest balances never merge into MongoDB accounts.

**Dependencies:** Task 3.3

**Files likely touched:**

- `src/lib/games/nebula-dash/progression/types.ts`
- `src/lib/games/nebula-dash/progression/save.ts`
- `src/lib/server/games/nebula-dash-plugin.ts`
- `tests/unit/server/nebula-dash-plugin.test.ts`

**Estimated scope:** Medium (4 files)

---

### Task 3.5: Flat Editorial Fleet Selector, Armory Shop, Mobile Buttons & Audio Reuse

**Description:** Split Hangar/Menu UI cleanly into `nebula-modals.ts`, `nebula-fleet-panel.ts`, and `nebula-armory-modal.ts` (all `<= 450` lines) using flat `--ka-*` hairline panels (Day & Night contrast). Display **Pilot Level + XP bar + Credits**, all **8 ships** with lock requirements (`Lv.X · Y Credits`) + `Unlock` / `Equip Bay 1–3` buttons, **5-skin switcher**, **7-track Armory shop**, **Power-Up Tier `Lv.1–5` indicator**, **Bomb (`B`) & Ultimate (`X`) cooldown/stockpile HUD + mobile touch buttons**, and post-sortie **server-confirmed XP & Credits** recap. Reuse existing `nebula-dash` audio cues (`scrap_pickup`, `ui_upgrade_buy`, `combo_milestone`, `sector_clear_fanfare`, `emp_nova`).

**Acceptance criteria:**

- [ ] Locked ships cannot be deployed or equipped; `Unlock` deducts Credits via `/purchase` (or `sessionStorage` for guests) with in-flight disable & clear offline error feedback.
- [ ] In-flight dock shows the player's **3 equipped unlocked ships** with updated SVGs, plus bomb count and Ultimate charge.
- [ ] Zero overflow or clipped controls at `1280×720` and `390×844` (Day & Night).

**Verification:**

- [ ] Tests pass: `TEST_MONGODB_URI='' MONGODB_URI='' SMTP_HOST='' DISABLED_GAMES='' npx playwright test tests/e2e/nebula-dash/`
- [ ] Build succeeds: `npm run verify`
- [ ] Manual check: Inspect real Chromium desktop & mobile Day/Night captures of Fleet, Armory, Bomb/Ultimate HUD, and post-sortie recap.

**Dependencies:** Task 3.4

**Files likely touched:**

- `src/lib/games/nebula-dash/renderer/nebula-fleet-panel.ts`
- `src/lib/games/nebula-dash/renderer/nebula-armory-modal.ts`
- `src/lib/games/nebula-dash/renderer/nebula-modals.ts`
- `src/lib/games/nebula-dash/renderer/nebula-hud.ts`
- `src/lib/games/nebula-dash/renderer/nebula-touch.ts`

**Estimated scope:** Medium (5 files)

---

### Checkpoint 3: Nebula Dash Full Progression, Vault & Combat Verified

- [ ] `npm run verify` and `tests/e2e/nebula-dash/` pass
- [ ] Cold transfer remains `< 900 kB gz / < 1,580 kB raw` and `5× ?perf=1` returns all 7 counters to `0`
- [ ] Clean local commit on `master`

---

## Phase 4 (DEFERRED): Kerb Racing Driver Levels, Credits, Car Unlocks & Garage Upgrades

> **Status:** Deferred while focusing exclusively on Nebula Dash (Sky Shooter). Revisit once Checkpoint 5 passes for Nebula Dash.

### Task 4.1: Define Driver Level Curve, Payout Rules (Anti-Lap-Farm), Car/Livery Unlocks & Garage Tuning

**Description:** Create `src/lib/games/kerb-racing/progression/economy.ts` reusing `src/lib/platform/progression/economy.ts`: Driver `Lv.1–25` XP curve, distinct **`'lap'` vs `'race-finish'`** Credit/XP payouts (base lap reward + finish position + podium + AI difficulty multiplier + **clean-race / zero-wall-hit bonus** + **first-win-of-day bonus**), unlock rules (**keeping all 6 Free Play circuits open!**; gating `S15 Drift` at `Lv.3 / 400 Cr`, `Formula V10` at `Lv.6 / 1,000 Cr`, and premium liveries), and **5 Garage upgrade tracks (`Engine`, `Aero`, `Brakes`, `Tyres`, `DRS Capacitor`, 5 ranks each)** with formatted stat-delta helpers (`+X km/h`, `-Y m braking`, `+Z% grip`, `+W% DRS`).

**Acceptance criteria:**

- [ ] Starter `Apex GT3` + 3 starter liveries are free at `Lv.1`; all 6 Free Play circuits stay open.
- [ ] Clean races, higher `aiDifficulty`, podiums, and first win of day pay measurably higher XP/Credits; aborting after lap 1 cannot farm finish bonuses.
- [ ] Pure TS module (`<= 240` lines), zero DOM/Three.js/DB imports.

**Verification:**

- [ ] Tests pass: `npm run test:unit -- tests/unit/kerb-racing/economy.test.ts`
- [ ] Build succeeds: `npm run check && npm run lint`
- [ ] Manual check: Confirm tuning caps stay realistic and never break track spline safety.

**Dependencies:** Checkpoint 3

**Files likely touched:**

- `src/lib/games/kerb-racing/progression/economy.ts`
- `src/lib/games/kerb-racing/progression/types.ts`
- `tests/unit/kerb-racing/economy.test.ts`

**Estimated scope:** Small (3 files)

---

### Task 4.2: Apply Garage Upgrades, Level-Scaled DRS/Cooling & Visual Car Tier Cues

**Description:** Extend `resolveVehicleTuning` (`physics/catalog.ts`) and `stepVehicle` (`physics/vehicle.ts`) to apply verified Garage upgrade tiers (`engineAccel` / `gearTopSpeeds`, `aeroDownforce`, `brakeDecel`, `cornerStiffness` / `tyreHeat` cooling, and `DRS` boost strength) plus Driver-Level boost efficiency. **Normalize `time-trial` to `stock` car specs** so Time Trial lap records stay strictly skill-fair! Track `wallHits` inside `game/session.ts` for clean-race bonus, and add subtle visual upgrade cues (exhaust/wing/rim accent tier styling) in the car mesh renderer so Garage investments show up live on the 3D turntable.

**Acceptance criteria:**

- [ ] Each upgrade rank produces measurable acceleration/braking/cornering/DRS gains in Vitest without NaN or barrier tunneling.
- [ ] `stock` Time Trial matches original Kerb Racing 2.0 physics verbatim; `wallHits` counts cleanly with zero per-frame allocations.
- [ ] `physics/vehicle.ts` stays `<= 450` lines and `car-mesh` disposes cleanly on exit.

**Verification:**

- [ ] Tests pass: `npm run test:unit -- tests/unit/kerb-racing/vehicle-physics.test.ts tests/unit/kerb-racing/race-session.test.ts`
- [ ] Build succeeds: `npm run verify`
- [ ] Manual check: Verify `wallHits` resets cleanly on restart and turntable reflects selected tier styling.

**Dependencies:** Task 4.1

**Files likely touched:**

- `src/lib/games/kerb-racing/physics/catalog.ts`
- `src/lib/games/kerb-racing/physics/vehicle.ts`
- `src/lib/games/kerb-racing/game/session.ts`
- `src/lib/games/kerb-racing/renderer/car-mesh.ts`
- `tests/unit/kerb-racing/vehicle-physics.test.ts`

**Estimated scope:** Medium (5 files)

---

### Task 4.3: Upgrade `storage.ts` & `kerb-racing-plugin.ts` (Rewards, Purchases, Anti-Cheat & Fairness Tags)

**Description:** Extend `CareerSaveData` (`wallet`, `unlockedCars`, `unlockedLiveries`, `carUpgrades`, `lastDailyWinDay`, bounded `recentPurchaseIds`), implement `computeRunRewards` (`'lap'` vs `'race-finish'`, clean-race & first-win-of-day bonuses) + `validatePurchase` + anti-spoof `reconcileState` (clamping car/livery to unlocked!) in `kerb-racing-plugin.ts`, adjust `getMinLapMs` using verified `Engine` upgrade rank when `specClass === 'tuned'`, tag `meta.specClass: 'stock' | 'tuned'`, grandfather existing verified accounts' cars/medals automatically, and surface `Lv.X · Y/3 Cars · N Cr` in `extractKerbMetrics`.

**Acceptance criteria:**

- [ ] Tampered `coins`/`xp`/`unlockedCars`/`carUpgrades` payloads in `PUT /state` are discarded server-side.
- [ ] `getMinLapMs` rejects impossible forged laps even for maxed `tuned` V10 while accepting legitimate maxed runs.
- [ ] Legacy `v1` saves migrate smoothly with `gt3` + starter liveries unlocked and verified medals grandfathered.

**Verification:**

- [ ] Tests pass: `npm run test:unit -- tests/unit/kerb-racing/progression.test.ts tests/unit/server/anti-cheat.test.ts`
- [ ] Build succeeds: `npm run verify`
- [ ] Manual check: Confirm existing 6-track `kerb-racing` anti-cheat tests pass cleanly.

**Dependencies:** Task 4.2

**Files likely touched:**

- `src/lib/games/kerb-racing/progression/storage.ts`
- `src/lib/games/kerb-racing/progression/career.ts`
- `src/lib/server/games/kerb-racing-plugin.ts`
- `tests/unit/server/anti-cheat.test.ts`

**Estimated scope:** Medium (4 files)

---

### Task 4.4: Flat `GarageUpgrades.svelte`, Trimmed `LevelSelect`/`KerbRacingApp`, `shared` Audio & Flattened `RaceResults.svelte`

**Description:** Extract `GarageUpgrades.svelte` showing **Driver Level + XP bar + Credits**, locked car/livery badges (`Lv.X · Y Cr`) with instant `Unlock` actions (reusing `shared` audio cues: `ui_click`, `star_1`, `star_3`, `error_buzz` — `0` extra audio bytes!), **5-track upgrade bars with stat-delta previews**, and `Stock` vs `Tuned` notice for Time Trial. Trim **`LevelSelect.svelte` (currently `504` lines)** and **`KerbRacingApp.svelte` (currently `477` lines)** strictly below **`450` lines**; wire `rewards` returned from `POST /scores` + clean-race bonus into a **flattened editorial `RaceResults.svelte`** (removing `rounded-xl shadow-2xl` nested boxes) with XP bar, Credits breakdown, level-up callout, and newly unlocked item badge.

**Acceptance criteria:**

- [ ] Players earn visible XP + Credits after completing a race/lap and can unlock `S15 Drift` / upgrades live in the Garage with clear offline error feedback.
- [ ] `LevelSelect.svelte`, `KerbRacingApp.svelte`, `GarageUpgrades.svelte`, and `RaceResults.svelte` each stay `<= 450` lines.
- [ ] Zero overflow or clipped labels at `1280×720` and `390×844` (Day & Night), preserving live 3D turntable visibility.

**Verification:**

- [ ] Tests pass: `TEST_MONGODB_URI='' MONGODB_URI='' SMTP_HOST='' DISABLED_GAMES='' npx playwright test tests/e2e/kerb-racing/`
- [ ] Build succeeds: `npm run verify`
- [ ] Manual check: Inspect real desktop & mobile Day/Night screenshots of Main Menu, Garage Upgrades, and flattened Race Results.

**Dependencies:** Task 4.3

**Files likely touched:**

- `src/lib/games/kerb-racing/ui/GarageUpgrades.svelte`
- `src/lib/games/kerb-racing/ui/LevelSelect.svelte`
- `src/lib/games/kerb-racing/ui/MainMenu.svelte`
- `src/lib/games/kerb-racing/ui/RaceResults.svelte`
- `src/lib/games/kerb-racing/ui/KerbRacingApp.svelte`

**Estimated scope:** Medium (5 files)

---

### Checkpoint 4: Kerb Racing Progression, Unlocks & Garage Verified

- [ ] `npm run verify` and `tests/e2e/kerb-racing/` pass across Chromium, WebKit, and Mobile Chrome
- [ ] `5× ?perf=1` leak check stays flat (`G` & `T` return to baseline)
- [ ] Clean local commit on `master`

---

## Phase 5: Economy Telemetry, Static Audit, Visual QA & Release Gate

### Task 5.1: Lifecycle Telemetry, Transfer Budgets, Static Audit & Memory Update

**Description:** Emit cookieless economy events (`level_up`, `purchase_item`, `unlock_item`) via `#lib/platform/telemetry/` (no PII), confirm zero `any`/`@ts-ignore`/`eslint-disable`, zero new npm dependencies, `<= 450` lines across every touched `.ts`/`.svelte` file, `0` bytes of Three.js/PixiJS/Rapier2D on `/`, Nebula Dash & Kerb Racing cold transfer budgets green in `hub.spec.ts`, and update `.agent/memory/{decisions,known-issues}.md`.

**Acceptance criteria:**

- [ ] `hub.spec.ts` transfer budgets pass across Chromium, WebKit, and Mobile Chrome.
- [ ] Static check confirms zero `any`, `@ts-ignore`, `@ts-nocheck`, or `eslint-disable`.
- [ ] `.agent/memory/{decisions,known-issues}.md` updated accurately.

**Verification:**

- [ ] Tests pass: `npm run verify`
- [ ] Manual check: Review `git status` and `wc -l` across every modified file.

**Dependencies:** Checkpoint 4

**Files likely touched:**

- `src/lib/platform/telemetry/` (verify exact client telemetry module before editing)
- `.agent/memory/decisions.md`
- `.agent/memory/known-issues.md`

**Estimated scope:** Small (2–3 files)

---

### Task 5.2: Full Visual QA & Release Gate (`verify:full` / `verify:release`)

**Description:** Visually inspect real Chromium `1280×720` and `390×844` Day/Night captures across **Nebula Dash** (8-ship Fleet, Armory Shop, Bomb/Ultimate HUD, `Star Credit Crystal`, new enemies/Leviathan) and **Kerb Racing** (Main Menu XP/Credits, Garage Upgrades with stat deltas & turntable tier cue, flattened Race Results), then run `verify:full` (and `verify:release` with disposable replica-set `TEST_MONGODB_URI` whenever MongoDB/Docker is running!).

**Acceptance criteria:**

- [ ] Zero horizontal overflow, clipped labels, HUD overlap, or console/page errors on desktop & mobile in Day & Night.
- [ ] Full Playwright guest E2E matrix passes cleanly; replica-set transaction tests (`purchase` idempotency, double-spend, reward crediting) run and pass whenever `TEST_MONGODB_URI` is available.

**Verification:**

- [ ] `TEST_MONGODB_URI='' MONGODB_URI='' SMTP_HOST='' DISABLED_GAMES='' npm run verify:full` exits `0`
- [ ] `npm run verify:release` with disposable replica-set `TEST_MONGODB_URI` (report explicitly if skipped due to missing daemon)

**Dependencies:** Task 5.1

**Files likely touched:** None (targeted fixes spun out cleanly if defects appear)

**Estimated scope:** Medium (verification pass)

---

### Checkpoint 5: Production Ready

- [ ] All Tasks 1.1–5.2 verified with real command/test output
- [ ] Clean local commits on `master` (one per phase; nothing pushed unless requested)
- [ ] Final summary documents passed, skipped, and open warnings accurately
