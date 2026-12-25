# Implementation Plan: Player Levels, Persistent Coins, Upgrade Economy, Full `Kit3`+`Kit` Asset Vault & Combat Depth

Source references:

- [`dev/Sky Shooter Complete SVG Asset Kit3.html`](../dev/Sky%20Shooter%20Complete%20SVG%20Asset%20Kit3.html) (primary v3.0.0 vault: **66 unique IDs / 69 SVGs** — 8 ships + wingman drone, 8 enemies, 4 bosses, 16 `wpn_*` projectiles, 10 `pu_*` pickups, 7 `vfx_*`, 9 `env_*`; only 1 runtime `<filter>` for hue-rotate skin preview)
- [`dev/Sky Shooter Complete SVG Asset Kit.html`](../dev/Sky%20Shooter%20Complete%20SVG%20Asset%20Kit.html) & [`dev/Sky Shooter Complete SVG Asset Kit1.html`](../dev/Sky%20Shooter%20Complete%20SVG%20Asset%20Kit1.html) (secondary vaults: `0` `<filter>` / `0` `feGaussianBlur`; unique **`vfx_asteroid_rock`**, **`vfx_space_mine`**, **`vfx_warp_portal`** not present in `Kit3`)
- Existing rules: [rule 01](../.agent/rules/01-tech-stack-and-architecture.md), [rule 03](../.agent/rules/03-performance-and-memory.md), [rule 05](../.agent/rules/05-pixi-rapier2d.md), [rule 07](../.agent/rules/07-svelte-ui.md), [rule 08](../.agent/rules/08-input-audio-mobile.md), [rule 10](../.agent/rules/10-security-and-scores.md), [rule 11](../.agent/rules/11-assets.md), [rule 12](../.agent/rules/12-testing-and-release.md), [rule 13](../.agent/rules/13-database-serverless.md), [rule 14](../.agent/rules/14-security-and-secrets.md)

> **Status:** Read-only planning & deep gap audit complete. Do **not** begin coding until the user reviews the Open Questions below and approves Phase 1.

## Overview

Both **Nebula Dash** (`src/lib/games/nebula-dash/`) and **Kerb Racing** (`src/lib/games/kerb-racing/`) currently grant immediate access to every ship/car and offer no persistent **Level / XP / Coins** loop across sessions. In parallel, a deep read-only audit of all 3 HTML asset kits and the real backend revealed **18 gaps** our first draft missed — from `Kit`/`Kit1`-only hazard SVGs (`vfx_asteroid_rock`, `vfx_space_mine`, `vfx_warp_portal`), 9 `env_*` telegraphs/landmarks, 7 `vfx_*` bursts, 8 ship-unique passives/active Ultimates, 7 missing `Kit3` weapon mechanics, 3 missing enemy AI archetypes + `boss_03_leviathan`, to exact MongoDB transaction ordering (`refreshAuthoritativeGameState`), `purchaseId` idempotency, `gamePurchase` rate limiting, server-returned `rewards` payloads, and incremental mobile-safe texture baking.

This upgraded plan delivers a **production-ready, server-authoritative progression & economy system** with **zero new npm dependencies** and **zero per-game MongoDB collections**:

1. **Shared Platform Economy, Atomic Rewards & Idempotent Purchase API** (reusable for games #8–#40)
2. **Nebula Dash Complete Curated SVG Vault (`Kit3` + 3 `Kit` Hazards)** with incremental texture baking & lazy-load budget guard
3. **Nebula Dash Pilot Levels (`Lv.1–30`), Credits, 8-Ship Fleet, Unique Passives/Ultimates, Weapon Archetypes, New Enemies/4th Boss & Hangar Armory**
4. **Kerb Racing Driver Levels (`Lv.1–25`), Credits, Car/Livery Unlocks, Garage Tuning + Stat Deltas, Visual Tier Cues & Reward Recap**
5. **Competitive Fairness, Hub/Profile Metrics, Telemetry, Visual QA & Release Gate**

## Dependency Graph

```text
Shared Economy Math (src/lib/platform/progression/economy.ts)
    │
    ├── Server Plugin Hooks (GameServerPlugin.computeRunRewards + validatePurchase)
    │       ├── score-submission-service.ts + game-sync-service.ts
    │       │       (rewards credited INSIDE refreshAuthoritativeGameState OCC loop + returned in POST /scores!)
    │       ├── rate-limit.ts (RATE_LIMIT_POLICIES.gamePurchase)
    │       └── POST /api/games/[slug]/purchase (account-fenced tx + recentPurchaseIds idempotency)
    │
    ├── Nebula Dash Complete Asset Vault (renderer/assets/*.ts, zero neon filters)
    │       ├── Lazy combat/boss SVG split guard (if raw budget > 1,520 kB)
    │       └── Incremental texture baking + runtime non-neon skin swaps
    │               └── 8-Ship Fleet + Unique Passives/Ultimates + Weapon Specials + 3 New Enemies + Leviathan Boss
    │                       └── Pilot Level / Credits / Power-Up Tiers (Lv.1–5) / Flat Fleet & Armory UI
    │                               └── Anti-Cheat Ceiling & Replay Parity (all 8 ships + locked-ship guard)
    │
    └── Kerb Racing Driver Level / Credits / Car & Livery Unlocks / Garage Upgrades
            ├── vehicle.ts Tuning Modifiers + Level-Scaled DRS/Tyre Cooling (Stock TT vs Tuned Race)
            ├── kerb-racing-plugin.ts (per-lap vs race-finish rewards + anti-cheat + fairness tags)
            └── Flat GarageUpgrades.svelte (stat deltas, turntable preview) + flattened RaceResults.svelte
                    └── Hub / Profile Metrics + Lifecycle Telemetry + Visual QA & Verify Gate
```

## Architecture Decisions

### 1. Single Shared Economy Primitive — Zero Per-Game MongoDB Collections

- Add pure, framework-agnostic `src/lib/platform/progression/economy.ts` (`xpRequiredForLevel`, `computeLevelFromXp`, `getLevelProgress`, `computePowerupTier`, `canUnlockItem`, `WalletState`, `UnlockRequirement`, `RunRewardSummary`, `PurchaseRequest`, `PurchaseResult`).
- Store each game's `wallet` (`xp`, `level`, `coins`, `lifetimeCoins`), unlocks (`unlockedShips` / `unlockedCars`, `unlockedSkins` / `unlockedLiveries`), `permUpgrades`, and bounded `recentPurchaseIds` (max `30` entries) **inside the game's existing `user_game_states.state` document**.
  - Verified in [`account-export.ts`](../src/lib/server/services/account-export.ts) and [`mongo-account-deletion-repository.ts`](../src/lib/server/repositories/mongo-account-deletion-repository.ts): GDPR export and cascade account deletion **automatically cover** all fields inside `user_game_states` with zero new collections or migrations.
- Keep static ship, weapon, enemy, boss, car, livery, upgrade, and unlock-threshold tables inside `src/lib/games/<slug>/` (CDN-cached, offline/guest-safe, deterministic in Node/Vitest).

### 2. Server-Authoritative Rewards, Transaction Ordering & Idempotent Purchases

- **Never trust `xp`, `level`, `coins`, `unlocked*`, `permUpgrades`, or `recentPurchaseIds` sent in `PUT /api/games/[slug]/state`.** `reconcileState` strictly keeps server-owned economy fields from `existing` and clamps `selectedShipId`, `selectedSkinId`, `loadout`, `selectedCarId`, and `selectedLiveryId` to **actually unlocked** items.
- **Verified Transaction Ordering Fix (`game-sync-service.ts`):** Currently `refreshAuthoritativeGameState` calls `plugin.reconcileState(...)` **after** `upsertGameScore`. Invoking `computeRunRewards` separately before that call would let `reconcileState` overwrite credited XP/coins back to `existing`! Instead, pass the computed reward delta directly into `refreshAuthoritativeGameState` inside the single `scoreTransactions.transact` snapshot/majority transaction (`fenceAccountWrite` + `scoreReceipts` dedupe) so retries never double-credit and rewards never vanish.
- **Server-Returned Reward Payload:** Extend `UnifiedScoreResult` and `POST /api/games/[slug]/scores` to return optional `rewards?: RunRewardSummary` (`xpEarned`, `coinsEarned`, `leveledUp`, `wallet`, `unlockedMilestones`) so client HUDs display exact server-confirmed payouts with zero extra `GET /state` round-trip.
- **Idempotent Purchase Endpoint (`POST /api/games/[slug]/purchase`):**
  - Requires authenticated session (`401`), origin/CSRF checks, `8 KB` bounded JSON reader, **new `RATE_LIMIT_POLICIES.gamePurchase` (`30 / 60s`)** in [`rate-limit.ts`](../src/lib/server/auth/rate-limit.ts), account-fenced MongoDB transaction, and a client-generated **`purchaseId` (`^[a-zA-Z0-9_-]{8,64}$`)** recorded in a bounded ring buffer (`recentPurchaseIds`, max `30`) so network retries return the prior success cleanly instead of double-charging or throwing `409`.
  - Preserves `existing.lastSaveRevision` and `existing.preferenceWriters` when bumping `revision` inside the purchase transaction.
  - Register new Nebula Dash preference key `selectedSkinId` (and validate `loadout` cleanly) in [`save-operations.ts`](../src/lib/platform/progression/save-operations.ts).
- **Guest-to-Account Anti-Inflation & Offline Policy:**
  - Guests run the exact same pure progression/purchase logic in `sessionStorage` via `createAccountStateController`.
  - **Do NOT blindly merge untrusted guest `sessionStorage` coins/XP/unlocks into an existing signed-in MongoDB account.** On sign-in, show a clear notice that guest session Credits stay ephemeral while signed-in Credits persist permanently.
  - When a signed-in user is **offline**, `purchase` fails loudly with a clear `"Connect to spend Credits"` message (never faking a server purchase locally).
- **Legacy Grandfathering:** Existing accounts migrating from `v1` saves keep backwards compatibility (`level: 1`, starter ship/car unlocked). Accounts that already hold verified medals/scores receive an idempotent one-time legacy starter grant on reconciliation so returning players never lose previously used ships/cars unfairly.

### 3. Complete Curated SVG Vault (`Kit3` + 3 Unique `Kit` Hazard Assets) & Budget Safety

- **Primary source:** `Kit3` (`66` unique IDs: 8 player ships + wingman drone, 8 enemies, 4 bosses, 16 `wpn_*` projectiles, 10 `pu_*` pickups, 7 `vfx_*`, 9 `env_*`).
- **Supplement from `Kit`/`Kit1`:** Pull the **3 unique hazard/environment SVGs** missing from `Kit3`: `vfx_asteroid_rock`, `vfx_space_mine`, and `vfx_warp_portal`.
- **Clean Filter & ID Hygiene:** `Kit3`'s sole `<filter>` is a runtime skin preview (`<feColorMatrix hueRotate>`). Strip it completely; use **runtime non-neon hex token replacement** across 5 unlocked skins (`factory`, `crimson`, `emerald`, `amber`, `stealth`) so 1 SVG serves all 5 skins with zero filter GPU overhead and zero duplicate SVGs. Namespace every gradient ID (`nd_<spriteKey>_*`), strip whitespace/excess decimals, and adapt neon hues to Side Quest's restrained editorial palette.
- **Modular File Split (`<= 450` lines each):**
  - `src/lib/games/nebula-dash/renderer/assets/skins.ts`
  - `src/lib/games/nebula-dash/renderer/assets/ships-svg.ts` (8 ships + wingman drone)
  - `src/lib/games/nebula-dash/renderer/assets/enemies-svg.ts` (8 enemies + 4 bosses)
  - `src/lib/games/nebula-dash/renderer/assets/pickups-svg.ts` (10 power-ups/pickups incl. `pu_star_crystal`)
  - `src/lib/games/nebula-dash/renderer/assets/projectiles-svg.ts` (16 `wpn_*` silhouettes)
  - `src/lib/games/nebula-dash/renderer/assets/vfx-env-svg.ts` (7 `vfx_*` + 9 `env_*` + 3 `Kit` hazards: `asteroid`, `space_mine`, `warp_portal`)
- **Byte Budget & Lazy-Load Contingency:** Nebula Dash currently transfers `774.9 kB gz (1,429.3 kB raw)` against `900 kB gz / 1,580 kB raw` (`150.7 kB raw` headroom). Measure immediately after Task 2.2: if the full vault pushes raw transfer above **`1,520 kB`**, split non-starter boss/env SVGs into a lazy `import()` chunk loaded on run start / sector 2+ (keeping `/` at `0` Pixi bytes!).
- **Incremental Texture Baking (Zero Mobile INP Stall):** Rasterize only menu/selected-ship/starter textures at launch; bake remaining combat, boss, and sector VFX textures incrementally on run start / sector warp, re-baking **only** the selected ship texture on skin change, and releasing every `Texture` source back to `0` on `destroy()`.

### 4. Deep Combat & Progression Parity (`Kit3` Mechanics, Enemies, 4th Boss & Power-Ups)

- **Nebula Dash (`Pilot Lv.1–30`, persistent `Credits` kept separate from in-run `Scrap`)**:
  - **8-Ship Unlock Ladder:** `MK-I Viper` (`Lv.1 / 0 Cr`, free) → `MK-II Twin Falcon` (`Lv.2 / 250 Cr`) → `MK-III Crimson Striker` (`Lv.4 / 650 Cr`) → `MK-IV Void Phantom` (`Lv.6 / 1,250 Cr`) → `MK-V Aegis Titan` (`Lv.9 / 2,200 Cr`) → `MK-VI Nova Seraphim` (`Lv.12 / 3,600 Cr`) → `MK-VII Chronos Sovereign` (`Lv.16 / 5,500 Cr`) → `MK-VIII Eclipse Valkyrie` (`Lv.20 / 8,000 Cr`).
  - **Ship-Unique Passives & Active Ultimates** (subject to Open Question 1 scope confirmation):
    - Passives: Agile Afterburner, Twin-Link Crit +35%, Armor Shredder Death-AoE, +1 Pierce & 25% Phase Dodge, Auto-Regen Aegis (6s), 2 Permanent Orbit Drones, Chrono Dilation Aura (140px / 55% slow), Solar Execution (+30% vs `<40%` HP).
    - Active Ultimates (triggered by **`X` / `Shift`** or mobile button — respecting `<GameShell>` reserved `P`/`R`/`M`/`F` and existing `Space`/`E`/`1–3`/`Q`/`T`!): _Hyper-Burst_, _8-Missile Swarm_, _Inferno 9-Way Burn_, _Void 5-Beam Hyper Rail_, _Aegis EMP Dome_, _Supernova Judgment_, _Dual Singularity_, _Solar Eclipse Overdrive_.
  - **New Weapon Archetypes & Status Effects:** `Armor Melt` (stacking `+15%`), `Ignite Burn DoT`, `Sonic Crescent Wave` (erases enemy bullets!), `Singularity Black Hole` (pulls enemies & bullets), `Tesla Storm Arc` (4-target stun chain), continuous full-height `Antimatter Hyper-Beam`, `2× Golden Crit` popups, and stockpileable **`Mega Nuke Torpedo (B)`** (up to 5 bombs — hotkey **`B`**!).
  - **3 New Enemy Archetypes & 4th Boss:** Add `dart_kamikaze` (ram rush with X-track telegraph), `sentinel_shield` (frontal barrier halving non-piercing hits), `minelayer_hazard` (armed 6-spark proximity mines using `vfx_space_mine`), **`boss_03_leviathan`** (Stage 3 Cyber Leviathan), and upgrade `boss_04_sovereign` (`omega`) to **4 destructible turrets**!
  - **Power-Up Additions & `Lv.1–5` Pilot Scaling:** Add `pu_weapon_power` (permanent in-run LV 1–5 weapon tier), `pu_mega_nuke` (bomb stockpile), `pu_magnet` (loot magnet core), and `pu_star_crystal` (persistent **Credits** drop!). Scale duration & potency across Pilot Level tiers (`Lv.1 → Lv.4 → Lv.8 → Lv.13 → Lv.18+`).
  - **Audio Reuse (`0` extra audio bytes):** Reuse existing `nebula-dash` cues (`scrap_pickup`, `ui_upgrade_buy`, `combo_milestone`, `sector_clear_fanfare`, `emp_nova`).
  - **Persistent 7-Track Armory Upgrades (`Credits`, 5 ranks each):** `Primary Cannons`, `Crit & Pierce Optics`, `Shield Matrix`, `Hull Plating`, `Afterburner Thrusters`, `Power-Up Capacitor`, `Credit Magnet`.
  - **Legacy Save & Replay Compatibility:** Map `valkyrie → mk1_viper`, `titan → mk5_aegis`, `spectre → mk4_phantom`; keep replay ship indices `0..2` append-only (`3..7` for new ships) so old replay digests never shift!
- **Kerb Racing (`Driver Lv.1–25`, persistent `Credits`)**:
  - **Car & Livery Unlock Ladder** (all **6 Free Play circuits remain unlocked** per Kerb Racing 2.0!):
    - `Lv.1 / 0 Cr`: `Apex GT3` + `crimson`, `white`, `slate` liveries
    - `Lv.3 / 400 Cr`: `S15 Drift` + `cobalt`, `amber` liveries
    - `Lv.6 / 1,000 Cr`: `Formula V10` + `mint` livery
  - **5-Track Garage Upgrades (5 ranks each, gated gently by Driver Level):** `Engine Output`, `Aero Downforce`, `Carbon Brakes`, `Tyre Compound`, `DRS / Boost Capacitor`, with **stat-delta previews** (`+X km/h`, `-Y m braking`, `+Z% grip`, `+W% DRS`) next to the live 3D car turntable and **subtle visual upgrade cues** (wing/exhaust/rim accent tier styling).
  - **Richer Payout Rules (Fixing Lap-Farming & Time-Trial Parity):** Distinguish `rewardReason: 'lap' | 'race-finish'` (small per-lap payout + larger finish/podium/AI-difficulty/**clean-race no-wall-hit**/**first-win-of-day** bonus), and ensure `time-trial` finish submissions stay fair (`stock` spec) without lap-abort farming.
  - **Driver-Level Track Scaling:** Upgrades **DRS boost strength**, **tyre cooling rate**, and **race Credits bonus** (`+4%` per 2 levels, cap `+40%`).
  - **Audio Reuse (`0` extra audio bytes):** `kerb-racing` has `audioPack: null` (`shared` only); reuse `shared` cues (`ui_click`, `star_1`, `star_3`, `error_buzz`).
  - **UI Tightening (Respect `<= 450`-line Cap):** Currently `LevelSelect.svelte` (`504`), `GameCanvas.svelte` (`478`), and `KerbRacingApp.svelte` (`477`) exceed `450` lines. Extract `GarageUpgrades.svelte` & trim `LevelSelect.svelte` / `KerbRacingApp.svelte` below `450` lines, and flatten `RaceResults.svelte` from `rounded-xl shadow-2xl` to Side Quest's clean hairline style with full **XP bar, Credits payout breakdown, level-up callout, and newly unlocked item badge**.

### 5. Hub / Profile Integration, Competitive Fairness & Telemetry

- **Anti-Cheat Plugin Bounds:** Update `getMinLapMs` / `computeNebulaMaxPlausibleScore` to compute realistic ceilings from the player's **actual verified upgrade rank & ship/car tier**, rejecting un-upgraded spoofing and validating equipped hangar ships are actually unlocked.
- **Fair Leaderboards:** Keep **Kerb Racing Time Trial** and **Nebula Dash Daily Op** normalized (`stock` spec), while **Campaign / Endless / Boss Rush / Grand Prix** allow full unlocked ships/cars and level-scaled power-ups (pending Open Question 1).
- **Hub / `/profile` Level Readouts:** Surface `Lv.X · Y/Z Ships · N Cr` and `Lv.X · Y/Z Cars · N Cr` cleanly through existing `extractMetrics` / `resumeSummary` (zero `GameHub` bloat!).
- **Telemetry (No PII):** Emit cookieless lifecycle events (`level_up`, `purchase_item`, `unlock_item`) through `#lib/platform/telemetry/` to balance XP curves and Credit prices post-launch.

## Task List

### Phase 1: Shared Platform Economy & Transactional Purchase API

- [ ] Task 1.1: Build pure shared economy, XP curve & unlock primitives (`src/lib/platform/progression/economy.ts`)
- [ ] Task 1.2: Extend `GameServerPlugin`, `score-submission-service.ts`, `game-sync-service.ts` (rewards inside `refreshAuthoritativeGameState` + returned in `POST /scores`), `rate-limit.ts` (`gamePurchase`), and `save-operations.ts`
- [ ] Task 1.3: Add idempotent transactional `POST /api/games/[slug]/purchase` (`purchaseId` ring buffer, concurrency & deletion-fence tests, GDPR export check)
- [ ] Checkpoint 1: Shared economy, atomic rewards & purchase API verified

### Phase 2: Nebula Dash Complete SVG Vault (`Kit3` + 3 `Kit` Hazards) & Texture Pipeline

- [ ] Task 2.1: Extract & sanitize 8 ships + wingman drone SVGs (`ships-svg.ts`) with runtime non-neon skin token swaps (`skins.ts`)
- [ ] Task 2.2: Extract & sanitize 8 enemies, 4 bosses, 10 pickups (`pu_star_crystal`, `pu_mega_nuke`, `pu_weapon_power`, `pu_magnet`), 16 `wpn_*`, 7 `vfx_*`, 9 `env_*` & 3 `Kit` hazards (`asteroid`, `space_mine`, `warp_portal`) + byte-budget lazy split if needed
- [ ] Task 2.3: Upgrade `sprites.ts`, `pixi-layers.ts` & `pixi-fx.ts` for incremental mobile-safe texture baking, skin re-baking & zero-GC sprite pools
- [ ] Checkpoint 2: Full SVG vault verified within `900 kB gz / 1,580 kB raw` (`0` Pixi bytes on `/`)

### Phase 3: Nebula Dash Levels, Credits, 8-Ship Fleet, Mechanics & Armory

- [ ] Task 3.1: Define 8-ship fleet catalog, legacy ID aliases, append-only replay indices, ship passives/ultimates, level-scaled power-ups & Armory formulas
- [ ] Task 3.2: Add new weapon specials (`Armor Melt`, `Burn DoT`, `Sonic Wave`, `Gravity Well`, `Tesla Chain`, `Hyper-Beam`, `Golden Crit`, `Mega Nuke Bomb`) + `dart_kamikaze`, `sentinel_shield`, `minelayer_hazard` & `boss_03_leviathan` (+ 4-turret `omega`)
- [ ] Task 3.3: Wire `Credits`, `XP`, `Star Credit Crystals`, `pu_weapon_power`, `pu_mega_nuke`, `pu_magnet`, Pilot-Level power-up tiers, and Armory stats into `player.ts` / `engine.ts` (`<= 450` lines) + hotkeys (`B` bomb, `X`/`Shift` ultimate)
- [ ] Task 3.4: Upgrade `save.ts` (`schemaVersion: 2`, `recentPurchaseIds`), `nebula-dash-plugin.ts` (rewards, purchase validation, grandfathering, locked-ship & Daily Op anti-cheat), and `extractMetrics`
- [ ] Task 3.5: Build flat editorial Fleet Selector (`nebula-fleet-panel.ts`), Armory Shop (`nebula-armory-modal.ts`), HUD bomb/ultimate/tier indicators, audio reuse & post-sortie reward recap (`<= 450` lines each)
- [ ] Checkpoint 3: Nebula Dash progression, 8-ship fleet, mechanics & E2E verified

### Phase 4: Kerb Racing Driver Levels, Credits, Car Unlocks & Garage Upgrades

- [ ] Task 4.1: Define Driver Level curve, Credit payout rules (lap vs race-finish, clean-race, first-win-of-day, podium), car/livery unlocks & 5-tier Garage tuning specs
- [ ] Task 4.2: Apply Garage tuning upgrades & Driver-Level DRS/tyre-cooling scaling in `physics/catalog.ts`, `physics/vehicle.ts` & `game/session.ts` (`stock` Time Trial vs `tuned` Race) + subtle visual tier cues on car mesh
- [ ] Task 4.3: Upgrade `storage.ts`, `career.ts` & `kerb-racing-plugin.ts` (rewards, purchases, `recentPurchaseIds`, anti-cheat `getMinLapMs`, `specClass` tag, grandfathering & `extractMetrics`)
- [ ] Task 4.4: Build flat `GarageUpgrades.svelte` (stat deltas, unlock/buy actions, `shared` audio reuse), trim `LevelSelect.svelte` & `KerbRacingApp.svelte` below `450` lines, and flatten `RaceResults.svelte` with full XP/Credits/level-up recap
- [ ] Checkpoint 4: Kerb Racing progression, unlocks, garage & E2E verified

### Phase 5: Telemetry, Static Audit, Visual QA & Release Gate

- [ ] Task 5.1: Wire cookieless economy telemetry (`level_up`, `purchase_item`, `unlock_item`), audit budgets / file sizes / zero `any`/`@ts-ignore`/`eslint-disable`, and update `.agent/memory/{decisions,known-issues}.md`
- [ ] Task 5.2: Desktop (`1280×720`) & mobile (`390×844`) Day/Night visual QA across both games + `npm run verify:full` (and `verify:release` when `TEST_MONGODB_URI` is available)
- [ ] Checkpoint 5: Production ready

## Risks and Mitigations

| Risk                                                                  | Impact | Mitigation                                                                                                                 |
| --------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------- |
| `refreshAuthoritativeGameState` overwrites rewards after score upsert | High   | Apply `computeRunRewards` **inside** `refreshAuthoritativeGameState` within the same `scoreTransactions.transact` session. |
| Flaky mobile retry double-charges Credits on `/purchase`              | High   | Require client `purchaseId` stored in bounded `recentPurchaseIds` (max 30) + `gamePurchase` rate limit + button lock.      |
| Untrusted guest coins inflate a signed-in account on login            | High   | Never merge guest `sessionStorage` economy balances into MongoDB accounts; show clear ephemeral-guest notice.              |
| Full `Kit3` + 3 `Kit` SVGs blow Nebula Dash `1,580 kB raw` cap        | High   | Minify aggressively, strip runtime `<filter>`, reuse 1 SVG across 5 skins; lazy-split bosses/env if raw `> 1,520 kB`.      |
| Baking 66+ SVG textures at launch causes mobile INP hitch             | Med    | Bake menu/starter textures immediately; rasterize combat/boss/sector assets incrementally on start/warp & dispose on exit. |
| Lap-by-lap submission lets Kerb Racing players farm finish bonuses    | Med    | Separate `'lap'` vs `'race-finish'` reward tiers and keep `time-trial` on normalized `stock` spec.                         |
| Existing files already exceed `450` lines (`LevelSelect`: 504)        | Med    | Split into `renderer/assets/*.ts`, `enemy-ai-special.ts`, `weapon-specials.ts`, `nebula-fleet-panel.ts`, `GarageUpgrades`. |
| Returning players lose cars/ships or break replay digests             | Med    | Legacy `v1` grandfathering grants unlocks for verified medals/scores; keep ship replay indices `0..2` append-only.         |
| Hotkey collision with `<GameShell>` (`P`/`R`/`M`/`F`)                 | Low    | Bind Mega Nuke Bomb to **`B`** and Ship Active Ultimate to **`X` / `Shift`** (with mobile touch buttons).                  |

## Open Questions (Confirm Before Coding Phase 1)

1. **Nebula Dash Combat Depth Scope (`Kit3` Full Mechanics vs Visual-First Phased):**
   - **Recommended:** Ship **all** of `Kit3`'s signature depth in Phase 3 (**8 ship passives + Active Ultimates, Armor Melt / Burn DoT / Sonic Wave bullet-eraser / Gravity Well / Tesla Chain / Hyper-Beam / Mega Nuke Bomb, 3 new enemy AIs + 4th boss `leviathan` + 4-turret `omega`**, plus `pu_weapon_power` / `pu_magnet` / `pu_star_crystal`), split cleanly into Tasks 3.1–3.5 so nothing feels shallow. Confirm — or prefer Phase 3A (ships/economy/assets first) then Phase 3B (ultimates/specials/boss)?
2. **Complete Asset Vault (`Kit3` + 3 Unique `Kit` Hazards):**
   - **Recommended:** Extract `Kit3` (66 assets) **plus** `Kit`'s unique `vfx_asteroid_rock`, `vfx_space_mine`, and `vfx_warp_portal` (69 total SVGs, zero `<filter>`), with automatic lazy-splitting of non-starter boss/env SVGs if Nebula Dash exceeds `1,520 kB raw`. Confirm?
3. **Leaderboard Fairness Policy:**
   - **Recommended:** Keep **Nebula Dash Daily Op** & **Kerb Racing Time Trial** normalized (`stock` spec, pure skill ladder), while **Campaign / Endless / Boss Rush / Grand Prix** use your full upgraded ships/cars and level-scaled power-ups. Confirm?
4. **Legacy Existing Accounts & Guest Sign-In Policy:**
   - **Recommended:** Returning signed-in accounts with verified medals/scores get grandfathered unlocks/Credits automatically; **new players & guests** start at `Lv.1` with only the starter (`MK-I Viper` / `Apex GT3`). **Guest `sessionStorage` coins/XP are never merged into signed-in MongoDB accounts** (anti-cheat). Confirm?
5. **Kerb Racing Free Play Circuits & Visual Car Upgrades:**
   - Keep all **6 circuits unlocked in Free Play** while gating **cars, liveries, and tuning upgrades** behind Driver Level + Credits, and add **subtle visual upgrade cues** (exhaust/wing/rim accent tier styling) in the Garage turntable? Confirm?
6. **Hub / `/profile` Level Display & Audio Reuse:**
   - Surface Pilot/Driver Level & unlocked count inside `extractMetrics` / `resumeSummary` (no `GameHub` redesign), and reuse existing `nebula-dash` & `shared` audio cues (`0` extra audio download bytes)? Confirm?
7. **Execution & Commit Cadence:**
   - Commit **one clean local commit per completed phase** on `master` (no push unless requested), keeping `tasks/progression-economy-and-assets-{plan,todo}.md` without touching `tasks/plan.md` or `tasks/todo.md`. Confirm?
