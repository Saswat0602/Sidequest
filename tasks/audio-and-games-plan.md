# Implementation Plan: Space Waves Audio, Stack Tower 3D & Ricochet Breaker

**Tracks (Execution Order):**

1. **Track A — Space Waves Audio Integration** (`dev/space-waves-audio-pack/` → `static/audio/space-waves/`)
2. **Track B — Stack Tower 3D (Game + Audio)** (`dev/16 Browser Game Concepts — Playable Demo Hub.html` L3504–3709 + `dev/stack-tower-and-ricochet-breaker-audio-pack/stack-tower/`)
3. **Track C — Ricochet Breaker (Game + Audio)** (`dev/16 Browser Game Concepts — Playable Demo Hub.html` L2471–2746 + `dev/stack-tower-and-ricochet-breaker-audio-pack/ricochet-breaker/`)

**Task List Target:** [`tasks/audio-and-games-todo.md`](./audio-and-games-todo.md)  
_(Does NOT overwrite [`tasks/plan.md`](./plan.md) / [`tasks/todo.md`](./todo.md), which still contain 8 unchecked Nebula Dash tasks.)_

**Status:** Plan only — zero source code modified. **Commit rule:** 1 task = 1 local commit (`git commit --only ...`), **no push**.

---

## Overview

This plan integrates three real WAV audio packs already placed in `dev/` into Side Quest's standard `platformAudio` pipeline (`static/audio/<pack>/*.ogg` + Safari `.mp3` fallback + per-pack `manifest.json` + combined `audio_manifest.json`), upgrades **Space Waves** from procedural synth audio to its 6 gapless world-specific EDM/synthwave loops + arcade SFX, and builds two full production games following Side Quest's multi-game isolation rules: **Stack Tower 3D** (Vanilla Three.js `OrthographicCamera` 3D) and **Ricochet Breaker** (HiDPI Canvas 2D with pooled swept physics).

---

## Dependency Graph

```text
Audio Pack Audit & ffmpeg (.ogg + .mp3) Pipeline [Existing /opt/homebrew/bin/ffmpeg]
  │
  ├── Track A: Space Waves Audio
  │     A1: Transcode & register static/audio/space-waves/ + manifests + ASSET_LICENSES
  │     A2: Upgrade SpaceWavesSoundEngine (platformAudio + fallback + skip synth BGM)
  │     A3: Wire world BGM, slide loop, star coin, race/shop/wheel/checkpoint SFX
  │     └── Checkpoint A (verify:game -- space-waves + audio tests)
  │
  ├── Track B: Stack Tower 3D (Game + Audio)
  │     B1: Transcode & register static/audio/stack-tower/ + manifests
  │     B2: Pure simulation (types, constants, palettes, slice/perfect/regrow/Rush 60s)
  │     B3: Three.js isometric scene (shared BoxGeometry, debris pool, halo, dispose())
  │     B4: Audio wrapper (perfect_01..08, chill/high crossfade) + save descriptor
  │     B5: PlayableGame controller & unboxed Day/Night HUD / Title / Pause / Result
  │     B6: Platform registry, server plugin, thumbnail, OG image, ASSET_LICENSES
  │     └── Checkpoint B (verify:game -- stack-tower --all-browsers --with-hub + 5x leak)
  │
  └── Track C: Ricochet Breaker (Game + Audio)
        C1: Transcode & register static/audio/ricochet-breaker/ + manifests
        C2: Pure swept collision, 1-bounce raycast aim, horizontal-loop guard & row gen
        C3: Pooled simulation (250 balls, armor/laser/bomb/scatter, recall, all-clear)
        C4: Audio wrapper (brick_hit_01..08 w/ voice cap, danger BGM shift) + save descriptor
        C5: HiDPI Canvas 2D renderer, HUD, drag-cancel aim & PlayableGame controller
        C6: Platform registry, server plugin, thumbnail, OG image, ASSET_LICENSES
        └── Checkpoint C (verify:game -- ricochet-breaker --all-browsers --with-hub + 5x leak)
```

---

## Audio Pack Audit & Architecture Decisions

### Critical Side Quest Audio Rules (Discovered in Repo)

1. **`.ogg` + `.mp3` pairs required (NOT `.m4a`):** The conversion scripts inside `dev/` emit `.ogg + .m4a`, whereas Side Quest's [`tests/unit/platform/audio-manifest.test.ts`](../tests/unit/platform/audio-manifest.test.ts) strictly requires **`.ogg` + Safari `.mp3`** with identical base names inside a **flat directory** `static/audio/<pack>/`. We have `/opt/homebrew/bin/ffmpeg` available to produce `.ogg` (`libvorbis`, mono/stereo trimmed to budget) + `.mp3` (`libmp3lame`) directly.
2. **Route everything through `platformAudio`:** Do **not** drop in `dev/space-waves-audio-pack/code/SoundEngine.ts`. Routing through [`src/lib/platform/audio/audio-engine.ts`](../src/lib/platform/audio/audio-engine.ts) preserves global mute, visibility silence, gesture unlock, late-decode cancellation on exit, and `releasePack()` cleanup.
3. **Deduplicate cues already in `static/audio/shared/`:** Avoid duplicating generic UI sounds that already exist across the platform (`ui_hover`, `ui_click`, `ui_back`, `error_buzz`, `countdown_321`, `countdown_go`) unless a distinct arcade timbre is requested — saves pack weight and keeps portal UI cohesive.
4. **Pack Byte Budgets (`PACK_OGG_BUDGET_BYTES`):** Default budget in `audio-manifest.test.ts` is `160_000` bytes (`nebula-dash` has `850_000`). Because these 3 packs include 4–6 looping stereo BGM tracks plus 18–25 SFX each, we will encode BGM at clean compact bitrates (e.g. mono or joint-stereo `libvorbis` `-q:a 1`–`2` / `48–64k`, SFX `-q:a 2`–`3` mono where appropriate) and set explicit per-pack ceilings in `PACK_OGG_BUDGET_BYTES` (estimated targets below, finalized after ffmpeg pass).
5. **Defer non-menu cues (`DEFERRED_AUDIO_CUES`):** Keep cold-launch preload tiny by putting gameplay BGM tracks, stingers, and rare SFX in `DEFERRED_AUDIO_CUES` inside [`src/lib/platform/audio/manifest.ts`](../src/lib/platform/audio/manifest.ts).

### Pack-by-Pack Cue Mapping

#### Track A — `space-waves` (from `dev/space-waves-audio-pack/`)

- **6 BGM Loops (gapless WAV masters → `.ogg` + `.mp3`, all in `DEFERRED_AUDIO_CUES` except menu if desired):**
  - `bgm_menu_horizon` (`116 BPM`, `16.55s`) — Dashboard / Skin / Shop / Gift / Settings
  - `bgm_w1_neon_pulse` (`128 BPM`, `15.00s`) — World 1 (Deep Space)
  - `bgm_w2_cyber_grid` (`132 BPM`, `14.55s`) — World 2 (Neon Grid)
  - `bgm_w3_lava_core` (`138 BPM`, `13.91s`) — World 3 (Lava Core)
  - `bgm_sp_singularity` (`144 BPM`, `13.33s`) — Special World (Singularity)
  - `bgm_race_overdrive` (`136 BPM`, `14.12s`) — Race & Endless modes
- **16 Unique Gameplay SFX** (reusing `shared` for `ui_hover`, `ui_click`, `ui_back`, `error_buzz`, `countdown_321`, `countdown_go`):
  - Core: `tap_up`, `tap_down`, `slide_loop` (`loop: true`), `crash_shatter`, `level_win`
  - Pickups: `diamond_pickup`, `star_coin`
  - Practice: `checkpoint_place`, `checkpoint_undo`
  - Race: `race_rival_crash`, `race_finish_1st`
  - UI/Meta: `shop_unlock`, `wheel_tick`
  - Speed/Mode Portals: `portal_speed_up` (wire to Endless speed ramp steps!), `portal_speed_down` & `portal_wave_mode` (include or defer until speed/mini portals ship — **see Open Questions**).
- **Target `.ogg` budget:** `<= 650_000` bytes (~650 KB for 6 BGM + 14–16 SFX).
- **Existing `SpaceWavesSoundEngine` changes:** Keep procedural synth fallback only when `platformAudio.play(...)` returns `false`, skip `tickBgm()` synth tones when real BGM is playing (visual BPM pulse in `pixi-scene.ts` remains synced to `elapsedLevelTime`), swap `starCoin` line 547 from `playDiamond()` → `playStarCoin()`, and wire `slide_loop` via `platformAudio.playLoop` / `stopLoop`.

#### Track B — `stack-tower` (from `dev/stack-tower-and-ricochet-breaker-audio-pack/stack-tower/`)

- **4 BGM / Stinger Tracks:**
  - `bgm_menu` (`100 BPM`, `19.20s`, `loop: true`) — Title / Mode Select / Pause
  - `bgm_gameplay_chill` (`112 BPM`, `17.14s`, `loop: true`) — Floors 1–19
  - `bgm_gameplay_high` (`118 BPM`, `16.27s`, `loop: true`) — Floor 20+ or Fever (`8+` Perfect streak) crossfade
  - `bgm_gameover_stinger` (`3.10s`, `loop: false`) — Tower collapse / run end
- **17 Unique SFX** (reusing `shared/ui_click`):
  - `drop_place`, `slice_trim`, `miss_fail`, `ui_start`
  - `perfect_01` .. `perfect_08` (musical ascending scale for consecutive Perfects!)
  - `perfect_max_fever` (`8+` streak Fever activation)
  - `block_expand` (streak regrow bonus at `3+` Perfects)
  - `milestone_10` (every 10 floors)
  - `danger_thin` (remaining slab `< 25%` of base width)
  - `new_record` (crossing previous `bestHeight` line in-run!)
- **Target `.ogg` budget:** `<= 450_000` bytes (~450 KB).

#### Track C — `ricochet-breaker` (from `dev/stack-tower-and-ricochet-breaker-audio-pack/ricochet-breaker/`)

- **4 BGM / Stinger Tracks:**
  - `bgm_menu` (`108 BPM`, `17.78s`, `loop: true`) — Title / Pause
  - `bgm_gameplay` (`124 BPM`, `15.48s`, `loop: true`) — Standard turn play
  - `bgm_danger_low` (`132 BPM`, `14.55s`, `loop: true`) — Urgent swap when any brick enters bottom 2 warning rows
  - `bgm_gameover_stinger` (`3.00s`, `loop: false`) — Breach / run over
- **24 Unique SFX** (reusing `shared/ui_click`):
  - Aim & Fire: `aim_tick`, `launch_volley`, `launch_ball_tick` (throttled!)
  - Impacts: `wall_bounce`, `brick_hit_01` .. `brick_hit_08` (combo pitch steps, **strictly rate-limited <= 14 voices/sec!**), `brick_break`, `brick_armor_hit`
  - Pickups & Specials: `plus_ball_pickup`, `powerup_laser_row`, `powerup_bomb_blast`, `powerup_scatter` (deflector/split orb!)
  - Milestones & Flow: `combo_surge` (20+ / 50+ turn ricochet combo), `fast_forward` (2× speed toggle), `balls_recall`, `row_descend`, `danger_alert`, `stage_clear` (All-Clear board bonus!)
- **Target `.ogg` budget:** `<= 450_000` bytes (~450 KB).

---

## Architecture Decisions

- **Stack Tower 3D uses Vanilla Three.js** (`engine: 'three'`, Rule 06): true `OrthographicCamera` isometric 3D, `1` Hemisphere + `1` Directional light (shadow `<= 1024`, disabled on mobile/low preset), `1` shared `BoxGeometry(1, 1, 1)`, pooled debris meshes (`MAX_DEBRIS = 24`), `renderer.compile()` warm-up, DPR cap via `getCappedDevicePixelRatio()`, full disposal on unmount.
- **Stack Tower 3D Modes & Mechanics:** **Classic** (endless) + **Rush 60s** (timed sprint); Perfect snap (`PERFECT_EPSILON = 0.11`), `3+` streak regrow (`+0.12` capped at `baseSize`), `8+` Fever highlight + `bgm_gameplay_high` crossfade, **in-world Best Height marker line** (`new_record` chime when crossed!), zoom-out tower reveal on Game Over, Day/Night palettes (**Dawn**, **Harbor**, **Amber**, **Nocturne**).
- **Ricochet Breaker uses HiDPI Canvas 2D** (`engine: 'canvas2d'`, Rule 04): `observeCanvasViewport` (`7 cols × 9 rows` logical chamber), zero per-frame allocations, pre-allocated pools (`MAX_BALLS = 250`, `MAX_PARTICLES = 180`, `MAX_POPUPS = 40`), sub-stepped swept circle-vs-AABB collision with closest-point normal + horizontal-loop anti-stall nudge, true 1-bounce wall + first-brick aim raycast (drag below baseline to cancel), `nextLaunchX` live landing marker.
- **Ricochet Breaker Bricks & Pickups:** Standard HP bricks, **Armored** bricks (corner rivets, bonus score), **`+1` Ball orb** (guaranteed 1/row), **Row/Col Laser pickup**, **Bomb brick** (`3×3` blast), **Scatter/Deflector orb** (bounces ball into random upward angle + sparks, matching `powerup_scatter`), **All-Clear bonus** (`stage_clear` + score burst when board empties!).
- **Persistence & Anti-Cheat (Both New Games):** `schemaVersion: 1` descriptors using `createAccountStateController` (guest `sessionStorage`, signed-in MongoDB), single-use HMAC `runToken` validation in `src/lib/server/games/<slug>-plugin.ts` with `getMinRunDurationMs` and bounded scores/counters.
- **Audio Manifest Hygiene:** Keep `audio-manifest.test.ts` 100% green by matching `AUDIO_PACK_CUES`, `ACTIVE_AUDIO_PACKS`, `static/audio/<pack>/manifest.json`, `static/audio/audio_manifest.json`, exact `totalFiles`, and `PACK_OGG_BUDGET_BYTES`.
- **Keep `check:chunks` green:** Lazy `() => import(...)` in `client-registry.ts`; Hub `/` never downloads Three.js or game audio buffers.

---

## Risks and Mitigations

| Risk                                                                           | Impact | Mitigation                                                                                                                                             |
| ------------------------------------------------------------------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `.ogg` pack sizes exceed 160 KB default budget in `audio-manifest.test.ts`     | Med    | Encode BGM cleanly at ~48–64k Vorbis + SFX mono; record realistic per-pack caps in `PACK_OGG_BUDGET_BYTES` (same pattern as `nebula-dash: 850_000`).   |
| MP3 Safari fallbacks have encoder padding at loop boundaries                   | Low    | `.ogg` is primary for gapless loops in Chrome/Firefox/Edge/modern Safari; `.mp3` stays strictly as fallback satisfying `audio-manifest.test.ts`.       |
| 100-ball volley in Ricochet Breaker clips/distorts audio with `brick_hit` spam | High   | Enforce strict per-cue throttle (`>= 65 ms` gap / max ~14 voices/sec) and cap simultaneous active SFX voices in `ricochet-audio.ts`.                   |
| Three.js chunk/WebGL leaks in Stack Tower 3D                                   | High   | Reuse 1 `BoxGeometry`, dispose all materials/geometries/shadow targets/`WebGLRenderer` in `destroy()`, verify 5× SPA enter/exit leak test.            |
| `portal_speed_down` / `portal_wave_mode` in Space Waves pack have no portals   | Low    | Confirm whether to drop those 2 unused WAVs or keep them deferred until speed/mini portals ship (avoid dead code).                                     |
| Ball tunneling or infinite horizontal bounce in Ricochet Breaker               | High   | Sub-stepped swept circle-vs-AABB + horizontal-loop anti-stall `vy` nudge + unit tests covering flat angles & corner impacts.                           |
| Space Waves procedural `tickBgm()` clashes with real `.ogg` BGM                | Med    | Gate `tickBgm()` behind `!platformAudio.isBgmActive()` (or music-loaded flag) while keeping visual BPM rim pulse driven by `elapsedLevelTime` & BPM. |

---

## Open Questions (Confirm Before Starting A1)

1. **Unused Space Waves portal SFX (`portal_speed_down`, `portal_wave_mode`):** Drop them from `static/audio/space-waves/` until portal gameplay exists (leaner pack), or keep them pre-registered as deferred cues?
2. **Duplicate UI cues (`ui_hover`, `ui_click`, `ui_back`, `ui_error`, `countdown_*`):** Reuse Side Quest's `static/audio/shared/` (recommended — leaner & consistent), or override with each pack's custom WAVs?
3. **Hub accent presets:** Reuse existing presets (`indigo` for Stack Tower 3D, `forest` for Ricochet Breaker) or add 2 new restrained non-neon presets (`plum`, `bronze`) to `GAME_ACCENT_PRESETS`?
4. **Audio pack license provenance for `ASSET_LICENSES.md`:** Confirm how to credit the 3 packs in `dev/` (e.g., "Project-owned generated WAV masters in `dev/`").
