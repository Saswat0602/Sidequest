# Implementation Plan: Flip Slice (`flip-slice`)

> **Source kit:** [`dev/torque-trials-and-flip-slice-complete-kit/`](../dev/torque-trials-and-flip-slice-complete-kit/) (`flip-slice/spec/PHYSICS_AND_GAME_DESIGN.md`, `blades-and-levels.json`, `flip-slice.types.ts`, **29 SVGs**, **24 WAV audio files**).
>
> **Task checklist:** [`tasks/flip-slice-todo.md`](./flip-slice-todo.md)

## Overview

Build **Flip Slice** (`/games/flip-slice`) as a production-grade _Slice Master_-style one-button angular-momentum blade arcade game in Side Quest, faithfully implementing the provided kit's **3-point blade rigid-body physics**, **29 pre-baked vector assets** (verified zero `<filter>`, zero `<text>`, zero `Orbitron`), **24-cue audio pack** (4 BGM + 20 SFX converted to `.ogg` + `.mp3`), **6 unlockable blades**, **6 target types**, **5 platforms/hazards**, **Fever Overdrive**, **Multiplier Gates**, **Finish Bonus Tower**, **12 handcrafted stages**, and **seeded Endless mode**.

## Architecture Decisions

- **Engine: HTML5 `<canvas>` 2D (`engine: 'canvas2d'`)** — Zero new npm dependencies. Fast cold load (`<< 500 kB`), crisp DPR scaling (`<= 2` desktop / `<= 1.5` mobile), and **one-time boot SVG-to-OffscreenCanvas/bitmap baking** for all 29 kit SVGs (zero raw SVG parsing per frame!).
- **Fixed-Timestep Physics (`60 Hz`):** Outer `FixedStepAccumulator` (`FIXED_DT = 1/60`, `MAX_FRAME_DT = 0.05` from `#lib/platform/loop.js`) with **swept line-segment blade intersection** between `(prevTip, prevBase)` and `(currTip, currBase)`.
- **Authentic 3-Point Blade Physics (from Kit Spec):**
  - `tipLocalY = -bladeLength * 0.55` (pierces targets, sticks upright in `landing_pad` & `finish_bonus_tower`).
  - **Cutting Edge** (right-side normal): cleaves targets cleanly when facing motion.
  - `handleLocalY = +bladeLength * 0.45` (blunt butt): bounces/tumbles off solid pads (`restitution = 0.48`) instead of sticking — unless **Fever Mode** is active (360° plasma edge!).
  - Exact constants from `blades-and-levels.json`: `baseGravity = 1650`, `tapCooldownSec = 0.09`, `hitStopDurationSec = 0.038` (**buffer taps during hit-stop!**), `comboWindowSec = 1.2`, `feverPerSlice = 0.14`, `feverDurationSec = 6.5`, `armorPierceMinAngularVel = 12.0`.
- **Imperative Runtime (`kind: 'imperative'`)** — Mirrors `ricochet-breaker` mounted via `<GameShell>` on `/games/flip-slice`.
- **Pure Simulation Boundary (`src/lib/games/flip-slice/game/`)** — Zero DOM, Canvas, Svelte, or `window` imports.
- **Zero Per-Frame Heap Allocations** — Fixed pools for split halves (`48`), slash arc/sparks (`96`), coin pops (`24`), and floating score popups (`24`).
- **Audio Conversion Convention (Matching Side Quest):** Convert the 24 kit WAVs straight into `static/audio/flip-slice/` as **`.ogg` (primary Vorbis/Opus) + `.mp3` (fallback)** using installed `/opt/homebrew/bin/ffmpeg` (do NOT run `convert-to-ogg.sh` in-place inside `dev/` which leaves `.m4a` files). Register in `src/lib/platform/audio/manifest.ts` and `static/audio/audio_manifest.json`, with looping BGMs (`bgm_menu`, `bgm_gameplay_flow`, `bgm_fever_overdrive`) in `DEFERRED_AUDIO_CUES`.
- **Server-Authoritative Persistence & Anti-Cheat:** Versioned `FlipSliceSaveV1` matching kit `flip-slice.types.ts` (`coins`, `highestStage`, `bestScore`, `equippedBlade`, `unlockedBlades`, `settings`), account-scoped via `GameSaveDescriptor`, plus `src/lib/server/games/flip-slice-plugin.ts` validating `endless` and `campaign` boards (and blade purchases via shared economy helpers where signed in).
- **Visual Direction & Theme Parity:** `GAME_ACCENT_PRESETS.crimson` (`#b92b27` / `#e05a55`), honoring Day (`#f5f5f2`) / Night (`#121211`) `--ka-*` tokens with clean flat 1px hairlines, opaque Armory/Result modals, and zero neon AI-slop.

## Kit Asset Mapping

### 29 SVGs → `src/lib/games/flip-slice/renderer/assets/` (inline strings baked once at boot)

- **6 Blades:** `blade_tactical_tanto`, `blade_twin_sai_kunai`, `blade_cyber_katana`, `blade_crimson_cleaver`, `blade_plasma_scimitar`, `blade_solar_greatsword`
- **6 Targets + 2 Cut Halves:** `target_neon_cube` (`+ half_l`, `half_r`), `target_alloy_cylinder`, `target_crystal_prism`, `target_combo_orb`, `target_armored_core`, `target_coin_stack`
- **5 Platforms & Hazards:** `platform_landing_pad`, `platform_bounce_pad`, `hazard_spike_beam`, `hazard_steel_anvil`, `hazard_laser_barrier`
- **4 Gates / Finish:** `gate_multiplier_x2`, `gate_multiplier_x5`, `gate_multiplier_x10`, `finish_bonus_tower`
- **4 VFX:** `fx_slash_arc`, `fx_slice_flash`, `fx_fever_flame`, `fx_shatter_spark`
- **2 UI Icons:** `ui_combo_badge`, `ui_blade_icon`

_(Audit result: **0** `<filter>` tags, **0** `<text>` tags, **0** `Orbitron` strings across all 29 SVGs.)_

### 24 Audio Cues → `static/audio/flip-slice/` (`.ogg` + `.mp3`)

| Cue                                | Loop | Deferred | Role                                        |
| :--------------------------------- | :--: | :------: | :------------------------------------------ |
| `bgm_menu`                         | Yes  |   Yes    | Dashboard & Armory loop                     |
| `bgm_gameplay_flow`                | Yes  |   Yes    | Stage combat flow loop                      |
| `bgm_fever_overdrive`              | Yes  |   Yes    | Crossfaded Fever Mode loop                  |
| `bgm_shatter_stinger`              |  No  |    No    | Hazard / pit death stinger                  |
| `flip_whoosh_01`, `flip_whoosh_02` |  No  |    No    | Alternating flip impulse whoosh             |
| `slice_clean_01`..`06`             |  No  |    No    | Ascending combo slice chain (`1.2s` window) |
| `slice_crystal`                    |  No  |    No    | High-value crystal prism cleave             |
| `slice_heavy_armor`                |  No  |    No    | Armored core break / clang                  |
| `blade_clang_anvil`                |  No  |    No    | Anvil deflection metallic clang             |
| `blade_stick_pad`                  |  No  |    No    | Clean tip stick into landing pad            |
| `blade_shatter`                    |  No  |    No    | Fatal spike / laser shatter                 |
| `bounce_pad`                       |  No  |    No    | Elastic bumper super launch                 |
| `coin_pickup`                      |  No  |    No    | Coin stack / reward pickup                  |
| `fever_activate`                   |  No  |    No    | 100% Fever ignition                         |
| `gate_pass_x2`, `gate_pass_high`   |  No  |    No    | Multiplier gate pass (`×2` vs `×5/×10`)     |
| `finish_stick_bonus`               |  No  |    No    | Bonus tower slow-mo stick & payout          |
| `ui_equip_blade`                   |  No  |    No    | Blade Armory equip / unlock                 |

## Planned Directory Layout

```text
src/lib/games/flip-slice/
├── game/
│   ├── constants.ts        # Kit physicsConstants, Fever, 3-point offsets & pool caps
│   ├── types.ts            # Adapted flip-slice.types.ts + HUD snapshot & frame events
│   ├── blades.ts           # Exact 6 BladeProfile entries & targetScoring from JSON
│   ├── stages.ts           # 12 handcrafted stages (5 chunk patterns) + Endless generator
│   ├── simulation.ts       # 60 Hz rigid-body 3-pt blade, swept slice, Fever, gates, tower
│   └── rules.ts            # S/A/B/C rank, medals, min run duration & max plausible score
├── progression/
│   ├── save.ts             # FlipSliceSaveV1, parse/merge/extractMetrics, descriptor
│   └── scores.ts           # GameScoreSubmission builders (endless & campaign)
└── renderer/
    ├── assets/svg-sprites.ts # All 29 sanitized kit SVGs baked once to OffscreenCanvas/bitmap
    ├── flip-slice-canvas.ts  # DPR Canvas 2D renderer: parallax, blade, cut-halves, VFX, tower
    ├── flip-slice-audio.ts   # platformAudio director (BGM crossfade, 01..06 combo chain)
    ├── flip-slice-ui.ts      # Floating Dashboard, 12-stage picker, 6-blade Armory, HUD, Results
    └── flip-slice-game.ts    # PlayableGame lifecycle, RAF, tap buffer, blur/visibility hygiene

static/audio/flip-slice/      # 24 .ogg + 24 .mp3 cues (logged in audio_manifest.json & ASSET_LICENSES.md)
static/og/flip-slice.png      # 1200×630 OG card
static/thumbnails/flip-slice.svg
src/lib/server/games/flip-slice-plugin.ts
tests/unit/flip-slice/{simulation,stages,progression}.test.ts
tests/unit/server/flip-slice-plugin.test.ts
tests/e2e/flip-slice/flip-slice.spec.ts
```

## Phases & Milestones

- **Phase 1: Core Physics, Blades & Stages** — Tasks 1–3 (`constants`/`types`/`blades`, 3-point `simulation` + swept collision + Fever/gates/tower, 12 stages + Endless generator)
- **Phase 2: SVG Baker, Audio Conversion & Renderer** — Tasks 4–6 (convert 24 WAVs to `.ogg`+`.mp3` & manifest wiring, bake 29 SVGs + `flip-slice-canvas.ts`, `flip-slice-audio.ts` crossfade & combo chain)
- **Phase 3: Dashboard UI, Persistence & Platform Integration** — Tasks 7–9 (`flip-slice-ui.ts` Dashboard + 6-blade Armory, `save.ts` + `scores.ts` + `flip-slice-plugin.ts`, `flip-slice-game.ts` + platform registries + OG/thumbnail/licenses)
- **Phase 4: E2E Verification & Release Gate** — Tasks 10–11 (Playwright E2E + visual audit + 5× Hub leak check, institutional memory & `npm run verify`)

## Risks and Mitigations

| Risk                                                             | Impact | Mitigation                                                                                                                                        |
| :--------------------------------------------------------------- | :----: | :------------------------------------------------------------------------------------------------------------------------------------------------ |
| Fast-spinning blade skips past thin multiplier gates or coins    |  High  | Swept segment check between `(prevTip, prevBase)` and `(currTip, currBase)` against target/gate AABBs inside `simulation.ts`.                     |
| Hit-stop (`38 ms`) swallows player tap inputs                    |  High  | Pause only physics integration during `hitStopTimer > 0`; keep input tap buffer active and fire immediately when hit-stop expires.                |
| Bundle size bloat from embedding 29 SVG strings in JS chunk      | Medium | Check exact size via `npm run check:chunks` (`< 500,000` bytes). All 29 kit SVGs are tiny geometric vectors; verify chunk stays well below limit. |
| Unfair armored-core bounces frustrating beginners                | Medium | Clearly telegraph Armored Core metallic sheen + show `SPIN FAST / CLEAVER` micro-hint on first clang bounce.                                      |
| Audio manifest mismatch failing `audio-manifest.test.ts`         | Medium | Convert WAVs using exact cue IDs matching both `src/lib/platform/audio/manifest.ts` and `static/audio/audio_manifest.json`.                       |
| Finish tower slow-mo (`0.25×` for `0.6s`) stalling quick retries |  Low   | Allow immediate `R` / Retry click cancellation at any point during slow-mo finish presentation.                                                   |

## Open Questions

1. **Title & Slug Confirmation:** Confirm registering as **`Flip Slice` (`flip-slice`)** matching the kit & demo hub (not "Flipslide").
2. **Build Order:** Build **Torque Trials** first or **Flip Slice** first? (Both kits are complete and ready to go!)
3. **Armory Blade Purchase Verification:** Use local + merged `FlipSliceSaveV1` coin tracking (mirrors `space-waves` skin shop), or also add `validatePurchase` to `flip-slice-plugin.ts` for signed-in server-authoritative purchases? _(Default: add `validatePurchase` for signed-in consistency with Nebula Dash & Shooter.)_
