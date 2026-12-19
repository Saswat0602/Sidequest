# Implementation Plan: Game #7 — Nebula Dash (`nebula-dash`)

**Source Specs & Audit Targets:**

- Prototype & Audio Pack: `dev/nebula-dash-all-audio-v2/main.html` (`4,179` lines) + `69` raw `.wav` assets (`17.7 MB` raw across `bgm/`, `ambience/`, `sfx/{abilities,boss,combat,ui,weapons}/`)
- Platform Contracts: [`.agent/rules/01-tech-stack-and-architecture.md`](../.agent/rules/01-tech-stack-and-architecture.md), [`02-game-loop-and-lifecycle.md`](../.agent/rules/02-game-loop-and-lifecycle.md), [`03-performance-and-memory.md`](../.agent/rules/03-performance-and-memory.md), [`05-pixi-rapier2d.md`](../.agent/rules/05-pixi-rapier2d.md), [`07-svelte-ui.md`](../.agent/rules/07-svelte-ui.md), [`08-input-audio-mobile.md`](../.agent/rules/08-input-audio-mobile.md), [`10-security-and-scores.md`](../.agent/rules/10-security-and-scores.md), [`11-assets.md`](../.agent/rules/11-assets.md)
- Skills: [`.agent/skills/add-sidequest-game/SKILL.md`](../.agent/skills/add-sidequest-game/SKILL.md), [`.agent/skills/fix-jitter-lag/SKILL.md`](../.agent/skills/fix-jitter-lag/SKILL.md), [`.agent/skills/integrate-game-audio/SKILL.md`](../.agent/skills/integrate-game-audio/SKILL.md), [`.agent/skills/optimize-assets/SKILL.md`](../.agent/skills/optimize-assets/SKILL.md)

---

## Deep Audit of `dev/nebula-dash-all-audio-v2/` (Bugs, Jitter/Lag Sources & Structural Gaps)

1. **Identity & Relationship to Existing Titles (`neon-dash` vs `space-dash` vs `nebula-dash`)**:
   - `nebula-dash` is an **arcade vertical-scrolling roguelite space combat / bullet-hell shooter** (`3` hot-swappable starfighters: `VX-9 Valkyrie`, `MK-IV Titan`, `SR-7 Spectre`; `3` difficulties: `Veteran`, `Ace Pilot`, `Nightmare`; `6` sectors + Endless void scaling + `3` Capital Bosses incl. 3-phase `Omega Singularity Mothership` with destructible wing turrets & sweeping hyper-lasers; `6` flight power-ups; `9` Hangar Tactical Modules; `7` Engineering Upgrades; `EMP Nova` & `Phase Dash`).
   - Completely distinct from `src/lib/games/neon-dash/` (rhythm platformer), `src/lib/games/shooter/` (top-down twin-stick arena), and `dev/space-dash/main.html` (`SPACE WAVES` lane runner). Onboard as Game #7 under slug `nebula-dash`.

2. **Root Causes of Lag, Jitter & Memory/CPU Spikes in `main.html`**:
   - **Catastrophic `ctx.shadowBlur` Stalls (`L3849–3980`, `4022–4094`)**: Sets `ctx.shadowBlur = 9..24` + `ctx.save()/restore()` on every player bullet, enemy bullet, particle, lightning arc, boss beam, pickup, and ship every frame, forcing per-shape Gaussian blurs that exceed `16.6 ms` under bullet-hell curtains and HiDPI mobile screens.
   - **Missing Render Interpolation (`L4146–4170`) & Idle RAF Spin**: `render()` draws raw step coordinates without `alpha` interpolation (`prev -> curr`), causing micro-stutter on 120/144+ Hz displays, and the loop never suspends on pause, Hangar, menu, blur, or `document.hidden`. Camera shake uses raw per-frame `rand()` inside `render()` with zero frame-rate invariance or reduced-motion gating.
   - **Mid-Loop Array Mutation & GC Allocations (`L2786`, `2822`, `3274`, `3545`, `3770`)**: `destroyEnemy()` calls `this.enemies.splice(idx, 1)` synchronously inside damage/chain-lightning loops, risking skipped/mis-indexed entities when multiple kills trigger in one step; `afterimages`, `lightningArcs`, and `bossBeams` allocate unpooled objects with `.push()`/`splice()`; `updateHUD()` runs at `60 Hz` writing raw `innerHTML` onto `#powerup-strip` and `#perf-monitor`; `velocity *= 0.94` is frame-rate-coupled rather than exponential decay.
   - **Viewport-Coupled Physics & Teleport-Drag Cheat/Bug (`L2198`, `2235–2246`, `3148`)**: Playfield bounds track `window.innerWidth × window.innerHeight` directly, varying bullet density and boss travel across phones vs ultrawides and failing on mobile resize/orientation changes; `pointermove` adds `dx * 1.18` directly to `player.x/y` outside fixed simulation, letting quick flicks teleport past lasers/bullets.
   - **All 69 Audio Assets Stubbed (`L1233–1241`) & 17.7 MB Uncompressed `.wav` Files**: `AudioHooks.emit(...)` only pushes into a debug array; `bgm/` (`12.1 MB`), `ambience/` (`2.6 MB`), and `sfx/` (`2.9 MB`) are uncompressed 44.1 kHz `.wav` files, and `ffmpeg` is not currently installed on `PATH` (Homebrew `/opt/homebrew/bin/brew` is present).
   - **Security, CSP & UX Violations**: Uses `localStorage` (`L2267–2276`, blocked for guest isolation by Rule 10 & `pre-tool-guard.mjs`), external `fonts.googleapis.com` `<link>` (`L7–9`, blocked by strict `script/font-src` CSP), neon gradient/shadow styling + dev `SVG ZIP` exporter UI (`L1202–1223`, `2319–2371`), bottom ship-swap dock prone to accidental mobile thumb taps, `KeyF` collision with `<GameShell>` fullscreen (`P`/`R`/`M`/`F`), zero Gamepad support, and raw `setPointerCapture` without synthetic-pointer guard.

---

## Architecture Decisions

1. **PixiJS v8 GPU Renderer + Pure Deterministic 60 Hz Simulation (`engine: 'pixi'`, Zero Rapier2D Bloat)**:
   - Migrate from slow Canvas 2D + `ctx.shadowBlur` to **PixiJS v8 (`pixi.js/unsafe-eval`)** with zero `@dimforge/rapier2d-compat` dependency.
   - Pre-bake the 19 upgraded vector SVGs + additive radial glow halos once during `init()` into GPU `Texture`s (disposed strictly in `destroy()`), pool projectile/particle/pickup/afterimage sprites (`FixedObjectPool` with zero per-frame allocations), and use `Ticker.system` + `Ticker.shared` explicit `stop()` on pause/menu/hangar/destroy for `0` idle RAF callbacks.
   - Run all gameplay, boss choreography, collision, graze mechanics, and Hangar progression in pure framework-free TypeScript (`src/lib/games/nebula-dash/game/`) using `FixedStepAccumulator` (`FIXED_DT = 1/60`, `MAX_FRAME_DT = 0.05`) and deterministic seeded PRNG (`mulberry32`).

2. **Canonical Fixed-Aspect Playfield (`760 × 920`) Inside Full-Bleed Responsive Atmosphere**:
   - Simulate inside a canonical **`760 × 920`** tactical corridor so bullet curtains, boss beam sweeps, and difficulty balance remain identical across `390x844` mobile, `1280x720` laptop, and ultrawide screens, while rendering edge-to-edge deep-space parallax stars & sector nebula wings across the full canvas with `getCappedDevicePixelRatio()` (`<= 2` desktop, `<= 1.5` mobile).
   - Separate `prev`/`curr` entity interpolation structs (player, enemies, turrets, bullets, pickups) and apply `alpha` interpolation + shortest-angle wrapping (`lerpAngle`) + exponential camera smoothing (`1 - Math.exp(-k * dt)`).
   - Replace mid-loop `enemies.splice()` with marked `alive = false` deferred sweep at end of tick and clamped high-response pointer steering inside fixed `InputFrame`.

3. **Scalable Audio Pack Compression & Per-Pack Budget (`static/audio/nebula-dash/`)**:
   - Compress `dev/nebula-dash-all-audio-v2/` WAVs into `.ogg` (`libvorbis`, mono/compact `22050 Hz` matching `shooter`'s format) + `.mp3` fallback inside `static/audio/nebula-dash/` with split `manifest.json` (`~64` unique cues — routing duplicate `ui_click`/`ui_hover`/`ui_error_locked`/`countdown_beep`/`countdown_go` to `'shared'` — targeting `<= 450 KB` `.ogg` for the full pack).
   - Update `tests/unit/platform/audio-manifest.test.ts` to validate **per-pack `.ogg` budget ceilings** (e.g., `<= 450_000` per game pack and `<= 100_000` for `'shared'`) instead of a hard global sum across all games so the platform scales cleanly to 40+ games while every route stays fast.

4. **Side Quest UX, Keybindings & Anti-Cheat Integrity**:
   - Register distinct non-neon `teal` (`#136F75`) preset in `GAME_ACCENT_PRESETS`, remove dev `SVG ZIP` / `"STUBBED"` copy, adapt UI to Day/Night `--ka-*` tokens (throttled `~20 Hz` DOM diffs via `textContent`, zero hot-loop `innerHTML`), move interactive 1-2-3 hot-swap fighter dock into the **upper HUD** cleanly away from bottom mobile thumb controls, add smooth sector warp transitions + Graze near-miss charging + Sniper lock telegraph + boss destructible turret polish.
   - Preserve `<GameShell>` shortcuts (`P` Pause, `R` Restart, `M` Mute, `F` Fullscreen): bind `T` for Auto-Fire toggle, `WASD`/Arrows/Clamped Drag for flight, `Space`/`Shift` Phase Dash, `E`/`Right Click` EMP Nova, `1`–`3`/`Q`/Wheel for Fighter Swap, full Gamepad support, and `touchPointerState`-gated active-play touch buttons.
   - Persist `NebulaSaveData` via `createAccountStateController` (`sessionStorage` for guests, MongoDB + OCC for signed-in users), issue signed `runToken` per difficulty (`veteran | ace | nightmare`), and enforce authoritative plausibility & 7-int replay checks in `nebulaDashServerPlugin`.

---

## Completed Foundation History

| Phases      | Scope Delivered                                                                                           | Status   | Archive                                                                    |
| :---------- | :-------------------------------------------------------------------------------------------------------- | :------- | :------------------------------------------------------------------------- |
| Phases 1–7  | Core loop harness, Kerb Racing, Ping Pong, Neon Dash, Day/Night tokens, auth & run tokens                 | Complete | [`tasks/archive/phases-1-7-todo.md`](./archive/phases-1-7-todo.md)         |
| Phases 8–14 | Serverless adapter, fail-closed secrets, distributed anti-cheat, GDPR/ops, mobile DPR, Skyhook, Pac-Man   | Complete | [`tasks/archive/phases-8-14-todo.md`](./archive/phases-8-14-todo.md)       |
| Game #6     | Shooter (`shooter`) PixiJS v8 pure-TS simulation, progression, anti-cheat plugin, sprites & full E2E gate | Complete | [`tasks/archive/game-6-shooter-todo.md`](./archive/game-6-shooter-todo.md) |

---

## Task List Index (Detailed Checklists in [`tasks/todo.md`](./todo.md))

### Phase 1: Audio Compression, Catalog Manifest & SVG Art Foundation

- [x] **Task 1.1**: Compress & curate `dev/nebula-dash-all-audio-v2/` into `static/audio/nebula-dash/` (`.ogg` + `.mp3`), update manifests, `ASSET_LICENSES.md` & per-pack `audio-manifest.test.ts` _(M)_
- [x] **Task 1.2**: Add `teal` non-neon `GAME_ACCENT_PRESETS` palette, `nebula-dash` catalog entry (`coming-soon`), SVG thumbnail & `static/og/nebula-dash.png` _(M)_
- [x] **Checkpoint 1**: `npm run check && npm run lint && npm run test:unit`

### Phase 2: Pure 60 Hz Deterministic Simulation (`src/lib/games/nebula-dash/game/`)

- [x] **Task 2.1**: Implement centralized `types.ts`, `catalog.ts`, `sectors.ts`, and zero-GC `pools.ts` + config tests _(M)_
- [ ] **Task 2.2**: Implement deterministic player kinematics (bounded pointer follow, `1 - Math.exp(-k * dt)`), fighter hot-swap, `Phase Dash`, `EMP Nova`, `Graze` & Hangar progression (`player.ts`, `abilities.ts`, `hangar.ts`) + unit tests _(M)_
- [ ] **Task 2.3**: Implement choreographed wave formations, enemy/boss AI, turret destruction, sweeping lasers, deferred kill sweep, `NebulaSimulation` `prev`/`curr` snapshots & `rules.ts` + headless replay suite _(M)_
- [ ] **Checkpoint 2**: `npm run check && npm run lint && npm run test:unit`

### Phase 3: Account Progression & Server Anti-Cheat Plugin

- [ ] **Task 3.1**: Implement `nebula-dash/progression/{types,save}.ts` (`NebulaSaveData`, Hub metrics & 7-int replay submission) + unit tests _(S)_
- [ ] **Task 3.2**: Implement `src/lib/server/games/nebula-dash-plugin.ts` (bounds, replay plausibility & server reconciliation) + plugin unit tests _(S)_
- [ ] **Checkpoint 3**: `npm run check && npm run lint && npm run test:unit`

### Phase 4: PixiJS v8 Zero-Jitter Renderer, Multi-Input, Audio & Platform Activation

- [ ] **Task 4.1**: Upgrade & register pre-baked SVG vector `Texture` atlas + halo glow bank & Day/Night palette (`renderer/sprites.ts`, `renderer/palette.ts`) _(S)_
- [ ] **Task 4.2**: Implement pooled `NebulaPixiScene` (`pixi-scene.ts`, `pixi-layers.ts`) with `alpha` interpolation, capped DPR, WebGL recovery & `Ticker.system` pause safety _(M)_
- [ ] **Task 4.3**: Implement `nebula-input.ts`, throttled HUD + Hangar UI (`nebula-hud.ts`, `nebula-hangar.ts`), & `touchPointerState` active-play controls (`nebula-touch.ts`) _(M)_
- [ ] **Task 4.4**: Wire `createNebulaDashGame()` (`PlayableGame`), dynamic `platformAudio` cues/BGM/ambience, lazy client/server registries, activate `status: 'playable'` & verify bundle isolation _(M)_
- [ ] **Checkpoint 4**: `npm run format && npm run verify`

### Phase 5: Playwright E2E, Mobile Touch, Leak Audit & Full Release Gate

- [ ] **Task 5.1**: Add `tests/e2e/nebula-dash/nebula-dash.spec.ts`, add `'nebula-dash'` to `shared-shell-lifecycle.spec.ts` & transfer budget checks in `hub.spec.ts` _(M)_
- [ ] **Task 5.2**: Execute `?perf=1` `5×` leak stress check, update `.agent/memory/{decisions,known-issues}.md` & run `npm run verify:full` _(S)_
- [ ] **Checkpoint 5**: All unit, build, audit, Chromium/WebKit/Mobile Chrome E2E & leak gates pass cleanly

---

## Risks & Mitigations

| Risk                                                                                       | Impact | Mitigation                                                                                                                                                                            |
| :----------------------------------------------------------------------------------------- | :----- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ffmpeg` absent on `PATH` for `.wav` -> `.ogg`/`.mp3` encoding                             | High   | Request explicit user approval (`pre-tool-guard` rule) to run `brew install ffmpeg` during Task 1.1 before converting `dev/nebula-dash-all-audio-v2/*.wav`                            |
| Decoding `~64` audio buffers (`~117s` audio) inflates startup transfer or heap             | High   | Encode compact mono `22050 Hz` Vorbis (`q2`/`q3`), trim silent tails cleanly, route shared UI cues to `shared`, verify pack `.ogg <= 450 KB` and check `?perf=1` teardown in Task 5.2 |
| Mid-loop enemy `splice` + unpooled lightning/beam arrays cause frame drops or entity skips | High   | Use fixed pre-allocated pools (`FixedObjectPool`) + `alive` bitflags swept once per tick at end of step                                                                               |
| Ultrawide desktop vs `390x844` mobile changes bullet density & anti-cheat determinism      | Medium | Lock simulation to canonical `760 × 920` tactical lane while filling surrounding viewport smoothly with parallax cosmos                                                               |
| `KeyF` / `Escape` collision with `<GameShell>` fullscreen/exit                             | Medium | Rebind Auto-Fire toggle to `KeyT` + HUD button; reserve `P`/`R`/`M`/`F` strictly for `<GameShell>`                                                                                    |

---

## Open Questions (Confirm Before Starting Phase 1)

1. **`ffmpeg` Homebrew Install Approval**: Neither `ffmpeg`, `oggenc`, nor `lame` is installed on this Mac (only `afconvert` + `/opt/homebrew/bin/brew`). Confirm approving `brew install ffmpeg` at the start of Task 1.1 so we can encode `dev/nebula-dash-all-audio-v2/` WAVs into `.ogg` + `.mp3` cleanly.
2. **Engine Selection (`engine: 'pixi'` without Rapier2D)**: Confirm upgrading from raw Canvas 2D (`ctx.shadowBlur`) to **PixiJS v8 + pure TS 60 Hz simulation (`engine: 'pixi'`)** for batched zero-jitter 60/120+ FPS WebGL sprites & glow halos without loading the `~1.3 MB gz` Rapier2D WASM chunk.
3. **Leaderboard Structure (`veteran` / `ace` / `nightmare`) & Naming**: Confirm title **`Nebula Dash`** (`slug: 'nebula-dash'`), distinct `teal` accent (`#136F75`), and 3 difficulty score boards (`veteran`, `ace`, `nightmare`) on `/games/nebula-dash`.
