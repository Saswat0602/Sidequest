# Implementation Plan: Space Waves 2.0 — Production Dashboard, Hex Visuals, Cosmetics, XP/Level-Up & Handcrafted Levels

Source references: User's 8 authentic **Space Waves** screenshots (`SELECT A GAME MODE`, `SKIN`, `SHOP`, hex-tiled emerald/teal corridors, Pause overlay) + [dev/skywaves/Space Waves SVG Asset Pack1.html](../dev/skywaves/Space%20Waves%20SVG%20Asset%20Pack1.html) + existing v1 runtime (`master` at `6b28ad9`).

## Overview

Transform Space Waves from a functional v1 MVP into a polished, high-retention production release matching the core visual identity, customization depth, and level variety of the reference screenshots while preserving Side Quest's strict **240 Hz determinism**, **zero-GC render loop**, **Day/Night readability**, **zero new npm dependencies**, and **server-authoritative/account-scoped save boundaries**.

## Key Findings Driving v2

1. **Missing dedicated Mode Dashboard:** Opening `/games/space-waves` jumps straight into `w1-01` instead of a full-bleed `SELECT A GAME MODE` hub featuring **CLASSIC** (`SELECT LEVEL` + `START`), **ENDLESS** (best `m` + `START`), **RACE** (`EASY`/`MEDIUM`/`HARD` selector + `START`), floating `SHOP` & `GIFT` rails, diamond balance, and bottom `SKIN` / `SETTINGS` bar.
2. **Flat untextured obstacles & identical backgrounds:** Blocks and 45° slopes are plain `.fill().stroke()` polygons; `worlds.json`'s `parallaxStyle` (`stars | grid | embers | void`) is ignored in `pixi-scene.ts`; `glowLinear`, `fx_shockwave_ring`, `fx_shard`, and unused `Pack1.html` assets (`obs_spike_cluster`, `obs_orb_mine`, `obs_star_coin`) aren't wired.
3. **Combined Shop/Skin with weak differentiation:** `SKIN` wardrobe and `SHOP` should be separate screens with a **live animated Arrow + Trail preview**, **18+ unique arrow SVGs**, **12+ distinct trail render modes** (solid, dashed, dual-line, dots, zigzag, crosses, chain, tapered, rainbow prism — NOT just alpha changes), and **multi-stop / special color swatches** (solid + plasma/magma/rainbow gradients), with **real arrow tinting**.
4. **No Player XP / Level-Up cosmetic unlocks:** Players asked for skins to unlock **both** when leveling up and when buying with diamonds. Add a clean Pilot XP / Level-Up system (`Lv.1 -> Lv.30+`) granting automatic milestone skin unlocks (shown with `LV.X` badges in `SKIN` and celebration callout on level-up).
5. **Formulaic repeating levels:** Existing `w1-02..sp-05` repeat the same 4-step pattern (`block -> slope45 -> saw -> pillar`). Replace core stages with handcrafted sculpted **hex-walled caverns**, **multi-tooth spike strips**, **3-saw clusters**, **zigzag chutes**, **fake-out splits**, and **biome/palette shifts per level & Endless milestone**.

## Dependency Graph

```text
Phase 1: Save v2 (XP/Level-Up + Milestones + Extended Cosmetics)
    ├── Phase 2: Hex-Textured Obstacles, Double-Rim Borders, Multi-Biome Parallax & Crash FX
    │       ├── Phase 3: Unique Arrow SVGs, Real Multi-Style Trail Renderer & Live Preview
    │       │       └── Phase 4: Mode Dashboard (`CLASSIC / ENDLESS / RACE`), Separate `SKIN` / `SHOP` / `GIFT` / `SETTINGS` & Clean Pause HUD
    │       └── Phase 5: Handcrafted Sculpted Levels (Multi-Saw Clusters, Spike Strips, Split Paths) + Endless Biome Shifts
    └── Phase 6: Audio BGM/BPM Pulse, Server Anti-Cheat Upgrade, Cross-Browser E2E & Visual QA
```

## Architecture Decisions

- **Backward-compatible `schemaVersion: 2` save migration:** Upgrade `SpaceWavesSaveData` cleanly from `v1 -> v2` (migrating existing `diamonds`, `classicBestPct`, `classicCleanClear`, `unlockedWorlds`, `ownedSkins`, and `equipped` without data loss) while adding `xp`, `playerLevel`, `unlockedMilestones`, `raceDifficulty` (`easy | medium | hard`), and `settings.themeHue`.
- **Single Canvas Hex Pattern Texture (Zero Draw-Call Explosion):** Bake 1 seamless `128×128` tiled hexagonal pattern texture per world palette into a `TextureSource` at boot (via `trackTexture`), fill blocks/slopes using `Graphics.fill({ texture })` + inner dark bevel + crisp bright outer stroke, keeping draw calls low and GC at zero.
- **Zero-GC Multi-Style Trail System:** Keep `TrailRibbonMesh` as a single pre-allocated `Mesh` (`Float32Array`) and drive distinct visual styles (`solid`, `double`, `dashed`, `dots`, `zigzag`, `cross`, `chain`, `tapered`, `prism`, `plasma`) via pre-baked 1D/2D **seamless trail tile textures** + UV scroll + dynamic width taper — **still 1 draw call, 0 GC allocations!**
- **Cohesive Visual Style Guardrail:** Use rich dark-to-vibrant **world-scoped geometric palettes** (Emerald Hex, Slate Teal, Deep Space Navy, Neon Grid, Lava Core, Void Carbon) inside the game canvas & dashboard matching the user's screenshots, while keeping modal buttons, settings, and Side Quest chrome crisp, flat, zero `backdrop-blur`, and WCAG-readable in both Day and Night modes.
- **Split `space-waves-game.ts` (`~1,100` lines -> modular `< 400` lines each):** Extract `renderer/endless-stream.ts`, `renderer/sw-dashboard.ts`, `renderer/sw-skin-wardrobe.ts`, `renderer/sw-preview.ts`, and `renderer/sw-settings.ts` as we build Phase 4 so every module stays focused and easy to maintain.
- **Zero new npm dependencies:** Keep using installed `pixi.js` (`^8.23.0`), `platformAudio`, `createAccountStateController`, and Node/Vitest.

## Task List

### Phase 1: XP / Level-Up Progression, Milestones & Save v2

- [ ] Task 1: Add Pilot XP, Level-Up curve (`Lv.1–30`), Race difficulty tiers & milestone skin unlocks (`progression/leveling.ts`)
- [ ] Task 2: Expand cosmetic catalogs (18 arrows, 12 trail styles, 16 colors incl. multi-stop gradients) & v1→v2 save migration (`progression/save.ts`, `progression/economy.ts`)

### Checkpoint 1: Progression Core

- [ ] All unit tests pass for v1→v2 migration, XP curve, level-up unlocks, and cosmetic catalog uniqueness

### Phase 2: Hex-Textured Obstacles, Per-World Parallax & Rich VFX

- [ ] Task 3: Procedural seamless hex-grid tile baker + double-rim beveled block/slope/spike-strip rendering (`renderer/hex-pattern.ts`, `renderer/pixi-scene.ts`)
- [ ] Task 4: True 4-biome parallax (`stars`, `hex-grid`, `embers`, `void`) + animated Lava Core lethal rims & `glowLinear` edges
- [ ] Task 5: Rich crash shockwave ring (`fx_shockwave_ring`), shards (`fx_shard`), diamond bursts, Race ghost crash bursts & PB% tick marker on progress bar

### Checkpoint 2: Visual Overhaul

- [ ] Live Night & Day gameplay screenshots verify hex textures, bright double-rims, distinct biome parallax, and crisp FX at 60 FPS

### Phase 3: Unique Arrow SVGs, Real Multi-Style Trail Mesh & Animated Preview

- [ ] Task 6: Extract remaining `Pack1.html` assets + author 8 new geometric Arrow SVGs (18 unique total) & star-badge icons (`renderer/assets/`)
- [ ] Task 7: Bake procedural seamless trail style textures (dashed, double, dots, zigzag, cross, chain, plasma, prism) & tapered width mode in `TrailRibbonMesh` + real arrow body tinting
- [ ] Task 8: Build lightweight live animated Canvas 2D Arrow+Trail Preview widget (`renderer/sw-preview.ts`) for `SKIN` & `SHOP`

### Checkpoint 3: Cosmetics & Live Preview

- [ ] Switching any Arrow, Trail style, or Color updates both the live preview widget and in-game rendering immediately

### Phase 4: Production Dashboard, Separate `SKIN` / `SHOP` / `GIFT` / `SETTINGS` & Clean HUD

- [ ] Task 9: Build full-bleed `SELECT A GAME MODE` Dashboard (`CLASSIC`, `ENDLESS`, `RACE` with Easy/Medium/Hard selector, floating `SHOP`/`GIFT` rails, top-right diamond pill, bottom `SKIN`/`SETTINGS` bar) + modularize `space-waves-game.ts`
- [ ] Task 10: Split dedicated `SKIN` Wardrobe (`sw-skin-wardrobe.ts`) and `SHOP` Store (`sw-shop.ts`) with live preview, `★` milestone/premium badges, `LV.X` unlock labels & level-up reward toast
- [ ] Task 11: Add spinning Daily Wheel (`GIFT` modal), clean `SETTINGS` panel (Music/SFX volume, Reduced Flash, Screen Shake, Theme Accent), and upgraded Pause / Crash / Win overlays (`LEVEL N`, embedded `%`, `PRACTICE (N)`, `NEXT STAGE ▶`)

### Checkpoint 4: Full Dashboard & UX Flow

- [ ] First visit opens Dashboard cleanly; `CLASSIC`, `ENDLESS`, `RACE`, `SKIN`, `SHOP`, `GIFT`, and `SETTINGS` all work seamlessly on desktop (`1280×720`) and mobile (`390×844` & `844×390`)

### Phase 5: Handcrafted Sculpted Levels, New Obstacle Patterns & Endless Biome Shifts

- [ ] Task 12: Add new visual/gameplay obstacle primitives: tight multi-tooth spike strips (`spikeStrip`), multi-saw clusters, and collectible `starCoin` / `orbMine`
- [ ] Task 13: Handcraft 12+ signature sculpted levels across Worlds 1–3 & Special (diagonal tunnels, zigzag chutes, triple-saw corridors, split routes) + assign per-level hex palette themes
- [ ] Task 14: Add Endless distance biome transitions (`150m / 350m / 600m`), milestone banners (`100m`, `300m`, `600m`), and subtle speed escalation (`1.0× -> 1.25×` capped dodgeably)

### Checkpoint 5: Content & Solvability Gate

- [ ] CLI linter passes 100% of levels & Endless chunks; 240 Hz bot clears 100% of handcrafted Classic levels

### Phase 6: Audio Polish, Server Anti-Cheat Parity & Final Verification

- [ ] Task 15: Update `space-waves-plugin.ts` for v2 schema, server-side purchase/reward/milestone validation & deterministic replay digest verification
- [ ] Task 16: Add subtle procedural synth BGM loop (toggleable via `Music Volume` slider, zero external bloat) + BPM pulse on walls/saws/stars + level-up chime
- [ ] Task 17: Expand cross-browser Playwright E2E suite (Dashboard navigation, Race difficulty, XP level-up unlock, SKIN vs SHOP separation, spinning Gift wheel, hex visual screenshots in 3+ biomes, 5× `?perf=1` leak check) + full `npm run verify` & memory sync

### Checkpoint Final: Production Ready

- [ ] `npm run verify` & `npm run verify:game -- space-waves --all-browsers` green with zero errors/warnings
- [ ] Clean atomic commits per task on `master`

## Risks and Mitigations

| Risk                                                                                     | Impact | Mitigation                                                                                                                                                                           |
| ---------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tiled hex pattern texture causes extra WebGL draw calls or shimmer on mobile             | Med    | Bake 1 seamless `128×128` pow2 `TextureSource` per theme palette with linear mipmapping and single `levelStatic` `Graphics` layer; cap mobile DPR at `1`.                            |
| Changing trail styles causes GC churn or breaks 1-draw-call budget                       | High   | Keep `TrailRibbonMesh` as one pre-allocated `Float32Array` strip; swap pre-baked repeat-wrapped textures and UVs instead of spawning sprite dots per frame.                          |
| Save schema `v1 -> v2` breaks existing guest/cloud saves or `space-waves-plugin.test.ts` | High   | Write explicit pure `migrateSaveV1ToV2()` preserving all v1 fields + add round-trip migration unit tests before touching UI.                                                         |
| Handcrafted tight corridors accidentally become unbeatable                               | High   | Validate every stage with both `scripts/lint-space-waves-levels.mjs` and the 240 Hz physics beam/lookahead bot in `runtime-integration.test.ts`.                                     |
| Dashboard/UI bloat increases shared `/` Hub bundle or violates Day/Night readability     | Med    | Keep all Space Waves DOM/CSS strictly lazy-loaded inside `src/lib/games/space-waves/renderer/`; verify `check:chunks` stays well below `500 kB` and inspect Day + Night screenshots. |
| Procedural BGM sounds harsh or leaks audio nodes on route leave                          | Low    | Route through `platformAudio.connectSynthBus()` with soft filtered synthwave chords, respect global mute/hidden silence, and disconnect cleanly on `destroy()`.                      |

## Open Questions

1. **Color aesthetic on Dashboard:** Do you prefer **dark rich space palettes** per world (Deep Navy / Emerald Hex / Slate Teal / Lava Crimson / Violet Void — stays closer to Side Quest's matte restraint) or **bright saturated solid backgrounds** like the pink/orange/green screenshots? _(Default in plan: dark-to-vivid geometric world palettes with crisp white/tinted double-rim outlines, selectable in `SETTINGS`.)_
2. **Real `.ogg`/`.mp3` music vs procedural synth BGM:** Should Phase 6 Task 16 generate a lightweight procedural BPM-synced synthwave loop (zero asset weight, instant) or wait until you provide licensed `.ogg`/`.mp3` EDM tracks for `static/audio/space-waves/`? _(Default in plan: procedural synthwave loop wired to `Music Volume`, easily swappable to `.ogg`/`.mp3` later.)_
3. **Classic progression lock vs open-pick:** In the reference game, `LEVEL 7` / `LEVEL 10` unlock cosmetic skins (while levels remain open-pick). Should Classic levels stay **all open-pick** with milestone skins locked behind **Player Level `Lv.X`**, or also lock later Worlds? _(Default in plan: all Worlds 1–3 levels open-pick, Special World unlocked at `2,000 ◆` or `Lv.15`, and milestone skins unlocked by `Lv.2 / 5 / 7 / 10 / 15 / 20`.)_
