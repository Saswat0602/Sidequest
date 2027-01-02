# Torque Trials — Gap Analysis, Economy, Upgrades & 12-Vehicle Design Spec

> **Status:** Active remediation (`/goal`) — authored from empirical code audits, physics simulations, and the two player screenshots showing missed coins, low road/fuel tension, detached driver/strut rig alignment, and mobile portrait HUD crowding.

---

## 1. Root-Cause Findings from Screenshots & Code Audit

### 1.1 Screenshot 1 (Gameplay — Pickup & Visual Issues)

1. **Coins NOT collecting under wheels/suspension:** The yellow diesel/pickup rig's rear tire visibly overlaps the `5` coin with zero pickup.
   - **Root cause:** `stepPickups()` checked a single `48 px` circle around `(chassis.x, chassis.y)`. On tall rigs, the chassis sits **73–103 px above terrain** while ground coins sit at `floorY - 38`:
     - `crawler_titan`: vertical gap **`48.3 px > 48 px`** → **literally impossible to collect ground coins on flat ground**.
     - `monster_rig`: vertical gap **`65.2 px > 48 px`** → **literally impossible to collect ground coins**.
     - `buggy_mk1` (`35.5 px`), `jeep_classic` (`37.4 px`), `tractor_farm` (`41.0 px`), `moonlander` (`39.5 px`) → **missed on any suspension rebound or crest bounce**.
   - **Also missing:** Wheel-hub hitboxes and swept motion checks `(prevX, prevY) → (x, y)` for high-speed Turbo passes.
2. **Splayed ("frog-leg") red suspension coilovers:** Physics `wheelBaseHalf` (`54–64 px`) was **13–28 px wider per side** than each SVG chassis's actual wheel-well anchors (`41–51 px` from center in `rig-anchors.ts`), forcing struts to angle sharply outward.
3. **Driver floating above closed cab roof:** `driver_torso` and `driver_head` used raw `(1).html` rig-studio offsets that place the driver's torso above the window/roofline on closed-cab trucks (`diesel`, `rally`, `tank`, `monster`).
4. **Ramp grounding edge:** Launch ramps did not match underlying slope height at both ends, creating small visible ledges/gaps on curved hills.

### 1.2 Screenshot 2 (Mobile Portrait `~390×844` — UX Issues)

1. **Shell header wraps to 2 rows** (`Controls / Pause / Restart / Audio / Day mode`), consuming ~95 px vertically.
2. **In-game HUD wraps to 3–4 stacked rows** (`FUEL / COINS / DIST / TIME / KM/H`, then `RPM dial / BST / ◆ 0`, then duplicate `Pause (P)`), consuming **nearly 40% of the viewport**.
3. **Duplicate Pause button:** `GameShell` already provides `Pause`, while `TorqueUi` placed a second `Pause (P)` button centered in the sky.
4. **Analog RPM needle pivot misaligned:** `hud_rpm_gauge` (`140×120`) centers its dial circle at `(70, 82)` (`50%, 68.3%`), and `hud_needle` (`40×90`) pivots at `(20, 72)` (`50%, 80%`), but CSS positioned the needle at `(50%, 50%)` covering the `RPM` label.
5. **No touch pedals shown on mobile frame 1:** `touchMode === 'auto'` waited for a real `pointerType === 'touch'` event before hiding the keyboard hint (`[A / ←] Brake & Lean Back...`), leaving narrow portrait devices with zero visible Gas/Brake pedals at spawn.
6. **Portrait camera zoomed too close:** `baseScale = (cssH / 600) * camZoom` evaluated to **`1.35×`** on `390×844`, making the truck **~211 px wide (> 54% of screen width)** with almost no road ahead visible.

### 1.3 Empirical Physics, Fuel & Road Difficulty Audit (Before Fix)

| Metric             | Before Fix                                                      | Real Hill Climb Target                                                 |
| ------------------ | --------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Fuel tank duration | `26.5–48.3 s` (`671–1,179 m` range per tank!)                   | **`15–22 s`** full-throttle (`~135–190 m` range on `Lv.1`)             |
| Fuel Can spacing   | `86–94 m` (**5–8× denser than tank reach**)                     | **`100 m` (Stage 1) → `130–145 m` (late stages / Endless)**            |
| Stock `aMax / g`   | `0.98 g – 2.60 g` (climbs vertical walls effortlessly!)         | **`0.48 g – 0.68 g`** stock (`Lv.1`), scaling to **`0.78–1.05 g`**     |
| Stage 1 slopes     | `34.7°` max, effortless due to `1.15 g` rocket drive            | **`18°–28°`** rolling climbs that demand throttle/lean control         |
| Stage 2–14 slopes  | **`60°–84°` vertical cliff spikes** (bridge exit spline jumps!) | Smoothly clamped **`24°–46°`** climbs (`zero` unintended cliff walls!) |
| Coin collection    | Single `48 px` circle at `chassis.y` (`MISS!` on tall rigs)     | Multi-point swept check: **chassis + rear hub + front hub**            |
| Ground coin height | `floorY - 38` (too high under bounces, missed by rear tire)     | `floorY - 30` (right inside tire-to-bumper travel band)                |
| Mobile top chrome  | ~300 px total (2-row shell + 3-row HUD + duplicate Pause)       | **`<= 100 px` total** (compact 1-row shell + 1-row HUD strip)          |
| Mobile pedals      | Hidden until first real touch event                             | Visible immediately on `coarse` pointers & viewports `<= 768 px`       |
| Portrait framing   | `1.35×` zoom (truck eats 54% of width)                          | `Math.min(cssH / 600, cssW / 560)` shows generous hills ahead          |

---

## 2. How Coins, Gems & Treasure Chests Work

### 2.1 Coin Pickups & Stunt Earnings

| Source                     | Reward                                  | Notes                                                |
| -------------------------- | --------------------------------------- | ---------------------------------------------------- |
| Bronze Coin (`coin_5`)     | `+5 ¢`                                  | Base road strings from `0 m` onward                  |
| Silver Coin (`coin_25`)    | `+25 ¢`                                 | Unlocks on hills past `120 m`                        |
| Gold Coin (`coin_100`)     | `+100 ¢`                                | Peaks, jump arcs, and distance past `320 m`          |
| Platinum Coin (`coin_500`) | `+500 ¢`                                | High-air apexes & distances past `500 m`             |
| **Air Time** (`>= 0.75 s`) | `+160 ¢ / s` (clean landing, cap `800`) | Encourages launching cleanly off steep crests        |
| **Wheelie** (`>= 1.1 s`)   | `+120 ¢ / s` (cap `600`)                | Rear-only balance while climbing                     |
| **Backflip / Frontflip**   | `+250 ¢` (`1.65×` dbl, `2.2×` triple)   | Requires safe landing (`<= 38°` off slope)           |
| **Neck Flip Close Call**   | `+500 ¢`                                | Head passes within `24 px` of ground & recovers safe |
| **Distance Milestones**    | `100 + floor(m/4)` ¢ (cap `1,000`)      | `100m, 250m, 500m, 750m, 1000m, 1500m, 2000m+`       |
| **New Endless Best**       | `+150 ¢` one-shot per run               | Fires on crossing `BEST` flag                        |
| **Stage Clear Bonus**      | `stars × 120 + lengthM × 0.45` ¢        | Awarded on Campaign finish                           |

### 2.2 Separate Currency: Ruby Gems & Chests

| Pickup     | Coins      | Gems    | Spawn Rule                                  |
| ---------- | ---------- | ------- | ------------------------------------------- |
| Ruby Gem   | `0 ¢`      | `+1 ◆`  | Rare aerial peaks / risky lines (`> 220 m`) |
| Wood Chest | `+350 ¢`   | `+3 ◆`  | Dramatic crests past `260 m`                |
| Gold Chest | `+1,200 ¢` | `+10 ◆` | Deep runs past `720 m` / late stages        |

- **Fuel Can / EV Battery:** Always refills tank to `100%`, resets the `5.0 s` empty countdown, and **ignores Coin Magnet** so fuel tension stays authentic. Electric/lunar rigs (`moonlander`, `hovercraft`) render fuel refills as EV Batteries.
- **Anti-Cheat & Persistence:**
  - **Guests:** Ephemeral `sessionStorage` (`coins`, `gems`, `upgrades`, `parts`, `paints` survive refreshes within the tab session only).
  - **Signed-In Accounts:** MongoDB server-authoritative via `torque-trials-plugin.ts` (`startRun` / `runToken`, clamped max run coins, idempotent `purchaseId` for `upgrade | vehicle | part | paint`).

---

## 3. How Upgrades Work (`Lv.1 → Lv.20`)

Every vehicle upgrades independently across **4 pillars** using the exponential cost curve:

$$
\text{Cost}(L) = \text{round}_{10}\!\left(\text{BaseCost} \times 1.28^{\,L-1}\right), \quad L \in \{1,\dots,19\}
$$

| Pillar            | Base Cost | Effect per Level Above `Lv.1`                                     | Max (`Lv.20`) Total Gain        |
| ----------------- | --------- | ----------------------------------------------------------------- | ------------------------------- |
| **Engine**        | `150 ¢`   | `+3.2%` torque, `+2.2%` top speed, `+1.8%` wheel RPM              | `+60.8%` torque, `+41.8%` speed |
| **Suspension**    | `120 ¢`   | `+1.8%` stiffness, `+2.6%` damping, `+1.6%` mid-air pitch control | `+34.2%` stiff, `+49.4%` damp   |
| **Tyres**         | `140 ¢`   | `+2.5%` grip on road/mud/ice/steep climbs, `+1.8%` brake torque   | `+47.5%` grip, `+34.2%` brake   |
| **4th Pillar** \* | `160 ¢`   | See vehicle-specific trait below + `+2.8–3.2%` powerup duration   | Vehicle-defining mastery        |

\* **Vehicle-Specific 4th Pillar:**

- **`Fuel Tank`** (`buggy_mk1`, `moto_dirt`, `snowmobile_arctic`, `moonlander`): `+4.2%` tank capacity & `-1.4%` drain/sec per level.
- **`4WD`** (`jeep_classic`, `crawler_titan`, `tractor_farm`, `tank_armored`, `monster_rig`): Shifts torque split toward balanced `50/50 AWD` (`+0.016` front split/level) + `+1.2%` extra climb grip/level.
- **`Downforce`** (`apex_rally`, `formula_open`, `hovercraft`): `+8.5%` chassis-normal aero downforce/level for high-speed crest stability.

**Progression Loop:**

- `Lv.1` stock rig clears Stage 1 (`Countryside`) cleanly with thoughtful gas/brake balance and feels scrappy on steeper hills.
- `Lv.3–6` (`~150–490 ¢` per upgrade) unlocks comfortable climbs on Stages 2–5 (`Timber Gorge`, `Arctic`, `Mudflat`, `Desert`).
- `Lv.7–12` unlocks consistent Gold Par finishes, deeper Endless runs (`800–1,800 m`), and saves coins for new rigs + Tuning Parts.
- `Lv.13–20` delivers peak climb mastery for `Volcano Quarry`, `Cavern`, and `2,500 m+` Endless pushes.
- **Legacy Save Migration:** Older `v1/v2` ranks `0..5` map non-destructively onto `1 + rank × 3` (`0→1, 1→4, ..., 5→16`).

---

## 4. How All 16 Tuning Parts Work (Max 3 Equipped Slots)

Players can unlock all 16 parts and equip **any 3 simultaneously** per run:

| Part                | Cost            | Active Gameplay Effect                                        |
| ------------------- | --------------- | ------------------------------------------------------------- |
| `magnet`            | `800 ¢`         | Passively pulls nearby coins (never Fuel Cans)                |
| `start_boost`       | `1,200 ¢`       | Widens launch window & boosts Start Boost surge               |
| `landing_boost`     | `1,400 ¢`       | Extra burst on clean parallel landings (`<= 14°`)             |
| `winter_chains`     | `1,500 ¢`       | `2.0×` ice traction (cancels Arctic slip penalty)             |
| `overcharged_turbo` | `1,600 ¢`       | Holding full Gas `2.5 s` continuously fires a turbo surge     |
| `heavyweight`       | `1,600 ¢`       | `+18%` gravity pull for fast downhill dives & bridge momentum |
| `fume_boost`        | `1,700 ¢`       | `+22%` clutch engine torque when fuel drops below `15%`       |
| `rollcage`          | `1,800 ¢`       | Absorbs 1 fatal head, lava, or cave-ceiling impact            |
| `jump_shocks`       | `1,900 ¢`       | Crisp spring rebound pop over crests                          |
| `flip_boost`        | `2,000 ¢`       | `+24%` mid-air rotation speed for multi-flip combos           |
| `fuel_boost`        | `2,100 ¢`       | Brief overdrive surge every time a Fuel Can refills           |
| `wings`             | `2,200 ¢`       | Hold **Gas + Brake** mid-air to glide (`-38%` fall gravity)   |
| `coin_boost`        | `2,400 ¢`       | Subtle momentum pulse on every coin pickup                    |
| `overcharged_grip`  | `2,900 ¢ + 4 ◆` | `+18%` traction across dirt, mud, and stone climbs            |
| `afterburner`       | `3,200 ¢ + 5 ◆` | Sustained top-end speed boost at high RPM                     |
| `thrusters`         | `3,800 ¢ + 8 ◆` | Gentle upward jet lift while feathering airborne              |

**Recommended Builds:**

- **Coin Grinder:** `magnet` + `coin_boost` + `fuel_boost`
- **Hill Climb Pusher:** `overcharged_grip` + `fume_boost` + `rollcage`
- **Stunt & Flip Combo:** `wings` + `flip_boost` + `landing_boost`
- **Speedrun / Gold Par:** `start_boost` + `overcharged_turbo` + `afterburner`

---

## 5. How All 12 Vehicles Differ (Unlock, Role & Best Biomes)

All 4 legacy IDs stay 100% save-compatible; rigs unlock via **either** Stars earned **or** Coins spent:

| #   | Vehicle (`id`)                    | Unlock (★ / ¢)      | Drive | 4th Pillar       | Wheel Radii (R/F) | Character & Best Biomes                                       |
| --- | --------------------------------- | ------------------- | ----- | ---------------- | ----------------- | ------------------------------------------------------------- |
| 1   | Dune Striker (`buggy_mk1`)        | Starter (`0★ / 0¢`) | RWD   | `Fuel`           | `24 / 24`         | Snappy open-rollcage climber; flips easily; Countryside/Dunes |
| 2   | Trail Jeep (`jeep_classic`)       | `3★ / 1,200 ¢`      | AWD   | `4WD`            | `24 / 24`         | Balanced starter 4×4; stable on Timber Gorge & Forest         |
| 3   | Scrambler Moto (`moto_dirt`)      | `5★ / 1,800 ¢`      | RWD   | `Fuel`           | `22 / 22`         | Ultra-light flip specialist; high air combos on Moon/Dunes    |
| 4   | Titan Crawler (`crawler_titan`)   | `6★ / 2,500 ¢`      | AWD   | `4WD`            | `28 / 28`         | Heavy diesel rock crawler; eats Mudflat & Volcano climbs      |
| 5   | Iron Tractor (`tractor_farm`)     | `9★ / 3,400 ¢`      | RWD   | `4WD`            | **`34 / 21`**     | Asymmetric big rear lug wheel; unstoppable low-end torque     |
| 6   | Arctic Sled (`snowmobile_arctic`) | `11★ / 4,500 ¢`     | RWD   | `Fuel`           | Hidden skis       | Studded snow traction; built for Arctic Ice                   |
| 7   | Apex Rally (`apex_rally`)         | `14★ / 6,500 ¢`     | AWD   | `Downforce`      | `23 / 23`         | Fast aero speedster for Highway & Gold Par runs               |
| 8   | Formula (`formula_open`)          | `18★ / 8,800 ¢`     | RWD   | `Downforce`      | `21 / 21`         | Extreme wing downforce glues tires on fast sweeping hills     |
| 9   | Trophy Rig (`monster_rig`)        | `24★ / 14,000 ¢`    | AWD   | `4WD`            | `32 / 32`         | Long-travel suspension flattens gorges & Endless ridges       |
| 10  | Vanguard Tank (`tank_armored`)    | `28★ / 18,500 ¢`    | AWD   | `4WD`            | `22 / 22`         | Armored hill tank; zero bounce on steep Volcano/Cavern        |
| 11  | Moonlander (`moonlander`)         | `32★ / 24,000 ¢`    | AWD   | `Fuel` (EV)      | `22 / 22`         | Electric lunar lander (EV Battery); soft low-G landings       |
| 12  | Hovercraft (`hovercraft`)         | `36★ / 30,000 ¢`    | AWD   | `Downforce` (EV) | Hidden skirt      | Floats over mud/ice irregularities at high top speed          |

---

## 6. Rebalanced Physics, Road Difficulty & Fuel Curves (Fixes Implemented)

1. **Multi-point swept pickup collection (`pickups.ts` + `simulation.ts`):**
   - Tests **chassis center** (`54 px`), **rear wheel hub** (`rearR + 24 px`), **front wheel hub** (`frontR + 24 px`), and **swept mid-point** `((prevX + x)/2, (prevY + y)/2)` so **zero** rigs can drive over or tunnel past a coin or Fuel Can.
   - Ground coins lowered from `floorY - 38` → **`floorY - 30`** so tires clearly sweep through every coin row.
2. **Authentic Hill Climb drive & climb torque (`vehicles.ts` + `rig-physics.ts`):**
   - Scaled raw torque-to-mass factor down from `1.0–2.6 g` → realistic **`0.48–0.74 g` stock** (`Lv.1`), so steep hills actually bog down without momentum or upgrades, while `Lv.10–20` climbs decisively faster.
   - Raised fuel drain (`fuelDrainPerSec`) to **`4.8–6.0% / s`** (idle `0.28×`), turning fuel into a genuine `~16–21 s` tension gauge — and spaced Fuel Cans **`100 m` (Stage 1) → `130–142 m` (late stages / Endless)** with mathematical reachability guaranteed.
3. **True Hill Climb road shapes without cliff bugs (`terrain-gen.ts` + `stages.ts`):**
   - Added a **per-segment slope limiter** clamping non-bridge terrain segments cleanly to realistic playable grades (`max 30°` in Stage 1 scaling monotonically to `45°` in Stage 14), eliminating the broken `60°–84°` spline spikes after bridge exits!
   - Smoothly blends terrain height into and out of collapsing bridge decks so bridge approaches never drop off vertical ledges.
4. **Rig visual alignment (`torque-vehicle-draw.ts`, `rig-anchors.ts`, `vehicles.ts`):**
   - Derived strut upper mount & wheel alignment strictly from **rig anchor width** (physics `wheelBaseHalf` synced closer to chassis wheel wells per rig) so red coilovers compress vertically inside the wheel wells instead of splaying sideways.
   - Lowered driver torso/head seat offsets per rig (`+12..18 px` down on closed cabs vs open rollcages) so drivers sit **inside** the vehicle instead of floating above the roof.
5. **Mobile-first HUD & camera framing (`torque-ui.ts`, `torque-hud-gauges.ts`, `torque-canvas.ts`, `GameShellHeader.svelte`):**
   - Compact **single-row** `GameShellHeader` on mobile (`overflow-x-auto flex-nowrap`, ~42 px tall).
   - Compact **single-row** top HUD strip inside Torque Trials (`FUEL` bar + `COINS` + `◆` + `DIST` + `TIME`), removed duplicate `Pause (P)` button in-game, fixed **RPM needle pivot** to `(50%, 68.3%)` with pivot origin `(50%, 80%)`, and moved compact `KM/H` + RPM dial cleanly between bottom pedals.
   - Auto-show **`BRAKE`** & **`GAS`** pedals on **coarse pointers OR viewports `<= 768 px`** with `env(safe-area-inset-bottom)` padding so mobile players can drive immediately on Frame 1.
   - Responsive portrait camera scale `Math.min(cssH / 600, cssW / 560)` so `390×844` shows generous upcoming hills instead of zooming straight into the bumper.
   - Grounded launch ramp drawing so ramp edges seat firmly against sloped terrain.

---

## 7. Verification Checklist (After Fixes)

- [x] Empirical script confirms **12/12 vehicles collect ground coins with 0 misses** (even `monster_rig` and `crawler_titan`!).
- [x] Empirical script confirms **all 14 stages have zero unintended cliff walls** (`maxDeg <= 43.0°`, monotonically rising challenge Stage 1 → Stage 14).
- [x] Empirical script confirms **Fuel tension is real** (`buggy_mk1` drains to `87%` in `2.65 s` / `48 m`; Fuel Cans every `108–148 m` remain reachable).
- [x] Playwright tests confirm **coin count increases (`> 0 ¢`)** while driving Stage 1!
- [x] Visually inspected **Desktop `1280×720`**, **Mobile Portrait `390×844`**, **Mobile Landscape `844×390`**, and **Garage `1280×720`** screenshots:
  - Single-row shell + HUD (`<= 56 px` shell, `<= 54 px` HUD top row on mobile portrait).
  - Thumb pedals visible immediately on mobile portrait & landscape.
  - RPM needle properly centered inside dial at `(50%, 68.3%)` with pivot `(50%, 80%)`.
  - Driver seated cleanly inside vehicle, struts vertical inside wheel wells, ramps grounded, boost pads slope-aligned.
  - Portrait camera clamps look-ahead so the player rig stays squarely on screen at high speed.
- [x] `npm run verify:game -- torque-trials --all-browsers` clean.
