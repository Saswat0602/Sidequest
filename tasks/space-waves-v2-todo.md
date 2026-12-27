# Task Checklist: Space Waves 2.0 Overhaul

Plan doc: [tasks/space-waves-v2-plan.md](./space-waves-v2-plan.md)

> Execution contract: Implement **one task at a time**, run the task's verification check, check off `[x]`, and commit immediately (`git commit --only ...`).

---

## Phase 1: XP / Level-Up Progression, Milestones & Save v2

### Task 1: Pilot XP, Level-Up curve (`Lv.1–30`), Race tiers & milestone unlocks

**Description:** Create pure progression math (`progression/leveling.ts`) awarding XP for Classic progress/clears, Endless meters, Race finishes, and diamond pickups, with monotonic level-up thresholds (`Lv.1–30`) and automatic milestone skin unlock checks (`Lv.2`, `Lv.5`, `Lv.7`, `Lv.10`, `Lv.15`, `Lv.20`).

**Acceptance criteria:**

- [x] `computeXpForRun()` awards scaled XP per mode (`classic`, `endless`, `race`; `0` for `practice`).
- [x] `levelFromXp(xp)` returns `{ level, currentXp, nextLevelXp, progress01 }` cleanly with zero NaN/negative edge cases.
- [x] `detectLevelUpUnlocks(prevLevel, nextLevel)` returns newly unlocked Arrow/Trail/Color IDs deterministically.

**Verification:**

- [x] `npx vitest run tests/unit/space-waves/leveling.test.ts`

**Dependencies:** None

**Files likely touched:**

- `src/lib/games/space-waves/progression/leveling.ts` (new)
- `tests/unit/space-waves/leveling.test.ts` (new)

**Estimated scope:** Small (2 files)

---

### Task 2: Expanded cosmetic catalogs & backward-compatible Save `v1 -> v2`

**Description:** Expand `progression/types.ts` and `progression/economy.ts` to **18 arrows**, **12 trail render styles**, and **16 colors** (including 4 special multi-stop gradient/plasma/magma palettes), tagging each item with `source: 'free' | 'shop' | 'level'`, `cost`, `unlockLevel`, and `premium` star flag. Upgrade `save.ts` to `schemaVersion: 2` with seamless `v1 -> v2` migration.

**Acceptance criteria:**

- [x] Every cosmetic ID is globally unique with valid `unlockLevel` or `cost`.
- [x] `parseSpaceWavesSave(v1Json)` migrates diamonds, PBs, Clean Clears, unlocked worlds, skins, and settings cleanly with zero data loss.
- [x] Includes `xp`, `playerLevel`, `raceDifficulty` (`easy | medium | hard`), and `settings.themeId` / `settings.shakeEnabled` / `settings.musicVol`.

**Verification:**

- [x] `npx vitest run tests/unit/space-waves/progression.test.ts tests/unit/server/space-waves-plugin.test.ts`

**Dependencies:** Task 1

**Files likely touched:**

- `src/lib/games/space-waves/progression/types.ts`
- `src/lib/games/space-waves/progression/economy.ts`
- `src/lib/games/space-waves/progression/save.ts`
- `tests/unit/space-waves/progression.test.ts`
- `tests/unit/server/space-waves-plugin.test.ts`

**Estimated scope:** Medium (5 files)

---

## Checkpoint 1: Progression Core (After Tasks 1–2)

- [x] Unit tests pass for XP curve, milestone unlocks, catalogs, and `v1 -> v2` migration
- [x] `npm run check && npm run lint` clean
- [x] Commit Phase 1 cleanly

---

## Phase 2: Hex-Textured Obstacles, Per-World Parallax & Rich VFX

### Task 3: Procedural seamless hex-grid tile baker & double-rim beveled geometry

**Description:** Create `renderer/hex-pattern.ts` baking a crisp `128×128` seamless hexagonal pattern texture per world/level palette (tracked via `trackTexture`, disposed cleanly on theme change/destroy). Upgrade `pixi-scene.ts` blocks, ceilings, floors, and 45° slopes to render with tiled hex texture fill + dark inner bevel + razor-sharp bright white/tinted double-rim stroke matching the reference screenshots.

**Acceptance criteria:**

- [x] Blocks, floors, ceilings, and 45° slopes render with crisp hex tiling and double-rim outlines (zero flat plain rectangles).
- [x] `trackTexture` count returns strictly to `0` after `5×` Hub mount/unmount cycles.
- [x] Mobile DPR remains capped at `1` (`<= 2` desktop) with zero per-frame allocations.

**Verification:**

- [x] `npm run check && npm run lint && npm run verify:game -- space-waves`

**Dependencies:** Task 2

**Files likely touched:**

- `src/lib/games/space-waves/renderer/hex-pattern.ts` (new)
- `src/lib/games/space-waves/renderer/pixi-scene.ts`

**Estimated scope:** Small (2 files)

---

### Task 4: True 4-biome parallax (`stars`, `hex-grid`, `embers`, `void`) & lethal rims

**Description:** Wire `theme.parallaxStyle` in `pixi-scene.ts` so every world looks unmistakably distinct: `stars` (2-depth drifting starfield), `grid` (scrolling Neon Grid perspective lines), `embers` (rising volcanic sparks + animated magma rim on `allowSafeSlide: false`), and `void` (high-contrast monochrome speed lines + gold accents). Add `glowLinear` edge halos on corridor ceilings/floors.

**Acceptance criteria:**

- [x] Switching between Deep Space, Neon Grid, Lava Core, and Singularity visibly swaps both hex tile colors and parallax style.
- [x] Lava Core renders unmistakable animated crimson/amber lethal rims on every non-slideable edge.
- [x] Zero `BlurFilter` / `GlowFilter` passes introduced.

**Verification:**

- [x] `npm run check && npm run build`

**Dependencies:** Task 3

**Files likely touched:**

- `src/lib/games/space-waves/renderer/pixi-scene.ts`
- `src/lib/games/space-waves/renderer/theme-palettes.ts`

**Estimated scope:** Small (2 files)

---

### Task 5: Shockwave ring, shards, Race ghost crash bursts & PB% progress marker

**Description:** Wire baked `fx_shockwave_ring` and `fx_shard` into crash explosions, add Race ghost death shatter bursts when a rival flips `alive: true -> false`, add click-anywhere-to-retry (after brief `200 ms` freeze guard), and render a vertical `PB N%` tick mark on the top progress bar in Classic mode.

**Acceptance criteria:**

- [x] Crash spawns expanding shockwave ring + shard/spark burst respecting `reducedFlash` / `shakeEnabled`.
- [x] Race rivals visibly burst into particles where they crash mid-run.
- [x] Classic progress bar displays a crisp tick marker at the player's saved `classicBestPct[levelId]`.

**Verification:**

- [x] `npm run check && npm run verify:game -- space-waves`

**Dependencies:** Task 4

**Files likely touched:**

- `src/lib/games/space-waves/renderer/pixi-scene.ts`
- `src/lib/games/space-waves/renderer/sw-hud.ts`
- `src/lib/games/space-waves/renderer/space-waves-game.ts`

**Estimated scope:** Medium (3 files)

---

## Checkpoint 2: Visual Overhaul (After Tasks 3–5)

- [x] Visually inspect screenshots across Emerald/Teal/Lava/Void biomes
- [x] `npm run verify:game -- space-waves` passes (including 5× zero-leak check)

---

## Phase 3: Unique Arrow SVGs, Multi-Style Trail Mesh & Live Preview

### Task 6: Extract unused `Pack1.html` SVGs & author 8 new unique Arrow SVGs (18 total)

**Description:** Extract `obs_spike_cluster`, `obs_orb_mine`, `obs_star_coin`, and UI action icons from `dev/skywaves/Space Waves SVG Asset Pack1.html`. Author 8 crisp new geometric Arrow SVGs (dart, droplet, reticle, tri-orb, kite, shuriken, rocket, spinner) so all **18 arrows** have distinct silhouettes. Update `assets.test.ts` hygiene guard.

**Acceptance criteria:**

- [x] Zero `<filter>`, zero `<text>`, zero external fonts, globally unique `sw-` IDs across all SVGs.
- [x] All 18 arrow entries in `SW_ARROW_CATALOG` map to 18 distinct `spriteKey`s.

**Verification:**

- [x] `npx vitest run tests/unit/space-waves/assets.test.ts`

**Dependencies:** Task 2

**Files likely touched:**

- `src/lib/games/space-waves/renderer/assets/arrows-svg.ts`
- `src/lib/games/space-waves/renderer/assets/hazards-svg.ts`
- `src/lib/games/space-waves/renderer/assets/ui-svg.ts`
- `src/lib/games/space-waves/progression/economy.ts`
- `tests/unit/space-waves/assets.test.ts`

**Estimated scope:** Medium (5 files)

---

### Task 7: Pre-baked multi-style Trail textures & real Arrow body tinting

**Description:** Create `renderer/trail-styles.ts` generating seamless repeat-wrapped Canvas textures for all **12 trail styles** (`solid`, `dashed`, `double`, `fade`, `neon`, `chain`, `zigzag`, `dots`, `cross`, `prism`, `plasma`, `tapered`) plus gradient/plasma swatches for colors. Update `TrailRibbonMesh` to swap textures + scroll UVs + taper widths cleanly in **1 draw call, 0 GC**. Apply equipped color tint visibly to the arrow hull accent.

**Acceptance criteria:**

- [x] All 12 trail styles look visually unmistakable during flight (not just alpha changes).
- [x] `TrailRibbonMesh` stays 1 draw call with zero per-frame allocations.
- [x] Switching equipped Color updates trail, glow, and arrow tint live.

**Verification:**

- [x] `npm run check && npm run lint && npm run verify:game -- space-waves`

**Dependencies:** Task 6

**Files likely touched:**

- `src/lib/games/space-waves/renderer/trail-styles.ts` (new)
- `src/lib/games/space-waves/renderer/trail-ribbon.ts`
- `src/lib/games/space-waves/renderer/pixi-scene.ts`

**Estimated scope:** Medium (3 files)

---

### Task 8: Live animated Arrow + Trail preview widget (`sw-preview.ts`)

**Description:** Build a lightweight reusable Canvas 2D preview widget (`renderer/sw-preview.ts`) rendering the hovered/equipped Arrow, diagonal animated Trail style, and Color swatch (plus `SELECTED` / `BUY IN SHOP` / `REACH LV.X` status caption) for both `SKIN` and `SHOP`. Disposes its rAF cleanly when hidden/destroyed.

**Acceptance criteria:**

- [x] Animates smoothly at 60 FPS inside `SKIN` and `SHOP`, cancels rAF immediately on close/hide.
- [x] Displays exact locked status (`BUY IN SHOP` vs `UNLOCKS AT LV.X` vs `SELECTED`).

**Verification:**

- [x] `npm run check && npm run lint`

**Dependencies:** Task 7

**Files likely touched:**

- `src/lib/games/space-waves/renderer/sw-preview.ts` (new)

**Estimated scope:** Small (1 file)

---

## Checkpoint 3: Cosmetics & Preview (After Tasks 6–8)

- [x] Preview widget renders distinct silhouettes, trails, and multi-stop colors accurately
- [x] `npm run check && npm run build` green

---

## Phase 4: Mode Dashboard, Separate `SKIN`/`SHOP`/`GIFT`/`SETTINGS` & Clean HUD

### Task 9: Modularize controller & build `SELECT A GAME MODE` Dashboard (`sw-dashboard.ts`)

**Description:** Extract Endless stream management (`renderer/endless-stream.ts`) from `space-waves-game.ts` so every module stays `< 450` lines. Build `sw-dashboard.ts` matching the reference layout: full-bleed atmospheric backdrop, 3 mode cards (**CLASSIC** with `SELECT LEVEL` + `START`, **ENDLESS** with best `m` + `START`, **RACE** with `◄ EASY / MEDIUM / HARD ►` + `START`), floating `SHOP`/`GIFT` rails, top-right diamond + Pilot Level/XP badge, and bottom `SKIN` / `SETTINGS` bar.

**Acceptance criteria:**

- [x] Initial `/games/space-waves` entry opens cleanly onto the **Mode Dashboard** (with live animated star/grid backdrop behind it).
- [x] Race difficulty switcher persists `easy | medium | hard` and calibrates AI ghost survival/deadbands.
- [x] Clean responsive layout on desktop (`1280×720`), mobile portrait (`390×844`), and mobile landscape (`844×390`).

**Verification:**

- [x] `npm run check && npm run verify:game -- space-waves`

**Dependencies:** Task 8

**Files likely touched:**

- `src/lib/games/space-waves/renderer/endless-stream.ts` (new)
- `src/lib/games/space-waves/renderer/sw-dashboard.ts` (new)
- `src/lib/games/space-waves/renderer/sw-theme.ts`
- `src/lib/games/space-waves/renderer/space-waves-game.ts`

**Estimated scope:** Medium (4 files)

---

### Task 10: Split `SKIN` Wardrobe (`sw-skin-wardrobe.ts`) & `SHOP` Store (`sw-shop.ts`)

**Description:** Separate ownership/equipping (`SKIN`) from purchasing (`SHOP`), both featuring the live `sw-preview.ts` stage, icon tabs (`Trails`, `Arrows`, `Colors`), `★` premium/milestone corner badges, `LV.X` badges for level-up unlocks, diamond prices (`free`, `500–8,000 ♦`), and top-left `← Back` + cross-navigation shortcut (`SHOP ↔ SKIN`). Add a concise Level-Up reward toast when completing runs.

**Acceptance criteria:**

- [x] Players can unlock skins via **either** reaching `LV.X` **or** buying with diamonds in `SHOP`.
- [x] `SKIN` displays owned items bright, locked items dimmed with exact requirement label.
- [x] Buying or leveling up unlocks and equips cleanly, persisting across reloads.

**Verification:**

- [x] `npm run check && npm run verify:game -- space-waves`

**Dependencies:** Task 9

**Files likely touched:**

- `src/lib/games/space-waves/renderer/sw-skin-wardrobe.ts` (new)
- `src/lib/games/space-waves/renderer/sw-shop.ts`
- `src/lib/games/space-waves/renderer/space-waves-game.ts`

**Estimated scope:** Medium (3 files)

---

### Task 11: Spinning Daily Wheel (`GIFT`), `SETTINGS` panel & upgraded Pause/Win HUD

**Description:** Build `sw-settings.ts` (Music Vol, SFX Vol, Screen Shake, Reduced Flash, Dashboard Backdrop Theme selector) and animated SVG spinning Daily Wheel (`sw-gift.ts`, 1 spin per UTC day, `250–1,000 ♦`). Upgrade Pause (`LEVEL N`, embedded `%` bar, big `RESUME`, bottom `HOME` / `PRACTICE (5)` / `RESTART`), HUD (clean minimal top bar with embedded `%` fill), and Win screen (`NEXT STAGE ▶` + XP gained + Level-Up banner).

**Acceptance criteria:**

- [x] Daily Wheel animates smoothly to the seeded reward slice and locks until next UTC day.
- [x] Pause matches clean `LEVEL N` + `%` + `RESUME` + `HOME / PRACTICE (N) / RESTART` hierarchy.
- [x] Win screen shows XP earned, level progress bar, any newly unlocked skin, and working `NEXT STAGE ▶` button.

**Verification:**

- [x] `npm run check && npm run build && npm run verify:game -- space-waves`

**Dependencies:** Task 10

**Files likely touched:**

- `src/lib/games/space-waves/renderer/sw-settings.ts` (new)
- `src/lib/games/space-waves/renderer/sw-gift.ts` (new)
- `src/lib/games/space-waves/renderer/sw-menus.ts`
- `src/lib/games/space-waves/renderer/sw-hud.ts`

**Estimated scope:** Medium (4 files)

---

## Checkpoint 4: Full Dashboard & UX Flow (After Tasks 9–11)

- [x] All Dashboard buttons (`CLASSIC`, `ENDLESS`, `RACE`, `SKIN`, `SHOP`, `GIFT`, `SETTINGS`) verified end-to-end
- [x] Visually inspect Dashboard, `SKIN`, `SHOP`, `GIFT`, `SETTINGS`, and Pause screenshots (Night + Day)

---

## Phase 5: Handcrafted Sculpted Levels, New Obstacle Patterns & Endless Biomes

### Task 12: Add `spikeStrip`, `orbMine`, `starCoin` & multi-saw cluster primitives

**Description:** Extend `types.ts`, `swept-collision.ts`, `wave-physics.ts`, and `pixi-scene.ts` to support multi-tooth `spikeStrip` (`count` flush double-chevron spikes matching screenshots 7 & 8), rotating `orbMine`, bonus `starCoin` (`+25 XP`, `+15 ♦`), and per-level `themePaletteId` overrides (Emerald Hex, Slate Teal, Deep Space, Neon Grid, Lava Core, Void).

**Acceptance criteria:**

- [x] `spikeStrip` shares forgiving inset hitboxes per tooth and aligns flush on floors/ceilings/blocks.
- [x] Per-level palette override swaps hex wall colors and backdrop cleanly without leaks.

**Verification:**

- [x] `npx vitest run tests/unit/space-waves/`

**Dependencies:** Task 11

**Files likely touched:**

- `src/lib/games/space-waves/game/types.ts`
- `src/lib/games/space-waves/game/swept-collision.ts`
- `src/lib/games/space-waves/game/wave-physics.ts`
- `src/lib/games/space-waves/renderer/pixi-scene.ts`

**Estimated scope:** Medium (4 files)

---

### Task 13: Handcraft signature sculpted courses (sculpted tunnels, spike strips & 3-saw clusters)

**Description:** Replace formulaic 4-step templates in Worlds 1–3 & Special with authentic, varied handcrafted set-pieces inspired by screenshots 7 & 8: narrow spike-lined chutes, connected 45° diagonal caverns, flanking 3-saw clusters, oscillating gate gauntlets, and bonus `starCoin` risk-reward paths. Assign vibrant distinct hex palettes across levels (Emerald, Teal, Indigo, Crimson, Violet, Void).

**Acceptance criteria:**

- [x] Zero consecutive stages share the same obstacle sequence.
- [x] `scripts/lint-space-waves-levels.mjs` passes 100% of 35 levels with `0` errors.
- [x] 240 Hz beam/lookahead bot clears **35/35 levels to `100%`** with exact visual↔hitbox parity.

**Verification:**

- [x] `node scripts/lint-space-waves-levels.mjs && npx vitest run tests/unit/space-waves/runtime-integration.test.ts`

**Dependencies:** Task 12

**Files likely touched:**

- `src/lib/games/space-waves/levels/world1/*.json`
- `src/lib/games/space-waves/levels/world2/*.json`
- `src/lib/games/space-waves/levels/world3/*.json`
- `src/lib/games/space-waves/levels/special/*.json`
- `scripts/lint-space-waves-levels.mjs`

**Estimated scope:** Medium (level JSON packs + linter)

---

### Task 14: Endless biome shifts (`150m/350m/600m`), milestone banners & capped speed ramp

**Description:** Upgrade `endless-stream.ts` and `endless-chunks.json` with `spikeStrip` / multi-saw patterns, smooth biome palette swaps at `150 m` (Neon Grid), `350 m` (Lava Core), `600 m` (Singularity), subtle milestone toast banners (`100 m`, `300 m`, `600 m`), and gentle capped speed scaling (`1.0× -> 1.25×`).

**Acceptance criteria:**

- [x] Crossing `150 m`, `350 m`, and `600 m` transitions hex tile colors and parallax cleanly with zero stutter.
- [x] Endless 240 Hz bot survives `50+ m` cleanly across stitched transitions.

**Verification:**

- [x] `npx vitest run tests/unit/space-waves/endless-generator.test.ts tests/unit/space-waves/runtime-integration.test.ts`

**Dependencies:** Task 13

**Files likely touched:**

- `src/lib/games/space-waves/levels/endless-chunks.json`
- `src/lib/games/space-waves/renderer/endless-stream.ts`
- `src/lib/games/space-waves/game/endless-generator.ts`

**Estimated scope:** Medium (3 files)

---

## Checkpoint 5: Content & Solvability Gate (After Tasks 12–14)

- [x] All 35 handcrafted levels + Endless chunks pass CLI linter & 240 Hz solvability proof
- [x] Screenshots confirm Emerald Hex, Teal Saw Cluster, and Lava Core visual richness

---

## Phase 6: Audio BGM/BPM Pulse, Server Anti-Cheat Parity & Final QA

### Task 15: Upgrade `space-waves-plugin.ts` for v2 schema, `validatePurchase` & rewards

**Description:** Upgrade server plugin validation (`src/lib/server/games/space-waves-plugin.ts`) for `schemaVersion: 2` (`xp`, `playerLevel`, `raceDifficulty`, extended cosmetics), add server-authoritative `validatePurchase()` and `computeAndApplyRunReward()` (granting XP + PB-delta diamonds server-side on signed-in accounts), and reject spoofed v2 payloads or invalid cosmetic IDs.

**Acceptance criteria:**

- [x] Invalid cosmetic IDs, negative XP, forged `playerLevel`, and Practice submissions are rejected.
- [x] `validatePurchase()` enforces exact server catalog costs & prevents duplicate purchase IDs.

**Verification:**

- [x] `npx vitest run tests/unit/server/space-waves-plugin.test.ts`

**Dependencies:** Task 14

**Files likely touched:**

- `src/lib/server/games/space-waves-plugin.ts`
- `tests/unit/server/space-waves-plugin.test.ts`

**Estimated scope:** Small (2 files)

---

### Task 16: Procedural synthwave BGM loop, BPM pulse & level-up chime

**Description:** Add a lightweight toggleable Web Audio BPM-synced synthwave loop routed through `platformAudio.connectSynthBus()` (`musicVol` slider, zero external bloat, clean stop on pause/blur/destroy), distinct per-world tempo/key (`128–140 BPM`), subtle visual BPM pulse on corridor walls/stars, and celebratory level-up chord cue.

**Acceptance criteria:**

- [x] Zero leaked `AudioScheduledSourceNode` voices after 5× Hub exit cycles.
- [x] Respects global mute, `visibilitychange`, pause ducking, and `musicVol = 0`.

**Verification:**

- [x] `npm run check && npm run verify:game -- space-waves --all-browsers`

**Dependencies:** Task 15

**Files likely touched:**

- `src/lib/games/space-waves/renderer/sound-engine.ts`
- `src/lib/games/space-waves/renderer/pixi-scene.ts`

**Estimated scope:** Small (2 files)

---

### Task 17: Full cross-browser E2E suite, visual QA, `npm run verify` & memory sync

**Description:** Update `tests/e2e/space-waves/space-waves.spec.ts` to cover Dashboard → Classic/Endless/Race difficulty, `SKIN` vs `SHOP`, live preview, XP/Level-Up unlock persistence across reload, spinning Daily Wheel (`GIFT`), `SETTINGS`, hex/parallax biome screenshots (Dashboard, Emerald Hex, Teal Saw Cluster, `SKIN`, `SHOP`, Pause, Day Mode), mobile portrait/landscape, and 5× `?perf=1` leak check. Run full `npm run verify` and update `.agent/memory/`.

**Acceptance criteria:**

- [x] `npm run verify:game -- space-waves --all-browsers` passes across Chromium, WebKit, and Mobile Chrome.
- [x] `npm run verify` passes (`check`, `lint`, `test:unit`, `build`, `check:chunks`).
- [x] All screenshots inspected with zero overlap, clipping, or readability defects.

**Verification:**

- [x] `npm run verify && npm run verify:game -- space-waves --all-browsers`

**Dependencies:** Task 16

**Files likely touched:**

- `tests/e2e/space-waves/space-waves.spec.ts`
- `.agent/memory/decisions.md`
- `.agent/memory/known-issues.md`

**Estimated scope:** Medium (3 files)

---

## Checkpoint Final: Space Waves 2.0 Launch Ready

- [x] All acceptance criteria across Phases 1–6 met
- [x] Every task cleanly committed on `master`
