# Flip Slice (`flip-slice`) — Task Breakdown

Source plan: [`tasks/flip-slice-plan.md`](./flip-slice-plan.md) · Kit: `dev/torque-trials-and-flip-slice-complete-kit/flip-slice/`

Use `npm run verify:game -- flip-slice --unit-only` after inner-loop tasks, `npm run verify:game -- flip-slice` at checkpoints, and `npm run verify:game -- flip-slice --all-browsers --with-hub` at final checkpoint. Commit each completed task locally (no push).

---

## Phase 1: Core Physics, Blades & Stages

### Task 1: Constants, types, 6-blade catalog & target scoring

**Description:** Port the kit's `blades-and-levels.json` physics constants, exact 6 `BladeProfile` definitions, `targetScoring` table, and adapted `flip-slice.types.ts` contracts into pure TypeScript modules under `src/lib/games/flip-slice/game/`.

**Acceptance criteria:**

- [x] Zero DOM, Canvas, or Svelte imports in `game/`.
- [x] `constants.ts` matches kit values (`fixedDt = 1/60`, `baseGravity = 1650`, `tapCooldownSec = 0.09`, `hitStopDurationSec = 0.038`, `comboWindowSec = 1.2`, `feverPerSlice = 0.14`, `feverDurationSec = 6.5`, `armorPierceMinAngularVel = 12.0`, `handleBounceRestitution = 0.48`).
- [x] `blades.ts` includes all 6 blades (`tactical_tanto`, `twin_sai_kunai`, `cyber_katana`, `crimson_cleaver`, `plasma_scimitar`, `solar_greatsword`) and all 6 target scoring defs.

**Verification:**

- [x] `npm run check` passes with zero errors and zero `any` / `@ts-ignore` / `eslint-disable`.

**Dependencies:** None

**Files likely touched:**

- `src/lib/games/flip-slice/game/constants.ts` (new)
- `src/lib/games/flip-slice/game/types.ts` (new)
- `src/lib/games/flip-slice/game/blades.ts` (new)

**Estimated scope:** Small (3 files)

---

### Task 2: 3-point blade simulation, swept slicing, Fever, gates & tower

**Description:** Build `FlipSliceSimulation` with tip/edge/handle rigid-body contacts, swept segment collision `(prevTip, prevBase) -> (currTip, currBase)`, tap buffering across `38 ms` hit-stop, dynamic cut-vector 2-half separation, armored-core clang vs. cleave rules, Fever Overdrive (360° plasma edge, `2×` score), `×2/×5/×10` multiplier gates, Finish Bonus Tower (`0.25×` slow-mo for `0.6s`), zero-GC pools, and `rules.ts` anti-cheat/ranking helpers.

**Acceptance criteria:**

- [x] Tip sticks upright in `landing_pad` & `finish_bonus_tower`; handle bounces/tumbles (`restitution = 0.48`) unless Fever active.
- [x] Armored Core clangs below `12.0 rad/s` on light blades, cleaves cleanly at `>= 12.0 rad/s`, with armor-pierce blades (`crimson_cleaver`, `solar_greatsword`), or during Fever.
- [x] Tap buffered during `38 ms` hit-stop executes cleanly on the first post-hit-stop tick.
- [x] Identical seed + tap sequence yields bit-identical state across 60/120/144 Hz frame accumulation.
- [x] Zero heap allocations inside `step()`; unit tests cover tip stick, handle bounce, swept anti-tunneling, Fever 360° cut, multiplier gates, and bonus tower slow-mo.

**Verification:**

- [x] Tests pass: `npx vitest run tests/unit/flip-slice/simulation.test.ts`

**Dependencies:** Task 1

**Files likely touched:**

- `src/lib/games/flip-slice/game/simulation.ts` (new)
- `src/lib/games/flip-slice/game/rules.ts` (new)
- `tests/unit/flip-slice/simulation.test.ts` (new)

**Estimated scope:** Medium (3 files)

---

### Task 3: 12-stage modular campaign & seeded Endless generator

**Description:** Author `stages.ts` using the kit's 5 modular chunk patterns (Target Stairs, Anvil Canopy, Bounce Shaft, Risky Gate Split, Fever Gauntlet) ending in the segmented Finish Bonus Tower (`×2 → ×10`), producing 12 escalating Campaign stages plus a deterministic Endless chunk stitcher.

**Acceptance criteria:**

- [x] Every stage defines valid `spawn`, ascending targets/hazards/gates, safe clearance gaps around `spike_beam`/`laser_barrier`, and a `finishTower` with `×2..×10` segments.
- [x] Endless generator stitches chunks cleanly with guaranteed reachable pads/targets using `mulberry32`.
- [x] Stage validation test verifies all 12 stages and 25 generated Endless chunks pass clearance & order checks.

**Verification:**

- [x] Tests pass: `npx vitest run tests/unit/flip-slice/stages.test.ts`

**Dependencies:** Task 2

**Files likely touched:**

- `src/lib/games/flip-slice/game/stages.ts` (new)
- `tests/unit/flip-slice/stages.test.ts` (new)

**Estimated scope:** Small (2 files)

---

## Checkpoint: After Tasks 1–3 (Phase 1)

- [x] Simulation & stage unit tests pass
- [x] `npm run check` passes cleanly

---

## Phase 2: Assets, Audio & Canvas 2D Renderer

### Task 4: Convert 24 WAV audio files to `.ogg` + `.mp3` & register manifest

**Description:** Batch-convert the 24 WAV files from `dev/torque-trials-and-flip-slice-complete-kit/flip-slice/{bgm,sfx}/` directly into `static/audio/flip-slice/` as `.ogg` + `.mp3` via `ffmpeg`, add cue metadata to `static/audio/audio_manifest.json` and `src/lib/platform/audio/manifest.ts` (with looping BGMs in `DEFERRED_AUDIO_CUES`), and log provenance in `ASSET_LICENSES.md`.

**Acceptance criteria:**

- [x] All 24 `.ogg` + 24 `.mp3` files exist in `static/audio/flip-slice/` (no `.wav`/`.m4a` committed).
- [x] `audio_manifest.json` and `manifest.ts` match 1:1 with `DEFERRED_AUDIO_CUES` covering `bgm_menu`, `bgm_gameplay_flow`, `bgm_fever_overdrive`.
- [x] `tests/unit/platform/audio-manifest.test.ts` passes cleanly.

**Verification:**

- [x] Tests pass: `npx vitest run tests/unit/platform/audio-manifest.test.ts`

**Dependencies:** None (can run right after Task 1)

**Files likely touched:**

- `static/audio/flip-slice/*` (48 new files)
- `static/audio/audio_manifest.json`
- `src/lib/platform/audio/manifest.ts`
- `ASSET_LICENSES.md`

**Estimated scope:** Small (config + generated assets)

---

### Task 5: Bake all 29 kit SVGs & build Canvas 2D renderer

**Description:** Import/inline the 29 sanitized kit SVGs inside `renderer/assets/svg-sprites.ts`, rasterize them once at boot into offscreen canvases/bitmaps, and build `flip-slice-canvas.ts` rendering parallax architectural backdrop (Day & Night `--ka-*` aware), rotating blades, `fx_slash_arc` + ribbon trail, `fx_slice_flash`, `fx_fever_flame` aura, cut halves (`half_l`/`half_r` or clipped polygons), platforms/anvils/lasers/gates, Finish Bonus Tower, and pooled sparks/popups.

**Acceptance criteria:**

- [x] All 29 kit SVGs render from baked bitmaps (zero per-frame SVG parsing, zero `<filter>`/`<text>`).
- [x] Caps DPR at `<= 2` desktop / `<= 1.5` mobile; caches viewport rect on resize; zero heap allocations in `render()`.
- [x] Clear figure-ground contrast in both Day (`#f5f5f2`) and Night (`#121211`) themes using `GAME_ACCENT_PRESETS.crimson`.

**Verification:**

- [x] `npm run check && npm run lint` pass.

**Dependencies:** Task 3

**Files likely touched:**

- `src/lib/games/flip-slice/renderer/assets/svg-sprites.ts` (new)
- `src/lib/games/flip-slice/renderer/flip-slice-canvas.ts` (new)

**Estimated scope:** Small (2 files)

---

### Task 6: Build `flip-slice-audio.ts` director (BGM crossfade + combo chain)

**Description:** Wrap `platformAudio` to handle Menu → Gameplay Flow → Fever Overdrive BGM crossfades, alternating `flip_whoosh_01/02`, ascending `slice_clean_01..06` combo chain, armor/anvil clangs, pad stick, shatter stinger, multiplier gates, bonus tower fanfare, and blade equip SFX.

**Acceptance criteria:**

- [x] Loops stop/duck cleanly on pause, `visibilitychange`, and `destroy()` with zero leaked audio voices.
- [x] Rapid consecutive slices step cleanly `slice_clean_01` → `06` within the `1.2s` combo window.

**Verification:**

- [x] `npm run check && npm run lint` pass.

**Dependencies:** Task 4

**Files likely touched:**

- `src/lib/games/flip-slice/renderer/flip-slice-audio.ts` (new)

**Estimated scope:** Small (1 file)

---

## Checkpoint: After Tasks 4–6 (Phase 2)

- [x] Audio manifest tests pass; all 29 SVGs bake cleanly; `check` + `lint` green

---

## Phase 3: Dashboard UI, Persistence & Platform Integration

### Task 7: Floating Dashboard, 12-stage picker, 6-blade Armory & HUD

**Description:** Build `flip-slice-ui.ts` with a full-bleed floating Dashboard over the live idle blade arena (Campaign 12-stage selector + Endless card + Coin pill + **6-blade Armory** showing baked blade previews, passive perks, and stat bars), edge-pinned active HUD (Score, Combo badge, Fever gauge, Stage progress, Coins), and opaque Pause / Shatter / Stage-Clear overlays (bonus multiplier hit, `S/A/B/C` rank, coins earned, `< 100ms` Retry / Next Stage).

**Acceptance criteria:**

- [x] Pure `document.createElement` + `textContent` (zero `innerHTML`).
- [x] Explicit `.hidden { display: none; }` rules, opaque modal surfaces, buttons blur on click so `Space` always flips, zero mobile overflow.

**Verification:**

- [x] `npm run check && npm run lint` pass.

**Dependencies:** Task 5

**Files likely touched:**

- `src/lib/games/flip-slice/renderer/flip-slice-ui.ts` (new)

**Estimated scope:** Small (1 file)

---

### Task 8: `FlipSliceSaveV1`, score builders & server anti-cheat plugin

**Description:** Implement `progression/save.ts` matching kit `FlipSliceSaveV1` (`schemaVersion: 1`, `GameSaveDescriptor`), `progression/scores.ts`, and `src/lib/server/games/flip-slice-plugin.ts` validating `endless` and `campaign` boards, run durations, multiplier-bounded plausible scores, save merges, and signed-in cosmetic blade purchases.

**Acceptance criteria:**

- [x] Corrupted saves fall back cleanly; merge keeps max `highestStage`, max `bestScore`, union of `unlockedBlades`.
- [x] `flip-slice-plugin.ts` rejects forged scores, sub-minimum durations, invalid blades/boardKeys.

**Verification:**

- [x] Tests pass: `npx vitest run tests/unit/flip-slice/progression.test.ts tests/unit/server/flip-slice-plugin.test.ts`

**Dependencies:** Task 2

**Files likely touched:**

- `src/lib/games/flip-slice/progression/save.ts` (new)
- `src/lib/games/flip-slice/progression/scores.ts` (new)
- `src/lib/server/games/flip-slice-plugin.ts` (new)
- `tests/unit/flip-slice/progression.test.ts` (new)
- `tests/unit/server/flip-slice-plugin.test.ts` (new)

**Estimated scope:** Medium (5 files)

---

### Task 9: `PlayableGame` lifecycle controller, registries & OG/thumbnail

**Description:** Build `flip-slice-game.ts` (`PlayableGame`), register `flip-slice` in `game-catalog.ts`, `client-registry.ts`, and `src/lib/server/games/registry.ts`, add `static/thumbnails/flip-slice.svg` and `static/og/flip-slice.png` (1200×630), and update `ASSET_LICENSES.md`.

**Acceptance criteria:**

- [x] Auto-pauses on `visibilitychange`, clears held/buffered taps on `window.blur`, removes listeners/RAF/audio on `destroy()`.
- [x] `client-registry.test.ts`, `platform-catalog.test.ts`, and `sitemap-and-seo.test.ts` pass cleanly.

**Verification:**

- [x] Tests pass: `npx vitest run tests/unit/platform/client-registry.test.ts tests/unit/platform/platform-catalog.test.ts tests/unit/server/sitemap-and-seo.test.ts`
- [x] `npm run check && npm run build` pass.

**Dependencies:** Task 6, Task 7, Task 8

**Files likely touched:**

- `src/lib/games/flip-slice/renderer/flip-slice-game.ts` (new)
- `src/lib/platform/game-catalog.ts`
- `src/lib/platform/registry/client-registry.ts`
- `src/lib/server/games/registry.ts`
- `static/thumbnails/flip-slice.svg` (new)
- `static/og/flip-slice.png` (new)

**Estimated scope:** Medium (6 files)

---

## Checkpoint: After Tasks 7–9 (Phase 3)

- [x] `/games/flip-slice` launches, slices, triggers Fever & bonus tower, equips blades, saves state, and exits cleanly
- [x] `npm run check && npm run build && npm run check:chunks` pass

---

## Phase 4: E2E Verification & Release Gate

### Task 10: Playwright E2E suite, visual audit & 5× leak check

**Description:** Add `tests/e2e/flip-slice/flip-slice.spec.ts` testing Hub launch, Guest/Auth gate, Dashboard (Campaign / Endless / 6-blade Armory), real `Space`/tap flips, slicing & hazard shatter, `< 100ms` retry, Pause/Resume, mobile portrait/landscape, Day/Night screenshot inspection, and 5× Hub exit/re-entry teardown check.

**Acceptance criteria:**

- [x] All E2E assertions pass in Chromium, WebKit, and Mobile Chrome.
- [x] Zero console/page errors, crisp Day/Night visuals, zero overlapping HUD, largest chunk `< 500,000` bytes.

**Verification:**

- [x] `npm run verify:game -- flip-slice --all-browsers`

**Dependencies:** Task 9

**Files likely touched:**

- `tests/e2e/flip-slice/flip-slice.spec.ts` (new)

**Estimated scope:** Small (1 file)

---

### Task 11: Institutional memory & full verify gate

**Description:** Document Flip Slice 3-point blade physics, kit asset pipeline, and anti-cheat bounds in `.agent/memory/decisions.md` and run `npm run verify`.

**Acceptance criteria:**

- [x] `npm run verify` passes with zero errors and zero warnings.
- [x] All completed tasks committed locally (no push).

**Verification:**

- [x] `npm run verify`

**Dependencies:** Task 10

**Files likely touched:**

- `.agent/memory/decisions.md`

**Estimated scope:** Small (1 file)

---

## Final Checkpoint

- [x] `npm run verify:game -- flip-slice --all-browsers` passes cleanly
- [x] `npm run verify` passes cleanly
- [x] Local commits only (no push)
