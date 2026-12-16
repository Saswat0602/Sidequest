# Side Quest — Game #6: Shooter (`shooter`) Task Breakdown

> **Execution Rule:** Work strictly **one phase (and one task) at a time** in dependency order. Do not start Phase `N + 1` until Phase `N`'s Checkpoint passes completely.
> **Completed History:** Phases 1–7 live in [`tasks/archive/phases-1-7-todo.md`](./archive/phases-1-7-todo.md); Phases 8–14 live in [`tasks/archive/phases-8-14-todo.md`](./archive/phases-8-14-todo.md).

---

## Phase 1: Audio Promotion, Manifest Prep & Pure Simulation Core

### Task 1.1: Promote `shooter` Audio Pack & Manifest Parity

**Description:** Move the 13 pre-staged audio cues (`.ogg` + `.mp3` = 26 files) from `dev/audio/shooter/` into `static/audio/shooter/`, create `static/audio/shooter/manifest.json` from the archived manifest tuning, add `'shooter'` to `ACTIVE_AUDIO_PACKS` (`src/lib/platform/audio/manifest.ts`) and `static/audio/audio_manifest.json`, update `ASSET_LICENSES.md`, and update `tests/unit/platform/audio-manifest.test.ts` file-count & `resolveAudioPack('shooter')` assertions.

**Acceptance criteria:**

- [ ] `static/audio/shooter/manifest.json` and `static/audio/audio_manifest.json` contain all 13 `shooter` cues (`bgm_combat` looped + 12 SFX) matching `.ogg` and Safari `.mp3` files on disk.
- [ ] `ACTIVE_AUDIO_PACKS` includes `'shooter'`, and `ASSET_LICENSES.md` documents `static/audio/shooter/` provenance.
- [ ] Total active `.ogg` payload stays `<= 600_000` bytes (~`452 KB` across `63` cues).

**Verification:**

- [ ] Tests pass: `npm run test:unit -- tests/unit/platform/audio-manifest.test.ts tests/unit/platform/audio-engine.test.ts`
- [ ] Build succeeds: `npm run check && npm run lint`
- [ ] Manual check: Verify `du -sk static/audio/shooter` and check `static/audio/shooter/*.ogg` matches `manifest.json` keys 1:1.

**Dependencies:** None

**Files likely touched:**

- `static/audio/shooter/` (13 `.ogg`, 13 `.mp3`, `manifest.json`)
- `static/audio/audio_manifest.json`
- `src/lib/platform/audio/manifest.ts`
- `ASSET_LICENSES.md`
- `tests/unit/platform/audio-manifest.test.ts`

**Estimated scope:** Small (5 config/asset targets)

---

### Task 1.2: Add `gunmetal` Accent Preset, Catalog Stub, Thumbnail & OG Image

**Description:** Extend `GameEngineKind` in `src/lib/platform/game-catalog.ts` with `'pixi'`, add a crisp non-neon editorial `gunmetal` preset to `GAME_ACCENT_PRESETS` (distinct from crimson/forest/cobalt/ochre/indigo), register the `shooter` `GameManifest` initially with `status: 'coming-soon'` so parity tests stay green until Phase 3 runtime activation, add `static/thumbnails/shooter.svg` (400×180), generate `static/og/shooter.png` (1200×630), and record both artwork assets in `ASSET_LICENSES.md`.

**Acceptance criteria:**

- [ ] `GAME_ACCENT_PRESETS` keeps all preset accent colors unique with >= 4.5:1 text contrast on Day/Night cards.
- [ ] `static/thumbnails/shooter.svg` (`20:9` viewBox `400x180`) and `static/og/shooter.png` (`1200x630`) exist and are cataloged in `ASSET_LICENSES.md`.
- [ ] `getGameBySlug('shooter')` resolves cleanly with `audioPack: 'shooter'` and `leaderboard` schema for `warehouse` & `foundry`.

**Verification:**

- [ ] Tests pass: `npm run test:unit -- tests/unit/platform/platform-catalog.test.ts tests/unit/server/sitemap-and-seo.test.ts`
- [ ] Build succeeds: `npm run check && npm run lint`
- [ ] Manual check: Inspect `static/thumbnails/shooter.svg` and `static/og/shooter.png` visually for clean Day/Night legibility.

**Dependencies:** Task 1.1

**Files likely touched:**

- `src/lib/platform/game-catalog.ts`
- `static/thumbnails/shooter.svg`
- `static/og/shooter.png`
- `ASSET_LICENSES.md`
- `tests/unit/platform/platform-catalog.test.ts`

**Estimated scope:** Medium (5 files)

---

### Task 1.3: Define Pure Weapon Ballistics, Enemy Archetypes & Arena Layouts

**Description:** Create `src/lib/games/shooter/game/types.ts`, `weapons.ts`, and `arenas.ts` as pure TypeScript modules (zero DOM/Pixi/Svelte imports) defining the 4 weapons (`pistol`, `smg`, `shotgun`, `railgun`), enemy archetypes (`rusher`, `trooper`, `bruiser`), explosive barrels, pickups (`ammo`, `medkit`), 2 tactical arenas (`warehouse`, `foundry` at `1200x800` world units with AABB cover walls and barrel spawns), and unit tests validating bounds and weapon invariants.

**Acceptance criteria:**

- [ ] All 4 weapons (`pistol` infinite reserve, `smg`, `shotgun`, `railgun`), dodge-roll cooldown/duration, and 3 enemy tiers live cleanly in centralized config objects.
- [ ] Both `warehouse` and `foundry` arenas validate non-overlapping cover walls, walkable player spawn clearance, and barrel placement.
- [ ] Zero DOM, `pixi.js`, or Svelte imports exist inside `src/lib/games/shooter/game/`.

**Verification:**

- [ ] Tests pass: `npm run test:unit -- tests/unit/shooter/weapons-and-arenas.test.ts`
- [ ] Build succeeds: `npm run check && npm run lint`
- [ ] Manual check: Verify `node .agent/scripts/pre-tool-guard.mjs` passes on all new pure simulation modules.

**Dependencies:** None

**Files likely touched:**

- `src/lib/games/shooter/game/types.ts`
- `src/lib/games/shooter/game/weapons.ts`
- `src/lib/games/shooter/game/arenas.ts`
- `tests/unit/shooter/weapons-and-arenas.test.ts`

**Estimated scope:** Medium (4 files)

---

### Task 1.4: Implement Pure 60 Hz Deterministic Simulation & Headless Unit Suite

**Description:** Implement `src/lib/games/shooter/game/collision.ts`, `rules.ts`, and `engine.ts` (`ShooterSimulation`, `<= 450` lines per file) handling circle-vs-AABB cover movement, aim-vector firing, `dry_click` + timed `reload`, `dodge_roll` i-frames, swept `railgun` pierce rays, shotgun spread, barrel chain explosions, wave director progression, pickup drops, per-frame `ShooterEvents`, and isolated `prev`/`curr` entity interpolation snapshots (`ShooterSnapshot`) with deterministic PRNG seeding.

**Acceptance criteria:**

- [ ] Simulation runs deterministically in Node/Vitest at `FIXED_DT = 1/60` (`120` fixed ticks produce identical state across runs given the same seed & inputs).
- [ ] Dodge roll grants i-frames cleanly, empty magazines emit `dryClicked` and trigger reload cleanly, shooting barrels chains explosions (`barrelExploded`), and clearing enemies advances waves (`waveCleared`).
- [ ] Every function stays `<= 75` lines and file size stays `<= 450` lines with zero per-tick scratch collision bugs.

**Verification:**

- [ ] Tests pass: `npm run test:unit -- tests/unit/shooter/simulation.test.ts`
- [ ] Build succeeds: `npm run check && npm run lint`
- [ ] Manual check: Verify barrel chain blast damages nearby enemies and `critKills` increments on railgun/close-shotgun/barrel kills.

**Dependencies:** Task 1.3

**Files likely touched:**

- `src/lib/games/shooter/game/collision.ts`
- `src/lib/games/shooter/game/rules.ts`
- `src/lib/games/shooter/game/engine.ts`
- `tests/unit/shooter/simulation.test.ts`

**Estimated scope:** Medium (4 files)

---

### Checkpoint 1: Audio, Manifest & Headless Simulation Ready

- [ ] `npm run check && npm run lint && npm run test:unit` passes with `0` errors
- [ ] `shooter` audio pack passes `audio-manifest.test.ts` and stays `<= 600_000` active `.ogg` bytes
- [ ] Headless 60 Hz Shooter simulation deterministically clears waves and triggers all weapon/barrel mechanics in Vitest

---

## Phase 2: Progression, Account Sync & Authoritative Anti-Cheat Plugin

### Task 2.1: Versioned Save Descriptor, Hub Metrics & Score Submission Builders

**Description:** Create `src/lib/games/shooter/progression/types.ts` and `save.ts` implementing `SHOOTER_SAVE_SCHEMA_VERSION = 1`, `shooterSaveDescriptor` (`createDefault`, `parse`, `merge`, `summarize`, `extractMetrics`), medal evaluation (`bronze`/`silver`/`gold`), and `createShooterScoreSubmission` (building compact `replay` summary integers and `meta` telemetry cleanly without touching browser globals).

**Acceptance criteria:**

- [ ] `shooterSaveDescriptor` safely sanitizes corrupt payloads, merges per-arena `bestScore`/`bestWave`/`bestKills`/`medal` monotonically across devices, and outputs `UnifiedGameMetrics` for Hub cards.
- [ ] `createShooterScoreSubmission` binds `boardKey` (`warehouse` | `foundry`), `runToken`, score/wave/kill metadata, and compact integer replay summary.
- [ ] Unit tests verify corrupt parsing, monotonic merges, star calculation, and metric extraction.

**Verification:**

- [ ] Tests pass: `npm run test:unit -- tests/unit/shooter/progression.test.ts`
- [ ] Build succeeds: `npm run check && npm run lint`
- [ ] Manual check: Confirm `save.ts` imports zero DOM, Svelte, or `pixi.js` APIs.

**Dependencies:** Task 1.4

**Files likely touched:**

- `src/lib/games/shooter/progression/types.ts`
- `src/lib/games/shooter/progression/save.ts`
- `tests/unit/shooter/progression.test.ts`

**Estimated scope:** Small (3 files)

---

### Task 2.2: Server Anti-Cheat Plugin (`shooter-plugin.ts`) & Plausibility Bounds

**Description:** Implement `src/lib/server/games/shooter-plugin.ts` (`GameServerPlugin` for `shooter`) enforcing `getMinRunDurationMs` (`6_000 ms`), strict integer/range validation on `boardKey`, `value`, `wavesCleared`, `kills`, `critKills <= kills`, `barrelKills <= kills`, `durationMs`, and mathematical upper-bound score validation (`computeShooterMaxPlausibleScore`), plus `reconcileState` from verified `game_scores` and `computeRankingContribution`. Add dedicated server plugin unit tests.

**Acceptance criteria:**

- [ ] `validateScore` accepts legitimate runs with valid `boardKey`/`meta`/`replay` and rejects inflated scores, impossible kill-rates for the run duration, `critKills > kills`, or invalid arena IDs.
- [ ] `reconcileState` restores `highScore`, `bestWave`, and `medal` solely from verified server `game_scores`, blocking client save tampering.
- [ ] `shooter-plugin.ts` contains zero Svelte/browser imports and stays `<= 250` lines.

**Verification:**

- [ ] Tests pass: `npm run test:unit -- tests/unit/server/shooter-plugin.test.ts`
- [ ] Build succeeds: `npm run check && npm run lint`
- [ ] Manual check: Verify global medal points align proportionally with `kerb-racing`, `neon-dash`, `skyhook`, and `pacman`.

**Dependencies:** Task 2.1

**Files likely touched:**

- `src/lib/games/shooter/game/rules.ts` (if shared plausibility formula helper added)
- `src/lib/server/games/shooter-plugin.ts`
- `tests/unit/server/shooter-plugin.test.ts`

**Estimated scope:** Small (3 files)

---

### Checkpoint 2: Progression & Server Anti-Cheat Ready

- [ ] `npm run check && npm run lint && npm run test:unit` passes with `0` errors
- [ ] `shooterServerPlugin` blocks spoofed scores/medals and passes all plausibility boundary unit tests

---

## Phase 3: PixiJS v8 Renderer, HUD/Touch Runtime & Platform Activation

### Task 3.1: PixiJS v8 Arena Renderer, Pooled FX & WebGL Context Recovery

**Description:** Create `src/lib/games/shooter/renderer/pixi-scene.ts` importing `'pixi.js/unsafe-eval'` once before `new Application()`, reusing `getCappedDevicePixelRatio()`, drawing the arena floor grid, AABB tactical cover blocks, explosive barrels, crisp top-down agent/enemy vectors, pooled bullets/muzzle-flashes/railgun-beams/explosion-rings/damage-sparks, Day/Night palette adaptation, trauma camera lerp respecting `prefers-reduced-motion`, `webglcontextlost`/`restored` handling, `getRenderMetrics()`, and full `destroy()` disposal.

**Acceptance criteria:**

- [ ] `ShooterPixiScene` interpolates `prev`/`curr` poses with `alpha`, draws pooled bullets/tracers/particles with zero per-frame allocations, and adapts cleanly between Day & Night CSS themes.
- [ ] `webglcontextlost` pauses gracefully with event callback and `destroy()` calls `app.destroy(true, { children: true, texture: true })`.
- [ ] Module stays `<= 450` lines and passes ESLint/Svelte-check cleanly.

**Verification:**

- [ ] Tests pass: `npm run check && npm run lint`
- [ ] Build succeeds: `npm run build`
- [ ] Manual check: Inspect resource cleanup in `destroy()` for detached canvas context listeners and texture/graphics disposal.

**Dependencies:** Task 1.4

**Files likely touched:**

- `src/lib/games/shooter/renderer/pixi-scene.ts`

**Estimated scope:** Small (1–2 files if theme palette helper split)

---

### Task 3.2: Multi-Input Controller, Tactical HUD Overlays & `touchPresence` Dual-Sticks

**Description:** Implement `src/lib/games/shooter/renderer/shooter-input.ts`, `shooter-hud.ts`, and `shooter-touch.ts` providing unified Desktop (`WASD`/Arrows, mouse world aim + click fire, `Space`/`Shift` roll, `E` reload, `1–4`/`Q`/wheel weapon swap), Gamepad (dual-stick + triggers), and `touchPresence`-gated mobile controls (left move pad + right aim/fire pad + compact Roll/Reload/Swap buttons shown **only** when `touchPresence.active && phase === 'playing'`), plus Day/Night editorial HUD (`shooter-menu`, `shooter-start-btn`, `shooter-arena-*`, `shooter-pause-modal`, `shooter-gameover-modal`, weapon hotbar) and `attachPlaySurfaceGuards`.

**Acceptance criteria:**

- [ ] Zero shortcut conflicts with `<GameShell>` (`P` Pause, `R` Restart, `M` Mute, `F` Fullscreen, `Escape`); every HUD button calls `btn.blur()` on click.
- [ ] Mobile touch controls remain unmounted on `'menu'`, `'paused'`, and `'gameover'`, eliminating mid-tap button layout shifts.
- [ ] Play surface cancels `wheel` (non-passive) and `contextmenu` and sets `touch-action: none; user-select: none`.

**Verification:**

- [ ] Tests pass: `npm run check && npm run lint`
- [ ] Build succeeds: `npm run build`
- [ ] Manual check: Verify every `data-testid` selector cleanly avoids colliding with `GameShell` toolbar buttons.

**Dependencies:** Task 1.4, Task 2.1

**Files likely touched:**

- `src/lib/games/shooter/renderer/shooter-input.ts`
- `src/lib/games/shooter/renderer/shooter-hud.ts`
- `src/lib/games/shooter/renderer/shooter-touch.ts`

**Estimated scope:** Medium (3 files)

---

### Task 3.3: Wire `createShooterGame()` Runtime, Activate Registries & Verify Bundle Isolation

**Description:** Create `src/lib/games/shooter/renderer/shooter-game.ts` (`PlayableGame`: `init`, `start`, `pause`, `resume`, `restart`, `resize`, `destroy`, `FixedStepAccumulator`, `visibilitychange`/`blur` loop suspend, `platformAudio` cues for all 13 audio keys + `setSlowMo`, `authState.requestRunToken('shooter', arenaId)`, `createAccountStateController`, `queueGameScore`, `ctx.notifyStateChange?.()`), register `'shooter'` lazily in `src/lib/platform/registry/client-registry.ts` and `src/lib/server/games/registry.ts`, flip `status: 'playable'` in `game-catalog.ts`, and update `platform-catalog.test.ts`.

**Acceptance criteria:**

- [ ] `shooter` mounts inside `<GameShell>` at `/games/shooter`, drives toolbar Pause/Restart/Mute reactively via `notifyStateChange`, and plays/releases `shooter` audio cleanly on unmount.
- [ ] `npm run build` keeps `pixi.js` completely out of `/` and Canvas2D/Three.js routes (`0` Pixi/Rapier bytes in Hub chunk).
- [ ] All unit tests (`client-registry.test.ts`, `platform-catalog.test.ts`, `audio-manifest.test.ts`, `sitemap-and-seo.test.ts`) pass.

**Verification:**

- [ ] Tests pass: `npm run verify`
- [ ] Build succeeds: `npm run build` (inspect chunk manifest for zero Pixi leakage into `/`)
- [ ] Manual check: Run `wc -l src/lib/games/shooter/**/*.{ts}` to verify every module stays `<= 450` lines.

**Dependencies:** Task 2.2, Task 3.1, Task 3.2

**Files likely touched:**

- `src/lib/games/shooter/renderer/shooter-game.ts`
- `src/lib/platform/registry/client-registry.ts`
- `src/lib/server/games/registry.ts`
- `src/lib/platform/game-catalog.ts`
- `tests/unit/platform/platform-catalog.test.ts`

**Estimated scope:** Medium (5 files)

---

### Checkpoint 3: Playable Game #6 Integrated & Bundle-Clean

- [ ] `npm run format && npm run verify` passes with zero errors or warnings
- [ ] `wc -l src/lib/games/shooter/**/*.ts` confirms every file `<= 450` lines and `0` Pixi leakage onto `/`
- [ ] All 6 catalog games pass unit registry, audio, SEO, and anti-cheat parity tests

---

## Phase 4: Browser E2E, Mobile Touch, Leak Audit & Release Gate

### Task 4.1: Playwright Shooter Gameplay, Lifecycle & Transfer Budget Suites

**Description:** Create `tests/e2e/shooter/shooter.spec.ts` testing `/games/shooter` Hub launch, Guest/Auth gate, arena select (`Warehouse Sector` / `Foundry Yard`), WASD movement + mouse aiming/firing, weapon swap (`1`–`4`), reload (`KeyE`), dodge roll (`Space`), barrel detonation, `KeyP` pause/resume, `KeyR` restart, score sync payload interception, and mobile (`390x844` touch emulation) virtual sticks. Add `'shooter'` to `tests/e2e/shared-shell-lifecycle.spec.ts` and `/games/shooter` transfer budget + zero-Rapier/Three checks in `tests/e2e/hub.spec.ts`.

**Acceptance criteria:**

- [ ] Desktop Chromium, WebKit, and `390x844` Mobile Chrome Playwright tests pass for `/games/shooter`.
- [ ] `shared-shell-lifecycle.spec.ts` passes launch -> active input -> `KeyP` pause -> resume -> restart -> `KeyM` mute -> Hub exit across all 6 playable games.
- [ ] `hub.spec.ts` transfer check verifies `/games/shooter` stays cleanly under budget and downloads `0` bytes of `three` or `rapier2d`.

**Verification:**

- [ ] Tests pass: `MONGODB_URI='' SMTP_HOST='' DISABLED_GAMES='' npx playwright test tests/e2e/shooter/shooter.spec.ts tests/e2e/shared-shell-lifecycle.spec.ts tests/e2e/hub.spec.ts`
- [ ] Build succeeds: `npm run check && npm run lint`
- [ ] Manual check: Verify touch pads do not appear on menu and remain stationary across taps.

**Dependencies:** Checkpoint 3

**Files likely touched:**

- `tests/e2e/shooter/shooter.spec.ts`
- `tests/e2e/shared-shell-lifecycle.spec.ts`
- `tests/e2e/hub.spec.ts`

**Estimated scope:** Small (3 files)

---

### Task 4.2: Final Release Audit (`?perf=1` 5× Leak Check & Memory Ledger Update)

**Description:** Assert 5× repeated `/games/shooter` enter/exit `?perf=1` leak checks in Playwright (`G:`/`T:`/heap return to baseline), inspect full build transfer sizes, document Shooter architectural decisions / lessons in `.agent/memory/decisions.md` and `.agent/memory/known-issues.md`, and run the complete verification gate (`npm run verify` + `npm run test:e2e`).

**Acceptance criteria:**

- [ ] 5× enter/exit `/games/shooter` `?perf=1` check reports zero monotonic growth in GPU resources or JS heap.
- [ ] `npm run format && npm run verify` and full Playwright suite (`tests/e2e/`) pass cleanly after all edits.
- [ ] `.agent/memory/decisions.md` records `'pixi'` lightweight pure-TS + PixiJS pattern cleanly.

**Verification:**

- [ ] Tests pass: `npm run verify && npm run test:e2e`
- [ ] Build succeeds: `npm run build`
- [ ] Manual check: Confirm working tree clean of stray logs/artifacts and inspect 7-point Production Gate checklist in `game-engine/multi_game_web_platform_architecture.md`.

**Dependencies:** Task 4.1

**Files likely touched:**

- `tests/e2e/shooter/shooter.spec.ts`
- `.agent/memory/decisions.md`
- `.agent/memory/known-issues.md`

**Estimated scope:** Small (3 files)

---

### Checkpoint 4: Game #6 (`shooter`) Ship Ready

- [ ] `npm run format && npm run verify` passes cleanly (`0` errors, `0` warnings)
- [ ] Full Playwright E2E suite passes across Chromium, WebKit, and Mobile Chrome
- [ ] 7-point Production Gate verified for `/games/shooter`
