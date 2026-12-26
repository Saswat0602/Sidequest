# Nebula Dash — Comprehensive Audit & Redesign Specification

**Target Scope**: `src/lib/games/nebula-dash/` and its direct catalog, shell, progression, and server-plugin touchpoints.  
**Audit Mode**: Read-only diagnostic audit and implementation-ready replacement specification (zero source, asset, configuration, or test files modified).  
**Reference Material**: `dev/Sky Shooter Complete SVG Asset Kit.html` (`Kit.html`), `dev/Sky Shooter Complete SVG Asset Kit1.html` (`Kit1.html`), `dev/Sky Shooter Complete SVG Asset Kit3.html` (`Kit3.html`), and gameplay screenshot (`/Users/saswatranjan/.gemini/antigravity/brain/99a4f77f-8d0f-453d-8d32-ffcf46df9144/.user_uploaded/media_1798216729205_164805b0.jpg`).

---

## 1. Executive Summary & Verified Rendering Stack

Nebula Dash ships as Game #7 in Side Quest using an imperative **PixiJS v8 + SVG-to-Canvas-Texture + Imperative DOM** stack rather than Three.js or Canvas 2D alone. Although the simulation uses a fixed-timestep accumulator (`FIXED_DT = 1/60`, `MAX_FRAME_DT = 0.05`) and pre-allocated pools, six interacting pipeline defects explain why gameplay feels sluggish and stutters across all hardware—including Apple Silicon (MacBook M5) ProMotion displays:

1. **Movement & Input Lag**: Pointer pursuit is hard-capped at `780 px/s` (`13 px/tick` in `760×920` logical space), keyboard velocity ramps via slow exponential damping (`rate = 16`, ~183 ms to 95% speed), desktop mouse steering requires holding LMB while calling `canvas.getBoundingClientRect()` on every `pointermove`, and `lerpNum(prev, curr, alpha)` adds up to 16.67 ms of visual lag.
2. **Per-Frame GPU/CPU Pipeline Churn**: `drawVectorFx`, `NebulaBackdrop.drawSectorProps`, and `flashOverlay` call `PIXI.Graphics.clear()` and re-tessellate dozens of vector primitives every frame (`120 Hz` on M5), while **77 un-atlased GPU textures** (`72` SVG keys + `5` procedural canvases) and interleaved `add` blend modes break WebGL batching.
3. **macOS Compositor & Overdraw Stalls**: `NebulaBackdrop` renders **3 overlapping full-viewport `add`-blended `glowHalo` quads** at `dpr <= 2` (`antialias: true`), while DOM HUD bars (`topBar`, `powerupStrip`) apply CSS `backdrop-blur-xs` directly over the live WebGL `<canvas>`, forcing per-frame macOS Metal/WebKit framebuffer blur readbacks. Meanwhile, `NebulaPixiScene.init()` starts `bakeCombatExtras()` mid-run and `nebula-game.ts` runs a concurrent `Ticker.system` RAF loop alongside `requestGameFrame`.
4. **Severe Asset Kit Divergence & 41 Dead SVGs**: `NEBULA_SVG_DEFS` bakes 68 unique SVGs (+ 4 aliases = 72 keys), yet **41 of 68 unique SVGs are never drawn in combat** (`0/16` projectile SVGs, `0/7` VFX SVGs, `0/9` `env_*` SVGs, `0/2` hazard SVGs, `5/12` pickup SVGs, and `2/8` unique enemy SVGs). Bosses and ships use simplified `Kit3` silhouettes instead of `Kit`/`Kit1` beveled detail, and 6 SVGs embed unloaded `Orbitron` fonts.
5. **HUD Overlap Confirmed in Screenshot**: `bossWrap` (`top-14` desktop / `top-37` mobile) and `bannerWrap` (`PHASE 2 OVERDRIVE`, `top-24` desktop / `top-51` mobile) physically collide (`96px < 102px`) and obscure `boss_vanguard` (`targetY = 175`) because `layoutWorld()` only reserves `48px` (`112px` mobile) at the top.
6. **Imbalanced Economy & Cramped Hangar**: Current `"Cr"` / `"Credits"` + `"SCR"` naming is confusing and violates R4's no-`"cr"` requirement; `computePilotRunReward` grants unconditional `65+` base payout enabling Run-1 unlocks and 10-second suicide farming; and the 8-ship fleet hangar is a cramped `max-w-4xl` grid with no stat bars, no 3-bay dock visual, and a stacked `z-40` Armory modal.

### Verified Rendering Stack & Frame Loop Architecture

| Layer                  | Verified Implementation                                                                                                                                                                                                                                                                                                                                | Source Reference                                                                                                                                |
| :--------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------- |
| **Shell Registration** | `kind: 'imperative'` (`createNebulaDashGame()`) mounted via `mountImperativeGame()` inside `<GameShell>`.                                                                                                                                                                                                                                              | `src/lib/platform/registry/client-registry.ts`, `src/lib/platform/ui/GameShell.svelte`                                                          |
| **Simulation Loop**    | `requestGameFrame(runFrame)` clamps frame `dt` to `MAX_FRAME_DT = 0.05` and steps `NebulaSimulation.step(input.pollFrame(), fixedDt)` inside `FixedStepAccumulator.advance()` (`FIXED_DT = 1/60`).                                                                                                                                                     | `src/lib/games/nebula-dash/renderer/nebula-game.ts`, `src/lib/platform/loop.ts`                                                                 |
| **WebGL Renderer**     | `NebulaPixiScene` wraps shared `PixiHost` (`pixi.js/unsafe-eval`, `new Application({ autoStart: false, sharedTicker: false, eventMode: 'none' })`, `preference: ['webgl', 'canvas']`, `antialias: true`, `resolution: getCappedDevicePixelRatio()` up to `2` desktop / `1.5` mobile). Renders via explicit `this.app.renderer.render(this.app.stage)`. | `src/lib/games/nebula-dash/renderer/pixi-scene.ts`, `src/lib/platform/engine/pixi-host.ts`, `src/lib/platform/display/canvas-viewport.ts`       |
| **Texture Pipeline**   | `createNebulaTextureBank()` converts 72 SVG keys (`29` `CORE_MENU_SPRITES` + `43` `COMBAT_EXTRA_SPRITES`) to `data:image/svg+xml;charset=utf-8,...` URIs, loads `HTMLImageElement`s, draws each onto an individual 2D `<canvas>` at `1.5×` scale, and creates **72 un-atlased `PIXI.Texture`s** (+ `5` procedural textures = **77 GPU textures**).     | `src/lib/games/nebula-dash/renderer/sprites.ts`, `src/lib/games/nebula-dash/renderer/svg-defs.ts`                                               |
| **DOM HUD & Overlays** | Imperative HTML/Tailwind nodes (`NebulaHud`, `NebulaPowerupStrip`, `NebulaModals`, `NebulaFleetPanel`, `NebulaArmoryModal`, `NebulaHangarOverlay`, `NebulaPauseModal`, `NebulaTouchControls`) layered at `z-10`–`z-40` above the `<canvas>`, synced every `48 ms` (`~20.8 Hz`).                                                                        | `src/lib/games/nebula-dash/renderer/nebula-hud.ts`, `nebula-powerup-strip.ts`, `nebula-modals.ts`, `nebula-armory-modal.ts`, `nebula-hangar.ts` |

---

## 2. Scope & Editable vs. Read-Only Platform Boundary

To preserve Side Quest's multi-game isolation (`AGENTS.md`, `.agent/rules/01-tech-stack-and-architecture.md`), the follow-up implementation pass must respect a strict file ownership boundary:

### Nebula-Editable Scope (Safe to Modify in Follow-Up Pass)

- **Game Domain**: `src/lib/games/nebula-dash/**` (`game/`, `progression/`, `renderer/`).
- **Server Anti-Cheat & Economy Plugin**: `src/lib/server/games/nebula-dash-plugin.ts`.
- **Catalog Entry**: `src/lib/platform/game-catalog.ts` — strictly the `'nebula-dash'` `defineGame(...)` entry (`lines 382–423`, updating tagline/highlights copy from `"3 hot-swap starfighters"` to reflect the 8-ship 3-bay hangar and Shard economy without altering shared catalog helpers).
- **Nebula Dash Tests**: `tests/unit/nebula-dash/**`, `tests/unit/server/nebula-dash-plugin.test.ts`, and `tests/e2e/nebula-dash/**`.

### Read-Only Platform Contracts (Do Not Modify)

- **Shell & Loop**: `src/lib/platform/ui/GameShell.svelte`, `src/lib/platform/loop.ts`, `src/lib/platform/registry/client-registry.ts` (keep `'nebula-dash'` registered cleanly).
- **Shared Pixi Host**: `src/lib/platform/engine/pixi-host.ts` (shared with `skyhook` and `shooter`; disable `Ticker.system` from `nebula-game.ts` by omitting `scene?.setTickerActive(true)` rather than editing `PixiHost`).
- **Shared Progression & Purchase Endpoints**: `src/lib/platform/progression/economy.ts`, `src/lib/platform/progression/purchase-client.ts` (`lines 27, 41` return `'Connect to spend Credits.'` / `'Network error. Connect to spend Credits.'`), `src/lib/platform/progression/save-operations.ts`, and `src/routes/api/games/[slug]/purchase/+server.ts` (`lines 22, 25` return `'Database offline. Connect to spend Credits.'` / `'Sign in to spend persistent Credits.'`). Normalize `"Credits"` -> `"Aether Shards"` inside `nebula-economy-bridge.ts` (`executeNebulaPurchase`) so shared routes used by `kerb-racing` and other games remain untouched.
- **Global Theme Tokens**: `src/routes/layout.css` (`--ka-*` Night/Day design tokens).

---

## 3. Movement Lag, Frame-Pacing & Rendering Diagnosis (R3)

### 3.1 Root Causes of Sluggish Movement & Input Latency

1. **Hard Pointer Pursuit Speed Cap (`game/player.ts:24, 219–232`)**:
   `MAX_POINTER_PURSUIT_SPEED = 780` px/s inside the `760×920` logical corridor restricts pointer movement to `13 px/tick` at 60 Hz. A rapid 700 px trackpad/mouse flick takes `~0.90 s` for the fighter to catch up, creating a heavy "underwater drag" sensation. Existing unit test `tests/unit/nebula-dash/player-and-hangar.test.ts:40–54` enforces `moved <= 14`.
2. **Slow Keyboard Exponential Acceleration & Low Base Speed (`game/player.ts:119, 237–238`)**:
   Base `moveSpeed = 395` px/s (`454` on Viper). Velocity updates via `expLerp(player.vx, ix * stats.moveSpeed, 16, dt)` (`1 - Math.exp(-16/60) ≈ 0.234` per tick), requiring ~11 ticks (`183 ms`) to reach 95% speed and ~200 ms to reverse direction.
3. **Click-Required Pointer Steering & Per-Event Layout Read (`renderer/nebula-input.ts:113–145`, `renderer/pixi-scene.ts:165–176`)**:
   Desktop mouse players must hold LMB (`pointerId !== null` set only in `handlePointerDown`) to steer, and every `pointermove` invokes `screenToWorld()`, which calls `canvas.getBoundingClientRect()` synchronously—triggering forced style/layout recalculation whenever any DOM HUD state changed earlier in the frame.
4. **Render Interpolation Offset (`renderer/pixi-layers.ts:176–178`)**:
   `lerpNum(p.prevX, p.x, alpha)` delays displayed ship motion by up to 1 full fixed step (`16.67 ms`) behind the latest input sample on 120 Hz ProMotion displays when paired with slow `expLerp` acceleration.

### 3.2 Root Causes of Frame-Pacing Stutter & GPU/CPU/GC Overhead (Reproduces on MacBook M5)

1. **[P0] Per-Frame `PIXI.Graphics.clear()` & Earcut Re-Tessellation (`pixi-fx.ts:63–232`, `pixi-backdrop.ts:137–201`, `pixi-scene.ts:215–224`)**:
   - `drawVectorFx(this.fxGraphics, ...)` calls `g.clear()` on every rendered frame (`120 Hz` on M5) and rebuilds paths for shield ring, graze ring, dash/EMP arcs, 12 spawn telegraphs, pickup rings, elite rings, sniper sights, up to 48 enemy HP bars, boss turret circles/HP bars, 36 shockwaves, 8 beams, and 24 lightning arcs. PixiJS v8 must allocate JS path instructions, run `earcut` / stroke expansion on CPU, and re-upload WebGL vertex/index buffers every frame.
   - `NebulaBackdrop.drawSectorProps()` calls `this.sectorOverlay.clear()` every frame (`pixi-backdrop.ts:145`) to re-tessellate 14 six-sided asteroid polygons (`sNum === 3`) or storm streaks (`sNum === 5`).
   - `NebulaPixiScene.render()` calls `this.rig.flashOverlay.clear()` (`pixi-scene.ts:216`) every frame even when `flashAlpha === 0`.
2. **[P0] Zero Texture Atlasing -> Draw-Call & Batch-Break Explosion (`sprites.ts:149–210`, `svg-defs.ts:32–82`, `pixi-layers.ts:26–96`)**:
   - `createNebulaTextureBank()` creates **77 standalone `Texture`/`TextureSource` objects** (`72` SVG keys including 4 duplicated alias textures + `5` procedural canvases) with no `PIXI.Spritesheet` atlas.
   - Mixed sprites in `enemyLayer` (up to 48), `pickupLayer` (up to 128), `afterimageLayer`, `actorLayer`, and `49` `BitmapText` labels force frequent WebGL texture swaps, while `blendMode = 'add'` on all `260` `playerBullets`, `360` `particles`, `playerThruster`, and `3` backdrop `nebula` sprites breaks sprite batching across layers.
3. **[P0] Retina Fragment Overdraw + `backdrop-filter: blur` Over Live WebGL (`pixi-backdrop.ts:107–120`, `pixi-scene.ts:63`, `nebula-hud.ts:138`, `nebula-powerup-strip.ts:38`)**:
   - `nebulaLeft`, `nebulaRight`, and `nebulaCenter` scale the `64×64` `glowHalo` by `Math.max(viewW, viewH) / 72` (`~20×–27×`), shading **3 overlapping full-viewport `add`-blended quads** with `antialias: true` at `dpr = 2` (`~3000×1900` Retina pixels ≈ 17M shaded fragments/frame for static backdrop gradients).
   - `topBar` (`nebula-hud.ts:138`) and `powerupStrip` slots (`nebula-powerup-strip.ts:38`) apply `backdrop-blur-xs` (`backdrop-filter: blur(2px)`) over the active WebGL `<canvas>`. Every 20 Hz DOM mutation forces macOS Metal/WebKit to read back and Gaussian-blur the live WebGL framebuffer on the compositor thread.
4. **[P0] Mid-Sortie Async SVG Decoding & Texture Upload (`pixi-scene.ts:93`, `sprites.ts:225–244`)**:
   - `NebulaPixiScene.init()` fires `void bank.bakeCombatExtras(this.pixi.signal)` asynchronously without awaiting completion before gameplay. Decoding and uploading `43` `COMBAT_EXTRA_SPRITES` SVGs (`encodeURIComponent` -> `Image` -> `<canvas>` -> WebGL `texImage2D`) stalls the main thread during the player's opening waves—and 41 of the 68 unique SVGs are never even rendered.
5. **[P1] Dual Concurrent `requestAnimationFrame` Loops (`nebula-game.ts:220–269`, `pixi-host.ts:72–79`)**:
   - `startLoop()` calls `scene?.setTickerActive(true)`, starting `Ticker.system` on its own RAF callback while `nebula-game.ts` runs its own `requestGameFrame(runFrame)` loop and manually calls `this.app.renderer.render(this.app.stage)`.
6. **[P1] Per-Tick Simulation & 20 Hz HUD Heap Churn (`engine.ts`, `engine-waves.ts`, `engine-progression.ts`, `pools.ts`, `summary.ts`, `nebula-hud.ts`)**:
   - `NebulaSimulation.step()` allocates multiple closures and scratch objects every 60 Hz tick: `damagePlayer` (`engine.ts:279`), `stepPlayerBullets` / `stepPickupsAndFx` callback lambdas (`engine.ts:285–291`), `stepSimEncounter`'s `{ ...cb }` `WaveStepHost` spread (`engine-waves.ts:146–171` & `engine.ts:340–355`), and `hurt` in `stepRunInputsAndEconomy` (`engine-progression.ts:347`).
   - `NebulaPools.acquire(pool)` (`pools.ts:216`) scans linearly from index `0` on every spawn (`O(N)` over `360`-slot pools).
   - `sim.getSummary()` (`summary.ts:52–128`) allocates a new `NebulaRunSummary` object and `activePowerups` array every `48 ms`.
   - `NebulaHud.sync()` (`nebula-hud.ts:313`) mutates `lowHullVignette.style.opacity` every tick below 25% hull, `syncTopBar()` builds a 26-part concatenated string key (`327`), and `mkGauge`/`bossFill` have `transition-[width] duration-75` (`95, 152`), restarting CSS transitions at 20 Hz.
7. **[P2] Individual CPU-Updated Star Sprites (`pixi-backdrop.ts:121–133`)**:
   - Updates 110 individual `PIXI.Sprite` transforms (`position`, `width`, `height`, `alpha`) on CPU every frame instead of a `ParticleContainer` or 2 parallax `TilingSprite`s.

### 3.3 Prioritized P0 / P1 / P2 Optimization Replacement Plan

| Priority | Target Module(s)                                                                                       | Concrete Replacement Specification                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| :------- | :----------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **P0**   | `pixi-fx.ts`, `pixi-backdrop.ts`, `pixi-scene.ts`                                                      | **Eliminate per-frame `Graphics.clear()`**: Replace dynamic vector draws with pooled atlas `Sprite`s: (1) Enemy HP bars -> pooled 2-sprite bar (`bg` + tinted `fill` scaled via `scale.x`); (2) Shockwaves -> pooled `vfx_emp_ring` sprite scaled & tinted; (3) Sniper sights & Boss beams -> pooled `env_laser_telegraph` / `wpn_boss_laser` sprites rotated & scaled; (4) Shield/Graze/Dash/EMP arcs -> `vfx_shield_dome` sprite + static offscreen radial gauge texture updated only on discrete % change; (5) Sector asteroid/storm props -> pooled `haz_asteroid` / streak sprites instead of `sectorOverlay.clear()`; (6) `flashOverlay` -> single `Sprite(Texture.WHITE)` hidden (`visible = false`) when `flashAlpha <= 0.01`. |
| **P0**   | `sprites.ts`, `svg-defs.ts`, `pixi-layers.ts`                                                          | **Pack 1–2 Texture Atlases & Deduplicate Aliases**: Deduplicate the 4 alias textures (`player_valkyrie` -> `player_mk1_viper`, etc. referencing the same `Frame`/UV) and pack all active SVG sprites + procedural textures onto 1–2 `2048×2048` canvas-backed `PIXI.Spritesheet` atlases (`padding: 4`, `resolution: 2`) during `init()` progress (`30% -> 70%`), removing mid-run `bakeCombatExtras()` hitches and collapsing WebGL draw calls from ~100+ down to **~4–8 draw calls/frame**.                                                                                                                                                                                                                                          |
| **P0**   | `nebula-hud.ts`, `nebula-powerup-strip.ts`, `pixi-backdrop.ts`, `pixi-host` options in `pixi-scene.ts` | **Remove HUD `backdrop-blur` & Retina Nebula Overdraw**: (1) Remove `backdrop-blur-xs`/`sm` from `topBar`, `powerupStrip`, `bossWrap`, and `bannerWrap`; use matte `bg-(--ka-hud-panel)` (`0.94` alpha) to eliminate macOS compositor readback blurs. (2) Pre-bake static sector nebula glow into a single `512×512` sprite (or `env_nebula_rift` sprites) instead of 3 full-viewport `add` quads. (3) Pass `antialias: false` in `NebulaPixiScene.init()` when `getCappedDevicePixelRatio() >= 1.5` (2× atlas sprites + Retina pixels do not need WebGL MSAA).                                                                                                                                                                        |
| **P1**   | `player.ts`, `nebula-input.ts`, `combat.ts`, `pixi-scene.ts`                                           | **Zero-Sludge Controls & Swept Collision**: (1) Raise base keyboard `moveSpeed` from `395` to `470` px/s (`540` on Viper) and increase `expLerp` rate from `16` to `34` (~5 ticks / `83 ms` to 95% speed) with crisp `40` stop damping. (2) Raise `MAX_POINTER_PURSUIT_SPEED` from `780` to `2100` px/s (35 px/tick) and add swept segment-vs-circle check in `combat.ts` (`stepEnemyBulletsAndBeams`) so fast cursor/touch flicks stay responsive without tunneling. (3) Cache `canvasRect` in `NebulaPixiScene.resize()` instead of calling `getBoundingClientRect()` on every `pointermove`.                                                                                                                                        |
| **P1**   | `engine.ts`, `engine-waves.ts`, `engine-progression.ts`, `pools.ts`, `summary.ts`, `nebula-hud.ts`     | **Zero-GC 60 Hz Step & Ring-Cursor Pools**: (1) Pre-allocate `EncounterCallbacks`, `WaveStepHost` scratch, and bound handler methods once in `NebulaSimulation` constructor. (2) Add a ring-cursor (`cursor` index) to `NebulaPools.acquire()` for amortized `O(1)` slot allocation. (3) Reuse a single mutable `summaryScratch` + pre-allocated `activePowerups` array in `getSummary()`. (4) Remove `transition-[width] duration-75` from 20 Hz bars (`hullFill`, `shieldFill`, `empFill`, `bossFill`), guard `lowHullVignette` opacity delta (`>= 0.03`), and replace the 26-part string key with numeric field dirty checks.                                                                                                       |
| **P2**   | `nebula-game.ts`, `pixi-backdrop.ts`                                                                   | **Single RAF Loop & `ParticleContainer` Starfield**: Omit `scene?.setTickerActive(true)` in `nebula-game.ts` (`startLoop`) and run explicit GC only on sector/hangar transitions; move the 110 stars in `NebulaBackdrop` into a `ParticleContainer` (or 2 parallax `TilingSprite`s).                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

---

## 4. Asset Kit Parity Matrix, Dead-SVG Audit & HUD Safe-Zone Spec (R2)

### 4.1 Dead-SVG Audit & Kit-to-Kit Fidelity Findings

`NEBULA_SVG_DEFS` (`renderer/svg-defs.ts:32–82`) registers **72 sprite keys** (`68` unique SVGs across `assets/*.ts` + `4` aliases: `player_valkyrie`, `player_titan`, `player_spectre`, `enemy_swarmer`). `createNebulaTextureBank()` rasterizes all 72 keys + 5 procedural canvases (`77` GPU textures total), **yet 41 of the 68 unique SVGs are never drawn during gameplay**:

| Asset Category        | Unique SVGs |       Drawn Today        |                                  Dead / Unrendered SVGs                                  | Root Cause & Source Evidence                                                                                                                                                                                                                                                                                                                                                                                              |
| :-------------------- | :---------: | :----------------------: | :--------------------------------------------------------------------------------------: | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Ships & Allies**    |      9      |            9             |                         0 _(5 weapon patterns & passives dead)_                          | All 9 ship/wingman SVGs render in Hangar/gameplay, but `weapons.ts:46–163` only implements 3 legacy patterns (`twin`, `triple`, `rail`), leaving `MK-I`..`MK-VIII` unique patterns & `weapon-specials.ts` unused.                                                                                                                                                                                                         |
| **Enemies & Bosses**  |     12      |     10 _(via alias)_     |                        `enemy_sentinel`, `enemy_minelayer` (`2`)                         | `enemy_swarmer` aliases `enemy_dart` (`svg-defs.ts:38`). `waves.ts:14–21` (`ENEMY_KEYS`) & `sectors.ts` never spawn `dart`, `sentinel`, or `minelayer`; `combat.ts` never calls `applySentinelShieldMitigation()`.                                                                                                                                                                                                        |
| **Projectiles**       |     16      |          **0**           |                              **All 16 `wpn_*` SVGs (`16`)**                              | `pixi-layers.ts:89–93, 276–327` hardcodes procedural `bulletBolt` & `bulletOrb` canvases for every player/enemy shot (`wpn_enemy_chakram`, `wpn_enemy_needle`, `wpn_boss_laser`, etc. are baked but never bound).                                                                                                                                                                                                         |
| **Pickups**           |     12      |            7             | `pu_weapon_power`, `pu_mega_nuke`, `pu_magnet`, `pu_spread_shot`, `pu_missile_pod` (`5`) | Baked in `CORE_MENU_SPRITES` (`svg-defs.ts:67–71`) but `catalog.ts:120` & `pickups-fx.ts:177` only spawn 6 powerups + `crystal`. `pu_wingmen` & `pu_chrono` are retained legacy SVGs not in `Kit*.html`.                                                                                                                                                                                                                  |
| **VFX & Environment** |     19      | **1** (`haz_space_mine`) |                      **18 (`7` `vfx_*`, `9` `env_*`, `2` `haz_*`)**                      | `pixi-layers.ts:304` renders `haz_space_mine` only; all `vfx_*` (`vfx_exp_01..03`, `vfx_emp_ring`, `vfx_muzzle_flash`, `vfx_shield_dome`, `vfx_thruster_jet`), `env_*` (`env_boss_turret`, `env_boss_warning`, `env_dash_afterimage`, `env_laser_telegraph`, `env_lock_reticle`, `env_nebula_rift`, `env_orbital_station`, `env_planet_ringed`, `env_warp_gate`), `haz_asteroid`, and `haz_warp_portal` are unreferenced. |

**Additional SVG Quality Bugs**:

- **Unloaded `Orbitron` Font Embeds**: `pickups-svg.ts:12, 32, 37, 47, 52` (`pu_beam`, `pu_weapon_power`, `pu_mega_nuke`, `pu_spread_shot`, `pu_missile_pod`) and `vfx-env-svg.ts:47` (`env_boss_warning`) embed `font-family="Orbitron, sans-serif"`, which is blocked by CSP/absent in Side Quest and silently falls back to OS default sans. Convert those `<text>` labels (`L`, `P`, `B`, `S`, `M`, `WARNING`) to crisp vector `<path>` glyphs.
- **`Kit.html` vs. `Kit1.html` vs. `Kit3.html` Fidelity Divergence**:
  - `Kit.html` (`51` SVGs in `ASSETS`) contains the highest-detail player fighters (`player_mk1_viper` is `3,200` bytes with split 3D L/R hull shading gradients vs. `1,685` bytes in `Kit3.html` / `ships-svg.ts`) and `boss_1_iron_vulture` (`232×148`).
  - `Kit1.html` (`51` SVGs in `ASSETS`) contains the highest-detail Bosses 2–4: catamaran `boss_2_twin_dreadnought` (`240×156`, dual destructible cores), `boss_3_cyber_leviathan` (`260×168`, articulated pincer claws + cyclops core), and `boss_4_omega_sovereign` (`280×184`, 4 detached rune wings + 3 shield nodes).
  - `Kit3.html` (`66` SVGs in `ASSETS`) added `MK-VII Chronos`, `MK-VIII Eclipse Valkyrie`, 4 extra weapons (`wpn_cryo_shard`, `wpn_gravity_well`, `wpn_tesla_coil`, `wpn_hyper_beam`), and all 9 `env_*` sprites, while simplifying `MK-I..VI` and `boss_01..04` (`220×140`..`256×164`). Nebula Dash currently ships only the simplified `Kit3` silhouettes (and must preserve zero `<filter>` tags per `tests/unit/nebula-dash/assets.test.ts` when upgrading vector detail from `Kit`/`Kit1`).

### 4.2 Complete Reference Kit Parity Gap Matrix

| Domain                               | `Kit.html` / `Kit1.html` / `Kit3.html`                                                                                                                                                                                                                                        | Nebula Dash Current State                                                                                                                                                                                                                                                                                                       | Parity Gap & Target Fix                                                                                                                                                                                                                                                  |
| :----------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Player Ships (`MK-I`..`MK-VIII`)** | **Kit**: 3.2 KB beveled `MK-I..VI` + `Wingman Drone`. **Kit3**: adds `MK-VII Chronos` & `MK-VIII Eclipse`, 8 distinct weapon patterns, 8 passives, 8 Ultimates (`GAME_DATA.playerShips`).                                                                                     | `ships-svg.ts` uses simplified `Kit3` shapes; `fleet-catalog.ts` defines all 8 specs, **but** `weapons.ts` routes all 8 via `fleetShipToLegacyClass()` into 3 patterns (`twin`, `triple`, `rail`). `critChance`, `phaseDodge`, `permanentDrones`, `executeBonus`, `deathAoeRatio` are unimplemented in `combat.ts`/`player.ts`. | Upgrade `MK-I..VI` vectors to `Kit` multi-bevel detail (desaturated to non-neon palette, zero `<filter>`); implement all 8 `pattern`s, passives, and permanent orbit drones (`MK-6/7/8`); update `game-catalog.ts` highlights/tagline.                                   |
| **Enemies (8 Archetypes)**           | **Kit/Kit1/Kit3**: 8 distinct archetypes (`Swarm Wasp`, `Dart Kamikaze`, `Twin-Fang Raider`, `Ironclad Bomber`, `Viper Rail-Sniper`, `Aegis Shield Sentinel`, `Medusa Drone Carrier`, `Hazard Mine-Layer`) + Sentinel frontal shield (`-35%`/`-50%` non-piercing mitigation). | `enemies-svg.ts` has all 8 SVGs (`enemy_dart` aliased to `enemy_swarmer`). `enemy-ai-special.ts` implements `dart`, `sentinel`, `minelayer`, and `applySentinelShieldMitigation()`, **but** `waves.ts` (`ENEMY_KEYS`) & `sectors.ts` omit them and `combat.ts` never calls `applySentinelShieldMitigation()`.                   | Add `dart`, `sentinel`, `minelayer` to `ENEMY_KEYS` (`waves.ts`) and Sector 2–6 waves (`sectors.ts`); invoke `applySentinelShieldMitigation()` in `combat.ts`; render distinct `enemy_dart` vs `enemy_swarmer` visuals.                                                  |
| **Bosses & Turrets**                 | **Kit/Kit1**: 4 iconic silhouettes (`Iron Vulture`, `Twin Dreadnought`, `Cyber Leviathan`, `Omega Sovereign`). **Kit3**: adds `env_boss_turret` (`56×64`) & `env_boss_warning` (`320×72`).                                                                                    | Simplified `Kit3` boss vectors (two flat gray rectangles on `boss_vanguard` visible in screenshot). `pixi-fx.ts:27–58` draws boss turrets as **plain 13 px circles** (`g.circle`), never using `env_boss_turret`! `boss_vanguard` & `boss_citadel` have `hasTurrets: false` (`sectors.ts:43, 87`).                              | Upgrade `boss_vanguard`, `boss_citadel`, `boss_leviathan`, `boss_omega` SVGs to `Kit`/`Kit1` architectural detail; bind `env_boss_turret` sprites with aim rotation; enable turrets on `citadel` (dual cores) & `vanguard` wing pods; render `env_boss_warning` cleanly. |
| **Projectiles & Status Effects**     | **Kit/Kit1**: 12 projectile SVGs + `Armor Melt`, `Ignite Burn`, `Sonic Bullet Eraser`, `Chain Lightning`, `2× Golden Crit`. **Kit3**: 16 projectile SVGs (`wpn_cryo_shard`, `wpn_gravity_well`, `wpn_tesla_coil`, `wpn_hyper_beam`).                                          | `pixi-layers.ts:89–93, 276–327` ignores all 16 SVGs and draws `bulletBolt` / `bulletOrb`. `weapon-specials.ts` (`applyArmorMelt`, `applyIgniteBurn`, `triggerTeslaStormArc`, `applyGravityPull`) is never called by `weapons.ts` or `combat.ts`.                                                                                | Add `spriteKey` to `BulletSlot`; render all 16 `wpn_*` textures from the atlas (rotating `wpn_enemy_chakram`, `wpn_gravity_well`, `wpn_nova_orb`); wire `Armor Melt`, `Ignite Burn`, `Sonic Eraser`, `Gravity Pull`, and `Tesla Arc` in `combat.ts`.                     |
| **Pickups & Drops**                  | **Kit/Kit1/Kit3**: 10 pickups (`Weapon Power (P)`, `Spread (S)`, `Laser (L)`, `Missile (M)`, `Shield`, `Hull Repair (+)`, `Mega Nuke (B)`, `Overdrive`, `Magnet`, `Star Crystal`).                                                                                            | `pickups-fx.ts` spawns `scrapDiamond`, `pu_star_crystal`, and 6 powerups (`overdrive`, `beam`, `shield`, `wingmen`, `chrono`, `repair`). `pu_weapon_power`, `pu_mega_nuke`, `pu_magnet`, `pu_spread_shot`, `pu_missile_pod` are dead textures.                                                                                  | Activate `pu_weapon_power` (upgrades `weaponPowerLevel` 1–5), `pu_mega_nuke` (`grantBonusBomb`), and `pu_magnet` (`lootMagnetTimer = 10 s`); replace `Orbitron` `<text>` with vector paths; enforce active shard collection rules (Section 5).                           |
| **Backgrounds & Environment**        | **Kit3**: `env_planet_ringed`, `env_nebula_rift`, `env_orbital_station`, `env_warp_gate`, `haz_asteroid`, `haz_warp_portal`.                                                                                                                                                  | `pixi-backdrop.ts` renders 3 scaled `glowHalo` blobs, 110 stars, and crude `Graphics` polygons (`sNum === 3`), streaks (`sNum === 5`), or rings (`sNum >= 6`). **Zero `env_*` sprites are used.**                                                                                                                               | Replace `Graphics` backdrop props with parallax `env_nebula_rift`, distant `env_planet_ringed` / `env_orbital_station` per sector, pooled `haz_asteroid` sprites, and `env_warp_gate` during `phase === 'warping'`.                                                      |
| **VFX & Telegraphs**                 | **Kit/Kit1**: 3-stage blast (`vfx_exp_01`->`02`->`03`), `vfx_emp_ring`, `vfx_muzzle_flash`, `vfx_shield_dome`, `vfx_thruster_jet`. **Kit3**: `env_dash_afterimage`, `env_lock_reticle`, `env_laser_telegraph`.                                                                | `pixi-layers.ts` uses `glowHalo` for thruster (`97`), `sparkDot` for explosions, and tinted ship clone for dash afterimages; `pixi-fx.ts` draws raw `Graphics` lines/circles. **0 of 7 `vfx_*` and 0 of 3 telegraph `env_*` SVGs are rendered.**                                                                                | Bind pooled 3-stage `vfx_exp_01->02->03` sprites, `vfx_thruster_jet`, `vfx_muzzle_flash`, `vfx_shield_dome`, `env_dash_afterimage`, `env_lock_reticle` on sniper locks, and `env_laser_telegraph` before boss beams.                                                     |

### 4.3 Screenshot Diagnosis & HUD Safe-Zone Replacement Spec

Inspecting `/Users/saswatranjan/.gemini/antigravity/brain/99a4f77f-8d0f-453d-8d32-ffcf46df9144/.user_uploaded/media_1798216729205_164805b0.jpg` alongside `nebula-hud.ts`, `nebula-powerup-strip.ts`, and `pixi-scene.ts`:

1. **Confirmed Boss & Banner Overlap**:
   - `bossWrap` (`nebula-hud.ts:145`) is positioned at `sm:top-14` (`56 px` desktop, `~46 px` tall -> spans `56–102 px`) and `top-37` (`148 px` mobile).
   - `bannerWrap` (`nebula-hud.ts:159`, showing `IRON VANGUARD DREADNOUGHT / PHASE 2 OVERDRIVE`) is positioned at `sm:top-24` (`96 px` desktop) and `top-51` (`204 px` mobile), **physically overlapping `bossWrap`'s bottom border (`96 px < 102 px`)** while covering the top of the `760×920` flight corridor!
   - `NebulaPixiScene.layoutWorld()` (`pixi-scene.ts:148`) only reserves `topPad = this.width < 640 ? 112 : 48` (height of `topBar` alone). On a `720 px` viewport (`worldScale ≈ 0.715`), `boss.targetY = 175` (`enemies.ts:127`) places the boss center at `48 + 175 * 0.715 ≈ 173 px` and its top edge (`-66` world units) at **`y ≈ 126 px`**—directly underneath `bossWrap` and `bannerWrap`.
2. **Confirmed Power-Up Strip Collision**:
   - `powerupStrip` (`nebula-powerup-strip.ts:30`) sits at `sm:top-12 left-3` (`48 px`), colliding horizontally with centered `bossWrap` (`min(460px, 90vw)`) on `640–960 px` viewports.
3. **Confirmed Procedural Visual Fallbacks**:
   - The screenshot directly shows plain cyan `bulletBolt` player shots (`pixi-layers.ts:89`), plain pink `bulletOrb` boss shots (`92`), a round `glowHalo` thruster blob (`97`), raw `Graphics` shield/dash arcs (`pixi-fx.ts:74`), simplified `boss_vanguard` flat gray wing rectangles, and an empty grid corridor with zero `env_*` assets.
4. **Missing Active Meta-Currency Readout**:
   - `scrapEl` displays `0 SCR` (`nebula-hud.ts:266`), while collected `Star Crystals` have zero live HUD counter during combat.

#### Concrete Safe-Zone Partition (`layoutWorld()` + HUD CSS)

```text
DESKTOP (>= 640px) — Zero Overlap Safe Zones
+----------------------------------------------------------------------------------+
| [topBar: h-11 (44px), matte --ka-hud-panel, NO backdrop-blur]                    |
|  Hull / Shield / EMP / Dash   | 1 Viper · 2 Falcon · Q · AUTO · B Nuke · X Ult   | Score · PU T1 · ALY · SHD | S2·BOSS |
+----------------------------------------------------------------------------------+
| [Dedicated Boss Telemetry Strip: top-11 (44px), h-9 (36px) -> ends at 80px]      |
|  IRON VANGUARD DREADNOUGHT  [==========================----------]  P2/2 · 2T    |
+--------------------+----------------------------------------+--------------------+
| Outer Gutter       |  Playable Corridor (760 x 920 scaled)  | Outer Gutter       |
| (worldOffsetX >=   |  layoutWorld() topPad = 84px           |                    |
|  132px -> left     |  Boss sprite top >= ~150px (CLEAR!)    |                    |
|  powerupStrip rail)|                                        |                    |
|                    |   [Player Fighter + vfx_thruster_jet]  |                    |
|                    |   [Lower-Mid Non-Blocking Toast (1.2s) |                    |
|                    |    y = bottom-20, max-w-xs, z-20]      |                    |
+--------------------+----------------------------------------+--------------------+
```

- **Desktop (`>= 640 px`)**: Fix `topBar` at `h-11` (`44 px`); dock `bossWrap` inside a slim `36 px` strip at `top-11` (`44–80 px`); set `layoutWorld()` `topPad = 84` and `botPad = 14` so `boss.targetY = 175` starts safely below `84 px` (`>= 150 px` screen Y); move `powerupStrip` to the left outer gutter (`left-3 top-22`) when `worldOffsetX >= 132 px` (or compact `bottom-3 left-3` pills on narrow screens); relocate `bannerWrap` (`PHASE 2 OVERDRIVE` / `WAVE X`) to a slim non-blocking lower-center toast (`bottom-20 left-1/2 -translate-x-1/2 max-w-xs`, `1.2 s`, `pointer-events-none`) so it **never** overlaps `bossWrap` or the boss sprite.
- **Mobile (`< 640 px`)**: Compact 2-row `topBar` (`<= 76 px`), `bossWrap` at `top-19` (`76 px`, `h-8`), `layoutWorld()` `topPad = 116` / `botPad = 68`, `powerupStrip` at `bottom-4 left-3` opposite the `2×2` right-hand `NebulaTouchControls` cluster (`bottom-4 right-3`).

---

## 5. Currency, Scoring Formula, Active Collection & Multi-Run Economy (R4)

### 5.1 Critique of Current Economy, Naming & Payout Flaws

1. **Banned `"Cr"` / `"Credits"` & Confusing `"SCR"` Dual Naming**:
   Persistent meta-currency uses `"Cr"` / `"Credits"` across `nebula-modals.ts:187, 384`, `nebula-fleet-panel.ts:243, 254`, `nebula-armory-modal.ts:105, 220, 241`, `progression/save.ts:233`, and `engine-progression.ts:194` (`"+25 CR"` floating text), while in-run scrap uses `"SCR"` (`nebula-hud.ts:266`). `"Cr"` lacks space-combat identity, violates R4, and creates confusion when `collectStarCrystal` pops `"+25 CR"` mid-run next to `"0 SCR"`.
2. **Trivial Single-Run Unlocks & 10-Second Suicide Farming (`armory-catalog.ts:117–163`)**:
   `computePilotRunReward()` awards an unconditional **`65` base payout** (`81` Ace, `97` Nightmare) plus `score / 180` + `bossesDefeated * 95` + `starCrystalsCollected * 25`. Dying in 10 seconds in Boss Rush (`Nightmare`) pays `~97+` on a loss, allowing 3 intentional deaths—or a single Sector 2 clear (~350–450)—to immediately unlock `MK-II Twin Falcon` (`250`) and `Crimson` skin (`220`) or Armory Rank 1 (`120–170`) on Run #1.
3. **Passive End-of-Sector Vacuum (`resolution.ts:184`)**:
   `collectRemainingScrapPickups()` vacuums 100% of leftover drops at full score multiplier on sector clear, eliminating positional collection risk.

### 5.2 Replacement Currency Naming & Formatting (Zero `"cr"` in Nebula Dash)

- **Meta-Currency (Account/Session Wallet)**: **Aether Shards** — icon `◈`, unit code **`SHD`** (formatter: `formatNebulaShards(n)` -> `${Math.max(0, Math.floor(n)).toLocaleString('en-US')} SHD` / `◈ 1,250`). Used across Fleet Hangar, Orbital Armory, Hull Liveries, `summarizeNebulaSave`, result recap, and `nebula-economy-bridge.ts` normalized messages. Zero occurrences of `"cr"` / `"Cr"` / `"Credits"` anywhere in Nebula Dash player-facing UI, floating text, or summaries.
- **In-Run Tactical Currency (Transient Per-Sortie)**: **Salvage Alloy** — unit code **`ALY`** (replaces `SCR`). Dropped by enemies and spent exclusively in the between-sector Orbital Hangar Engineering Bay.
- **Armory Track Rename**: Rename UI label `credit_magnet` -> **`Shard Extractor`** while retaining internal save key `credit_magnet` for backward schema compatibility.

### 5.3 Concrete Scoring & Point Calculation Formula

$$\text{KillPoints} = \text{round}\big(\text{BaseEnemyScore} \times \text{DiffScoreMult} \times \text{ComboMult}\big)$$

- **Difficulty Score Multipliers (`DiffScoreMult`)**: Veteran `1.0×`, Ace `1.4×`, Nightmare `1.9×`.
- **Combo Multiplier (`ComboMult`)**: Starts at `1.0×`, increments `+0.10×` per kill and `+0.05×` per bullet graze, capped at **`5.0×`** (`comboTimer = 3.2 s`). Hull hits halve excess combo (`1 + (combo - 1) * 0.5`); shield-only hits trim `-20%` (`1 + (combo - 1) * 0.8`) instead of resetting to `1.0×`.
- **Skill & Collection Bonuses**:
  - **Bullet Graze**: `+35 × ComboMult` points + `+4.0` EMP charge + `+0.05×` combo.
  - **Salvage Alloy (`ALY`) Manual Pickup**: `+10 × value × ComboMult` points (end-of-sector auto-vacuum awards **50% `ALY` value** and **0 score bonus**).
  - **Aether Shard (`◈ SHD`) Pickup**: `+150 × ComboMult` points + refreshes `comboTimer` + adds `1` to `unbankedCrystals`.
  - **Boss Turret Break**: `+450 × DiffScoreMult × ComboMult`; **Boss Phase Clear**: `+600 × phaseNum × DiffScoreMult`.
  - **Sector Clear**: `+500 × sectorNum × DiffScoreMult`; **Untouched Sector Bonus (0 hull hits)**: `+1,200 × sectorNum × DiffScoreMult`.

### 5.4 Active Collection, Risk-Reward Banking & Anti-Cheat Extensions

1. **Physical Shard Drops & Decay (`pickups-fx.ts`)**:
   Standard enemies `12%` chance, Elites `65%`, Gunships/Carriers `30%`, Bosses guaranteed **4–8 Shards** across phase breaks & defeat. Dropped `pu_star_crystal` Shards drift at `78 px/s` with a **`14 s` lifetime** (blinking in the final `3.0 s`) and are pulled only within `stats.magnetRadius` (`125 px` base, `3.2×` during `pu_magnet`). They are **never** auto-vacuumed on sector clear.
2. **Risk-Reward Banking (`engine-progression.ts`, `nebula-hud.ts`)**:
   - **Live HUD Pouch**: Displays `ALY` alongside `◈ SHD` (`Unbanked / Banked`).
   - **Banking**: Clearing a sector or winning banks 100% of sector Shards (`bankedCrystals += unbankedCrystals`, `unbankedCrystals = 0`). Losing on hull breach keeps **100% of `bankedCrystals`** (`8 SHD` each) + **50% of `unbankedCrystals`** (`4 SHD` each).
3. **Post-Run Shard Payout Formula (`computePilotRunReward`)**:
   - `crystalShards = bankedCrystals * 8 + unbankedCrystals * 4`
   - `PerformanceBonus`: **`0`** if `durationMs < 20_000 || score < 500 || (kills < 5 && bossesDefeated === 0)` (kills <20 s suicide farming!); otherwise:
     $$\text{PerformanceBonus} = \left\lfloor \frac{\text{score}}{450} \right\rfloor + \text{sectorsCleared} \times 18 + \text{bossesDefeated} \times 35 + (\text{victory} ? 120 : 0)$$
     where `sectorsCleared = victory ? sectorReached : Math.max(0, sectorReached - 1)` (`bossRush ? (victory ? 3 : bossesDefeated)`).
   - Final payout:
     $$\text{RunShards} = \min\Big(5000,\ \text{round}\big((\text{crystalShards} + \text{PerformanceBonus}) \times \text{diffMult} \times \text{modeMult} \times \text{magnetMult}\big)\Big)$$
     with `diffMult` (`1.0` / `1.25` / `1.5`), `modeMult` (`1.0` Campaign, `0.70` Boss Rush), and `magnetMult` (`1 + Math.min(5, creditMagnetRank) * 0.06`).
4. **Required Server Anti-Cheat & Bounds Extensions (`nebula-dash-plugin.ts`, `progression/save.ts`, `game/rules.ts`)**:
   - Raise `starCrystalsCollected` validation & submission cap from `25` -> `60` in **all three** sites (`nebula-dash-plugin.ts:190–191`, `nebula-dash-plugin.ts:272–274`, `progression/save.ts:287`).
   - Align `maxComboX10` ceiling from `60` -> `50` (`nebula-dash-plugin.ts:278`, `progression/save.ts:260`) and update `computeNebulaMaxPlausibleScore()` (`game/rules.ts:39–52`) for `maxCombo = 5.0` + Sector Clear / Untouched / Shard points.
   - Extend `NebulaRunReport`, `createNebulaScoreSubmission`, `nebulaDashServerPlugin.validateScore`, `computeAndApplyRunReward`, and `verifyReplay` to include `bankedCrystals` and `unbankedCrystals` (plus `durationMs` pass-through to `computePilotRunReward`), enforcing `bankedCrystals + unbankedCrystals === starCrystalsCollected`, `bankedCrystals === 0` if `sectorReached === 1 && !victory`, and `unbankedCrystals === 0` if `victory === true`. **Endless-Mode Clamping Invariant**: When capping `starCrystalsCollected` at `60` in `createNebulaScoreSubmission` / `nebulaDashServerPlugin`, clamp `bankedCrystals` and `unbankedCrystals` consistently (keeping `bankedCrystals = Math.min(60, rawBanked)` and `unbankedCrystals = Math.min(60 - bankedCrystals, rawUnbanked)` — or cap in-sim crystal collection at `60` total) so an Endless run collecting `> 60` crystals never violates `bankedCrystals + unbankedCrystals === starCrystalsCollected`.
   - Keep ranked leaderboard floor at `NEBULA_MIN_RUN_DURATION_MS = 10_000` (`rules.ts:5`), while gating `PerformanceBonus` on `>= 20_000 ms`.

### 5.5 Reconciled Multi-Run Yields & Progression Tables

#### Expected Per-Run Yields (Exact Formula Outputs, Rank 0 -> Rank 3 Shard Extractor)

| Pilot Skill Tier / Run Outcome                  |  Score  | Sectors Cleared | Bosses | Shards (`Banked + Unbanked`) | `SHD` / Run (Rank 0 -> Rank 3) | Expected `XP` / Run |
| :---------------------------------------------- | :-----: | :-------------: | :----: | :--------------------------: | :----------------------------: | :-----------------: |
| **Fail Sector 1** (Veteran, 45 s, 14 kills)     |  1,800  |        0        |   0    |           `0 + 3`            |        **16 -> 19 SHD**        |       110 XP        |
| **Novice — Clear S1, Fail S2** (Veteran, ~3 m)  |  9,500  |        1        |   0    |           `6 + 4`            |       **103 -> 122 SHD**       |       240 XP        |
| **Average — Beat Boss 1 (S2)** (Ace, ~5 m)      | 24,000  |        2        |   1    |           `14 + 4`           |       **315 -> 372 SHD**       |       460 XP        |
| **Skilled — Reach S5** (Ace, ~8 m)              | 52,000  |        4        |   2    |           `24 + 4`           |       **581 -> 686 SHD**       |       780 XP        |
| **Full Campaign Clear (S6)** (Ace, ~12 m)       | 95,000  |        6        |   4    |           `38 + 0`           |     **1,104 -> 1,302 SHD**     |      1,250 XP       |
| **Nightmare Campaign Clear** (Nightmare, ~14 m) | 160,000 |        6        |   4    |           `42 + 0`           |     **1,589 -> 1,874 SHD**     |      1,550 XP       |
| **Boss Rush Full Clear** (Ace, ~4 m, `0.70×`)   | 45,000  |     3 Enc.      |   3    |           `18 + 0`           |       **458 -> 540 SHD**       |       520 XP        |

#### Balanced Multi-Run Fleet, Armory & Livery Pricing Curve

| Unlock Category       | Item / Track                                |        Gate        |                    Price (`SHD`)                     | Expected Multi-Run Pace                                                                           |
| :-------------------- | :------------------------------------------ | :----------------: | :--------------------------------------------------: | :------------------------------------------------------------------------------------------------ |
| **Starter**           | **MK-I Viper**                              |       Lv. 1        |                       `0 SHD`                        | Run 0 (Immediate)                                                                                 |
| **Tier 2 Ship**       | **MK-II Twin Falcon**                       |       Lv. 2        |                    **`420 SHD`**                     | **2–3 runs** (2–3 Novice runs or 2 Ace Boss-1 runs)                                               |
| **Tier 3 Ship**       | **MK-III Crimson Striker**                  |       Lv. 4        |                   **`1,100 SHD`**                    | **4–6 cumulative runs**                                                                           |
| **Tier 4 Ship**       | **MK-IV Void Phantom**                      |       Lv. 6        |                   **`2,200 SHD`**                    | **7–10 cumulative runs**                                                                          |
| **Tier 5 Ship**       | **MK-V Aegis Titan**                        |       Lv. 9        |                   **`3,800 SHD`**                    | **11–15 cumulative runs**                                                                         |
| **Tier 6 Ship**       | **MK-VI Nova Seraphim**                     |       Lv. 12       |                   **`6,200 SHD`**                    | **16–22 cumulative runs**                                                                         |
| **Tier 7 Ship**       | **MK-VII Chronos Sovereign**                |       Lv. 16       |                   **`9,500 SHD`**                    | **24–32 cumulative runs**                                                                         |
| **Tier 8 Apex**       | **MK-VIII Eclipse Valkyrie**                |       Lv. 20       |                   **`14,000 SHD`**                   | **32–42 cumulative runs**                                                                         |
| **Armory (7 Tracks)** | `maxRank: 5` (35 ranks total)               |        None        | `baseCost`: `180–260 SHD`, `costStep`: `190–260 SHD` | Rank 1 (`180–260 SHD`) in 1–2 runs; Rank 5 (`940–1,300 SHD`); single track max `~2,800–3,900 SHD` |
| **Hull Liveries**     | `crimson` / `emerald` / `amber` / `stealth` | Lv. 2 / 4 / 7 / 10 |         `320` / `620` / `980` / `1,450 SHD`          | Optional cosmetic milestones spaced alongside mid/late fleet tiers                                |

---

## 6. Sci-Fi Hangar Dashboard Redesign Spec & Platform Rule Conflicts (R5)

### 6.1 Audit of Current Hangar & Armory UI

1. **Cramped 8-Card Grid Without Inspection Stage (`nebula-fleet-panel.ts:83–175`, `nebula-modals.ts:104`)**:
   All 8 ships are packed into a `max-w-4xl` (`896 px`) centered modal (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`). Each card shows only a `36×36 px` icon (`h-9 w-9`), truncated 1-line passive/ultimate labels (`line-clamp-1`), and 3 small buttons. `FleetShipSpec.desc` is never rendered, there are zero stat comparison bars, zero weapon/ultimate previews, and zero visual 3-bay Squadron Dock diagram.
2. **Stacked `z-40` Armory Modal (`nebula-armory-modal.ts:51`, `nebula-modals.ts:128, 191`)**:
   Opening `Armory` layers a `z-40` `backdrop-blur-xs` modal over the `z-30` menu modal, hiding the ships and squadron dock behind two dimmed scrims.

### 6.2 Redesigned Sci-Fi Hangar Dashboard Layout & Interaction Flow

Replace the stacked modals with a full-viewport **Command Hangar Dashboard** (`max-w-[1440px] h-full`) over the live PixiJS deep-space backdrop, using unified tabs (`Hangar & Fleet` | `Orbital Armory (7)` | `Sortie Briefing`) instead of a stacked `z-40` modal:

```text
DESKTOP HANGAR DASHBOARD (>= 1024px)
+======================================================================================+
| NEBULA DASH // FLEET COMMAND   [ Hangar & Fleet ] [ Orbital Armory ] [ Briefing ]    |
|                                Pilot Lv.6 [======---] 180/400 XP · PU T2 · ◈ 1,250 SHD|
+---------------------------------+----------------------------------------------------+
| 3-BAY SQUADRON DOCK (Keys 1/2/3)| INTERACTIVE SHIP SHOWCASE STAGE                    |
| [1:VIPER*] [2:FALCON ] [3:EMPTY]| +------------------------------------------------+ |
|---------------------------------| | [MK-IV // RAIL-WING]           [PHASE PIERCER] | |
| FLEET ROSTER (Click to Inspect) | |                                                | |
| +-------------+ +-------------+ | |            < 168x168 Live Ship SVG >           | |
| | MK-I Viper  | | MK-II Falcon| | |              (Idle thruster pulse)             | |
| | READY · B1  | | READY · B2  | | |                                                | |
| +-------------+ +-------------+ | | Livery: (*)Factory ( )Crimson ( )Sage ( )Ochre | |
| | MK-III Strk | |*MK-IV Phntm*| | +------------------------------------------------+ |
| | READY       | | INSPECTING  | | TELEMETRY VS BAY 1 (Delta Indicators)            |
| +-------------+ +-------------+ | Hull Integrity  [||||||||--] 110 (+10)             |
| | MK-V Aegis  | | MK-VI Serph | | Shield Matrix   [|||||||||-]  75 (+20)             |
| | Lv9 · 3,800 | | Lv12 · 6,200| | Agility / Dash  [||||||||--] 1.14x (-1%)           |
| +-------------+ +-------------+ | Firepower/Crit  [||||||||||] 1.28x (+36%)          |
| | MK-VII Chrn | | MK-VIII Ecl | | Utility/Evasion [||||||||--] +1 Pierce · 20% Dodge |
| | Lv16 · 9,500| | Lv20 · 14k  | |--------------------------------------------------|
| +-------------+ +-------------+ | PRIMARY: Rail-Slugs  | ACTIVE ULT [X]: Void Rail |
+---------------------------------+----------------------------------------------------+
| [Veteran 1.0x] [Ace 1.4x*] [Nightmare 1.9x] | [Daily Op] [Boss Rush] | [DEPLOY SORTIE]|
+======================================================================================+

MOBILE HANGAR (< 1024px) — Vertical Scroll + Sticky Deploy Bar
+------------------------------------+
| NEBULA DASH · Lv.6 · ◈ 1,250 SHD   |
| [ Hangar ] [ Armory ] [ Briefing ] |
+------------------------------------+
| < MK-I | MK-II | MK-III | MK-IV >  |  <- Horizontal snap-x ship strip
+------------------------------------+
|   [ 144x144 Ship Showcase + Skins] |
|   [ 5 Telemetry Stat Bars        ] |
|   [ Select / + Bay / Unlock SHD  ] |
+------------------------------------+
| Bays: [1:Viper] [2:Falcon] [3:+]   |
+------------------------------------+
| [Vet] [Ace*] [Night] · [Daily][BR] |
| [        DEPLOY SORTIE           ] |  <- Sticky bottom CTA
+------------------------------------+
```

- **Interaction Flow**: Clicking _any_ ship card (unlocked or locked) opens it in the right-hand Showcase Stage without forcing an immediate equip error. Unlocked ships show `Select for Bay 1`, `Assign/Remove Bay`, and live `Livery` swatches (`Factory`, `Crimson`, `Emerald`, `Amber`, `Stealth` updating the `168×168` showcase render immediately); locked ships show exact `Need Lv.X` / `Unlock · X,XXX SHD` requirements alongside full stat bars so players know what they are saving toward. Switching to the `[ Orbital Armory ]` tab swaps the workspace in-place to the 7 permanent engineering tracks (`maxRank: 5`, live stat delta preview, `XXX SHD` upgrade button) while keeping the top Pilot Telemetry bar visible.
- **`data-testid` Continuity**: Preserve `nebula-menu-overlay`, `nebula-ship-<id>`, `nebula-bay-toggle-<id>`, `nebula-unlock-<id>`, `nebula-skin-<id>`, `nebula-open-armory`, `nebula-armory-overlay` (tab panel), `nebula-armory-buy-<id>`, `nebula-diff-<id>`, `nebula-daily-toggle`, `nebula-boss-rush-toggle`, and `nebula-deploy-btn` so E2E harnesses remain stable.

### 6.3 Explicit Conflict Matrix vs. Side Quest Platform Design Rules

Implementing a styled sci-fi hangar inspired by `Kit.html`–`Kit3.html` creates **6 direct tensions** with Side Quest's documented platform rules (`AGENTS.md`, `.agent/rules/00-core-behavior.md`, `.agent/rules/07-svelte-ui.md`, `.agent/rules/09-code-quality-typescript.md`, `src/routes/layout.css`, `src/lib/platform/game-catalog.ts`):

|   #   | Conflict Area                                  | Side Quest Platform Rule                                                                                                                                                                                                                                                | Rich Sci-Fi Hangar Aesthetic (`Kit`–`Kit3`)                                                                                     | Concrete Trade-Off & Recommended Resolution                                                                                                                                                                                                                                                                                                                       |
| :---: | :--------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1** | **Flat Hairlines vs. Layered Card Boxes**      | `07-svelte-ui.md` (_Anti-Boxiness & Flat Hairline Hierarchy_): Never wrap sections or side consoles inside multi-layered bordered card boxes; structure layouts with `divide-y`, `border-t`, and `lg:border-l` 1 px hairlines directly on `--ka-canvas`/`--ka-surface`. | Nested rounded translucent glass panels (`rounded-2xl border-slate-800` wrapping `rounded-xl` stat cards and badges).           | **Option A (Recommended — Rule-Compliant)**: Use flat `1 px` `--ka-border` hairlines (`lg:border-r`, `border-t`, `divide-y`) inside one unified hangar shell, reserving filled `--ka-subtle` tiles _only_ for the 8 scannable fleet roster cards and the showcase inset stage. **Option B**: Grant a scoped canvas-overlay exception inside `#games/nebula-dash`. |
| **2** | **Matte Non-Neon System vs. Space Neon Glows** | `AGENTS.md` & `07-svelte-ui.md`: Strictly forbid blue-slate radial backgrounds (`#090f1c` / `slate-950`), neon `box-shadow` glows, and rainbow gradients. Night `#121211`, Day `#F5F5F2`.                                                                               | Radial `#0f1b3d -> #050811` space-blue canvas, cyan `#22d3ee` / fuchsia `#e879f9` glows, and `shadow-cyan-500/20` drop shadows. | **Option A (Recommended — Platform Cohesive)**: Keep all UI chrome on matte neutral `--ka-*` tokens with zero blue-slate tint or neon `box-shadow` glows; let the PixiJS deep-space canvas behind the transparent stage supply the atmospheric depth. **Option B**: Restrict crisp `1 px` reticle corner brackets to the ship showcase viewport only.             |
| **3** | **Single Game Accent vs. Multi-Color Rarity**  | `game-catalog.ts` (`GAME_ACCENT_PRESETS.teal`: `#136f75` / `#68c3c9`) + `AGENTS.md`: Each game uses one non-neon accent preset plus muted Sage / Bronze / Silver / Gold semantics.                                                                                      | Multi-stop rainbow/cyan-to-blue gradients and saturated rarity glows across ships/bars.                                         | Use `teal` (`#136f75` / `#68c3c9`) for primary Hangar CTAs (`Deploy`, active tab, XP bar), `--ka-sage-*` for `Ready`/Hull, muted `FLEET_SHIPS[id].accent` (`#68c3c9`–`#c48cb8`, already desaturated in `fleet-catalog.ts`) solely for 2 px ship-identity bars, and warm amber `#d49a4c` for `SHD`.                                                                |
| **4** | **Day Mode Parity (`data-theme="day"`)**       | `AGENTS.md` & `07-svelte-ui.md`: Both `/` and every `/games/[slug]` game must support the shared `Day` / `Night` switcher cleanly.                                                                                                                                      | Dark-only `class="dark"` UI (`text-white`, `bg-space-950`, `text-slate-300`).                                                   | **Mandatory**: Bind all Hangar text, borders, and tracks to `--ka-*` CSS tokens (`--ka-surface`, `--ka-ink`, `--ka-border`). Keep only the small `168×168` holographic ship showcase inset on `--ka-hud-card` / subtle dark space backing so white/silver `Factory` hulls stay legible in Day mode.                                                               |
| **5** | **Typography & Strict CSP**                    | `vite.config.ts` strict CSP + `00-core-behavior.md`: Zero external Google Fonts CDN calls (`fonts.googleapis.com`).                                                                                                                                                     | `<link href="https://fonts.googleapis.com/css2?family=Orbitron...">` external display font.                                     | **Mandatory**: Never import external Google Fonts. Use system geometric sans + tabular `font-mono` (`tracking-[0.14em] uppercase font-semibold`) and replace `Orbitron` inside the 6 SVG strings (`pickups-svg.ts`, `vfx-env-svg.ts`) with vector paths.                                                                                                          |
| **6** | **Imperative DOM vs. Svelte 5 Runes**          | `01-tech-stack-and-architecture.md` allows `kind: 'imperative'`, while `07-svelte-ui.md` prefers Svelte 5 runes for rich UIs and `09-code-quality-typescript.md` caps files at `< 300–500` lines.                                                                       | Prototype HTML injects large template-literal `innerHTML` blocks (XSS/CSP risk).                                                | **Mandatory**: Keep DOM construction via `document.createElement` + `textContent` (zero dynamic `innerHTML`) split cleanly across modular files (`nebula-fleet-panel.ts`, `nebula-showcase.ts`, `nebula-armory-panel.ts`, `< 350` lines each), preserving `kind: 'imperative'`.                                                                                   |

---

## 7. Follow-Up Implementation Sequence & Test Migration Checklist

Execute the follow-up implementation in 5 sequential slices, verifying `npm run verify:game -- nebula-dash` after each milestone:

1. **Slice 1 — Performance & Input Feel (`player.ts`, `nebula-input.ts`, `engine.ts`, `pools.ts`, `nebula-game.ts`, `nebula-hud.ts`)**:
   - Raise keyboard `moveSpeed` / `expLerp` and `MAX_POINTER_PURSUIT_SPEED` + add swept segment-vs-circle bullet check in `combat.ts`; cache `canvasRect` on `resize()`; eliminate per-tick closure allocations in `engine.ts`/`engine-waves.ts`/`engine-progression.ts`; add ring-cursor `acquire()` in `pools.ts`; remove `backdrop-blur-xs`, `transition-[width]`, and `setTickerActive(true)`.
2. **Slice 2 — HUD Safe Zones & Visual Asset Parity (`pixi-scene.ts`, `sprites.ts`, `pixi-layers.ts`, `pixi-fx.ts`, `pixi-backdrop.ts`, `assets/*.ts`, `nebula-hud.ts`, `nebula-powerup-strip.ts`)**:
   - Pack 1–2 texture atlases, remove `Graphics.clear()` from hot paths, upgrade `MK-I..VI` & `boss_01..04` vectors from `Kit`/`Kit1` (desaturated, zero `<filter>`), remove `Orbitron` `<text>` embeds, bind all 16 `wpn_*` / 7 `vfx_*` / 9 `env_*` / `haz_*` / `pu_weapon_power` / `pu_mega_nuke` / `pu_magnet` sprites, wire `waves.ts`/`sectors.ts`/`weapons.ts`/`combat.ts` (`dart`, `sentinel`, `minelayer`, 8 patterns & `weapon-specials.ts`), and apply the `topPad = 84` / lower-toast safe-zone layout.
3. **Slice 3 — Economy, Banking & Server Anti-Cheat (`armory-catalog.ts`, `fleet-catalog.ts`, `rules.ts`, `pickups-fx.ts`, `resolution.ts`, `progression/economy.ts`, `progression/save.ts`, `nebula-economy-bridge.ts`, `nebula-dash-plugin.ts`)**:
   - Eliminate all `"cr"` / `"Cr"` / `"Credits"` strings in Nebula Dash in favor of **`SHD` (`◈`)** and **`ALY`**; implement `bankedCrystals` / `unbankedCrystals`, `14 s` active Shard decay, `>= 20 s` PerformanceBonus gate, updated pricing curve (`420`..`14,000 SHD`), `25 -> 60` crystal cap, `60 -> 50` combo ceiling, and synchronized `nebulaDashServerPlugin` validation (ensuring `bankedCrystals` and `unbankedCrystals` are clamped consistently with the `60` total cap—or capped at `60` in-sim—so Endless runs collecting `> 60` crystals never break `bankedCrystals + unbankedCrystals === starCrystalsCollected`).
4. **Slice 4 — Sci-Fi Hangar Dashboard & Catalog Copy (`nebula-fleet-panel.ts`, `nebula-modals.ts`, `nebula-armory-modal.ts`, `nebula-hangar.ts`, `game-catalog.ts`)**:
   - Build the full-viewport two-column Hangar Dashboard with 3-Bay Squadron Dock, `168×168` showcase stage + live livery swatches, 5 stat delta bars, inline Orbital Armory tab, Day/Night token compliance, and updated `game-catalog.ts` highlights (`"8 unlockable starfighters"` / `"3-bay active squadron"`).
5. **Slice 5 — Test Migration Checklist (Required Updates for Existing Tests)**:
   - `tests/unit/nebula-dash/player-and-hangar.test.ts:40–54`: Update `expect(moved).toBeLessThanOrEqual(14)` to match the new `MAX_POINTER_PURSUIT_SPEED` (`2100 px/s` -> `<= 36 px/tick`) and add swept collision assertions.
   - `tests/unit/nebula-dash/assets.test.ts:42–55`: Update vault counts if new glyphs/atlas entries are added and add assertions forbidding `Orbitron` font strings inside SVGs.
   - `tests/unit/nebula-dash/progression-economy.test.ts:78–95`: Update `computePilotRunReward` assertions to supply `bankedCrystals`, `unbankedCrystals`, and `durationMs >= 20_000`, and verify `< 20 s` suicide-farm floor (`PerformanceBonus === 0`).
   - `tests/unit/server/nebula-dash-plugin.test.ts:242–296`: Update `starCrystalsCollected` bounds tests (`<= 60`), `maxComboX10` (`<= 50`), `bankedCrystals`/`unbankedCrystals` consistency checks, and `420 SHD` `mk2_falcon` unlock threshold.
   - `tests/e2e/nebula-dash/nebula-dash.spec.ts:74–86, 100–170`: Update `topPad` (`84` desktop / `116` mobile) for Boss Rush pointer targeting, replace `/\+\d+ Cr/` and `'270 Cr'` assertions with `SHD` format, update seeded wallet `coins` for `420 SHD` / `320 SHD` / `180 SHD` tests, assert non-overlapping `bossWrap` vs `bannerWrap` bounding boxes, and verify inline Armory tab navigation.

---

## 8. Complete Verified Evidence Index

- **Nebula Dash Renderer & UI (`src/lib/games/nebula-dash/renderer/`)**:
  - `nebula-game.ts`: `createNebulaDashGame`, `frame`, `syncHud`, `startLoop`, `applyLiveSkin`, `handlePurchase`, `persistRunOutcome`
  - `nebula-input.ts`: `NebulaInputController`, `handleKeyDown`, `handlePointerDown`, `handlePointerMove`, `pollFrame`, `KEY_TO_BAY`
  - `pixi-scene.ts`: `NebulaPixiScene`, `init`, `layoutWorld`, `screenToWorld`, `render`, `setSkin`
  - `pixi-layers.ts`: `NebulaLayerRig`, `makeSpritePool`, `syncSimulation`, `rebindPlayerTextures`, `drawCorridor`
  - `sprites.ts`: `createNebulaTextureBank`, `bakeCombatExtras`, `loadSvg`, `rasterizeSvgTexture`, `bakeGlowHalo`, `bakeBulletBolt`, `bakeBulletOrb`, `bakeScrapDiamond`, `bakeSparkDot`
  - `svg-defs.ts`: `NEBULA_SVG_DEFS`, `CORE_MENU_SPRITES`, `COMBAT_EXTRA_SPRITES`, `createSpriteDataUri`
  - `assets/`: `ships-svg.ts` (`NEBULA_SHIP_SVGS`), `enemies-svg.ts` (`NEBULA_ENEMY_SVGS`), `pickups-svg.ts` (`NEBULA_PICKUP_SVGS`), `projectiles-svg.ts` (`NEBULA_PROJECTILE_SVGS`), `vfx-env-svg.ts` (`NEBULA_VFX_ENV_SVGS`), `skins.ts` (`SHIP_SKINS`, `applyShipSkin`)
  - `pixi-fx.ts`: `drawVectorFx`, `drawBossTurretFx`, `POWERUP_SPRITE_KEYS`
  - `pixi-backdrop.ts`: `NebulaBackdrop`, `update`, `drawSectorProps`
  - `nebula-hud.ts`: `NebulaHud`, `topBar`, `bossWrap`, `bannerWrap`, `lowHullVignette`, `sync`, `syncTopBar`, `syncDockAndBoss`
  - `nebula-powerup-strip.ts`: `NebulaPowerupStrip`
  - `nebula-modals.ts`: `NebulaModals`, `buildMenuHeader`, `syncMenu`, `syncResultOverlay`
  - `nebula-fleet-panel.ts`: `NebulaFleetPanel`, `createShipCard`, `sync`
  - `nebula-armory-modal.ts`: `NebulaArmoryModal`, `renderNebulaRewardRecap`, `buildNebulaResultOverlay`
  - `nebula-hangar.ts`: `NebulaHangarOverlay`
  - `nebula-economy-bridge.ts`: `applyGuestRunRewards`, `resolveRunOutcome`, `executeNebulaPurchase`, `mountNebulaPixiScene`
- **Nebula Dash Simulation, Catalogs & Progression (`src/lib/games/nebula-dash/`)**:
  - `game/engine.ts`: `NebulaSimulation`, `step`, `stepEncounter`, `onGraze`, `onScrapCollected`
  - `game/engine-waves.ts`: `stepSimEncounter`, `stepWavesAndEnemies`, `sweepSimKills`
  - `game/engine-progression.ts`: `stepRunInputsAndEconomy`, `stepEconomyTimersAndInputs`, `collectStarCrystal`, `fleetShipToLegacyClass`, `swapFleetBay`
  - `game/player.ts`: `MAX_POINTER_PURSUIT_SPEED`, `computePlayerStats`, `stepPlayerKinematics`
  - `game/combat.ts`: `stepPlayerBullets`, `stepEnemyBulletsAndBeams`
  - `game/weapons.ts`: `firePrimaryWeapons`, `fireAuxiliaryWeapons`
  - `game/weapon-specials.ts`: `applyArmorMelt`, `applyIgniteBurn`, `stepEnemySpecialStatus`, `eraseEnemyBulletsInRadius`, `applyGravityPull`, `triggerTeslaStormArc`, `triggerMegaNukeBomb`, `fireFleetUltimate`
  - `game/enemies.ts`: `spawnEnemy`, `spawnBoss`, `stepEnemyAI`
  - `game/enemy-ai-special.ts`: `applySentinelShieldMitigation`, `stepSpecialEnemyAI`
  - `game/bosses.ts`: `stepBossAI`, `fireBossPattern`
  - `game/waves.ts`: `ENEMY_KEYS`, `buildWaveQueue`
  - `game/sectors.ts`: `CAMPAIGN_SECTORS`, `BOSS_RUSH_SECTORS`
  - `game/pickups-fx.ts`: `stepPickupsAndFx`, `spawnEnemyDrops`
  - `game/resolution.ts`: `resolveEnemyDeath`, `sweepKilledEnemiesInPools`, `collectRemainingScrapPickups`
  - `game/pools.ts`: `NebulaPools`, `acquire`
  - `game/summary.ts`: `buildNebulaRunSummary`
  - `game/catalog.ts`, `game/fleet-catalog.ts`, `game/armory-catalog.ts`, `game/rules.ts`
  - `progression/economy.ts`, `progression/save.ts`
- **Platform, Server, Reference Kits & Screenshot**:
  - Platform & Server: `src/lib/platform/game-catalog.ts`, `src/lib/platform/registry/client-registry.ts`, `src/lib/platform/ui/GameShell.svelte`, `src/lib/platform/loop.ts`, `src/lib/platform/engine/pixi-host.ts`, `src/lib/platform/display/canvas-viewport.ts`, `src/lib/platform/progression/purchase-client.ts`, `src/routes/api/games/[slug]/purchase/+server.ts`, `src/routes/layout.css`, `src/lib/server/games/nebula-dash-plugin.ts`
  - Reference Kits: `dev/Sky Shooter Complete SVG Asset Kit.html` (`51` SVGs in `ASSETS`, `#view-gallery`, `#view-arena`, `#view-balance`), `dev/Sky Shooter Complete SVG Asset Kit1.html` (`51` SVGs in `ASSETS`, high-detail Bosses 2–4), `dev/Sky Shooter Complete SVG Asset Kit3.html` (`66` SVGs in `ASSETS`, `#viewVault`, `#viewData`, `GAME_DATA`, `SKIN_PRESETS`)
  - Gameplay Screenshot: `/Users/saswatranjan/.gemini/antigravity/brain/99a4f77f-8d0f-453d-8d32-ffcf46df9144/.user_uploaded/media_1798216729205_164805b0.jpg`
  - Existing Tests: `tests/unit/nebula-dash/assets.test.ts`, `player-and-hangar.test.ts`, `progression-economy.test.ts`, `tests/unit/server/nebula-dash-plugin.test.ts`, `tests/e2e/nebula-dash/nebula-dash.spec.ts`
