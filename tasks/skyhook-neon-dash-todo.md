# Task Checklist: Skyhook & Neon Dash Multi-Level & Scenario Expansion

Plan document: [`tasks/skyhook-neon-dash-plan.md`](./skyhook-neon-dash-plan.md)

> **Execution contract:** Work strictly one task at a time. Run the listed verification after every task, mark checkboxes as completed, and do not start the next phase until the Checkpoint passes completely.

---

## Part A — Skyhook Expansion (6 → 12 Courses, 6 Biomes, 4 New Mechanics)

### Task 1: Extend Skyhook course schema, biome metadata & generic v2 save builder

**Description:** Extend `SkyhookCourseId`, `SkyhookCourseDefinition`, and supporting types with optional fields for `chapter`, `biome`, `mechanics`, moving anchors (`ampX`, `ampY`, `freqHz`, `phaseOffset`, `boostMultiplier`), directional wind (`forceX`, `forceY` on `SkyhookUpdraftZone` or renamed alias), timed pulse gates (`cycleSec`, `activeRatio`, `phaseOffset`), `gravityZones`, and collectible `relics`. Refactor `save.ts` to construct/parse/merge records dynamically over `SKYHOOK_COURSES` and migrate v1 saves cleanly to `schemaVersion: 2` with per-course `relicMask`.

**Acceptance criteria:**

- [x] All 6 existing courses compile unchanged with new metadata (`chapter`, `biome`, `mechanics`) and zero breaking changes to IDs or par times.
- [x] `parseSkyhookSave` migrates legacy 3-course and 6-course v1 payloads into v2 with `relicMask: 0` defaults and stays well under 64 KB.
- [x] Pure simulation isolation preserved (no DOM, `pixi.js`, or Rapier imports in `game/` or `progression/save.ts`).

**Verification:**

- [x] Tests pass: `npx vitest run tests/unit/skyhook/skyhook.test.ts`
- [x] Typecheck passes: `npm run check`

**Dependencies:** None

**Files likely touched:**

- `src/lib/games/skyhook/game/courses.ts`
- `src/lib/games/skyhook/game/rules.ts`
- `src/lib/games/skyhook/progression/types.ts`
- `src/lib/games/skyhook/progression/save.ts`
- `tests/unit/skyhook/skyhook.test.ts`

**Estimated scope:** Medium (5 files)

---

### Task 2: Add moving anchors, directional wind zones & gravity zones to Rapier2D physics

**Description:** Add pure helper `evalAnchorPos(anchor, elapsedSeconds, out)` and integrate dynamic anchor positions (moving the fixed Rapier body cleanly per step), directional wind acceleration (`forceX`, `forceY`), turbo/slingshot anchor release boost (`boostMultiplier`), and `gravityZones` (`gravityScale`) inside `SkyhookRapierWorld` with zero per-frame allocations.

**Acceptance criteria:**

- [x] Moving anchors oscillate deterministically from `t = 0` and reset identically on restart.
- [x] Directional wind zones push horizontally/vertically and set wind telemetry flag.
- [x] Gravity zones scale player vertical gravity accurately and restore `1.0×` immediately on exit.
- [x] Zero new heap allocations inside `step()` hot path.

**Verification:**

- [x] Tests pass: `npx vitest run tests/unit/skyhook/skyhook.test.ts`
- [x] Manual check: Verify unit test runs across all courses with `world.dispose()` cleanup.

**Dependencies:** Task 1

**Files likely touched:**

- `src/lib/games/skyhook/game/rules.ts`
- `src/lib/games/skyhook/renderer/rapier-world.ts`
- `src/lib/games/skyhook/renderer/skyhook-runtime.ts`
- `tests/unit/skyhook/skyhook.test.ts`

**Estimated scope:** Medium (4 files)

---

### Task 3: Add timed pulse gates & collectible signal cores to physics and rules

**Description:** Add `isHazardActive(hazard, elapsedSeconds)` returning active/warning state for cycling pulse beams (`cycleSec`, `activeRatio`, `phaseOffset`) so players only crash while energized, and add `relics` pickup bitmask tracking (`relicCollectedMask`) during a run with pure scoring bonus hook.

**Acceptance criteria:**

- [x] Cycling beams alternate deterministically between inactive (safe), warning, and active (lethal) phases.
- [x] Relic pickups mark a bit once per run, expose mask in `SkyhookPhysicsSnapshot`, and merge via bitwise OR on course clear.
- [x] Existing non-cycling hazards remain lethal at all times (`cycleSec` unset/0).

**Verification:**

- [x] Tests pass: `npx vitest run tests/unit/skyhook/skyhook.test.ts`
- [x] Typecheck passes: `npm run check`

**Dependencies:** Task 2

**Files likely touched:**

- `src/lib/games/skyhook/game/rules.ts`
- `src/lib/games/skyhook/renderer/rapier-world.ts`
- `src/lib/games/skyhook/renderer/skyhook-runtime.ts`
- `tests/unit/skyhook/skyhook.test.ts`

**Estimated scope:** Medium (4 files)

---

### Checkpoint A1: Skyhook Simulation & Save Foundation

- [x] `npx vitest run tests/unit/skyhook/` passes
- [x] `npm run check` passes with 0 errors and 0 warnings
- [x] Existing 6 courses behave identically with no regressions

---

### Task 4: Render biome silhouettes, wind/gravity fields, moving anchors & pulse telegraphs in PixiJS

**Description:** Add a `skyhook-biomes.ts` palette & procedural parallax backdrop module supporting `meadow`, `viaduct`, `alpine`, `canyon`, `foundry`, `spire`, `storm`, `glacier`, and `orbital` in both Day and Night modes. Update `pixi-course-layers.ts` and `pixi-scene.ts` to move anchor sprites smoothly, angle wind streaks along `(forceX, forceY)`, render subtle gravity-zone bands, show pulse-gate charge/off states, and draw bobbing relic cores.

**Acceptance criteria:**

- [x] Every biome has distinct restrained Day & Night palette + parallax silhouette with zero neon bloat.
- [x] Moving anchors, angled wind streaks, pulse-gate charge warnings, and collected/uncollected relics render smoothly using interpolated poses.
- [x] All Pixi objects are pooled/reused and disposed cleanly on `destroy()` (zero leaks across 5× Hub cycles).

**Verification:**

- [x] Typecheck & lint pass: `npm run check && npx eslint src/lib/games/skyhook/`
- [x] Manual check: Switch Day/Night on multiple biomes and confirm clean contrast.

**Dependencies:** Task 3

**Files likely touched:**

- `src/lib/games/skyhook/renderer/skyhook-biomes.ts` _(new)_
- `src/lib/games/skyhook/renderer/pixi-course-layers.ts`
- `src/lib/games/skyhook/renderer/pixi-scene.ts`
- `src/lib/games/skyhook/renderer/skyhook-game.ts`

**Estimated scope:** Medium (4 files)

---

### Task 5: Author Skyhook courses 7–12 (`monsoon-relay` → `apex-citadel`)

**Description:** Split course definitions cleanly into a data module (`courses-catalog.ts` or keep under 550 lines) and author 6 new courses introducing distinct scenarios: `monsoon-relay` (storm gusts + pulse gates), `crane-yard` (moving gantry anchors), `frostline-chute` (dive shafts + turbo anchors + crosswinds), `pulse-conduit` (timed gates + breakaway chains), `zero-g-causeway` (low-gravity to heavy-gravity zones), and `apex-citadel` (combined finale). Place 3 optional relic cores on courses using risk-reward upper/lower lines.

**Acceptance criteria:**

- [x] All 12 courses have valid par times (`gold < silver < bronze`), reachable anchor spacing (`<= hookRange`), and `computeMinimumCourseDurationMs` passing bounds.
- [x] Each new course highlights at least one distinct mechanic/scenario and has 3 collectible relic cores.
- [x] Pure TS module stays modular (< 500 lines per file).

**Verification:**

- [x] Tests pass: `npx vitest run tests/unit/skyhook/skyhook.test.ts` (covers stepping/disposing all 12 worlds)
- [x] Manual check: Play through a sample run on courses 7, 8, and 11 verifying feel and sightlines.

**Dependencies:** Task 4

**Files likely touched:**

- `src/lib/games/skyhook/game/courses.ts`
- `src/lib/games/skyhook/game/courses-extra.ts` _(new, keeps files < 500 lines)_
- `tests/unit/skyhook/skyhook.test.ts`

**Estimated scope:** Small-Medium (3 files)

---

### Task 6: Upgrade Skyhook menu HUD with chapter tabs, mechanic badges & relic pips

**Description:** Update `skyhook-hud.ts` so the 12-course menu groups courses cleanly by chapter (`All`, `Valley Line`, `Thermal Drift`, `Storm & Orbit`), displays compact mechanic badges (`Wind`, `Moving`, `Breakaway`, `Pulse`, `Gravity`), shows `★`/`medal` + `x/3` relic pips per course, and surfaces a live relic counter chip (`0/3`) in the play HUD bar.

**Acceptance criteria:**

- [x] Menu fits comfortably on desktop and 390×844 mobile without horizontal overflow or cramped buttons.
- [x] Chapter filter tabs switch instantaneously without resetting selected course unless user picks one.
- [x] Relic counter updates via `setTextIfChanged` (throttled HUD updates, zero GC spam).

**Verification:**

- [x] Typecheck & lint pass: `npm run check && npx eslint src/lib/games/skyhook/`
- [x] Manual check: Inspect menu & HUD in both Day and Night modes at desktop and mobile viewports.

**Dependencies:** Task 5

**Files likely touched:**

- `src/lib/games/skyhook/renderer/skyhook-hud.ts`
- `src/lib/games/skyhook/renderer/skyhook-game.ts`

**Estimated scope:** Small (2 files)

---

### Task 7: Sync Skyhook server plugin, catalog entry & E2E tests

**Description:** Verify `skyhook-plugin.ts` validates all 12 courses dynamically via `isSkyhookCourseId` and `SKYHOOK_COURSES`, preserves anti-cheat `minRunDurationMs`, updates `src/lib/platform/game-catalog.ts` copy (`12 courses`, biomes/mechanics), and extends unit/E2E tests to cover chapter switching, launching a new biome course (`crane-yard` or `zero-g-causeway`), and clean teardown.

**Acceptance criteria:**

- [x] Server plugin accepts valid clears and rejects forged fast times for all 12 courses.
- [x] Catalog & platform tests pass with updated course count description.
- [x] `skyhook.spec.ts` covers switching to Chapter 3 and launching a new course without console errors.

**Verification:**

- [x] Full scoped gate: `npm run verify:game -- skyhook`

**Dependencies:** Task 6

**Files likely touched:**

- `src/lib/server/games/skyhook-plugin.ts`
- `src/lib/platform/game-catalog.ts`
- `tests/unit/skyhook/skyhook.test.ts`
- `tests/unit/skyhook/skyhook-adversarial.test.ts`
- `tests/e2e/skyhook/skyhook.spec.ts`

**Estimated scope:** Medium (5 files)

---

### Checkpoint A2: Skyhook Complete

- [x] `npm run verify:game -- skyhook` exits 0 (`svelte-check`, Prettier, ESLint, Vitest, Playwright Chromium, `check:chunks`)
- [x] Commit Skyhook changes independently before starting Part B

---

## Part B — Neon Dash Expansion (6 → 12 Stages, 6 Themes, 5 New Mechanics)

### Task 8: Extend Neon Dash stage metadata, theme definitions & v2 coin save migration

**Description:** Extend `Stage` in `src/lib/games/neon-dash/game/stages.ts` with `difficulty` (`'Normal' | 'Hard' | 'Expert' | 'Insane'`), `theme` (`'studio' | 'sunset-grid' | 'cobalt-vault' | 'sage-metro' | 'ochre-foundry' | 'carbon-overdrive'`), `tagline`, and `mechanics` tags. Extend `ObstacleKind` union for `speed_slow`, `speed_turbo`, `portal_glide`, `portal_cube`, `ring_flip`, `pad_flip`, `saw`, and `coin` (with optional `ampY`, `freqHz`, `phaseOffset`, `coinIndex`). Update `save.ts` to `DASH_SAVE_SCHEMA_VERSION = 2` adding `coins: Record<StageId, number>` bitmask (`0..7`), migrating v0/v1 saves cleanly.

**Acceptance criteria:**

- [x] All 6 existing stages retain identical `bpm`, `length`, and obstacle coordinates (zero collision changes).
- [x] `parseDashSave` migrates v1 saves safely and initializes `coins` bitmasks to `0`.
- [x] Pure simulation boundary maintained (zero DOM/Canvas/Svelte imports).

**Verification:**

- [x] Tests pass: `npx vitest run tests/unit/neon-dash/`
- [x] Typecheck passes: `npm run check`

**Dependencies:** None _(can start independently of Part A, or after Checkpoint A2)_

**Files likely touched:**

- `src/lib/games/neon-dash/game/stages.ts`
- `src/lib/games/neon-dash/progression/save.ts`
- `tests/unit/neon-dash/progression.test.ts`

**Estimated scope:** Small-Medium (3 files)

---

### Task 9: Implement slow/turbo speed gates and flip rings/pads in `DashRun`

**Description:** Extend `portalSpeed()` in `src/lib/games/neon-dash/game/run.ts` to support `speed_slow` (`0.8×`) and `speed_turbo` (`1.5×`) while keeping `stageDurationMs()` exact for replay validation. Add `ring_flip` (mid-air click inverts gravity + small impulse) and `pad_flip` (contact inverts gravity) reusing `this.used[i]` single-activation tracking.

**Acceptance criteria:**

- [x] `stageDurationMs()` accounts for `speed_slow`, `speed_normal`, `speed_fast`, and `speed_turbo` identically to `DashRun.step()`.
- [x] `ring_flip` and `pad_flip` fire once, trigger `'flip'` effect, and copy cleanly in `checkpoint()`.
- [x] All 6 existing `clearInputs` fixtures still clear identically at 60 Hz and 144 Hz.

**Verification:**

- [x] Tests pass: `npx vitest run tests/unit/neon-dash/run.test.ts`

**Dependencies:** Task 8

**Files likely touched:**

- `src/lib/games/neon-dash/game/run.ts`
- `tests/unit/neon-dash/run.test.ts`

**Estimated scope:** Small (2 files)

---

### Task 10: Implement Glide (ship) mode portals & oscillating saw hazards in `DashRun`

**Description:** Add `mode: 'cube' | 'glide'` to `DashRun` (copied cleanly in `checkpoint()`). In `glide` mode, holding applies smooth upward thrust and releasing applies gentle downward gravity clamped to ceiling/floor without auto-jumping; `portal_glide` / `portal_cube` toggle mode. Add `saw` circular hazard with deterministic oscillation derived purely from `this.tick * FIXED_DT` (zero drift across 60/120/144 Hz).

**Acceptance criteria:**

- [x] Glide mode responds smoothly to hold/release, preserves momentum on ceiling/floor slides, and toggles cleanly back to cube mode.
- [x] Oscillating saws collide accurately via circle-vs-inset-box check and behave identically at 60 Hz and 144 Hz.
- [x] `replayDashRun()` reproduces both cube and glide runs deterministically.

**Verification:**

- [x] Tests pass: `npx vitest run tests/unit/neon-dash/run.test.ts`

**Dependencies:** Task 9

**Files likely touched:**

- `src/lib/games/neon-dash/game/run.ts`
- `tests/unit/neon-dash/run.test.ts`

**Estimated scope:** Small (2 files)

---

### Task 11: Implement tempo coin collection & practice checkpoint canvas marker

**Description:** Track `coinMask` (`0..7` bitmask) in `DashRun` when intersecting `coin` obstacles (non-lethal, consumed once per run via `this.used[i]`, copied cleanly in `checkpoint()`). Store checkpoint `x` in `FieldView` when in practice mode so the canvas renders a subtle dashed flag marker where the player dropped their checkpoint.

**Acceptance criteria:**

- [x] Collecting each coin sets its bit once, emits a `'coin'` effect (with crisp synth/audio cue in `rhythm.ts`), and persists best bitmask via bitwise OR in `NeonDash.svelte`.
- [x] Practice checkpoint marker appears on canvas without cluttering ranked runs.
- [x] Zero regressions to existing shatter/reduced-motion tests.

**Verification:**

- [x] Tests pass: `npx vitest run tests/unit/neon-dash/`

**Dependencies:** Task 10

**Files likely touched:**

- `src/lib/games/neon-dash/game/run.ts`
- `src/lib/games/neon-dash/audio/rhythm.ts`
- `src/lib/games/neon-dash/renderer/field.ts`
- `tests/unit/neon-dash/run.test.ts`

**Estimated scope:** Medium (4 files)

---

### Checkpoint B1: Neon Dash Simulation & Determinism Complete

- [x] `npx vitest run tests/unit/neon-dash/` passes (all 6 existing stages still clear identically at 60 & 144 Hz)
- [x] `npm run check` passes with 0 errors and 0 warnings

---

### Task 12: Add theme-driven palettes, new obstacle sprites & distinct parallax horizons in Canvas 2D

**Description:** Create `src/lib/games/neon-dash/renderer/themes.ts` defining 6 restrained Day/Night-aware palettes (`studio`, `sunset-grid`, `cobalt-vault`, `sage-metro`, `ochre-foundry`, `carbon-overdrive`). Update `field-effects.ts` to draw distinct parallax silhouettes per theme (city blocks, arched viaducts, mountain ridges, foundry trusses, tunnel ribs) and update `field.ts` to render glide craft avatar, `speed_slow`/`speed_turbo` chevrons, `portal_glide`/`portal_cube`, `ring_flip`/`pad_flip`, spinning `saw` blades, and bobbing `coin` rings.

**Acceptance criteria:**

- [x] Each theme looks visibly distinct in both Day and Night mode with crisp figure-ground contrast and zero neon slop.
- [x] New obstacles have clear silhouettes distinguishable at high speed and reduced-motion (`calm`) mode still works cleanly.
- [x] Zero per-frame object allocations inside `drawField()`.

**Verification:**

- [x] Tests pass: `npx vitest run tests/unit/neon-dash/field.test.ts`
- [x] Lint passes: `npx eslint src/lib/games/neon-dash/`

**Dependencies:** Task 11

**Files likely touched:**

- `src/lib/games/neon-dash/renderer/themes.ts` _(new)_
- `src/lib/games/neon-dash/renderer/field-effects.ts`
- `src/lib/games/neon-dash/renderer/field.ts`
- `src/lib/games/neon-dash/ui/Playfield.svelte`

**Estimated scope:** Medium (4 files)

---

### Task 13: Author Neon Dash stages 7–12 + deterministic clear-input replay fixtures

**Description:** Add `stages-extra.ts` (keeping `stages.ts` modular under 400 lines) with 6 new stages (`velocity-hangar`, `flip-circuit`, `turbine-line`, `zero-drift`, `overdrive-yard`, `zenith-protocol`), each introducing its signature scenario, BPM, theme, and 3 optional coins. Add verified `clearInputs` (supporting press+hold intervals for Glide segments!) in `tests/fixtures/neon-dash-replays.ts` proving every stage clears at both 60 Hz and 144 Hz.

**Acceptance criteria:**

- [x] All 12 stages are playable start-to-finish with distinct rhythm, visuals, and obstacle patterns.
- [x] `clearInputs` fixture validates `status === 'cleared'` and `percent === 100` for all 12 stages at both 60 Hz and 144 Hz.
- [x] `stageDurationMs(stage, 100)` matches exact tick duration for every stage.

**Verification:**

- [x] Tests pass: `npx vitest run tests/unit/neon-dash/run.test.ts`

**Dependencies:** Task 12

**Files likely touched:**

- `src/lib/games/neon-dash/game/stages.ts`
- `src/lib/games/neon-dash/game/stages-extra.ts` _(new)_
- `tests/fixtures/neon-dash-replays.ts`
- `tests/unit/neon-dash/run.test.ts`

**Estimated scope:** Medium (4 files)

---

### Task 14: Upgrade Neon Dash stage select UI with difficulty filters, mechanic badges & coin pips

**Description:** Update `NeonDash.svelte`, `neon-dash.css`, and `StageLeaderboard.svelte` to replace fragile index-based difficulty labels with `stage.difficulty`, add compact tier filter pills (`All`, `Normal`, `Hard`, `Expert`, `Insane`), display mechanic tags (`Glide`, `Flip Ring`, `Saws`, `Turbo`), show `3` coin mastery pips per stage, and surface live coin count in the play HUD and clear card.

**Acceptance criteria:**

- [x] 12 stages scan cleanly on desktop and mobile with zero horizontal overflow and clear focus styles.
- [x] Theme accent swatch on each stage card previews its in-game scenario palette.
- [x] Coin progress updates locally and merges on cloud sync without breaking practice mode.

**Verification:**

- [x] Typecheck & lint pass: `npm run check && npx eslint src/lib/games/neon-dash/`
- [x] Manual check: Verify Day/Night modes and mobile 390×844 viewport.

**Dependencies:** Task 13

**Files likely touched:**

- `src/lib/games/neon-dash/ui/NeonDash.svelte`
- `src/lib/games/neon-dash/ui/neon-dash.css`
- `src/lib/games/neon-dash/ui/StageLeaderboard.svelte`

**Estimated scope:** Small-Medium (3 files)

---

### Task 15: Sync replay worker verification, server plugin, catalog entry & E2E tests

**Description:** Confirm `neon-dash-plugin.ts` and `src/lib/server/games/replay-verification.ts` verify deterministic replays cleanly across all 12 stages (including Glide hold events and new speed gates), update `src/lib/platform/game-catalog.ts` description (`12 stages`), and extend `tests/unit/server/replay-verification.test.ts` + `tests/e2e/neon-dash/neon-dash.spec.ts`.

**Acceptance criteria:**

- [x] Replay worker verifies valid clears on new stages (incl. `velocity-hangar` glide run and `zenith-protocol`) and rejects tampered inputs.
- [x] `npm run verify:game -- neon-dash` passes cleanly including Playwright Chromium E2E and chunk check.

**Verification:**

- [x] Full scoped gate: `npm run verify:game -- neon-dash`

**Dependencies:** Task 14

**Files likely touched:**

- `src/lib/server/games/neon-dash-plugin.ts`
- `src/lib/platform/game-catalog.ts`
- `tests/unit/server/replay-verification.test.ts`
- `tests/e2e/neon-dash/neon-dash.spec.ts`

**Estimated scope:** Medium (4 files)

---

### Checkpoint B2: Neon Dash Complete

- [x] `npm run verify:game -- neon-dash` exits 0 (`svelte-check`, Prettier, ESLint, Vitest, Playwright Chromium, `check:chunks`)
- [x] Commit Neon Dash changes independently

---

## Checkpoint C: Cross-Platform Verification

- [x] `npm run verify` passes (`check`, `lint`, `test:unit`, `build`)
- [x] Update `.agent/memory/decisions.md` if any new schema/mechanic contract was introduced
- [x] Present summary of what passed, what was skipped, and commit SHAs
