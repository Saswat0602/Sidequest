# Implementation Plan: Skyhook & Neon Dash Multi-Level & Scenario Expansion

## Overview

Expand both **Skyhook** (`src/lib/games/skyhook/`) and **Neon Dash** (`src/lib/games/neon-dash/`) from 6 single-backdrop courses/stages into **12-level multi-chapter arcades** featuring distinct visual biomes, new deterministic gameplay mechanics, richer risk-reward mastery goals (collectible cores/coins + par/completion), and scannable chapter/difficulty selectors — while preserving **100% backward compatibility** with all existing 6 course/stage IDs, saved records, ghost replays, and server anti-cheat verification.

## Architecture Decisions

1. **Preserve all existing IDs & physics signatures:**
   - Keep Skyhook's 6 existing IDs (`windmill-span` → `spire-gauntlet`) and Neon Dash's 6 existing IDs (`neon-pulse` → `hyper-grid`) intact with unchanged core obstacle/finish geometry so existing save records, leaderboards, and `tests/fixtures/neon-dash-replays.ts` stay green.
   - Add **6 new courses to Skyhook** (total **12**, 3 chapters × 4 courses) and **6 new stages to Neon Dash** (total **12**, 4 difficulty tiers).
2. **Pure simulation & determinism first:**
   - All new Skyhook mechanics (`moving anchors`, `directional wind zones`, `timed pulse gates`, `gravity zones`, `relic cores`) live in pure TypeScript types/evaluators under `src/lib/games/skyhook/game/` and step deterministically inside `SkyhookRapierWorld` at `FIXED_DT = 1/60`.
   - All new Neon Dash mechanics (`glide/ship portal`, `speed_slow`/`speed_turbo`, `ring_flip`/`pad_flip`, `saw`, `coin`) run inside `DashRun.step(dt)` with zero randomness or DOM imports so `replayDashRun()` produces identical results at 60/120/144 Hz and inside the Node replay worker (`src/lib/server/games/replay-verification.ts`).
3. **Config-driven biomes & mechanic metadata (zero fragile index checks):**
   - Replace Neon Dash's hardcoded `index === 0 || index === 2` difficulty logic with explicit `difficulty`, `theme`, `tagline`, and `mechanics` fields on `Stage`.
   - Add `chapter`, `biome`, and `mechanics` fields on `SkyhookCourseDefinition` with Day/Night-aware, non-neon palettes matching `AGENTS.md` `--ka-*` design restraint.
4. **Generic save-record builders + backward-compatible schema migration:**
   - Replace Skyhook's 6× hardcoded object literals in `src/lib/games/skyhook/progression/save.ts` with a loop over `SKYHOOK_COURSES` (matching Neon Dash's `stageRecords()` helper).
   - Migrate v1 saves seamlessly into v2 (defaulting new records and optional collectibles: `relicMask` bitmask for Skyhook, `coins` bitmask `0..7` for Neon Dash). Keep saves far below MongoDB's 64 KB cap.
5. **Strict layer & performance budgets:**
   - Zero `any` / `@ts-ignore` / `eslint-disable`; zero per-frame allocations in 60 Hz physics/render hot loops (pre-allocated scratch objects & `Float64Array`/`Uint8Array` buffers).
   - Reuse existing `PixiHost`, `createLineSprite`, `FixedStepAccumulator`, and `platformAudio`; add zero new npm dependencies.

## Dependency Graph

```text
Phase 0: Shared Design & Replay Contract Check
    │
    ├── Part A: Skyhook (12 Courses, 6 Biomes, 4 New Mechanics)
    │     ├── T1: Pure course types, biome registry & dynamic save helper
    │     ├── T2: Moving anchors, wind tunnels & gravity zones in physics
    │     ├── T3: Timed pulse gates & collectible cores in physics/HUD
    │     ├── [Checkpoint A1]
    │     ├── T4: Biome parallax layers & visual telegraphing (PixiJS)
    │     ├── T5: Courses 7–12 authoring (Storm, Foundry, Glacier, Orbital)
    │     ├── T6: Grouped chapter selector, mechanic badges & relic HUD
    │     ├── T7: Server plugin, catalog metadata & adversarial tests
    │     └── [Checkpoint A2: npm run verify:game -- skyhook]
    │
    └── Part B: Neon Dash (12 Stages, 6 Themes, 5 New Mechanics)
          ├── T8: Stage metadata schema, biome themes & v2 coin save migration
          ├── T9: Speed gears (slow/turbo) & invert rings/pads in DashRun
          ├── T10: Glide (ship) portal mode & oscillating saw hazards in DashRun
          ├── T11: Collectible tempo coins & practice checkpoint canvas marker
          ├── [Checkpoint B1]
          ├── T12: Theme-driven Canvas 2D renderer & distinct parallax silhouettes
          ├── T13: Stages 7–12 authoring + deterministic replay fixtures
          ├── T14: Difficulty filters, mechanic badges, coin pips & stage UI
          ├── T15: Replay worker, server plugin & catalog/hub sync
          └── [Checkpoint B2: npm run verify:game -- neon-dash]
```

> **Note:** Part A (Skyhook) and Part B (Neon Dash) are completely isolated under `src/lib/games/skyhook/` and `src/lib/games/neon-dash/` and can be executed sequentially (recommended: Skyhook first, then Neon Dash) or in parallel by separate agents after agreeing on catalog copy.

## New Content Summary

### Skyhook — 12 Courses Across 3 Chapters

| #   | ID                                                                 | Chapter       | Biome                           | Signature Mechanics                                          |
| --- | ------------------------------------------------------------------ | ------------- | ------------------------------- | ------------------------------------------------------------ |
| 1–3 | `windmill-span`, `clockwork-viaduct`, `summit-relay` _(existing)_  | Valley Line   | `meadow` / `viaduct` / `alpine` | Classic pendulum swings, boosts, bounce pads                 |
| 4–6 | `breeze-canyon`, `pendulum-foundry`, `spire-gauntlet` _(existing)_ | Thermal Drift | `canyon` / `foundry` / `spire`  | Updrafts, breakaway pylons, oscillating beams                |
| 7   | `monsoon-relay` _(new)_                                            | Storm & Orbit | `storm`                         | Tailwind + updraft gusts, timed pulse gates                  |
| 8   | `crane-yard` _(new)_                                               | Storm & Orbit | `foundry`                       | Moving gantry anchors over wide hazard pits                  |
| 9   | `frostline-chute` _(new)_                                          | Storm & Orbit | `glacier`                       | Descending dive shafts, crosswinds, turbo anchors            |
| 10  | `pulse-conduit` _(new)_                                            | Storm & Orbit | `storm`                         | Cycling laser gates + breakaway timing chains                |
| 11  | `zero-g-causeway` _(new)_                                          | Storm & Orbit | `orbital`                       | Low-gravity float zones into heavy-gravity drops             |
| 12  | `apex-citadel` _(new)_                                             | Storm & Orbit | `orbital`                       | Finale combining moving anchors, pulse gates, wind & gravity |

### Neon Dash — 12 Stages Across 4 Difficulty Tiers

| #   | ID                                                                                                  | Tier          | Theme                    | BPM     | Signature Mechanics                                       |
| --- | --------------------------------------------------------------------------------------------------- | ------------- | ------------------------ | ------- | --------------------------------------------------------- |
| 1–6 | `neon-pulse`, `gravity-shift`, `pulse-step`, `phase-shift`, `iron-tempo`, `hyper-grid` _(existing)_ | Normal–Expert | Assigned matching themes | 120–156 | Original geometry untouched; replay fixtures preserved    |
| 7   | `velocity-hangar` _(new)_                                                                           | Normal        | `sunset-grid`            | 128     | **Glide (ship) portals** + wide aerial coin lines         |
| 8   | `flip-circuit` _(new)_                                                                              | Hard          | `sage-metro`             | 134     | **Flip rings & invert pads** rapid rhythm switches        |
| 9   | `turbine-line` _(new)_                                                                              | Hard          | `ochre-foundry`          | 138     | **Oscillating sawblades** + slow/fast tempo drops         |
| 10  | `zero-drift` _(new)_                                                                                | Expert        | `cobalt-vault`           | 142     | **Slow (0.8×) precision maze** into Glide tunnel          |
| 11  | `overdrive-yard` _(new)_                                                                            | Expert        | `carbon-overdrive`       | 150     | **Turbo (1.5×) sprints**, flip-ring chains, saw gauntlets |
| 12  | `zenith-protocol` _(new)_                                                                           | Insane        | `carbon-overdrive`       | 160     | Finale: Cube + Glide + Flip Rings/Pads + Saws + 4 speeds  |

## Task List

Tasks and checkpoints are tracked in [`tasks/skyhook-neon-dash-todo.md`](./skyhook-neon-dash-todo.md) (matching the repo convention of per-feature plan/todo files alongside the untouched `tasks/plan.md` and `tasks/todo.md`).

### Part A — Skyhook Expansion

- [x] Task 1: Extend Skyhook course schema, biome metadata & generic v2 save builder
- [x] Task 2: Add moving anchors, directional wind zones & gravity zones to physics
- [x] Task 3: Add timed pulse gates & collectible signal cores to physics and rules
- [x] Checkpoint A1: Skyhook simulation & save tests green
- [x] Task 4: Render biome silhouettes, wind/gravity fields, moving anchors & pulse telegraphs in PixiJS
- [x] Task 5: Author Skyhook courses 7–12 (`monsoon-relay` → `apex-citadel`)
- [x] Task 6: Upgrade Skyhook menu HUD with chapter tabs, mechanic badges & relic pips
- [x] Task 7: Sync Skyhook server plugin, catalog entry & E2E smoke tests
- [x] Checkpoint A2: `npm run verify:game -- skyhook` passes

### Part B — Neon Dash Expansion

- [x] Task 8: Extend Neon Dash stage metadata, theme definitions & v2 coin save migration
- [x] Task 9: Implement slow/turbo speed gates and flip rings/pads in `DashRun`
- [x] Task 10: Implement Glide (ship) mode portals & oscillating saw hazards in `DashRun`
- [x] Task 11: Implement tempo coin collection & practice checkpoint canvas marker
- [x] Checkpoint B1: Neon Dash pure simulation & determinism tests green
- [x] Task 12: Add theme-driven palettes, new obstacle sprites & distinct parallax horizons in Canvas 2D
- [x] Task 13: Author Neon Dash stages 7–12 + deterministic clear-input replay fixtures
- [x] Task 14: Upgrade Neon Dash stage select UI with difficulty filters, mechanic badges & coin pips
- [x] Task 15: Sync replay worker verification, server plugin, catalog entry & E2E tests
- [x] Checkpoint B2: `npm run verify:game -- neon-dash` passes

### Final Verification

- [x] Checkpoint C: Both games pass `verify:game`, chunk budget, and `npm run verify`

## Risks and Mitigations

| Risk                                                                        | Impact | Mitigation                                                                                                                                                                                                                                |
| --------------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Breaking existing Neon Dash replay fixtures or live leaderboard submissions | High   | Never alter obstacle coordinates or physics constants of Cube mode on stages 1–6; verify all 6 existing `clearInputs` at 60 & 144 Hz before adding stages 7–12.                                                                           |
| Unbeatable or unfairly tight new levels                                     | High   | Author every Skyhook course with Rapier2D reachability checks (`anchor` spacing ≤ `hookRange * 0.85`), and generate verified `clearInputs` fixtures proving every Neon Dash stage 7–12 clears deterministically at both 60 Hz and 144 Hz. |
| Per-frame allocations / PixiJS Graphics rebuilds causing jitter             | Medium | Pre-allocate scratch vectors, `Float64Array` state tables, and reuse pooled `Graphics`/`Sprite` layers; only redraw static biome geometry on course load or Day/Night theme switch.                                                       |
| Save migration dropping player progress or exceeding 64 KB                  | Medium | Keep `schemaVersion` migration strictly additive (`Math.max` / `min` best merges, bitmask collectibles); unit-test parsing legacy v0/v1 payloads.                                                                                         |
| Neon/cluttered visuals violating `AGENTS.md` restraint                      | Medium | Define all 6 Skyhook biome palettes and 6 Neon Dash themes using muted, high-contrast Day/Night tokens with zero glow-bloat.                                                                                                              |
| `tasks/plan.md` / `tasks/todo.md` conflict                                  | Low    | Stored separately at `tasks/skyhook-neon-dash-plan.md` and `tasks/skyhook-neon-dash-todo.md`.                                                                                                                                             |

## Open Questions

1. **Collectibles on existing 6 levels:** Should we also add 3 optional coins/cores to the original 6 Skyhook courses and 6 Neon Dash stages, or keep collectibles on new levels 7–12 only (keeping existing 1–6 layouts 100% untouched)? _(Default in plan: Skyhook gets cores on all 12 since it has no input replay lock; Neon Dash gets coins on all 12 because coin overlap never alters collision or existing `clearInputs`.)_
2. **Progression gating:** Should courses/stages 7–12 be **all unlocked immediately** (matches current behavior where players can pick any level) or locked behind clearing earlier chapters/medals? _(Default in plan: all unlocked so players can jump right into new scenarios, with chapter tabs and difficulty labels guiding order.)_
3. **Implementation order:** Should we execute **Part A (Skyhook)** first, **Part B (Neon Dash)** first, or keep going through both end-to-end?
