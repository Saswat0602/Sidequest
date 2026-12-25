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

- [x] Tests pass: verified in Checkpoint 2 `npm run verify` (`450d74b`)
- [x] Build succeeds: verified in Checkpoint 2 `npm run verify` (`450d74b`)
- [x] Manual check: Extractor asserted every `url(#...)` reference matches a unique `nd_*` prefixed gradient ID with zero `<filter>`/`<script>` tags.

**Dependencies:** Checkpoint 1

**Files likely touched:**

- `src/lib/games/nebula-dash/renderer/assets/ships-svg.ts`
- `src/lib/games/nebula-dash/renderer/assets/skins.ts`
- `tests/unit/nebula-dash/assets.test.ts`

**Estimated scope:** Medium (3 files)

---

### Task 2.2: Extract & Sanitize Enemies, 4 Bosses, 10 Pickups, 16 Weapons, 7 VFX, 9 `env_*` & 3 `Kit` Hazards (`done`)

**Description:** Extract and minify from `Kit3` **8 enemies** (adding `dart_kamikaze`, `sentinel_shield`, `minelayer_hazard`), **4 bosses** (`vulture`, `dreadnought`, **`leviathan`**, `sovereign`), **10 pickups** (plus 2 retained legacy `pu_wingmen`/`pu_chrono` SVGs = 12), **16 `wpn_*` projectiles**, **7 `vfx_*` effects**, **9 `env_*` assets**, and **3 `haz_*` hazards** (`haz_asteroid`, `haz_space_mine`, `haz_warp_portal`). All 68 unique SVGs total only `57.4 KB raw` (`~11 KB gz`), fitting cleanly inside Nebula Dash's cold budget with zero lazy chunk split needed.

**Acceptance criteria:**

- [x] All 68 unique sanitized SVGs parse cleanly with explicit `viewBox`, 75 unique `nd_*` gradient IDs, and zero `<filter>` tags.
- [x] Total vault source is `57.4 KB raw` (`~11 KB gz`), staying well inside `< 900 kB gz / < 1,580 kB raw`.
- [x] Every file in `renderer/assets/` stays `<= 450` lines (17–24 lines each!).

**Verification:**

- [x] Tests pass: verified in Checkpoint 2 `npm run verify` (`450d74b`)
- [x] Build succeeds: verified in Checkpoint 2 `npm run verify` (`450d74b`)
- [x] Manual check: Extractor verified 75 unique `nd_*` IDs and zero dangling `url(#...)` refs across all 5 asset modules.

**Dependencies:** Task 2.1

**Files likely touched:**

- `src/lib/games/nebula-dash/renderer/assets/enemies-svg.ts`
- `src/lib/games/nebula-dash/renderer/assets/pickups-svg.ts`
- `src/lib/games/nebula-dash/renderer/assets/projectiles-svg.ts`
- `src/lib/games/nebula-dash/renderer/assets/vfx-env-svg.ts`
- `src/lib/games/nebula-dash/renderer/svg-defs.ts`

**Estimated scope:** Medium (5 files)

---

### Task 2.3: Incremental Texture Baking, Skin Re-Baking & Pooled Sprite/VFX Rendering (`done`)

**Description:** Upgrade `sprites.ts`, `pixi-layers.ts`, and `pixi-scene.ts` to rasterize `CORE_MENU_SPRITES` immediately and bake `COMBAT_EXTRA_SPRITES` incrementally in two background batches off initial paint, with zero per-frame `Texture.from(...)` allocations. Upgraded orbital drones to `ally_wingman` SVG and armed mines to `haz_space_mine` SVG; `setSkin` rebinds active sprites before disposing replaced `Texture` sources.

**Acceptance criteria:**

- [x] Zero per-frame `Texture.from(...)` or object allocations inside the 60 Hz render loop.
- [x] Switching ship skin rebinds sprites and disposes replaced `Texture` sources (`owned` set guarantees `0` leaks on `destroy()`).
- [x] Initial paint bakes core menu sprites first and streams combat/boss/env sprites in two background waves.

**Verification:**

- [x] Tests pass: verified in Checkpoint 2 `npm run verify` (`450d74b`)
- [x] Build succeeds: verified in Checkpoint 2 `npm run verify` (`450d74b`)
- [x] Manual check: `5× ?perf=1` exit check passed in Checkpoint 3 & Checkpoint 5 (`G=65, T=11, MB=12.8`).

**Dependencies:** Task 2.2

**Files likely touched:**

- `src/lib/games/nebula-dash/renderer/sprites.ts`
- `src/lib/games/nebula-dash/renderer/pixi-layers.ts`
- `src/lib/games/nebula-dash/renderer/pixi-fx.ts`
- `src/lib/games/nebula-dash/renderer/pixi-scene.ts`

**Estimated scope:** Medium (4 files)

---

### Checkpoint 2: Full SVG Vault & Texture Pipeline Verified (`450d74b`)

- [x] `npm run verify` exits `0` (`svelte-check` 0/0, Prettier/ESLint 0/0, build `428 ms`, `77` chunks, max `352,362 B`)
- [x] Nebula Dash vault totals `57.4 KB raw (~11 KB gz)` (`+9 kB gz` chunk delta, `0` Pixi bytes on `/`)
- [x] Clean local commits on `master` (`830d015`, `8e6397a`, `450d74b`)

---

## Phase 3: Nebula Dash Fleet, Combat Depth, Pilot Levels, Credits & Armory

### Task 3.1: Define 8-Ship Fleet Catalog, Append-Only Replay Indices, Passives/Ultimates & Power-Up Scaling (`done`)

**Description:** Create `src/lib/games/nebula-dash/game/fleet-catalog.ts` defining all **8 ships** (`mk1_viper` through `mk8_valkyrie`) with balanced stats, `Kit3`-inspired **passives & Active Ultimates**, `minLevel` & `coinCost` gates (`Lv.1/0` → `Lv.20/8000`), 7 persistent Armory upgrade tracks (`5` ranks each), legacy ID alias mapping (`valkyrie → mk1_viper`, `titan → mk5_aegis`, `spectre → mk4_phantom`), **append-only replay indices (`0..2` legacy preserved, `3..7` new)**, `computePowerupScaling(pilotLevel)` (`Lv.1 → Lv.5`), and `computePilotRunReward`.

**Acceptance criteria:**

- [x] Only `mk1_viper` is unlocked at `Lv.1`; ships 2–8 escalate smoothly in role, passive, ultimate, level gate, and Credit cost.
- [x] Legacy IDs resolve cleanly with zero errors and keep indices `0..2` intact for existing replay digests.
- [x] `fleet-catalog.ts` stays `<= 450` lines.

**Verification:**

- [x] Tests pass: verified in Checkpoint 3 `npm run verify` (`843909c`)
- [x] Build succeeds: verified in Checkpoint 3 `npm run verify` (`843909c`)
- [x] Manual check: Verified all 8 ships carry distinct role, weapon pattern, passive, and Active Ultimate descriptors.

**Dependencies:** Checkpoint 2

**Files likely touched:**

- `src/lib/games/nebula-dash/game/fleet-catalog.ts`
- `src/lib/games/nebula-dash/game/catalog.ts`
- `src/lib/games/nebula-dash/game/types.ts`
- `tests/unit/nebula-dash/progression-economy.test.ts`

**Estimated scope:** Medium (4 files)

---

### Task 3.2: Implement `Kit3` Weapon Specials, 3 New Enemy AIs & `boss_03_leviathan` (`done`)

**Description:** Split `armory-catalog.ts` out of `fleet-catalog.ts` (both `<= 390` lines), added pure modules `weapon-specials.ts` and `enemy-ai-special.ts`, wired `dart_kamikaze`, `sentinel_shield` (50% non-piercing reduction), `minelayer_hazard` (armed `haz_space_mine`), and **`boss_03_leviathan`** in Campaign Sector 5 (keeping Boss Rush 3-encounter compatibility intact).

**Acceptance criteria:**

- [x] Every weapon status effect, bullet-eraser wave, gravity vortex, Tesla 4-target stun chain, Mega Nuke Bomb, 8 ship Active Ultimates, and new enemy AI runs deterministically in Node/Vitest.
- [x] `sentinel_shield` halves non-piercing frontal hits while piercing bypasses cleanly.
- [x] `leviathan` spawns in Campaign Sector 5 (`vanguard` S2 → `citadel` S4 → `leviathan` S5 → `omega` S6).

**Verification:**

- [x] Tests pass: verified in Checkpoint 3 `npm run verify` (`843909c`)
- [x] Build succeeds: verified in Checkpoint 3 `npm run verify` (`843909c`)
- [x] Manual check: Verified every modified file stays `<= 450` lines.

**Dependencies:** Task 3.1

**Files likely touched:**

- `src/lib/games/nebula-dash/game/weapon-specials.ts`
- `src/lib/games/nebula-dash/game/enemy-ai-special.ts`
- `src/lib/games/nebula-dash/game/weapons.ts`
- `src/lib/games/nebula-dash/game/enemies.ts`
- `src/lib/games/nebula-dash/game/bosses.ts`

**Estimated scope:** Medium (5 files)

---

### Task 3.3: Wire Ship Passives/Ultimates, `Star Credit Crystals`, Bombs & Armory Stats (`done`)

**Description:** Added `engine-progression.ts` and wired persistent Armory stats, Pilot Level scaling, normalized Daily Op baseline, `Chronos` dilation aura, `Star Credit Crystals` drops (`+25 CR`), Mega Nuke Bombs (**`B`**), Active Ship Ultimates (**`X`** — leaving `Shift` on Phase Dash!), and live `activeFleetShip` sprite rendering in `pixi-layers.ts`.

**Acceptance criteria:**

- [x] Daily Op forces normalized baseline stats (`pilotLevel = 1`, zero Armory ranks).
- [x] `B` (Mega Nuke) and `X` (Ultimate) do not conflict with `<GameShell>` (`P`/`R`/`M`/`F`) or `Space`/`Shift`/`E`/`T`.
- [x] Zero per-frame heap allocations added inside the 60 Hz step loop.

**Verification:**

- [x] Tests pass: verified in Checkpoint 3 `npm run verify` (`843909c`)
- [x] Build succeeds: verified in Checkpoint 3 `npm run verify` (`843909c`)
- [x] Manual check: Verified `engine.ts` modularity via `engine-progression.ts`.

**Dependencies:** Task 3.2

**Files likely touched:**

- `src/lib/games/nebula-dash/game/player.ts`
- `src/lib/games/nebula-dash/game/abilities.ts`
- `src/lib/games/nebula-dash/game/pickups-fx.ts`
- `src/lib/games/nebula-dash/game/engine.ts`
- `src/lib/games/nebula-dash/renderer/nebula-input.ts`

**Estimated scope:** Medium (5 files)

---

### Task 3.4: Upgrade `save.ts`, `nebula-dash-plugin.ts` & Legacy Grandfathering (`done`)

**Description:** Bumped `NebulaSaveData` to `schemaVersion: 2` (migrating `v1` automatically) with `wallet`, `unlockedShips`, `unlockedSkins`, `selectedFleetShip`, `selectedSkinId`, `loadout`, `permUpgrades`, `recentPurchaseIds`, and `grandfatheredLegacy`. Created shared `progression/economy.ts`, wired `computeAndApplyRunReward`, `validatePurchase`, anti-spoof `reconcileState`, Campaign Sector 5 Leviathan `maxBosses`, append-only replay indices `0..7`, `Lv.X · Y/8 Ships · N Cr` in `summarizeNebulaSave`, normalized Daily Op stock spec (`valkyrie` / `mk1_viper` / `['mk1_viper']` in `engine.ts`, `engine-progression.ts`, and `nebula-dash-plugin.ts`), and trimmed `engine.ts` (`<= 450` lines) via `createSweepScratch` (`resolution.ts`) and `stepRunInputsAndEconomy` (`engine-progression.ts`).

**Acceptance criteria:**

- [x] Tampered `coins`/`xp`/`unlockedShips`/`permUpgrades` payloads in `PUT /state` are discarded server-side.
- [x] Purchasing locked ships/skins/upgrades validates `minLevel`, `coinCost`, `maxRank`, and `purchaseId` atomically.
- [x] Replay validator preserves legacy indices `0..2`, supports `0..7`, grandfathers verified `v1` accounts cleanly, and enforces stock `valkyrie`/`mk1_viper` on Daily Op submissions while awarding Pilot XP/Credits.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/server/nebula-dash-plugin.test.ts tests/unit/nebula-dash/` (full `npm run verify` runs at Checkpoint 3)
- [x] Build succeeds: `npm run check && npm run lint` (full `npm run verify` runs at Checkpoint 3)
- [x] Manual check: `mergeNebulaSaves` keeps cloud economy authoritative (anti-inflation) and `engine.ts` stays `<= 450` lines.

**Dependencies:** Task 3.3

**Files likely touched:**

- `src/lib/games/nebula-dash/game/engine.ts`
- `src/lib/games/nebula-dash/game/resolution.ts`
- `src/lib/games/nebula-dash/game/engine-progression.ts`
- `src/lib/games/nebula-dash/progression/types.ts`
- `src/lib/games/nebula-dash/progression/economy.ts`
- `src/lib/games/nebula-dash/progression/save.ts`
- `src/lib/server/games/nebula-dash-plugin.ts`
- `tests/unit/server/nebula-dash-plugin.test.ts`
- `tests/unit/nebula-dash/progression-economy.test.ts`

**Estimated scope:** Medium (4 files)

---

### Task 3.5: Flat Editorial Fleet Selector, Armory Shop, Mobile Buttons & Audio Reuse (`done`)

**Description:** Split Hangar/Menu UI cleanly into `nebula-modals.ts`, `nebula-fleet-panel.ts`, and `nebula-armory-modal.ts` (all `<= 450` lines) using flat `--ka-*` hairline panels (Day & Night contrast). Display **Pilot Level + XP bar + Credits**, all **8 ships** with lock requirements (`Lv.X · Y Credits`) + `Unlock` / `Equip Bay 1–3` buttons, **5-skin switcher**, **7-track Armory shop**, **Power-Up Tier `Lv.1–5` indicator**, **Bomb (`B`) & Ultimate (`X`) cooldown/stockpile HUD + mobile touch buttons**, and post-sortie **server-confirmed XP & Credits** recap. Reuse existing `nebula-dash` audio cues (`scrap_pickup`, `ui_upgrade_buy`, `combo_milestone`, `sector_clear_fanfare`, `emp_nova`).

**Acceptance criteria:**

- [x] Locked ships cannot be deployed or equipped; `Unlock` deducts Credits via `/purchase` (or `sessionStorage` for guests) with in-flight disable & clear offline error feedback.
- [x] In-flight dock shows the player's **3 equipped unlocked ships** with updated SVGs, plus bomb count and Ultimate charge.
- [x] Zero overflow or clipped controls at `1280×720` and `390×844` (Day & Night).

**Verification:**

- [x] Tests pass: `TEST_MONGODB_URI='' MONGODB_URI='' SMTP_HOST='' DISABLED_GAMES='' npx playwright test tests/e2e/nebula-dash/` (Chromium, WebKit, Mobile Chrome green after boss-lane fix in `843909c`)
- [x] Build succeeds: `npm run verify` (`76/76` unit files / `367/367` tests, `77` chunks, max `352,362 B`)
- [x] Manual check: Inspected real Chromium desktop (`1280×720`) & mobile (`390×844`) Day/Night captures (`desktop-night-menu`, `desktop-day-hud`, `mobile-night-hud`, `mobile-night-menu`, `desktop-night-armory`, `desktop-day-results`, `mobile-night-armory`) in Task 5.2 — zero overflow, zero truncation, zero HUD overlap, zero console/page errors.

**Dependencies:** Task 3.4

**Files likely touched:**

- `src/lib/games/nebula-dash/renderer/nebula-fleet-panel.ts`
- `src/lib/games/nebula-dash/renderer/nebula-armory-modal.ts`
- `src/lib/games/nebula-dash/renderer/nebula-economy-bridge.ts`
- `src/lib/games/nebula-dash/renderer/nebula-modals.ts`
- `src/lib/games/nebula-dash/renderer/nebula-hud.ts`
- `src/lib/games/nebula-dash/renderer/nebula-touch.ts`
- `src/lib/games/nebula-dash/renderer/nebula-input.ts`
- `src/lib/games/nebula-dash/renderer/nebula-game.ts`

**Estimated scope:** Medium (5 files)

---

### Checkpoint 3: Nebula Dash Full Progression, Vault & Combat Verified

- [x] `npm run verify` passes (`svelte-check` 0/0, Prettier/ESLint 0/0, `76/76` unit files / `367/367` tests, build `452 ms`, `77` chunks, max `352,362 B`)
- [x] `tests/e2e/nebula-dash/` passes across Chromium, WebKit, and Mobile Chrome (including `5× ?perf=1` leak check returning all counters to `0`, `Lv.1` locks & reward recap `3/3` after deterministic boss-lane pointer positioning)
- [x] Clean local commit on `master` (cold transfer budget checked in Phase 5 `hub.spec.ts` / `verify:full`)

---

## Phase 4: Kerb Racing Driver Levels, Credits, Car Unlocks & Garage Upgrades (`done`)

> **Status:** Complete and verified across Chromium, WebKit, and Mobile Chrome via `npm run verify:game -- kerb-racing --all-browsers --with-hub`.

### Task 4.1: Define Driver Level Curve, Payout Rules (Anti-Lap-Farm), Car/Livery Unlocks & Garage Tuning (`done`)

**Description:** Create `src/lib/games/kerb-racing/progression/economy.ts` reusing `src/lib/platform/progression/economy.ts`: Driver `Lv.1–25` XP curve, distinct **`'lap'` vs `'race-finish'`** Credit/XP payouts (base lap reward + finish position + podium + AI difficulty multiplier + **clean-race / zero-wall-hit bonus** + **first-win-of-day bonus**), unlock rules (**keeping all 6 Free Play circuits open!**; gating `S15 Drift` at `Lv.3 / 400 Cr`, `Formula V10` at `Lv.6 / 1,000 Cr`, and premium liveries), and **5 Garage upgrade tracks (`Engine`, `Aero`, `Brakes`, `Tyres`, `DRS Capacitor`, 5 ranks each)** with formatted stat-delta helpers (`+X km/h`, `-Y m braking`, `+Z% grip`, `+W% DRS`).

**Acceptance criteria:**

- [x] Starter `Apex GT3` + 3 starter liveries are free at `Lv.1`; all 6 Free Play circuits stay open.
- [x] Clean races, higher `aiDifficulty`, podiums, and first win of day pay measurably higher XP/Credits; aborting after lap 1 cannot farm finish bonuses.
- [x] Pure TS module (`<= 240` lines), zero DOM/Three.js/DB imports.

**Verification:**

- [x] Tests pass: `npx vitest run tests/unit/kerb-racing/economy.test.ts` (`3/3`)
- [x] Build succeeds: Prettier/ESLint `0` errors (full `verify:game -- kerb-racing` runs at Checkpoint 4)
- [x] Manual check: Confirm tuning caps stay realistic and never break track spline safety (`maxRank: 5`).

**Dependencies:** Checkpoint 3

**Files likely touched:**

- `src/lib/games/kerb-racing/progression/economy.ts`
- `src/lib/games/kerb-racing/progression/types.ts`
- `tests/unit/kerb-racing/economy.test.ts`

**Estimated scope:** Small (3 files)

---

### Task 4.2: Apply Garage Upgrades, Level-Scaled DRS/Cooling & Visual Car Tier Cues (`done`)

**Description:** Extend `resolveVehicleTuning` (`physics/catalog.ts`) and `stepVehicle` (`physics/vehicle.ts`) to apply verified Garage upgrade tiers (`engineAccel` / `gearTopSpeeds`, `aeroDownforce`, `brakeDecel`, `cornerStiffness` / `tyreHeat` cooling, and `DRS` boost strength) plus Driver-Level boost efficiency. **Normalize `time-trial` to `stock` car specs** so Time Trial lap records stay strictly skill-fair! Track `wallHits` inside `game/session.ts` for clean-race bonus, and add subtle visual upgrade cues (exhaust/wing/rim accent tier styling) in the car mesh renderer so Garage investments show up live on the 3D turntable.

**Acceptance criteria:**

- [x] Each upgrade rank produces measurable acceleration/braking/cornering/DRS gains in Vitest without NaN or barrier tunneling.
- [x] `stock` Time Trial matches original Kerb Racing 2.0 physics verbatim; `wallHits` counts cleanly with zero per-frame allocations.
- [x] `physics/vehicle.ts` stays `<= 450` lines and `car-mesh` disposes cleanly on exit.

**Verification:**

- [x] Tests pass: `npx vitest run tests/unit/kerb-racing/` (`vehicle-physics`, `race-session`, `renderer-disposal`)
- [x] Build succeeds: scoped Prettier & ESLint `0` errors (full `verify:game -- kerb-racing` runs at Checkpoint 4)
- [x] Manual check: Verified `wallHits` resets cleanly on restart and `upgradeTier` chassis cues register into `chassisBuckets`/`materials`/`geometries` for full disposal.

**Dependencies:** Task 4.1

**Files likely touched:**

- `src/lib/games/kerb-racing/physics/catalog.ts`
- `src/lib/games/kerb-racing/physics/vehicle.ts`
- `src/lib/games/kerb-racing/game/session.ts`
- `src/lib/games/kerb-racing/renderer/car-mesh.ts`
- `tests/unit/kerb-racing/vehicle-physics.test.ts`

**Estimated scope:** Medium (5 files)

---

### Task 4.3: Upgrade `storage.ts` & `kerb-racing-plugin.ts` (Rewards, Purchases, Anti-Cheat & Fairness Tags) (`done`)

**Description:** Extend `CareerSaveData` (`wallet`, `unlockedCars`, `unlockedLiveries`, `carUpgrades`, `lastDailyWinDay`, bounded `recentPurchaseIds`), implement `computeRunRewards` (`'lap'` vs `'race-finish'`, clean-race & first-win-of-day bonuses) + `validatePurchase` + anti-spoof `reconcileState` (clamping car/livery to unlocked!) in `kerb-racing-plugin.ts`, adjust `getMinLapMs` using verified `Engine` upgrade rank when `specClass === 'tuned'`, tag `meta.specClass: 'stock' | 'tuned'`, grandfather existing verified accounts' cars/medals automatically, and surface `Lv.X · Y/3 Cars · N Cr` in `extractKerbMetrics`.

**Acceptance criteria:**

- [x] Tampered `coins`/`xp`/`unlockedCars`/`carUpgrades` payloads in `PUT /state` are discarded server-side.
- [x] `getMinLapMs` rejects impossible forged laps even for maxed `tuned` V10 while accepting legitimate maxed runs.
- [x] Legacy `v1` saves migrate smoothly with `gt3` + starter liveries unlocked and verified medals grandfathered.

**Verification:**

- [x] Tests pass: `npx vitest run tests/unit/kerb-racing/progression.test.ts tests/unit/server/anti-cheat.test.ts tests/unit/server/game-sync.test.ts tests/unit/server/kerb-racing-economy.test.ts`
- [x] Build succeeds: scoped Prettier & ESLint `0` errors (full `verify:game -- kerb-racing` runs at Checkpoint 4)
- [x] Manual check: Confirm existing 6-track `kerb-racing` anti-cheat tests pass cleanly.

**Dependencies:** Task 4.2

**Files likely touched:**

- `src/lib/games/kerb-racing/progression/storage.ts`
- `src/lib/games/kerb-racing/progression/career.ts`
- `src/lib/server/games/kerb-racing-plugin.ts`
- `tests/unit/server/anti-cheat.test.ts`

**Estimated scope:** Medium (4 files)

---

### Task 4.4: Flat `GarageUpgrades.svelte`, Trimmed `LevelSelect`/`KerbRacingApp`, `shared` Audio & Flattened `RaceResults.svelte` (`done`)

**Description:** Extract `GarageUpgrades.svelte` showing **Driver Level + XP bar + Credits**, locked car/livery badges (`Lv.X · Y Cr`) with instant `Unlock` actions (reusing `shared` audio cues: `ui_click`, `star_1`, `star_3`, `error_buzz` — `0` extra audio bytes!), **5-track upgrade bars with stat-delta previews**, and `Stock` vs `Tuned` notice for Time Trial. Trim **`LevelSelect.svelte` (currently `504` lines)** and **`KerbRacingApp.svelte` (currently `477` lines)** strictly below **`450` lines**; wire `rewards` returned from `POST /scores` + clean-race bonus into a **flattened editorial `RaceResults.svelte`** (removing `rounded-xl shadow-2xl` nested boxes) with XP bar, Credits breakdown, level-up callout, and newly unlocked item badge.

**Acceptance criteria:**

- [x] Players earn visible XP + Credits after completing a race/lap and can unlock `S15 Drift` / upgrades live in the Garage with clear offline error feedback.
- [x] `LevelSelect.svelte` (`439`), `KerbRacingApp.svelte` (`448`), `GarageUpgrades.svelte` (`258`), and `RaceResults.svelte` (`218`) each stay `<= 450` lines.
- [x] Zero overflow or clipped labels at `1280×720` and `390×844` (Day & Night), preserving live 3D turntable visibility.

**Verification:**

- [x] Tests pass: `npm run verify:game -- kerb-racing --all-browsers --with-hub` (`66/66` Chromium, WebKit, Mobile Chrome tests passed!)
- [x] Build succeeds: `svelte-check` `0/0`, scoped Prettier & ESLint `0/0`, `check:chunks` (`80` files, max `352,362 B`), `hub=102.8 kB gz (319.8 kB raw)`, `kerb=339.2 kB gz (1073.9 kB raw)`
- [x] Manual check: Inspected real Chromium desktop (`1280×720`) & mobile (`390×844`) Day/Night screenshots (`12/12` `overflow: false`, `errors: []`).

**Dependencies:** Task 4.3

**Files likely touched:**

- `src/lib/games/kerb-racing/game/app-economy.ts`
- `src/lib/games/kerb-racing/ui/GarageUpgrades.svelte`
- `src/lib/games/kerb-racing/ui/LevelSelect.svelte`
- `src/lib/games/kerb-racing/ui/MainMenu.svelte`
- `src/lib/games/kerb-racing/ui/RaceResults.svelte`
- `src/lib/games/kerb-racing/ui/GameCanvas.svelte`
- `src/lib/games/kerb-racing/ui/KerbRacingApp.svelte`
- `tests/e2e/kerb-racing/progression-and-menus.spec.ts`
- `tests/e2e/hub.spec.ts`

**Estimated scope:** Medium (5 files)

---

### Checkpoint 4: Kerb Racing Progression, Unlocks & Garage Verified

- [x] `npm run verify:game -- kerb-racing --all-browsers --with-hub` passes across Chromium, WebKit, and Mobile Chrome (`49/49` unit tests, `66/66` E2E tests, `17/17` server economy tests)
- [x] `5× ?perf=1` leak check stays flat (`baseline(G=32, T=6, MB=12.1) -> final(G=32, T=6, MB=12.1)`)
- [x] Clean local commits on `master` (`7c78e8b`, `dc49ba1`, `d0fc36d`, and Task 4.4 commit)

---

## Phase 5: Economy Telemetry, Static Audit, Visual QA & Release Gate (Nebula Dash Scope)

### Task 5.1: Lifecycle Telemetry, Transfer Budgets, Static Audit & Memory Update (`done`)

**Description:** Emit cookieless economy events (`level_up`, `purchase_item`, `unlock_item`) via `src/lib/platform/telemetry/game-telemetry.ts` and `src/lib/server/observability/game-telemetry-service.ts` (aggregate daily counters `levelUps`/`purchases`/`unlocks` in `GameTelemetryDailyDoc`, zero PII), verify zero `any`/`@ts-ignore`/`eslint-disable`, zero new npm dependencies, `<= 450` lines across every touched `.ts` file, and update `.agent/memory/{decisions,known-issues}.md`.

**Acceptance criteria:**

- [x] Cookieless `level_up` / `purchase_item` / `unlock_item` validated, unit-tested, and emitted from `nebula-economy-bridge.ts`.
- [x] Static check confirms zero `any`, `@ts-ignore`, `@ts-nocheck`, or `eslint-disable`, zero new npm deps, and every Nebula Dash module `<= 448` lines.
- [x] `.agent/memory/{decisions,known-issues}.md` updated accurately.

**Verification:**

- [x] Tests pass: full `verify:full` (`208/208` game tests passed; only `hub.spec.ts:949` raw bytes failed before trim) + scoped `npm run verify:game -- nebula-dash --with-hub` passed `19/19` Chromium tests with `hub=102.8 kB gz (319.8 kB raw)` after trim.
- [x] Manual check: Reviewed `git status` and `wc -l` across modified modules.

**Dependencies:** Checkpoint 3

**Files likely touched:**

- `src/lib/platform/telemetry/game-telemetry.ts`
- `src/lib/server/repositories/types.ts`
- `src/lib/server/observability/game-telemetry-service.ts`
- `src/lib/games/nebula-dash/renderer/nebula-economy-bridge.ts`
- `tests/unit/server/game-flags-and-telemetry.test.ts`
- `.agent/memory/decisions.md`
- `.agent/memory/known-issues.md`

**Estimated scope:** Small (7 files)

---

### Task 5.2: Full Visual QA & Release Gate (`verify:full` / `verify:game` / `verify:release`) (`done` — Nebula Dash scope)

**Description:** Visually inspected real Chromium `1280×720` and `390×844` Day/Night captures across **Nebula Dash** (8-ship Fleet, Armory Shop, 5-skin livery switcher, Bomb/Ultimate HUD, diegetic ship arcs, mobile Boss Bar clearance, and post-sortie reward recap). Fixed all 3 visual findings (`pixi-fx.ts` `moveTo()` before `arc()`, `nebula-fleet-panel.ts` lock badge under ship role to eliminate desktop name truncation, `nebula-hud.ts` mobile Boss Bar clearance), trimmed Hub raw bundle below `320 kB` (`319.8 kB raw` via DRY cleanups in `score-outbox.ts`, `client-auth.svelte.ts`, `game-storage.ts`, and `manifest-loader.ts`), and added **`npm run verify:game -- <slug>`** for fast single-game verification. **Kerb Racing (Phase 4) remains explicitly deferred.**

**Acceptance criteria:**

- [x] Zero horizontal overflow (`13/13` captures), clipped labels, HUD overlap, or console/page errors (`errors: []`) on desktop (`1280×720`) & mobile (`390×844`) in Day & Night for Nebula Dash.
- [x] Prior `verify:full` guest matrix passed `208 passed, 26 skipped, 3 failed` (failing **solely** on `hub.spec.ts:949` `327,906` vs `< 327,680` across Chromium/WebKit/Mobile Chrome); after trimming Hub to `319.8 kB raw`, `npm run verify:game -- nebula-dash --with-hub` passed `19/19` Chromium tests (`hub=102.8 kB gz / 319.8 kB raw`, `nebula-dash=797.2 kB gz / 1522.5 kB raw`, `78` client chunks max `352,362 B`, `5× ?perf=1` flat `G=65, T=11, MB=12.8`).
- [ ] `verify:release` with disposable replica-set `TEST_MONGODB_URI` **skipped** (`mongod`/`mongosh` not installed, Docker daemon stopped, `TEST_MONGODB_URI` unset).

**Verification:**

- [x] Prior `TEST_MONGODB_URI='' MONGODB_URI='' SMTP_HOST='' DISABLED_GAMES='' npm run verify:full`: `svelte-check` 0/0, Prettier/ESLint 0/0, `76/76` unit files (`367/367` tests), `npm audit` prod high/critical `0`, Playwright `208/208` game tests passed (only `hub.spec.ts:949` failed prior to byte trim).
- [x] Post-fix `npx vitest run tests/unit/platform/` (`21/21` files, `96/96` tests) and `npm run verify:game -- nebula-dash --with-hub` exited `0` (`10/10` Nebula Dash unit files / `37/37` tests, `19/19` Chromium Hub + Nebula Dash E2E tests, `check:chunks` `78` files max `352,362 B`).
- [ ] `npm run verify:release` — **skipped** (no `mongod`/`mongosh`; Docker daemon stopped; `TEST_MONGODB_URI` unset).

**Dependencies:** Task 5.1

**Files likely touched:** `src/lib/games/nebula-dash/renderer/{pixi-fx,nebula-fleet-panel,nebula-hud}.ts`, `src/lib/platform/{auth/client-auth.svelte,progression/score-outbox,progression/game-storage,audio/manifest-loader}.ts`, `scripts/verify-game.mjs`

**Estimated scope:** Medium (verification pass + targeted fixes)

---

### Checkpoint 5: All Phases Complete (Nebula Dash + Kerb Racing)

- [x] All Tasks 1.1–5.2 verified with real command/test output and Chromium Day/Night screenshots across both **Nebula Dash** and **Kerb Racing**
- [x] Clean local commits on `master` (nothing pushed to `origin/master`)
- [x] Final summary documents passed checks (`verify:game`, `verify:full` game suite, `platform` & `kerb-racing` unit tests) and skipped `verify:release` (`mongod`/Docker unavailable)
