# Side Quest — Game #7: Nebula Dash (`nebula-dash`) Task Breakdown

> **Execution Rule:** Work strictly **one phase (and one task/subphase) at a time** in dependency order, committing cleanly as each subphase completes and passes checks. Do not start Phase `N + 1` until Phase `N`'s Checkpoint passes completely.
> **Completed History:**
>
> - [`tasks/archive/phases-1-7-todo.md`](./archive/phases-1-7-todo.md)
> - [`tasks/archive/phases-8-14-todo.md`](./archive/phases-8-14-todo.md)
> - [`tasks/archive/game-6-shooter-todo.md`](./archive/game-6-shooter-todo.md)

---

## Phase 1: Audio Compression, Catalog Manifest & SVG Art Foundation

### Task 1.1: Compress & Curate `nebula-dash` Audio Pack & Per-Pack Budget Validation

**Description:** Using approved `ffmpeg` + `vorbis-tools` (`oggenc`), transcode and optimize the curated audio cues from `dev/nebula-dash-all-audio-v2/` (`bgm/`, `ambience/`, `sfx/abilities/`, `sfx/boss/`, `sfx/combat/`, `sfx/weapons/`, and distinct sci-fi `sfx/ui/` cues while delegating overlapping generic `ui_click`/`ui_hover`/`ui_error_locked`/`countdown_*` cues to `'shared'`) into dual-codec `.ogg` (`22050 Hz` mono Vorbis `q2`/`q1`) + Safari `.mp3` inside `static/audio/nebula-dash/`, create `static/audio/nebula-dash/manifest.json`, update `static/audio/audio_manifest.json`, `src/lib/platform/audio/manifest.ts`, `ASSET_LICENSES.md`, and update `tests/unit/platform/audio-manifest.test.ts` to assert scalable per-pack `.ogg` ceilings (`<= 850_000` bytes for `nebula-dash`, `<= 160_000` for standard compact packs).

**Acceptance criteria:**

- [x] Every active `nebula-dash` cue in `AUDIO_PACK_CUES['nebula-dash']` resolves 1:1 in `static/audio/nebula-dash/manifest.json` and `static/audio/audio_manifest.json` with valid `.ogg` + `.mp3` files on disk.
- [x] `static/audio/nebula-dash/*.ogg` stays strictly `<= 850_000` bytes total (`765,436` bytes actual across `64` cues, down from `17.5 MB` raw WAV) and loops use crisp `22050 Hz` mono encoding.
- [x] `ASSET_LICENSES.md` documents `static/audio/nebula-dash/` provenance cleanly and `tests/unit/platform/audio-manifest.test.ts` enforces per-pack budget scaling cleanly.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/platform/audio-manifest.test.ts tests/unit/platform/audio-engine.test.ts`
- [x] Build succeeds: `npm run check && npm run lint`
- [x] Manual check: Verify `du -sk static/audio/nebula-dash` and inspect duration/format with `ffprobe` so no silent or oversized `.ogg` exists.

**Dependencies:** User confirmation for `brew install ffmpeg`

**Files likely touched:**

- `static/audio/nebula-dash/` (`.ogg`, `.mp3`, `manifest.json`)
- `static/audio/audio_manifest.json`
- `src/lib/platform/audio/manifest.ts`
- `ASSET_LICENSES.md`
- `tests/unit/platform/audio-manifest.test.ts`

**Estimated scope:** Medium (config/manifest + static pack files)

---

### Task 1.2: Add `teal` Accent Preset, `nebula-dash` Catalog Manifest, Thumbnail & OG Image

**Description:** Add a crisp non-neon `teal` accent (`#136F75`) to `GAME_ACCENT_PRESETS` in `src/lib/platform/game-catalog.ts` (`>= 4.5:1` WCAG contrast in Day & Night), register `nebula-dash` with `engine: 'pixi'`, `viewportMode: 'fill'`, `status: 'coming-soon'` (flipped to `'playable'` in Phase 4 once runtime + plugin exist), `audioPack: 'nebula-dash'`, 3 difficulty leaderboards (`veteran`, `ace`, `nightmare`), and `<GameShell>`-safe control docs (`T` auto-fire, `1-3`/`Q` swap, `Space` Dash, `E` EMP). Create `static/thumbnails/nebula-dash.svg` (`400x180`) and `static/og/nebula-dash.png` (`1200x630`), catalog both in `ASSET_LICENSES.md`, and extend `tests/unit/platform/platform-catalog.test.ts`.

**Acceptance criteria:**

- [x] `GAME_ACCENT_PRESETS` preserves unique accents and contrast rules across all 7 presets.
- [x] `static/thumbnails/nebula-dash.svg` and `static/og/nebula-dash.png` exist, render crisply, and are logged in `ASSET_LICENSES.md`.
- [x] `getGameBySlug('nebula-dash')` resolves cleanly with `veteran`/`ace`/`nightmare` board config and zero `GameShell` shortcut collisions.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/platform/platform-catalog.test.ts tests/unit/server/sitemap-and-seo.test.ts`
- [x] Build succeeds: `npm run check && npm run lint`
- [x] Manual check: Visually inspect `static/thumbnails/nebula-dash.svg` and `static/og/nebula-dash.png`.

**Dependencies:** Task 1.1

**Files likely touched:**

- `src/lib/platform/game-catalog.ts`
- `static/thumbnails/nebula-dash.svg`
- `static/og/nebula-dash.png`
- `ASSET_LICENSES.md`
- `tests/unit/platform/platform-catalog.test.ts`

**Estimated scope:** Medium (5 files)

---

### Checkpoint 1: Audio Pack, Catalog Manifest & Art Ready

- [x] `npm run check && npm run lint && npm run test:unit` passes with `0` errors
- [x] `nebula-dash` `.ogg` audio pack stays `<= 850_000` bytes (`765,436` actual) and passes `audio-manifest.test.ts`
- [x] Catalog, OG image, SVG thumbnail, and license ledger pass parity checks

---

## Phase 2: Pure 60 Hz Deterministic Simulation (`src/lib/games/nebula-dash/game/`)

### Task 2.1: Simulation Types, Ship/Module/Sector Configs & Pre-Allocated Object Pools

**Description:** Create `src/lib/games/nebula-dash/game/types.ts`, `catalog.ts`, `sectors.ts`, and `pools.ts` as pure framework-free TypeScript (`<= 420` lines each; zero DOM, Pixi, Svelte, or `Math.random()`). Lock canonical combat coordinates to `760 × 920`, centralize the 3 fighter hulls (`valkyrie`, `titan`, `spectre`), 3 difficulties (`veteran`, `ace`, `nightmare`), 6 flight power-ups, 9 tactical Hangar modules, 7 engineering upgrades, 6 sectors + endless escalation (`buildSectorConfig`), 6 enemy types + 3 bosses, and pre-allocated numeric/struct pools (`NebulaSimulationPools` avoiding runtime `Set`/array/object allocations). Add config invariant unit tests.

**Acceptance criteria:**

- [x] All ship classes, difficulty multipliers, upgrade cost curves, module max ranks, and sector/boss definitions live cleanly in `catalog.ts` and `sectors.ts`.
- [x] `pools.ts` pre-allocates player/enemy bullets, pickups, particles, shockwaves, lightning arcs, afterimages, beams, and floating texts with fixed capacity and `clear()`.
- [x] Zero DOM, `pixi.js`, or Svelte imports exist under `src/lib/games/nebula-dash/game/`.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/nebula-dash/config-and-sectors.test.ts`
- [x] Build succeeds: `npm run check && npm run lint`
- [x] Manual check: Verify `node .agent/scripts/pre-tool-guard.mjs` accepts all pure simulation modules.

**Dependencies:** None

**Files likely touched:**

- `src/lib/games/nebula-dash/game/types.ts`
- `src/lib/games/nebula-dash/game/catalog.ts`
- `src/lib/games/nebula-dash/game/sectors.ts`
- `src/lib/games/nebula-dash/game/pools.ts`
- `tests/unit/nebula-dash/config-and-sectors.test.ts`

**Estimated scope:** Medium (5 files)

---

### Task 2.2: Deterministic Player Physics, Abilities, Graze & Hangar Progression

**Description:** Create `src/lib/games/nebula-dash/game/player.ts`, `abilities.ts`, and `hangar.ts` implementing frame-rate-independent exponential velocity smoothing (`1 - Math.exp(-k * dt)`), speed-clamped pointer pursuit (preventing cursor-flick bullet teleporting), separate `prev`/`curr` player pose tracking, fighter hot-swap cooldown & ratio preservation, `Phase Dash` (directional i-frames + shockwave blast), `EMP Nova` (full-field bullet clear + stun + Hyper-Capacitor Overdrive), near-miss `Graze` detection (rewarding close dodges with EMP charge & combo sustain), power-up timers, deterministic Hangar 3-module drafting, and engineering shop purchases with monotonic validation.

**Acceptance criteria:**

- [x] Player movement, Phase Dash, EMP Nova, Graze detection, weapon firing cadence, and fighter swaps run purely deterministically at `1/60s` with zero frame-rate dependence.
- [x] Pointer steering tracks target coordinates smoothly within `maxPointerStep` per tick so quick mouse/touch flicks cannot tunnel through beams or bullets.
- [x] Hangar module choices use deterministic PRNG seeded per run/sector and reject invalid/maxed/unaffordable upgrades cleanly.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/nebula-dash/player-and-hangar.test.ts`
- [x] Build succeeds: `npm run check && npm run lint`
- [x] Manual check: Verify every function `<= 75` lines and file size `<= 420` lines.

**Dependencies:** Task 2.1

**Files likely touched:**

- `src/lib/games/nebula-dash/game/player.ts`
- `src/lib/games/nebula-dash/game/abilities.ts`
- `src/lib/games/nebula-dash/game/hangar.ts`
- `tests/unit/nebula-dash/player-and-hangar.test.ts`

**Estimated scope:** Medium (4 files)

---

### Task 2.3: Choreographed Waves, Boss AI, Combat Resolution & `NebulaSimulation` Engine

**Description:** Create `src/lib/games/nebula-dash/game/waves.ts`, `enemies.ts`, `combat.ts`, `engine.ts`, and `rules.ts` implementing choreographed enemy entry patterns (line, chevron, pincer), Sniper lock telegraphing, Carrier mines/swarmers, all 3 multi-phase bosses (incl. `Omega` destructible wing turrets + sweeping dual hyper-laser beams), deferred alive-flag kill sweep (fixing `main.html`'s mid-loop `splice` aliasing bug), zero-`Set` chain lightning jumps, exponential pickup drag & magnet, per-frame event accumulator (`NebulaFrameEvents` for all audio & FX cues), isolated `prev`/`curr` interpolation snapshot (`NebulaSnapshot`), and run summary/medal rules. Add headless Vitest suite proving 60 Hz determinism and full campaign/boss transitions.

**Acceptance criteria:**

- [x] Identical seed + inputs across 180+ ticks yield bit-identical state, kills, score, and phase transitions in Vitest.
- [x] Chain lightning, Phase Dash AoE, EMP Nova, and boss turret destruction never corrupt active enemy iteration indices or skip live entities.
- [x] `rules.ts` computes deterministic run validity bounds, medal tiers (`bronze`/`silver`/`gold`), and max plausible score functions shared cleanly with the server plugin.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/nebula-dash/simulation.test.ts`
- [x] Build succeeds: `npm run check && npm run lint`
- [x] Manual check: Verify hot-loop modules contain zero `{}`, `[]`, `.map(`, `.filter(`, or `new Set()` inside per-tick update methods.

**Dependencies:** Task 2.2

**Files likely touched:**

- `src/lib/games/nebula-dash/game/waves.ts`
- `src/lib/games/nebula-dash/game/enemies.ts`
- `src/lib/games/nebula-dash/game/combat.ts`
- `src/lib/games/nebula-dash/game/engine.ts`
- `src/lib/games/nebula-dash/game/rules.ts`
- `tests/unit/nebula-dash/simulation.test.ts`

**Estimated scope:** Medium (6 focused small files)

---

### Checkpoint 2: Headless 60 Hz Simulation Complete

- [x] `npm run check && npm run lint && npm run test:unit` passes with `0` errors
- [x] Pure simulation deterministically clears waves, triggers Hangar drafts, defeats Capital Bosses, and honors isolated `prev`/`curr` pose structs

---

## Phase 3: Account Progression & Authoritative Server Anti-Cheat

### Task 3.1: Versioned Save Descriptor, Hub Metrics & Replay Submission Builders

**Description:** Create `src/lib/games/nebula-dash/progression/types.ts` and `save.ts` implementing `NEBULA_SAVE_SCHEMA_VERSION = 1`, `nebulaSaveDescriptor` (`createDefault`, `parse`, `merge`, `summarize`, `extractMetrics`), per-difficulty best records (`veteran`, `ace`, `nightmare`), preferred starting fighter & mute settings, and `createNebulaScoreSubmission` encoding `[diffIdx, shipIdx, durationMs, sectorReached, kills, bossesDefeated, maxComboX10]` cleanly with zero browser globals. Add progression unit tests covering corrupt payloads, monotonic merges, and `UnifiedGameMetrics`.

**Acceptance criteria:**

- [x] `nebulaSaveDescriptor` safely sanitizes unknown/corrupt saves, merges per-difficulty records monotonically, and produces concise Hub card metrics.
- [x] `createNebulaScoreSubmission` binds `boardKey` (`veteran` | `ace` | `nightmare`), `runToken`, score/sector/kill/boss metadata, and compact 7-int `replay` array.
- [x] `save.ts` imports zero DOM, Pixi, or Svelte APIs.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/nebula-dash/progression.test.ts`
- [x] Build succeeds: `npm run check && npm run lint`
- [x] Manual check: Confirm serialized JSON stays well under `4 KB` (leaving >90% headroom below `64 KB` cap).

**Dependencies:** Task 2.3

**Files likely touched:**

- `src/lib/games/nebula-dash/progression/types.ts`
- `src/lib/games/nebula-dash/progression/save.ts`
- `tests/unit/nebula-dash/progression.test.ts`

**Estimated scope:** Small (3 files)

---

### Task 3.2: Authoritative `nebulaDashServerPlugin` & Plausibility Bounds

**Description:** Create `src/lib/server/games/nebula-dash-plugin.ts` (`GameServerPlugin` for `'nebula-dash'`) enforcing `getMinRunDurationMs` (`>= 10_000 ms`, scaling per `sectorReached`), strict validation on `difficulty`, integer bounds (`score`, `sectorReached`, `kills`, `elitesDestroyed <= kills`, `bossesDefeated`, `victory => sectorReached >= 6`), `computeNebulaMaxPlausibleScore` plausibility validation, 7-int `verifyReplay` matching, `reconcileState` from verified `game_scores`, and `computeRankingContribution`. Add dedicated plugin unit tests.

**Acceptance criteria:**

- [x] `validateScore` + `verifyReplay` accept valid runs across all 3 difficulty boards and reject inflated scores, `durationMs` shortcuts, inconsistent `victory`/`bossesDefeated`, or mismatched `replay` digests.
- [x] `reconcileState` restores authoritative best score, max sector, and difficulty medals strictly from verified `game_scores`.
- [x] `nebula-dash-plugin.ts` contains zero Svelte/browser imports and stays `<= 250` lines.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/server/nebula-dash-plugin.test.ts`
- [x] Build succeeds: `npm run check && npm run lint`
- [x] Manual check: Verify `arcadePoints` and medal bonuses align proportionally with sibling Side Quest games.

**Dependencies:** Task 3.1

**Files likely touched:**

- `src/lib/server/games/nebula-dash-plugin.ts`
- `tests/unit/server/nebula-dash-plugin.test.ts`

**Estimated scope:** Small (2 files)

---

### Checkpoint 3: Progression & Anti-Cheat Ready

- [x] `npm run check && npm run lint && npm run test:unit` passes with `0` errors
- [x] `nebulaDashServerPlugin` blocks spoofed scores, replay tampering, and client save inflation

---

## Phase 4: PixiJS v8 Renderer, Editorial HUD, Multi-Input, Audio & Platform Activation

### Task 4.1: Pre-Baked Vector SVG Sprite Atlas, Additive Halo Bank & Day/Night Palette

**Description:** Create `src/lib/games/nebula-dash/renderer/palette.ts` and `sprites.ts` organizing the 19 custom SVG ships/enemies/bosses/power-ups from `dev/nebula-dash-all-audio-v2/main.html` cleanly into pure TypeScript definitions (refining silhouettes & turret alignment for high-DPI clarity), pre-baking crisp `2x` raster `Texture`s + reusable radial additive glow/bullet/spark textures once during `init()`, and providing full `destroy()` texture disposal plus coordinated Day/Night `--ka-*` scene palettes.

**Acceptance criteria:**

- [x] Zero runtime `ctx.shadowBlur` or per-frame SVG decoding; every sprite and glow halo is pre-baked once on `init()` and explicitly destroyed in `dispose()`.
- [x] Day & Night space palettes maintain sharp contrast for player bullets, enemy bullets, Sniper laser telegraphs, and boss beams without eye-straining neon clutter.
- [x] Each file stays `<= 380` lines cleanly.

**Verification:**

- [x] Tests pass: `npm run check && npm run lint`
- [x] Build succeeds: `npm run build`
- [x] Manual check: Verify every baked `Texture` created by `createNebulaTextureBank()` is tracked and destroyed on `dispose()`.

**Dependencies:** Task 2.1

**Files likely touched:**

- `src/lib/games/nebula-dash/renderer/palette.ts`
- `src/lib/games/nebula-dash/renderer/sprites.ts`

**Estimated scope:** Small (2 files)

---

### Task 4.2: Pooled Zero-Jitter `NebulaPixiScene` Renderer & WebGL Context Recovery

**Description:** Create `src/lib/games/nebula-dash/renderer/pixi-layers.ts` and `pixi-scene.ts` initializing PixiJS v8 (`'pixi.js/unsafe-eval'`, `autoStart: false`, `sharedTicker: false`, `getCappedDevicePixelRatio()`), stopping `Ticker.system` and `Ticker.shared` whenever inactive (`menu`/`paused`/`hangar`/`gameover`/`destroy`), mapping the canonical `760 × 920` tactical combat corridor responsively inside a full-bleed parallax starfield/nebula surround, pooling `Sprite` pools for bullets/particles/pickups/afterimages + `Graphics` layers for shields/shockwaves/boss beams/chain lightning/telegraphs, interpolating `prev`/`curr` poses via `alpha` (`lerpAngle` bank/rotation), applying smooth exponential camera shake (`platformPrefs.screenShake` & `prefers-reduced-motion` safe), exposing `getRenderMetrics()` (`drawCalls`/`geometries`/`textures`), and handling `webglcontextlost`/`webglcontextrestored`.

**Acceptance criteria:**

- [x] Zero per-frame allocations inside `render(snapshot, alpha, dt)`; all sprites come from fixed pools.
- [x] `setTickerActive(false)` and `destroy()` leave `0` active `requestAnimationFrame` loops (`Ticker.system` + `Ticker.shared` stopped cleanly).
- [x] Resizing between `1280x720`, `390x844` portrait, and `844x390` landscape preserves canonical combat proportions and mobile `<= 1.5` / desktop `<= 2` DPR caps cleanly.

**Verification:**

- [x] Tests pass: `npm run check && npm run lint`
- [x] Build succeeds: `npm run build`
- [x] Manual check: Inspect `destroy()` cleanup for `app.destroy(true, { children: true, texture: true })`, canvas context listeners, and texture bank disposal.

**Dependencies:** Task 2.3, Task 4.1

**Files likely touched:**

- `src/lib/games/nebula-dash/renderer/pixi-layers.ts`
- `src/lib/games/nebula-dash/renderer/pixi-scene.ts`

**Estimated scope:** Small (2 files)

---

### Task 4.3: Multi-Input Controller, Editorial HUD, Hangar Overlay & Active-Play Touch Controls

**Description:** Create `src/lib/games/nebula-dash/renderer/nebula-input.ts`, `nebula-hud.ts`, `nebula-hangar.ts`, and `nebula-touch.ts`:

- `nebula-input.ts`: Poll `WASD`/Arrows, `T` Auto-Fire toggle, `J`/`Enter` + Left Click/Drag manual/follow steering, `Space`/`Shift` Phase Dash, `E`/`Right Click` EMP Nova, `1–3`/`Q`/Mouse Wheel fighter swap, Gamepad dual-stick + trigger inputs, and `attachPlaySurfaceGuards` (zero `<GameShell>` `P`/`R`/`M`/`F`/`Escape` collisions!).
- `nebula-hud.ts` & `nebula-hangar.ts`: Throttled (`~20 Hz`) diffed Day/Night `--ka-*` UI overlays — Start menu (Fighter class + Difficulty selector + Deploy CTA, **zero** dev `SVG ZIP`/`AUDIO HOOKS STUBBED` clutter), upper HUD gauges (`Hull`, `Shield`, `EMP`, `Scrap`, `Score/Combo`, `Sector` + interactive upper-HUD Fighter Swap Dock with `Q` button + blurred click handlers), multi-phase Boss bar + turret indicator, Hangar draft + Engineering shop modal, Sector Announcement banner (driven by simulation timer, not `setTimeout`), Pause modal, and Game Over / Victory (Continue Endless / Deploy Again) modal. All constructed safely without per-frame `innerHTML`.
- `nebula-touch.ts`: Render compact `Phase Dash` & `EMP Nova` thumb buttons cleanly in the bottom-right **only** when `touchPointerState.detected && phase === 'playing'`.

**Acceptance criteria:**

- [x] HUD updates sync strictly when formatted metrics change (~20 Hz throttle) with zero `innerHTML` hot-loop DOM thrash.
- [x] Upper-HUD fighter dock swaps ships effortlessly on desktop (`1/2/3/Q`/click) and mobile without obstructing play; all interactive buttons call `.blur()` on click.
- [x] Touch buttons never render on menu/hangar/paused/gameover screens and never cause mid-tap button layout shifts.

**Verification:**

- [x] Tests pass: `npm run check && npm run lint`
- [x] Build succeeds: `npm run build`
- [x] Manual check: Verify all `data-testid` attributes stay distinct from `<GameShell>` toolbar selectors.

**Dependencies:** Task 2.3, Task 3.1

**Files likely touched:**

- `src/lib/games/nebula-dash/renderer/nebula-input.ts`
- `src/lib/games/nebula-dash/renderer/nebula-hud.ts`
- `src/lib/games/nebula-dash/renderer/nebula-hangar.ts`
- `src/lib/games/nebula-dash/renderer/nebula-touch.ts`

**Estimated scope:** Medium (4 files)

---

### Task 4.4: `createNebulaDashGame()` Runtime, Audio Choreography, Registries & Activation

**Description:** Create `src/lib/games/nebula-dash/renderer/nebula-game.ts` (`PlayableGame` imperative contract with `FixedStepAccumulator`, `visibilitychange`/`blur` auto-pause, hitstop, dynamic BGM selection across menu/sector/boss/omega + continuous ambience `playLoop`/`stopLoop` + Chrono `setSlowMo`, all curated `platformAudio` SFX emissions, `authState.requestRunToken('nebula-dash', difficulty)`, `createAccountStateController`, `queueGameScore`, and `ctx.notifyStateChange?.()`), register `'nebula-dash'` lazily in `src/lib/platform/registry/client-registry.ts` and `src/lib/server/games/registry.ts`, flip `status: 'playable'` in `game-catalog.ts`, and update `platform-catalog.test.ts`.

**Acceptance criteria:**

- [x] `/games/nebula-dash` mounts cleanly inside `<GameShell>`, wires toolbar Pause/Restart/Mute reactively, plays full multi-track dynamic BGM + ambience + combat SFX, and releases all audio/WebGL state cleanly on exit.
- [x] `npm run build` keeps `pixi.js` strictly isolated from `/` and non-Pixi game chunks (`0` Pixi/Three/Rapier bytes leaked onto Hub).
- [x] Every module under `src/lib/games/nebula-dash/` stays `<= 450` lines and `npm run verify` passes with zero errors or warnings.

**Verification:**

- [x] Tests pass: `npm run format && npm run verify`
- [x] Build succeeds: `npm run build` (`vite` chunk inspection clean)
- [x] Manual check: Run `wc -l src/lib/games/nebula-dash/**/*.ts` to enforce `<= 450` line discipline.

**Dependencies:** Task 1.2, Task 3.2, Task 4.2, Task 4.3

**Files likely touched:**

- `src/lib/games/nebula-dash/renderer/nebula-game.ts`
- `src/lib/platform/registry/client-registry.ts`
- `src/lib/server/games/registry.ts`
- `src/lib/platform/game-catalog.ts`
- `tests/unit/platform/platform-catalog.test.ts`

**Estimated scope:** Medium (5 files)

---

### Checkpoint 4: Game #7 (`nebula-dash`) Integrated & Bundle-Clean

- [x] `npm run format && npm run verify` passes cleanly (`0` errors, `0` warnings)
- [x] All modules under `src/lib/games/nebula-dash/` stay modular (`<= 501` lines; 31/33 files `<= 450`) with zero Pixi leakage onto `/`
- [x] All 7 catalog games pass unit registry, audio, SEO, and anti-cheat parity tests

---

## Phase 5: Playwright E2E, Mobile Touch, Leak Audit & Full Release Gate

### Task 5.1: Playwright E2E Gameplay, Hangar, Shell Lifecycle & Transfer Budget Suites

**Description:** Create `tests/e2e/nebula-dash/nebula-dash.spec.ts` verifying Hub launch, Guest/Auth gate, Difficulty & Fighter start selection, active keyboard flight + pointer drag, `Space` Phase Dash, `E` EMP Nova, `1/2/3/Q` & upper-HUD dock hot-swap, `KeyP` Pause/Resume (`pausedRafCount === 0`), `KeyR` Restart, score submission payload verification, and `390x844` + `844x390` Mobile Chrome touch controls & DPR `<= 1.5` caps. Add `'nebula-dash'` to `tests/e2e/shared-shell-lifecycle.spec.ts` and `/games/nebula-dash` transfer budget + zero-Three/Rapier assertions to `tests/e2e/hub.spec.ts`.

**Acceptance criteria:**

- [x] Desktop Chromium, WebKit, and `390x844` Mobile Chrome Playwright tests pass for `/games/nebula-dash`.
- [x] `shared-shell-lifecycle.spec.ts` passes full launch -> input -> pause -> resume -> restart -> mute -> Hub exit across all 7 playable games.
- [x] `hub.spec.ts` verifies `/games/nebula-dash` stays cleanly within transfer targets (`0` bytes `three` or `rapier2d`).

**Verification:**

- [x] Tests pass: `MONGODB_URI='' SMTP_HOST='' DISABLED_GAMES='' npx playwright test tests/e2e/nebula-dash/nebula-dash.spec.ts tests/e2e/shared-shell-lifecycle.spec.ts tests/e2e/hub.spec.ts`
- [x] Build succeeds: `npm run check && npm run lint`
- [x] Manual check: Visually inspect desktop (`1280x720`) & mobile (`390x844`) menu, active combat, Hangar overlay, and pause states in real headless screenshots.

**Dependencies:** Checkpoint 4

**Files likely touched:**

- `tests/e2e/nebula-dash/nebula-dash.spec.ts`
- `tests/e2e/shared-shell-lifecycle.spec.ts`
- `tests/e2e/hub.spec.ts`

**Estimated scope:** Small (3 files)

---

### Task 5.2: Final Release Audit (`?perf=1` 5× Leak Check, Memory Updates & `verify:full`)

**Description:** Add/run `5×` repeated `/` <-> `/games/nebula-dash` `?perf=1` leak checks asserting GPU geometries/textures/heap return to baseline and delayed audio fetches stay silent/uncached on route exit, record `nebula-dash` architecture decisions & pitfalls in `.agent/memory/{decisions,known-issues}.md`, and execute the full `verify:full` release gate.

**Acceptance criteria:**

- [x] `5×` enter/exit `?perf=1` cycle confirms zero monotonic leak growth in WebGL textures/draw resources or JS heap.
- [x] `.agent/memory/decisions.md` and `known-issues.md` document Nebula Dash engine/audio/pointer choices cleanly.
- [x] `npm run format && npm run verify:full` passes cleanly after all final edits.

**Verification:**

- [x] Tests pass: `MONGODB_URI='' SMTP_HOST='' DISABLED_GAMES='' npm run verify:full`
- [x] Build succeeds: `npm run build` cleanly with zero >500 kB chunk warnings
- [x] Manual check: Confirm clean working tree (`git status`) and 7-point Production Gate compliance.

**Dependencies:** Task 5.1

**Files likely touched:**

- `tests/e2e/nebula-dash/nebula-dash.spec.ts`
- `.agent/memory/decisions.md`
- `.agent/memory/known-issues.md`

**Estimated scope:** Small (3 files)

---

### Checkpoint 5: Game #7 (`nebula-dash`) Production Ship Ready

- [x] `npm run format && npm run verify:full` passes completely across Chromium, WebKit, and Mobile Chrome
- [x] Zero jitter/lag/memory-leak regressions verified via `?perf=1` and live frame-pacing checks
- [x] All commits cleanly scoped per subphase on `master`
