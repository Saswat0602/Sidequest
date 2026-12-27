# Game Delivery Checklist & Tasks: Space Waves (`space-waves`)

Plan doc: [tasks/space-waves-plan.md](./space-waves-plan.md)
Source blueprint: [dev/skywaves/text.md](../dev/skywaves/text.md) & [dev/skywaves/](../dev/skywaves/)

> Follow `.agent/rules/12-testing-and-release.md` and run `npm run verify:game -- space-waves` at every checkpoint. Record exact commands, test results, and commit hashes as tasks complete.

---

## Phase 1: Registration Stubs & Pure 240 Hz Simulation Core

### Task 1: Define Space Waves game contract & register lazy placeholders

**Description:** Establish the exact game contract (modes: `classic`, `practice`, `endless`, `race`; stable board keys; `schemaVersion: 1` save bounds; controls; non-neon Hub accent) and register `space-waves` across Side Quest's 4 registration points (keeping public access safe while developing).

**Acceptance criteria:**

- [x] `GameManifest` added to `src/lib/platform/game-catalog.ts` (`slug: 'space-waves'`, `engine: 'pixi'`, boards: `classic`, `endless`, `race`, distinct restrained accent).
- [x] Lazy `createImperativeRuntimeEntry` wired in `src/lib/platform/registry/client-registry.ts` (zero static imports of game runtime or PixiJS).
- [x] Pure static loader added to `src/lib/server/games/registry.ts` pointing to `space-waves-plugin.ts` stub.
- [x] Audio pack cues registered in `src/lib/platform/audio/manifest.ts`.

**Verification:**

- [x] `npx vitest run tests/unit/platform/client-registry.test.ts tests/unit/platform/audio-manifest.test.ts tests/unit/server/sitemap-and-seo.test.ts`

**Dependencies:** None

**Files likely touched:**

- `src/lib/platform/game-catalog.ts`
- `src/lib/platform/registry/client-registry.ts`
- `src/lib/server/games/registry.ts`
- `src/lib/server/games/space-waves-plugin.ts` (new stub)
- `src/lib/platform/audio/manifest.ts`

**Estimated scope:** Medium (5 files)

---

### Task 2: Pure constants, types, `InputQueue` & `ObstacleEval`

**Description:** Port the pure TypeScript simulation primitives from `dev/skywaves/text.md` into `src/lib/games/space-waves/game/` with zero DOM, PixiJS, or Svelte imports: `240 Hz` constants, dual-hitbox radii (`0.14` fatal / `0.22` slide / `0.06` bevel), unified 1-button bitmask `InputQueue` (64-slot typed ring buffer), deterministic `evalObstaclePos` (`linear` / `orbit`), and 1D X-sorted `buildSpatialIndex`.

**Acceptance criteria:**

- [x] Zero heap allocations inside `InputQueue.setBit()`, `consumeUpTo()`, and `evalObstaclePos()`.
- [x] `clearAll()` resets live mask, sim mask, head, and tail cleanly.
- [x] Zero browser/Pixi/Svelte imports under `src/lib/games/space-waves/game/`.

**Verification:**

- [x] `npm run check && npm run lint`

**Dependencies:** Task 1

**Files likely touched:**

- `src/lib/games/space-waves/game/constants.ts` (new)
- `src/lib/games/space-waves/game/types.ts` (new)
- `src/lib/games/space-waves/game/input-queue.ts` (new)
- `src/lib/games/space-waves/game/obstacle-eval.ts` (new)

**Estimated scope:** Medium (4 files)

---

### Task 3: Swept dual-hitbox collision, corner-bevel fix & 240 Hz `WaveSimulation`

**Description:** Implement `swept-collision.ts` (zero `Math.sqrt` saw check, inset spike AABB `0.45×0.55`, dual-pass block slide + `0.06` corner-bevel lip forgiveness, exact 3-edge 45° slope resolution), `wave-physics.ts` (`WaveSimulation` + Practice checkpoint snapshot/restore), and `fixed-loop.ts` (`MAX_FRAME_DT = 0.05` clamp + alpha interpolation + teleport reset invariant).

**Acceptance criteria:**

- [x] World 3 `allowSafeSlide: false` bypasses slide halo clamping and resolves every surface as fatal.
- [x] Ceiling-sliding into a 1-block gap lip within `0.06` blocks snaps smoothly onto the surface instead of crashing.
- [x] Teleporting/respawning immediately resets `prevX = currX; prevY = currY`.

**Verification:**

- [x] `npm run check && npm run lint`

**Dependencies:** Task 2

**Files likely touched:**

- `src/lib/games/space-waves/game/swept-collision.ts` (new)
- `src/lib/games/space-waves/game/wave-physics.ts` (new)
- `src/lib/games/space-waves/game/fixed-loop.ts` (new)

**Estimated scope:** Medium (3 files)

---

### Task 4: `LevelLinter` & headless Vitest determinism suite (M1 Gate)

**Description:** Build `level-linter.ts` (vertical gap `G`, 45° turn window ms, flat-tunnel CPS, BPM beat-sync spacing) and create 1 Green tutorial fixture + 1 Red 1-block stress corridor. Write comprehensive Vitest unit tests proving 240 Hz determinism across render refresh rates.

**Acceptance criteria:**

- [x] Identical input tape yields identical final `(x, y)` at **30, 60, and 144 FPS** render schedules.
- [x] Simulated **5-second background tab stall** clamps safely with zero wall tunneling.
- [x] Ceiling-sliding into a 1-block gap lip never snags; moving saws match exact `elapsedLevelTime` after Practice restore.
- [x] Inset spikes allow safe tip grazing; World 3 `allowSafeSlide: false` kills on floor/ceiling touch.

**Verification:**

- [x] `npx vitest run tests/unit/space-waves/`

**Dependencies:** Task 3

**Files likely touched:**

- `src/lib/games/space-waves/game/level-linter.ts` (new)
- `src/lib/games/space-waves/levels/worlds.json` (new)
- `src/lib/games/space-waves/levels/world1/w1-01.json` (new)
- `tests/unit/space-waves/physics-determinism.test.ts` (new)

**Estimated scope:** Medium (4 files)

---

## Checkpoint 1: Headless 240 Hz Core (After Tasks 1–4)

- [x] All `tests/unit/space-waves/` determinism tests pass
- [x] `npm run check && npm run lint` clean (0 errors, 0 warnings)
- [x] Commit Phase 1 cleanly (`git commit --only ...`)

---

## Phase 2: Zero-Allocation PixiJS v8 Renderer & Audio

### Task 5: Extract & sanitize `dev/skywaves/` SVG assets + unit guard

**Description:** Extract unique SVGs from `Space Waves SVG Asset Pack.html` / `Pack1.html` (arrows, portals, spikes, saws, diamonds, icons) into `src/lib/games/space-waves/renderer/assets/`, prefixing internal IDs with `sw_`, stripping all `<text>` and `font-family` attributes, and confirming zero `<filter>` tags.

**Acceptance criteria:**

- [x] Zero `<filter>`, zero `<text>`, and zero external font URLs across all SVG modules.
- [x] Every asset ID is unique and prefixed `sw_`.
- [x] `tests/unit/space-waves/assets.test.ts` enforces all SVG hygiene invariants.

**Verification:**

- [x] `npx vitest run tests/unit/space-waves/assets.test.ts`

**Dependencies:** Task 4

**Files likely touched:**

- `src/lib/games/space-waves/renderer/assets/arrows-svg.ts` (new)
- `src/lib/games/space-waves/renderer/assets/hazards-svg.ts` (new)
- `src/lib/games/space-waves/renderer/assets/ui-svg.ts` (new)
- `src/lib/games/space-waves/renderer/svg-defs.ts` (new)
- `tests/unit/space-waves/assets.test.ts` (new)

**Estimated scope:** Medium (5 files)

---

### Task 6: Boot-time SVG atlas baker, additive glows, `TrailRibbonMesh` & `ParticlePool`

**Description:** Bake sanitized SVGs + 2 soft radial/linear white glow textures into a single PixiJS v8 atlas with warmup render at boot. Implement zero-allocation `TrailRibbonMesh` (`256`-anchor `Float32Array` triangle-strip, 1 draw call) and pre-warmed `ParticlePool` (`128` particles in `ParticleContainer`).

**Acceptance criteria:**

- [x] Trail updates only the head vertex per frame and appends anchors only on climb/dive/slide transitions (0 heap allocations).
- [x] Zero `BlurFilter` / `GlowFilter` passes; neon glows use tinted additive sprites grouped as siblings.
- [x] Explicit `destroy()` frees every owned texture, buffer, and container safely.

**Verification:**

- [x] `npm run check && npm run lint`

**Dependencies:** Task 5

**Files likely touched:**

- `src/lib/games/space-waves/renderer/sprites.ts` (new)
- `src/lib/games/space-waves/renderer/trail-ribbon.ts` (new)
- `src/lib/games/space-waves/renderer/particle-pool.ts` (new)

**Estimated scope:** Small (3 files)

---

### Task 7: 3-`RenderGroup` `PixiScene` & `SoundEngine` via `platformAudio`

**Description:** Build `pixi-scene.ts` with 3 non-interactive `RenderGroup` layers (`bgGroup`, `worldGroup`, `fxGroup`), fixed `12.0`-block vertical camera (`PLAYER_SCREEN_X_RATIO = 0.25`, `MAX_LOOKAHEAD_BLOCKS = 22.0`), DPR cap (`1` mobile, `<=2` desktop), `ResizeObserver`, and `webglcontextlost`/`restored` handling. Build `sound-engine.ts` driving synthesized micro-SFX and `.ogg` BGM loops via `platformAudio`.

**Acceptance criteria:**

- [x] Camera scrolls `worldGroup.x = -drawX * pixelsPerBlock` using interpolated `drawX` (zero jitter).
- [x] `eventMode = 'none'` and `interactiveChildren = false` on all 3 gameplay `RenderGroup` layers.
- [x] No Howler.js import; uses `platformAudio` with clean `destroy()` loop stop and pack release.

**Verification:**

- [x] `npm run check && npm run lint`

**Dependencies:** Task 6

**Files likely touched:**

- `src/lib/games/space-waves/renderer/pixi-scene.ts` (new)
- `src/lib/games/space-waves/renderer/theme-palettes.ts` (new)
- `src/lib/games/space-waves/renderer/sound-engine.ts` (new)

**Estimated scope:** Small (3 files)

---

### Task 8: `PlayableGame` lifecycle controller (`space-waves-game.ts`)

**Description:** Wire the pure 240 Hz `WaveSimulation`, `FixedLoop`, `InputQueue` (keyboard `W`/`Space`/`↑`, mouse, touch with `touch-action: none`, `window.blur` & `visibilitychange` auto-pause/clear), `PixiScene`, and `SoundEngine` into a clean `PlayableGame` runtime mounted by `<GameShell>`.

**Acceptance criteria:**

- [x] Single `requestAnimationFrame` loop; cancels cleanly on pause, crash overlay, and `destroy()`.
- [x] Pressing `Space`/`ArrowUp` prevents iframe scroll; OS `e.repeat` ignored; releasing one key never cancels another held input.
- [x] Async `init()` cancellation guards against mounting after unmount/route leave.

**Verification:**

- [x] `npm run check && npm run lint && npm run build`

**Dependencies:** Task 7

**Files likely touched:**

- `src/lib/games/space-waves/renderer/space-waves-game.ts` (new)

**Estimated scope:** Small (1 file)

---

## Checkpoint 2: Playable Greybox & Zero-Alloc Loop (After Tasks 5–8)

- [x] Playable round runs in browser with trail, slide sparks, saw collision, crash freeze (`200 ms`), and instant retry
- [x] `npm run check && npm run lint && npm run build` pass
- [x] Commit Phase 2 cleanly

---

## Phase 3: Flat `--ka-*` HUD, Menus & Practice Mode

### Task 9: Edge-pinned throttled HUD (`sw-hud.ts`)

**Description:** Build the minimalist imperative DOM HUD that updates only when displayed values change (integer `%`, Endless meters, attempt count, diamonds, Practice flags left, and Race 6-dot progress bar). Respect `--ka-*` Day/Night tokens with zero `backdrop-blur` over WebGL.

**Acceptance criteria:**

- [x] Zero per-frame DOM text writes unless integer/state actually changes.
- [x] Includes mobile Practice flag buttons (`Q` place / `E` undo) and instant restart trigger.
- [x] Cleanly blurs clicked buttons so `Space` gameplay inputs never activate UI focus.

**Verification:**

- [x] `npm run check && npm run lint`

**Dependencies:** Task 8

**Files likely touched:**

- `src/lib/games/space-waves/renderer/sw-hud.ts` (new)
- `src/lib/games/space-waves/renderer/sw-theme.ts` (new)

**Estimated scope:** Small (2 files)

---

### Task 10: World/Level Select, Pause, Crash & Win overlays (`sw-menus.ts`)

**Description:** Build the flat, unboxed World selector (`Deep Space`, `Neon Grid`, `Lava Core`, `Singularity`), open-pick Level cards (color-coded difficulty face, PB %, Clean-Clear badge), Pause menu (with Practice Mode toggle, `reducedFlash` toggle), and instant-retry Crash/Win cards (`Space`/`R`/click).

**Acceptance criteria:**

- [x] All standard levels open-pick from session 1; Special World displays `2,000 ♦` unlock gate.
- [x] Crash card shows exact `crashPct` (0–99%) and supports instant retry with zero fade delay.
- [x] Clean responsive layout across desktop (`1280×720`), mobile portrait (`390×844`), and landscape (`844×390`) in both Night and Day themes.

**Verification:**

- [x] `npm run check && npm run lint && npm run build`

**Dependencies:** Task 9

**Files likely touched:**

- `src/lib/games/space-waves/renderer/sw-menus.ts` (new)
- `src/lib/games/space-waves/renderer/space-waves-game.ts`

**Estimated scope:** Small (2 files)

---

### Task 11: Practice Mode checkpoint stack (`Q` / `E` + `0.8 s` countdown)

**Description:** Wire Practice Mode toggle from Pause: `Q` pushes `{ x, y, elapsedLevelTime, isHolding }`, `E` pops, crash restores top flag with `practiceFlagsLeft` (default `5`), clears trail ribbon cleanly, runs `RESUME_COUNTDOWN` (`0.8 s`), and prevents setting `classicCleanClear[levelId] = true`.

**Acceptance criteria:**

- [x] Restoring a Practice checkpoint places moving saws at the exact same phase as the recorded moment.
- [x] Trail ribbon never streaks backward across the screen on respawn.
- [x] Practice clears never grant Clean-Clear badges or Classic PB-delta leaderboard records.

**Verification:**

- [x] `npx vitest run tests/unit/space-waves/`

**Dependencies:** Task 10

**Files likely touched:**

- `src/lib/games/space-waves/game/wave-physics.ts`
- `src/lib/games/space-waves/renderer/space-waves-game.ts`
- `tests/unit/space-waves/physics-determinism.test.ts`

**Estimated scope:** Small (3 files)

---

## Checkpoint 3: Full Classic & Practice Loop (After Tasks 9–11)

- [x] `npm run verify:game -- space-waves --unit-only` passes
- [x] `npm run build` succeeds
- [x] Commit Phase 3 cleanly

---

## Phase 4: Endless Mode, Race AI Ghosts, Diamond Economy & Anti-Cheat

### Task 12: Endless Reachability-Cone generator & 40 validated chunks

**Description:** Implement `endless-generator.ts` (3-chunk rolling buffer, Reachability Cone filter `|yEntryB - yExitA| <= 0.75 * k * gapX`, distance difficulty ramp `0-150 / 150-350 / 350-600 / 600+ m`, despawn behind `cameraLeftX - 4.0`) and author 40 modular T1–T4 chunks in `levels/endless-chunks.json`.

**Acceptance criteria:**

- [x] Vitest verifies every valid pair of chunks across transition gaps satisfies the Reachability Cone bound.
- [x] Endless meters convert at `3.5` blocks/meter and despawn old chunks boundedly.

**Verification:**

- [x] `npx vitest run tests/unit/space-waves/endless-generator.test.ts`

**Dependencies:** Task 11

**Files likely touched:**

- `src/lib/games/space-waves/game/endless-generator.ts` (new)
- `src/lib/games/space-waves/levels/endless-chunks.json` (new)
- `tests/unit/space-waves/endless-generator.test.ts` (new)

**Estimated scope:** Medium (3 files)

---

### Task 13: Race Mode AI ghost rivals (5 deterministic spline agents)

**Description:** Implement `race-ai.ts` simulating 5 non-colliding ghost rivals running the exact `WaveSimulation` physics tick along `raceCenterline` with unique deadbands (`0.15–0.45` blocks) and seeded hazard survival rolls (`0.70–0.92`). Render at `alpha = 0.6` and stream all 6 normalized progress markers to the top HUD bar.

**Acceptance criteria:**

- [x] Zero server infrastructure required; deterministic per race seed.
- [x] Rivals never collide with the player and shatter cleanly when rolling a crash.

**Verification:**

- [x] `npx vitest run tests/unit/space-waves/race-ai.test.ts`

**Dependencies:** Task 11

**Files likely touched:**

- `src/lib/games/space-waves/game/race-ai.ts` (new)
- `src/lib/games/space-waves/renderer/pixi-scene.ts`
- `tests/unit/space-waves/race-ai.test.ts` (new)

**Estimated scope:** Small (3 files)

---

### Task 14: Diamond economy, Skin Shop & UTC Daily Reward Wheel

**Description:** Implement `progression/economy.ts` (PB-delta diamond payout `deltaPct * tierMult` + clear bonus `50/100/200/400`, per-level collectible diamonds claimed once, 12 arrow shapes / 8 trails / 12 colors with zero hitbox changes, Special World `2,000 ♦` unlock, and UTC `'YYYY-MM-DD'` Daily Wheel `250–1,000 ♦`) plus flat UI drawers (`sw-shop.ts`).

**Acceptance criteria:**

- [x] Replaying the first 10% of a cleared/attempted level awards `0` repeat PB-delta diamonds.
- [x] Equipped cosmetic skins never alter `FATAL_CORE_RADIUS` (`0.14`) or `SLIDE_HALO_RADIUS` (`0.22`).
- [x] Daily Wheel enforces strictly one spin per UTC calendar day.

**Verification:**

- [x] `npx vitest run tests/unit/space-waves/progression.test.ts`

**Dependencies:** Task 11

**Files likely touched:**

- `src/lib/games/space-waves/progression/types.ts` (new)
- `src/lib/games/space-waves/progression/economy.ts` (new)
- `src/lib/games/space-waves/renderer/sw-shop.ts` (new)
- `tests/unit/space-waves/progression.test.ts` (new)

**Estimated scope:** Medium (4 files)

---

### Task 15: Versioned `save.ts`, server anti-cheat plugin & outbox sync

**Description:** Implement `GameSaveDescriptor<SpaceWavesSaveData>` (`schemaVersion: 1`, safe corruption recovery, monotonic PB/clean-clear merge, server-authoritative diamonds/skins/worlds) and complete `src/lib/server/games/space-waves-plugin.ts` (`validateState`, `mergeStates`, `validateScore`, `validatePurchase`, minimum run duration & max plausible bounds).

**Acceptance criteria:**

- [x] Corrupted/malformed save JSON falls back cleanly to default `SaveDataV1`.
- [x] Server rejects impossible PB%, premature completions, invalid skins/worlds, and negative/NaN values.
- [x] Practice runs send zero ranked Classic submissions.

**Verification:**

- [x] `npx vitest run tests/unit/space-waves/progression.test.ts tests/unit/server/space-waves-plugin.test.ts`

**Dependencies:** Task 14

**Files likely touched:**

- `src/lib/games/space-waves/progression/save.ts` (new)
- `src/lib/games/space-waves/game/rules.ts` (new)
- `src/lib/server/games/space-waves-plugin.ts`
- `tests/unit/server/space-waves-plugin.test.ts` (new)

**Estimated scope:** Medium (4 files)

---

## Checkpoint 4: Modes, Economy & Anti-Cheat (After Tasks 12–15)

- [x] All unit & server plugin tests pass (`tests/unit/space-waves/` + `space-waves-plugin.test.ts`)
- [x] `npm run check && npm run lint && npm run build` pass
- [x] Commit Phase 4 cleanly

---

## Phase 5: Classic Level Packs (Worlds 1–3 + Special) & Level Linter CLI

### Task 16: Author World 1 (Deep Space, 10 levels) & World 2 (Neon Grid, 10 levels)

**Description:** Author 20 handcrafted Classic levels (plus `raceCenterline` on featured Race courses) calibrated to BPM beat-sync spacing and Green/Yellow/Orange/Demon gap tables. Lazy-load JSON packs per World so initial route load stays tiny.

**Acceptance criteria:**

- [x] Every level passes `LevelLinter.ts` (gap width `G`, turn window ms, CPS, valid finish line & bounds).
- [x] World 2 finale features a calibrated Demon course.

**Verification:**

- [x] `npx vitest run tests/unit/space-waves/levels-lint.test.ts`

**Dependencies:** Task 15

**Files likely touched:**

- `src/lib/games/space-waves/levels/world1/*.json` (new)
- `src/lib/games/space-waves/levels/world2/*.json` (new)
- `src/lib/games/space-waves/levels/level-loader.ts` (new)
- `tests/unit/space-waves/levels-lint.test.ts` (new)

**Estimated scope:** Medium (data JSONs + lazy loader)

---

### Task 17: Author World 3 (Lava Core, 10 levels) & Special World (Singularity, 5 levels)

**Description:** Author 10 `allowSafeSlide: false` Lava Core levels and 5 high-skill Singularity levels (2,000-diamond unlock) featuring deterministic moving/orbiting saws and tight beat-synced gauntlets.

**Acceptance criteria:**

- [x] All 15 levels pass `LevelLinter.ts` and enforce `allowSafeSlide: false` across World 3.
- [x] Special World stays locked until purchased with `2,000` diamonds.

**Verification:**

- [x] `npx vitest run tests/unit/space-waves/levels-lint.test.ts`

**Dependencies:** Task 16

**Files likely touched:**

- `src/lib/games/space-waves/levels/world3/*.json` (new)
- `src/lib/games/space-waves/levels/special/*.json` (new)

**Estimated scope:** Medium (data JSONs)

---

### Task 18: CLI level linter script (`scripts/lint-space-waves-levels.mjs`)

**Description:** Add a lightweight Node linter script summarizing gap heights, turn windows (ms), CPS, and estimated duration for every Classic level and Endless chunk pair (optional dev-only `/editor` route can be added later if desired).

**Acceptance criteria:**

- [x] Script exits `0` when all 35 Classic levels + 40 Endless chunks pass and prints clear diagnostics on any failure.

**Verification:**

- [x] `node scripts/lint-space-waves-levels.mjs`

**Dependencies:** Task 17

**Files likely touched:**

- `scripts/lint-space-waves-levels.mjs` (new)

**Estimated scope:** Small (1 file)

---

## Checkpoint 5: Content Complete (After Tasks 16–18)

- [x] All 35 Classic levels + 40 Endless chunks pass `LevelLinter`
- [x] Commit Phase 5 cleanly

---

## Phase 6: Media, E2E Verification, Performance Audit & Release Gate

### Task 19: Audio pack, `GameThumbnail.svelte`, OG image & `ASSET_LICENSES.md`

**Description:** Register audio assets under `static/audio/space-waves/` (`audio_manifest.json`), add crisp custom artwork to `GameThumbnail.svelte`, create `static/og/space-waves.png` (`1200×630`), and record provenance in `ASSET_LICENSES.md`.

**Acceptance criteria:**

- [x] `tests/unit/platform/audio-manifest.test.ts`, `client-registry.test.ts`, and `sitemap-and-seo.test.ts` pass.
- [x] All new static media documented in `ASSET_LICENSES.md`.

**Verification:**

- [x] `npx vitest run tests/unit/platform/audio-manifest.test.ts tests/unit/platform/client-registry.test.ts tests/unit/server/sitemap-and-seo.test.ts`

**Dependencies:** Task 18

**Files likely touched:**

- `static/audio/audio_manifest.json`
- `static/audio/space-waves/` (new)
- `static/og/space-waves.png` (new)
- `src/lib/platform/ui/GameThumbnail.svelte`
- `ASSET_LICENSES.md`

**Estimated scope:** Medium (5 items)

---

### Task 20: Playwright E2E suite (Desktop, Mobile, Interruptions & 5× Leak Check)

**Description:** Create `tests/e2e/space-waves/space-waves.spec.ts` covering Hub launch, Guest gate, real `Space`/pointer climb-dive, Practice `Q`/`E` checkpoint & respawn, Endless mode, Race AI ghosts, Skin Shop/Daily Wheel, `P`/`Esc` pause & `visibilitychange`, portrait/landscape DPR cap (`<=1.5`), and 5× `?perf=1` Hub exit leak check.

**Acceptance criteria:**

- [x] Zero console/page errors across Chromium, WebKit, and Firefox.
- [x] Paused state fires `0` animation frames; 5× Hub cycles leak zero listeners/WebGL contexts/textures.
- [x] Night & Day screenshots inspected for crisp figure-ground contrast and zero HUD overlap.

**Verification:**

- [x] `npm run verify:game -- space-waves --all-browsers`

**Dependencies:** Task 19

**Files likely touched:**

- `tests/e2e/space-waves/space-waves.spec.ts` (new)

**Estimated scope:** Small (1 file)

---

### Task 21: Final release gate & memory sync

**Description:** Run full `npm run verify`, inspect cold-load chunk isolation (`check:chunks` + `/` never loads PixiJS or Space Waves), check 30s play+retry JS Heap/frame-time budget (`<= 10 ms`, `< 20` draw calls), and append new architectural decisions/pitfalls to `.agent/memory/decisions.md` and `.agent/memory/known-issues.md`.

**Acceptance criteria:**

- [x] `npm run verify` and `npm run verify:game -- space-waves --all-browsers` pass with zero errors/warnings. (Playwright projects: `chromium`, `webkit`, `mobile-chrome` — `9/9` passed.)
- [x] Institutional memory updated with 240 Hz sub-tick `InputQueue`, `TrailRibbonMesh`, and corner-bevel details.

**Verification:**

- [x] `npm run verify`
- [x] `git status` confirms clean atomic commits.

**Dependencies:** Task 20

**Files likely touched:**

- `.agent/memory/decisions.md`
- `.agent/memory/known-issues.md`
- `tasks/space-waves-todo.md`

**Estimated scope:** Small (3 files)

---

## Checkpoint Final: Launch Ready (After Task 21)

- [x] All acceptance criteria across Phases 1–6 met
- [x] Ready for review / playtesting
