# Task Breakdown: Space Waves Audio, Stack Tower 3D & Ricochet Breaker

Source plan: [`tasks/audio-and-games-plan.md`](./audio-and-games-plan.md)  
_(Does not overwrite existing Nebula Dash [`tasks/todo.md`](./todo.md).)_

**Commit rule:** 1 task = 1 local commit (`git commit --only ...`). **DO NOT push** unless explicitly requested.

---

## Track A — Space Waves Audio Integration

### Task A1: Transcode & register `static/audio/space-waves/` pack

**Description:** Convert `dev/space-waves-audio-pack/` WAV masters into compact flat `.ogg` + Safari `.mp3` pairs using `ffmpeg`, create `static/audio/space-waves/manifest.json`, update `static/audio/audio_manifest.json`, `src/lib/platform/audio/manifest.ts` (`AUDIO_PACK_CUES`, `ACTIVE_AUDIO_PACKS`, `DEFERRED_AUDIO_CUES`, `SLUG_TO_AUDIO_PACK['space-waves']`), `game-catalog.ts` (`audioPack: 'space-waves'`), `ASSET_LICENSES.md`, and `audio-manifest.test.ts` (`PACK_OGG_BUDGET_BYTES` + `totalFiles`).

**Acceptance criteria:**

- [x] All 6 gapless BGM loops + agreed unique SFX exist as `.ogg` + `.mp3` pairs in flat `static/audio/space-waves/` (no `.wav` or `.m4a` shipped in `static/`).
- [x] `static/audio/space-waves/manifest.json`, `static/audio/audio_manifest.json`, and `AUDIO_PACK_CUES['space-waves']` match 100%.
- [x] World BGMs and rare SFX are listed in `DEFERRED_AUDIO_CUES` so cold launch stays lean.
- [x] Pack `.ogg` total fits explicit `PACK_OGG_BUDGET_BYTES['space-waves']` cap (`<= 650_000` bytes).
- [x] Provenance recorded in `ASSET_LICENSES.md`.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/platform/audio-manifest.test.ts tests/unit/platform/audio-engine.test.ts tests/unit/platform/client-registry.test.ts`
- [x] Build succeeds: `npm run check`

**Dependencies:** None (confirm Open Questions #1, #2, #4 first)

**Files likely touched:**

- `static/audio/space-waves/*` (`.ogg`, `.mp3`, `manifest.json`)
- `static/audio/audio_manifest.json`
- `src/lib/platform/audio/manifest.ts`
- `src/lib/platform/game-catalog.ts`
- `tests/unit/platform/audio-manifest.test.ts`
- `ASSET_LICENSES.md`

**Estimated scope:** Medium (config/manifest + binary assets)

---

### Task A2: Upgrade `SpaceWavesSoundEngine` to `platformAudio` with fallback

**Description:** Upgrade [`src/lib/games/space-waves/renderer/sound-engine.ts`](../src/lib/games/space-waves/renderer/sound-engine.ts) to play real decoded `space-waves` `.ogg`/`.mp3` SFX and BGM through `platformAudio` (keeping procedural synth tone fallback only if uncached), manage continuous `slide_loop` via `playLoop`/`stopLoop`, add methods for `playStarCoin()`, `playCheckpointUndo()`, `playRaceRivalCrash()`, `playRaceFinish()`, `playShopUnlock()`, `playWheelTick()`, `playPortalSpeedUp()`, and `playMusicForContext()`, and skip `tickBgm()` synth tones whenever real BGM is active.

**Acceptance criteria:**

- [x] Uses `platformAudio.play`, `playBgm`, `stopBgm`, `playLoop`, `stopLoop`, and `setSlowMo` — zero direct `fetch()` or custom `AudioContext`.
- [x] `setSliding(active)` starts/stops `slide_loop` cleanly without overlapping loops or leaking on crash/win/destroy.
- [x] `destroy()` stops loops/BGM and releases pack ownership safely (`platformAudio.releasePack('space-waves')`).
- [x] Procedural fallback still works cleanly in headless/offline environments when a cue returns `false`.

**Verification:**

- [x] Tests pass: `npm run verify:game -- space-waves --unit-only`
- [x] Build succeeds: `npm run check`

**Dependencies:** Task A1

**Files likely touched:**

- `src/lib/games/space-waves/renderer/sound-engine.ts`
- `tests/unit/space-waves/sound-engine.test.ts` (new unit test with mocked `platformAudio`)

**Estimated scope:** Small (2 files)

---

### Task A3: Wire Space Waves world BGM, slide loop & new SFX triggers

**Description:** Wire the upgraded `SpaceWavesSoundEngine` methods across `space-waves-game.ts`, `sw-shop.ts`, `sw-gift.ts`, and `endless-stream.ts` (or callbacks): dashboard menu BGM (`bgm_menu_horizon`), per-world BGM (`w1`, `w2`, `w3`, `special`), Race/Endless BGM (`bgm_race_overdrive`), `setSliding(sim.isSliding)`, `playStarCoin()` replacing `playDiamond()` on star coins, checkpoint undo (`E`), rival crash burst, 1st-place race win, Daily Wheel peg ticks, shop unlocks, and Endless speed-ramp `portal_speed_up`. Keep visual BPM rim pulse synced to `elapsedLevelTime` + active track BPM.

**Acceptance criteria:**

- [x] Entering Dashboard plays `bgm_menu_horizon`; launching World 1/2/3/Special/Race/Endless crossfades to the matching BPM track without double-playing.
- [x] Pause ducks BGM via `setSlowMo(true)` and stops `slide_loop`; hidden tab silences audio completely.
- [x] `starCoin` triggers `star_coin` SFX (not `diamond_pickup`), and `Q`/`E` trigger `checkpoint_place` / `checkpoint_undo`.
- [x] Visual BPM rim pulse stays locked to each track's real BPM (`128/132/138/144/136`).

**Verification:**

- [x] Tests pass: `npm run verify:game -- space-waves`
- [ ] Manual check: Audition BGM transitions, slide loop stop on crash/pause, and `musicVol` / `sfxVol` sliders in browser.

**Dependencies:** Task A2

**Files likely touched:**

- `src/lib/games/space-waves/renderer/space-waves-game.ts`
- `src/lib/games/space-waves/renderer/sw-shop.ts`
- `src/lib/games/space-waves/renderer/sw-gift.ts`
- `src/lib/games/space-waves/renderer/endless-stream.ts`

**Estimated scope:** Medium (4 files)

---

### Checkpoint A: After Tasks A1–A3 (Space Waves Audio Complete)

- [x] `npm run test:unit -- tests/unit/platform/audio-manifest.test.ts tests/unit/platform/audio-engine.test.ts` passes
- [x] `npm run verify:game -- space-waves --all-browsers` passes
- [ ] Delay-cue-until-after-exit check verified (late decode stays silent & uncached)
- [x] Record audio results in `.agent/memory/decisions.md`

---

## Track B — Stack Tower 3D (Game + Audio)

### Task B1: Transcode & register `static/audio/stack-tower/` pack

**Description:** Convert `dev/stack-tower-and-ricochet-breaker-audio-pack/stack-tower/` WAV masters into flat `.ogg` + Safari `.mp3` pairs using `ffmpeg` (reusing `shared/ui_click`), create `static/audio/stack-tower/manifest.json`, update `static/audio/audio_manifest.json`, `src/lib/platform/audio/manifest.ts`, `ASSET_LICENSES.md`, and `audio-manifest.test.ts`.

**Acceptance criteria:**

- [x] 4 BGM/stinger tracks (`bgm_menu`, `bgm_gameplay_chill`, `bgm_gameplay_high`, `bgm_gameover_stinger`) + 17 unique SFX exist as `.ogg` + `.mp3` in `static/audio/stack-tower/`.
- [x] `bgm_gameplay_chill`, `bgm_gameplay_high`, and rare stingers are deferred in `DEFERRED_AUDIO_CUES`.
- [x] Pack `.ogg` total `<= 450_000` bytes in `PACK_OGG_BUDGET_BYTES['stack-tower']`.
- [x] `audio-manifest.test.ts` passes with updated `totalFiles`.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/platform/audio-manifest.test.ts`

**Dependencies:** Checkpoint A (or can run right after A1)

**Files likely touched:**

- `static/audio/stack-tower/*` (`.ogg`, `.mp3`, `manifest.json`)
- `static/audio/audio_manifest.json`
- `src/lib/platform/audio/manifest.ts`
- `tests/unit/platform/audio-manifest.test.ts`
- `ASSET_LICENSES.md`

**Estimated scope:** Medium (config/manifest + binary assets)

---

### Task B2: Pure Stack Tower 3D simulation & unit tests

**Description:** Build pure zero-DOM TypeScript simulation under `src/lib/games/stack-tower/game/`: world constants, `PaletteMood` harmonic height palettes (Dawn, Harbor, Amber, Nocturne — Day/Night aware), `StackTowerSimulation` (alternating `x`/`z` glide, exact overhang slice math, `PERFECT_EPSILON = 0.11` snap, `3+` streak regrow capped at base width, `8+` Fever flag, `< 25%` danger-thin flag, 10-floor milestone flag, `newRecord` crossing flag, Classic + **Rush 60s** modes, pooled debris velocity/spin/fade), and unit tests.

**Acceptance criteria:**

- [x] Zero DOM, Three.js, or Svelte imports inside `src/lib/games/stack-tower/game/`.
- [x] `drop()` accurately handles exact snap, partial `+`/`-` overhang slice on both `x` and `z`, complete miss → `game_over`, and `3+` Perfect regrow capped at `BASE_SLAB_SIZE`.
- [x] Events returned per drop cleanly flag `perfectCombo`, `expanded`, `milestone10`, `dangerThin`, `enteredFever`, `passedBest`, and `missed` (zero allocations).
- [x] Rush 60s timer counts down strictly at `FIXED_DT = 1/60` and ends cleanly at `0`.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/stack-tower/simulation.test.ts`
- [x] Build succeeds: `npm run check`

**Dependencies:** None

**Files likely touched:**

- `src/lib/games/stack-tower/game/types.ts`
- `src/lib/games/stack-tower/game/constants.ts`
- `src/lib/games/stack-tower/game/palettes.ts`
- `src/lib/games/stack-tower/game/simulation.ts`
- `tests/unit/stack-tower/simulation.test.ts`

**Estimated scope:** Medium (5 files)

---

### Task B3: Three.js isometric scene, pools & strict GPU disposal

**Description:** Implement `src/lib/games/stack-tower/renderer/stack-scene.ts` using Vanilla Three.js: `OrthographicCamera` isometric framing, `1` Hemisphere + `1` Directional light (shadow `<= 1024`, disabled on mobile/`low`), **1 shared `BoxGeometry(1, 1, 1)`** scaled per slab, pooled tumbling debris meshes (`MAX_DEBRIS = 24`), expanding flat halo ring for Perfect drops, thin in-world **Best Height marker frame**, smooth height-driven sky gradient, exponential vertical camera tracking + **Game Over zoom-out reveal**, `renderer.compile()` warm-up, DPR capping (`getCappedDevicePixelRatio()`), and full `dispose()`.

**Acceptance criteria:**

- [x] Renders crisp shaded 3D tower slabs in both Day and Night modes with smooth height-based palette transitions.
- [x] Sliced overhang debris tumbles with spin and gravity before fading out inside fixed pool (zero runtime `new THREE.Mesh` during play).
- [x] Zero per-frame `Vector3` / `Color` / `Material` allocations inside `render()`.
- [x] `dispose()` releases every geometry, material, texture, shadow target, and `WebGLRenderer`.

**Verification:**

- [x] Build succeeds: `npm run check`
- [x] Lint clean: `npx eslint src/lib/games/stack-tower/renderer/stack-scene.ts`

**Dependencies:** Task B2

**Files likely touched:**

- `src/lib/games/stack-tower/renderer/stack-scene.ts`

**Estimated scope:** Small (1 file)

---

### Task B4: Stack Tower audio wrapper & progression descriptor

**Description:** Build `src/lib/games/stack-tower/audio/stack-audio.ts` wrapping `platformAudio` (playing `perfect_01..08`, `perfect_max_fever`, `block_expand`, `milestone_10`, `danger_thin`, `new_record`, `drop_place`, `slice_trim`, `miss_fail`, `ui_start`, `bgm_menu`, `bgm_gameplay_chill` ↔ `bgm_gameplay_high` crossfade at floor 20+ or Fever, `bgm_gameover_stinger`, with procedural fallback) and `progression/save.ts` + `scores.ts` (`stackTowerSaveDescriptor`, `schemaVersion: 1`, `GameScoreSubmission` builders) plus unit tests.

**Acceptance criteria:**

- [x] `playPerfect(combo)` maps `combo 1..8` to `perfect_01..08` and `8+` to `perfect_max_fever`.
- [x] `syncGameplayBgm(height, feverActive)` smoothly crossfades `chill` → `high` without restarting an already-playing track.
- [x] `stackTowerSaveDescriptor` validates/migrates corrupted payloads safely to defaults, separates `classic` / `rush` bests, and uses `schemaVersion: 1`.
- [x] Unit tests cover save parsing, merge monotonicity, corruption recovery, and audio cue selection.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/stack-tower/save.test.ts tests/unit/stack-tower/audio.test.ts`

**Dependencies:** Task B1, Task B2

**Files likely touched:**

- `src/lib/games/stack-tower/audio/stack-audio.ts`
- `src/lib/games/stack-tower/progression/save.ts`
- `src/lib/games/stack-tower/progression/scores.ts`
- `tests/unit/stack-tower/save.test.ts`
- `tests/unit/stack-tower/audio.test.ts`

**Estimated scope:** Medium (5 files)

---

### Task B5: Stack Tower `PlayableGame` controller & unboxed Day/Night UI

**Description:** Create `src/lib/games/stack-tower/renderer/stack-ui.ts` (minimal edge-pinned HUD — `BEST`, `HEIGHT`, `SCORE`, `TIME` in Rush, `PERFECT ×N` pill; clean Title overlay with `Classic` / `Rush 60s` + palette mood picker + `PLAY`; Pause overlay; Game Over result card with `Height`, `Score`, `Max Combo`, `Perfect %`, `New Best`, `RETRY [Space/R]`; zero `backdrop-blur-*` over WebGL) and `renderer/stack-game.ts` implementing `PlayableGame` (`FixedStepAccumulator`, blur-on-click, `e.repeat` guard, `touch-action: none`, visibility/blur auto-pause, `runToken` lifecycle, `reportFailure` recovery).

**Acceptance criteria:**

- [ ] Clean mount/start/pause/resume/restart/resize/destroy lifecycle honoring `GameShellControlsBridge` and `ctx.signal`.
- [ ] `Space` / `Enter` / `ArrowDown` / click / tap drops slab immediately with zero artificial delay and never activates focused HUD buttons.
- [ ] Game Over smoothly zooms camera out to showcase full built tower before/alongside result card.
- [ ] Both Day and Night themes are crisp and readable with zero horizontal/vertical overflow at `390×844` and `844×390`.

**Verification:**

- [ ] Build succeeds: `npm run check && npx eslint src/lib/games/stack-tower/`

**Dependencies:** Task B3, Task B4

**Files likely touched:**

- `src/lib/games/stack-tower/renderer/stack-ui.ts`
- `src/lib/games/stack-tower/renderer/stack-game.ts`

**Estimated scope:** Small (2 files)

---

### Task B6: Register Stack Tower 3D, server plugin & store media

**Description:** Wire Stack Tower 3D into `game-catalog.ts`, `client-registry.ts`, `src/lib/server/games/stack-tower-plugin.ts`, `src/lib/server/games/registry.ts`, create `static/thumbnails/stack-tower.svg` + `static/og/stack-tower.png` (`1200×630`), update `ASSET_LICENSES.md`, and add `tests/unit/server/stack-tower-plugin.test.ts` validating `getMinRunDurationMs`, max score formula, mode validation, and state merging.

**Acceptance criteria:**

- [ ] `stack-tower` appears on `/` Hub with distinct card thumbnail, leaderboard tabs (`Classic`, `Rush 60s`), and clean non-neon accent.
- [ ] Server plugin rejects impossible heights/scores/durations and merges `bestHeight*` / `bestScore*` monotonically.
- [ ] Registry parity, SEO/sitemap, and OG tests all pass.

**Verification:**

- [ ] Tests pass: `npm run test:unit -- tests/unit/server/stack-tower-plugin.test.ts tests/unit/platform/client-registry.test.ts tests/unit/platform/sitemap-and-seo.test.ts`
- [ ] Build succeeds: `npm run build && npm run check:chunks`

**Dependencies:** Task B5

**Files likely touched:**

- `src/lib/platform/game-catalog.ts`
- `src/lib/platform/registry/client-registry.ts`
- `src/lib/server/games/stack-tower-plugin.ts`
- `src/lib/server/games/registry.ts`
- `static/thumbnails/stack-tower.svg`
- `static/og/stack-tower.png`
- `ASSET_LICENSES.md`
- `tests/unit/server/stack-tower-plugin.test.ts`

**Estimated scope:** Medium (split assets if diff is large)

---

### Task B7: Stack Tower 3D E2E, visual QA & leak verification

**Description:** Write `tests/e2e/stack-tower/stack-tower.spec.ts` covering Hub launch, guest entry, Classic & Rush gameplay with real keyboard/pointer drops, Pause (`P`) / Restart, Game Over tower reveal, Day/Night themes, mobile portrait (`390×844`) & landscape (`844×390`) DPR check, late audio decode safety, and 5× SPA enter/exit leak check (`?perf=1`). Visually inspect captured screenshots.

**Acceptance criteria:**

- [ ] All Chromium, WebKit, and Mobile Chrome tests pass with zero console/page errors.
- [ ] 5× enter/exit cycle shows flat heap/resource counts and zero lingering WebGL contexts or audio loops.
- [ ] Hub `/` cold load fetches zero Three.js / Stack Tower bytes.

**Verification:**

- [ ] `npm run verify:game -- stack-tower --all-browsers --with-hub`

**Dependencies:** Task B6

**Files likely touched:**

- `tests/e2e/stack-tower/stack-tower.spec.ts`

**Estimated scope:** Small (1 file)

---

### Checkpoint B: After Tasks B1–B7 (Stack Tower 3D Complete)

- [ ] `npm run verify:game -- stack-tower --all-browsers --with-hub` passes
- [ ] `npm run check:chunks` shows zero chunks over `500,000` bytes
- [ ] Update `.agent/memory/decisions.md` and note manual audio/replica-DB checks
- [ ] Review with user before starting Track C

---

## Track C — Ricochet Breaker (Game + Audio)

### Task C1: Transcode & register `static/audio/ricochet-breaker/` pack

**Description:** Convert `dev/stack-tower-and-ricochet-breaker-audio-pack/ricochet-breaker/` WAV masters into flat `.ogg` + Safari `.mp3` pairs using `ffmpeg` (reusing `shared/ui_click`), create `static/audio/ricochet-breaker/manifest.json`, update `static/audio/audio_manifest.json`, `src/lib/platform/audio/manifest.ts`, `ASSET_LICENSES.md`, and `audio-manifest.test.ts`.

**Acceptance criteria:**

- [ ] 4 BGM/stinger tracks (`bgm_menu`, `bgm_gameplay`, `bgm_danger_low`, `bgm_gameover_stinger`) + 24 unique SFX exist as `.ogg` + `.mp3` in `static/audio/ricochet-breaker/`.
- [ ] `bgm_gameplay`, `bgm_danger_low`, `bgm_gameover_stinger`, and `stage_clear` are deferred in `DEFERRED_AUDIO_CUES`.
- [ ] Pack `.ogg` total `<= 450_000` bytes in `PACK_OGG_BUDGET_BYTES['ricochet-breaker']`.
- [ ] `audio-manifest.test.ts` passes with updated `totalFiles`.

**Verification:**

- [ ] Tests pass: `npm run test:unit -- tests/unit/platform/audio-manifest.test.ts`

**Dependencies:** Checkpoint B

**Files likely touched:**

- `static/audio/ricochet-breaker/*` (`.ogg`, `.mp3`, `manifest.json`)
- `static/audio/audio_manifest.json`
- `src/lib/platform/audio/manifest.ts`
- `tests/unit/platform/audio-manifest.test.ts`
- `ASSET_LICENSES.md`

**Estimated scope:** Medium (config/manifest + binary assets)

---

### Task C2: Pure swept collision, 1-bounce aim raycast & row generator

**Description:** Build pure zero-DOM collision and generation modules under `src/lib/games/ricochet-breaker/game/`: `types.ts`, `constants.ts` (`7×9` chamber, ball radius, speed, pool caps, angle clamp `>= 8°`), `collision.ts` (sub-stepped swept circle-vs-AABB with closest-point normal reflection, corner handling, horizontal-loop anti-stall nudge, and exact 1-bounce wall + first-brick aim raycast), `row-generator.ts` (guaranteed `+1` ball orb per row, scaling HP, Armored/Bomb/Laser/Scatter spawn mix), and unit tests.

**Acceptance criteria:**

- [ ] Zero DOM, Canvas, or Svelte imports under `src/lib/games/ricochet-breaker/game/`.
- [ ] Swept collision prevents fast-ball tunneling at `2×` speed and handles corner impacts cleanly.
- [ ] Horizontal-loop guard prevents infinite side-to-side stalling (`|vy|` gently nudged downward after repeated wall bounces).
- [ ] Aim raycast reflects cleanly off left/right/top walls and stops at the first struck brick; dragging below baseline returns `cancelled`.
- [ ] Every generated row guarantees exactly 1 `+1` ball orb and never spawns invalid overlapping columns.

**Verification:**

- [ ] Tests pass: `npm run test:unit -- tests/unit/ricochet-breaker/collision.test.ts`
- [ ] Build succeeds: `npm run check`

**Dependencies:** None (after Checkpoint B)

**Files likely touched:**

- `src/lib/games/ricochet-breaker/game/types.ts`
- `src/lib/games/ricochet-breaker/game/constants.ts`
- `src/lib/games/ricochet-breaker/game/collision.ts`
- `src/lib/games/ricochet-breaker/game/row-generator.ts`
- `tests/unit/ricochet-breaker/collision.test.ts`

**Estimated scope:** Medium (5 files)

---

### Task C3: Pooled Ricochet Breaker simulation & special bricks

**Description:** Implement `src/lib/games/ricochet-breaker/game/simulation.ts` using fixed pre-allocated pools (`MAX_BALLS = 250`, `MAX_PARTICLES = 180`, `MAX_POPUPS = 40`): staggered ball launch, `nextLaunchX` captured on first landed ball, `2×` fast-forward toggle, smooth **Recall** pulling active balls home, **Armored** bricks (extra score/metallic hit flag), **Bomb** bricks (`3×3` blast), **Row/Col Laser** pickups, **Scatter/Deflector** orbs (redirects ball upward), **All-Clear** board bonus, turn combo counter (`20+` / `50+` surge), **Row-7 danger flag**, and Row-8 breach → `game_over`.

**Acceptance criteria:**

- [ ] Zero `.filter()` / array / object allocations inside `step()` during a 100-ball volley.
- [ ] All special interactions (`+1`, laser line, bomb `3×3`, scatter deflect, All-Clear bonus) fire clean event flags for audio/VFX.
- [ ] Smooth recall brings every remaining ball cleanly to `nextLaunchX` and advances the turn without dropping pending balls.
- [ ] Unit tests prove turn completion, bomb chain, laser pierce, All-Clear bonus, danger trigger, and game-over breach.

**Verification:**

- [ ] Tests pass: `npm run test:unit -- tests/unit/ricochet-breaker/simulation.test.ts`

**Dependencies:** Task C2

**Files likely touched:**

- `src/lib/games/ricochet-breaker/game/simulation.ts`
- `tests/unit/ricochet-breaker/simulation.test.ts`

**Estimated scope:** Small (2 files)

---

### Task C4: Ricochet audio wrapper (voice-throttled) & progression descriptor

**Description:** Build `src/lib/games/ricochet-breaker/audio/ricochet-audio.ts` wrapping `platformAudio` with **strict per-cue voice throttling** (`brick_hit_01..08` capped at `<= 14` hits/sec, `wall_bounce` & `launch_ball_tick` throttled so 100-ball storms never clip!), combo surge, special pickup SFX, urgent `bgm_gameplay` ↔ `bgm_danger_low` crossfade when bricks enter bottom 2 warning rows, `bgm_gameover_stinger`, and procedural fallback; plus `progression/save.ts` + `scores.ts` (`ricochetBreakerSaveDescriptor`, `schemaVersion: 1`) and unit tests.

**Acceptance criteria:**

- [ ] Rapid 100-ball simulated collisions never trigger more than 1 `brick_hit` per `65 ms`.
- [ ] Danger state cleanly switches `bgm_gameplay` → `bgm_danger_low` and back when danger rows are cleared.
- [ ] `ricochetBreakerSaveDescriptor` validates/recovers corrupted saves, persists `bestTurn`, `bestScore`, `bestMaxBalls`, and totals.

**Verification:**

- [ ] Tests pass: `npm run test:unit -- tests/unit/ricochet-breaker/save.test.ts tests/unit/ricochet-breaker/audio.test.ts`

**Dependencies:** Task C1, Task C3

**Files likely touched:**

- `src/lib/games/ricochet-breaker/audio/ricochet-audio.ts`
- `src/lib/games/ricochet-breaker/progression/save.ts`
- `src/lib/games/ricochet-breaker/progression/scores.ts`
- `tests/unit/ricochet-breaker/save.test.ts`
- `tests/unit/ricochet-breaker/audio.test.ts`

**Estimated scope:** Medium (5 files)

---

### Task C5: HiDPI Canvas 2D renderer, HUD & `PlayableGame` controller

**Description:** Implement `renderer/ricochet-canvas.ts` (using `observeCanvasViewport`, Day/Night `--ka-*` architectural palettes, cached gradients, batched bricks with HP-tier colors & corner rivets for Armored, 1-frame white hit-flash + micro-scale punch, tapered ball trails, laser beam flash, glowing `+1`/Laser/Scatter orbs, pulsing Row-7 danger bar, 1-bounce raycast aim dots, live `nextLaunchX` landing ring), `renderer/ricochet-ui.ts` (unboxed HUD: `TURN`, `BEST`, `SCORE`, `BALLS`, `2×`/`Recall` pills, Title, Pause, Result), and `renderer/ricochet-game.ts` (`PlayableGame` with drag-cancel aim, touch support, `Space` fast-forward, visibility/blur pause, zero-GC rAF loop).

**Acceptance criteria:**

- [ ] Crisp HiDPI scaling across desktop (`<= 2`) and mobile (`<= 1.5`) in portrait (`390×844`) and landscape (`844×390`).
- [ ] Dragging below the launch baseline shows clear cancel state and releases without firing.
- [ ] Zero per-frame `CanvasGradient` / `Path2D` / object allocations inside `render()`.
- [ ] Both Day and Night themes are sharp, restrained, and readable.

**Verification:**

- [ ] Build succeeds: `npm run check && npx eslint src/lib/games/ricochet-breaker/`

**Dependencies:** Task C3, Task C4

**Files likely touched:**

- `src/lib/games/ricochet-breaker/renderer/ricochet-canvas.ts`
- `src/lib/games/ricochet-breaker/renderer/ricochet-ui.ts`
- `src/lib/games/ricochet-breaker/renderer/ricochet-game.ts`

**Estimated scope:** Medium (3 files)

---

### Task C6: Register Ricochet Breaker, server plugin & store media

**Description:** Wire Ricochet Breaker into `game-catalog.ts`, `client-registry.ts`, `src/lib/server/games/ricochet-breaker-plugin.ts`, `src/lib/server/games/registry.ts`, create `static/thumbnails/ricochet-breaker.svg` + `static/og/ricochet-breaker.png` (`1200×630`), update `ASSET_LICENSES.md`, and add `tests/unit/server/ricochet-breaker-plugin.test.ts`.

**Acceptance criteria:**

- [ ] `ricochet-breaker` appears on `/` Hub with distinct card thumbnail, leaderboard (`Endless`), and clean non-neon accent.
- [ ] Server plugin enforces `getMinRunDurationMs`, bounded `maxBalls` & `score`, and monotonic merges.
- [ ] Registry parity, SEO/sitemap, and OG tests all pass.

**Verification:**

- [ ] Tests pass: `npm run test:unit -- tests/unit/server/ricochet-breaker-plugin.test.ts tests/unit/platform/client-registry.test.ts tests/unit/platform/sitemap-and-seo.test.ts`
- [ ] Build succeeds: `npm run build && npm run check:chunks`

**Dependencies:** Task C5

**Files likely touched:**

- `src/lib/platform/game-catalog.ts`
- `src/lib/platform/registry/client-registry.ts`
- `src/lib/server/games/ricochet-breaker-plugin.ts`
- `src/lib/server/games/registry.ts`
- `static/thumbnails/ricochet-breaker.svg`
- `static/og/ricochet-breaker.png`
- `ASSET_LICENSES.md`
- `tests/unit/server/ricochet-breaker-plugin.test.ts`

**Estimated scope:** Medium

---

### Task C7: Ricochet Breaker E2E, visual QA & leak verification

**Description:** Write `tests/e2e/ricochet-breaker/ricochet-breaker.spec.ts` covering Hub launch, guest entry, drag aim + cancel + fire, fast-forward (`2×`) + recall, Pause (`P`) / Restart, Day/Night themes, mobile portrait & landscape DPR, late audio decode safety, and 5× SPA enter/exit leak check (`?perf=1`). Visually inspect screenshots.

**Acceptance criteria:**

- [ ] All Chromium, WebKit, and Mobile Chrome tests pass with zero console/page errors.
- [ ] 5× enter/exit cycle shows flat heap/resource counts and zero lingering audio loops or RAF handles.
- [ ] Full repo `npm run verify` passes with zero errors and chunks under `500,000` bytes.

**Verification:**

- [ ] `npm run verify:game -- ricochet-breaker --all-browsers --with-hub`
- [ ] `npm run verify`

**Dependencies:** Task C6

**Files likely touched:**

- `tests/e2e/ricochet-breaker/ricochet-breaker.spec.ts`

**Estimated scope:** Small (1 file)

---

### Checkpoint C: Final (All 3 Tracks Complete)

- [ ] `npm run verify` passes across the whole repository
- [ ] All 3 audio packs pass `audio-manifest.test.ts` with `.ogg` + `.mp3` pairs under explicit budgets
- [ ] `.agent/memory/decisions.md` and `.agent/memory/known-issues.md` updated
- [ ] Exact verification results reported (incl. any manual audio/DB checks still pending)
