# Deep Audit & Implementation Plan: Kerb Racing & Nebula Dash

> **Scope note:** This plan analyzes **Kerb Racing** (`src/lib/games/kerb-racing/`) and **Nebula Dash** (`src/lib/games/nebula-dash/`, genre: _Tactical Space Combat_). _(Side Quest also has a separate top-down arena game `src/lib/games/shooter/` — let us know if you want a follow-up plan for that title as well.)_
>
> **Task tracker:** All ordered tasks, acceptance criteria, and checkpoints live in [`tasks/kerb-racing-nebula-dash-todo.md`](./kerb-racing-nebula-dash-todo.md) (dedicated files so existing `tasks/plan.md` and `tasks/todo.md` remain untouched).

---

## Executive Summary

Both games are already deeply engineered (Kerb Racing ~14k lines / 60 files; Nebula Dash ~17k lines / 63 files; most of `audit/nebula-dash-audit-and-redesign-spec.md` is already shipped). The highest-ROI improvements are **not** rewrites — they are **fixing real P0 functional/anti-cheat bugs**, **delivering advertised mechanics that are currently dead/broken**, **eliminating hot-path frame-pacing & rendering bottlenecks**, and **elevating racecraft/visual/audio depth**.

### Top P0 Fixes Discovered

| Game            | Bug / Integrity Gap                                                                                                                                    | Exact Location                                                                          | Impact                                                |
| :-------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------- | :---------------------------------------------------- |
| **Kerb Racing** | Free Play UI advertises all 6 tracks open, while server silently clamps tracks 2–6 back to `club-circuit` & `completedLaps = 0`                        | `ui/LevelSelect.svelte:169,196` vs `server/games/kerb-racing-plugin.ts:115,143,230`     | Players lose progress / confusion                     |
| **Kerb Racing** | Forged `race-finish` reward farming: client-trusted `playerPosition`, `aiDifficulty`, `wallHits`, `targetLaps` checked against only **1 lap** duration | `server/games/kerb-racing-plugin.ts:263-276,308-322,346-354`                            | Leaderboard & economy exploit                         |
| **Kerb Racing** | Time Trial rewind (Backspace) never invalidates PB, ghost, or leaderboard submission                                                                   | `game/session.ts:326`                                                                   | Unfair TT leaderboards                                |
| **Kerb Racing** | Shared `boardKey` mixes forward/reverse, `stock`/`tuned`, and `gt3`/`drift`/`v10`; `getMinLapMs` margin too loose (`0.92` of top-gear speed)           | `server/games/kerb-racing-plugin.ts:38,49-58,247`                                       | Broken competitive fairness                           |
| **Kerb Racing** | `handleNextLevel` double-restarts old track; particle damping is frame-rate dependent (`*= 0.95`); `RaceHud` animates `width`                          | `ui/KerbRacingApp.svelte:318-322`, `renderer/particles.ts:247`, `ui/RaceHud.svelte:404` | Functional & frame-pacing bugs                        |
| **Nebula Dash** | Ultimate pooled bullets inherit stale `spriteKey` & `specialTag` from dead bullets (`WeaponSpecialTag` also missing `'hyper_beam'` on `BulletSlot`)    | `game/weapon-specials.ts:44-76`, `game/types.ts:232`                                    | Wrong sprites & unintended bullet-clear/gravity procs |
| **Nebula Dash** | Hangar draft cards pass `nextRank` into `describe()` (which expects current rank) — **every single module card lies by +1 rank**                       | `renderer/nebula-hangar.ts:219-223`, `game/catalog.ts:183-233`                          | Misleading player decisions                           |
| **Nebula Dash** | 4 advertised ship passives + `optics` crit stat are completely dead (`critChance`, `phaseDodge`, `executeBonus`, `deathAoeRatio`)                      | `game/fleet-catalog.ts:64-69`, `game/armory-catalog.ts:36-41`                           | Ships & Armory upgrades don't play as advertised      |
| **Nebula Dash** | `BitmapFont` omits `!` and `◈` glyphs — breaking `GRAZE!`, `PARRY!`, crits, and `+1 ◈ SHD` popups                                                      | `renderer/pixi-labels.ts:15`                                                            | Silent missing floating combat text                   |
| **Nebula Dash** | Server `reconcileNebulaRecords` wipes `mouseFollow`, `selectedOrdnance`, and `bestRank`; Daily Op server payout leaks `creditMagnetRank`               | `server/games/nebula-dash-plugin.ts:77-154,222`                                         | Data loss & server/client payout drift                |

---

## Architecture Decisions

1. **Two isolated tracks (zero cross-game imports):**
   - Part A fixes and elevates **Kerb Racing** (`src/lib/games/kerb-racing/` + `kerb-racing-plugin.ts`).
   - Part B fixes and elevates **Nebula Dash** (`src/lib/games/nebula-dash/` + `nebula-dash-plugin.ts`).
   - Optional shared GLB car-model reuse (for Kerb Racing's 3 car classes using assets in `static/models/cars/`) must live in `src/lib/platform/` — **never** cross-imported from `src/lib/games/midnight-apex/` — and is deferred behind an explicit open question on licensing/download budget.
2. **Preserve backward compatibility:**
   - Keep existing Kerb Racing v2 and Nebula Dash v2 save schemas backward-compatible; default any newly added fields (`rewoundLap`, `bestRank` preservation, etc.) safely on parse/reconcile.
   - Do not break existing `tests/unit/kerb-racing/` (15 files) or `tests/unit/nebula-dash/` (9 files) — add regression tests directly for every fixed bug.
3. **Zero-GC hot paths & strict caps:**
   - Eliminate per-tick closures and temporary `status` objects in `nebula-dash/game/combat.ts` and `engine-waves.ts`, and array spreads in `kerb-racing/game/timing.ts`.
   - Decompose oversized modules (> 500L) only where tasks touch them cleanly (`track-mesh.ts` 559L, `session.ts` 538L, `scenery.ts` 536L, `GameCanvas.svelte` 501L; `engine.ts` 656L, `nebula-hud.ts` 630L, `pixi-fx.ts` 551L, `nebula-modals.ts` 534L, `combat.ts` 510L).
4. **Commit cadence & verification:**
   - Work strictly one S/M task at a time; run scoped Vitest + `npm run check` + Prettier/ESLint per task, and full `npm run verify:game -- <slug>` at each game checkpoint.

---

## Dependency Graph

```text
Part A: Kerb Racing
  A1: Contract & Anti-Cheat (Free Play parity, duration/reward hardening, TT rewind flag, board keys)
        │
        ├── A2: Physics, Launch & Track Rules (launch curve, off-track/wrong-way, progressive brakeBias)
        │         └── A3: AI Racecraft (aggression, per-car RacingLineProfile, side-by-side radar, grid pos)
        │
        ├── A4: Hot-Path, Shadow & Particle Fixes (car-following shadow frustum, shared shadow tex,
        │         dt-independent damping, handleNextLevel fix, RaceHud scaleX, night prop colors)
        │
        └── [Checkpoint A1] ──> A5: Visual, Car Silhouettes & Scenery Biomes
                                  └── A6: Audio Layers (off-road crunch, shift pop, per-car timbre, car hit)
                                        └── A7: HUD Tower, Minimap, Analog Touch & E2E Expansion
                                              └── [Checkpoint A2: verify:game -- kerb-racing]

Part B: Nebula Dash
  B1: P0 Correctness (Ultimate pool reset, Hangar rank off-by-one, BitmapFont glyphs, server reconcile/Daily Op)
        │
        ├── B2: Wire Dead Passives (critChance + optics, phaseDodge, executeBonus, deathAoeRatio)
        │         └── [Checkpoint B1]
        │
        ├── B3: Boss/Drone Combat Integrity (clear beams on phase shift, per-boss anchors, hurtbox parity,
        │         drone interception, swept player bullets & homing guard)
        │
        ├── B4: Renderer/Perf Polish (explicit shockwave kind, dashCooldownMax bar, single cold-load skin bake,
        │         zero-GC combat closures)
        │
        └── B5: Content, Audio, Gamepad & Theme Alignment (Leviathan in Boss Rush, S5-S6 rosters,
                  distinct SFX cues, gamepad Bomb/Ult, dead SVG cleanup/swarmer SVG, --ka-* matte tokens)
                  └── [Checkpoint B2: verify:game -- nebula-dash]

Final: Checkpoint C — npm run verify + memory update
```

---

## Task List Index

See [`tasks/kerb-racing-nebula-dash-todo.md`](./kerb-racing-nebula-dash-todo.md) for full acceptance criteria, exact verification commands, dependencies, and files touched.

### Part A — Kerb Racing (11 Tasks)

- **Phase A1 — Integrity & Core Fixes (P0):**
  - Task 1: Resolve Free Play UI vs server `isTrackUnlocked` mismatch
  - Task 2: Harden `kerb-racing-plugin.ts` anti-cheat (`targetLaps` duration, tighter `getMinLapMs`, split `boardKey`)
  - Task 3: Flag rewound Time Trial laps & add wrong-way + sustained off-track detection
  - Task 4: Fix `handleNextLevel` double-restart, `RaceHud` `scaleX`, and `particles.ts` `dt`-independent damping
  - _Checkpoint A1: Kerb Racing P0 unit & check gate_
- **Phase A2 — Physics, AI & Performance (P1):**
  - Task 5: Replace launch velocity teleport with traction curve + continuous `brakeBias` feel
  - Task 6: Upgrade AI racecraft (`aggression`, per-car `RacingLineProfile`, side-by-side radar, qualifying/grid start)
  - Task 7: Car-following shadow frustum, shared contact-shadow texture, merged kerbs/DRS & Night override prop colors
  - Task 8: Add `timing.ts` zero-alloc snapshot reuse + AI proximity particle/skid emission
  - _Checkpoint A2a: Kerb Racing P1 physics/AI/renderer gate_
- **Phase A3 — Visuals, Audio, HUD & Modes (P1–P2):**
  - Task 9: Distinct car silhouettes (GT3 / Drift / V10), biome horizons (coastal/alpine/club), & sky dome
  - Task 10: Off-road crunch, gearshift pop, car-to-car thud, per-car engine timbre & kerb thumps
  - Task 11: Live timing tower, directional minimap, analog sliding-thumb touch steering & expanded E2E
  - _Checkpoint A2b: `npm run verify:game -- kerb-racing`_

### Part B — Nebula Dash (10 Tasks)

- **Phase B1 — P0 Bugs & Server Parity:**
  - Task 12: Fix Ultimate pooled bullet `spriteKey`/`specialTag` reset & `'hyper_beam'` union
  - Task 13: Fix Hangar draft +1 rank off-by-one & add missing `BitmapFont` glyphs (`!`, `◈`, etc.)
  - Task 14: Fix `reconcileNebulaRecords` field preservation & Daily Op `creditMagnetRank` parity
  - _Checkpoint B1: Nebula Dash P0 unit & check gate_
- **Phase B2 — Combat Mechanics & Dead Passives (P0–P1):**
  - Task 15: Wire dead ship & Armory passives (`critChance`+`optics`, `phaseDodge`, `executeBonus`, `deathAoeRatio`)
  - Task 16: Clear boss beams on phase shift, per-boss turret/beam anchors & unified hurtbox/drone interception
  - Task 17: Swept player bullet checks, homing invulnerability guard & zero-GC `combat.ts`/`engine-waves.ts`
  - _Checkpoint B2a: Nebula Dash combat/passive gate_
- **Phase B3 — Renderer, Content, Audio & Theme (P1–P2):**
  - Task 18: Explicit `shockwave.kind`, `dashCooldownMax` gauge, single cold-load skin bake & async skin guard
  - Task 19: Boss Rush `leviathan`, Sector 5–6 enemy rosters, distinct SFX cues & gamepad Bomb/Ultimate
  - Task 20: Clean unused SVGs/dead `glowHalo`, unique `enemy_swarmer` SVG, move `skins.ts` out of `renderer/`
  - Task 21: Align `nebula-theme.ts` with Side Quest matte `--ka-*` tokens & add Hangar/Sector transition E2E
  - _Checkpoint B2b: `npm run verify:game -- nebula-dash`_

### Final Verification

- _Checkpoint C: `npm run verify` + update `.agent/memory/decisions.md`_

---

## Risks and Mitigations

| Risk                                                                                                | Impact | Mitigation                                                                                                                                                                                    |
| :-------------------------------------------------------------------------------------------------- | :----- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Splitting Kerb Racing `boardKey` fragments existing leaderboards                                    | High   | Keep legacy `${track}:${mode}` read-only or migrate with clear category tabs (`Forward`/`Reverse`, `Stock`/`Tuned`) before cutting over; confirm preference with user (see Open Question #1). |
| Changing `kerb-racing-plugin.ts` Free Play unlock rule alters economy tests                         | Med    | Update `kerb-racing-economy.test.ts` and confirm whether tracks 2–6 should be open in Free Play or gated behind Bronze medals (Open Question #2).                                             |
| Car-following shadow frustum causes shadow shimmer when camera moves                                | Med    | Texel-snap shadow camera target to shadow-map texel grid (`frustumWidth / 1024`).                                                                                                             |
| Wiring 4 dead Nebula Dash passives (`crit`, `phaseDodge`, `execute`, `deathAoe`) shifts DPS balance | High   | Keep `critMultiplier = 1.65`–`2.0`, cap `phaseDodge <= 0.25`, add unit assertions checking TTK stays within target sector pacing, and exclude Daily Op from gear passives (keep stock).       |
| Replacing `nebula-theme.ts` blue-slate palette changes visual identity sharply                      | Med    | Keep subtle desaturated tactical accents on top of neutral matte carbon `#121211`/`#1A1A18` per `AGENTS.md`, verify both Day & Night modes before committing.                                 |
| Large refactors (> 500L files) introduce unrelated regressions                                      | Med    | Only split files as natural, behavior-preserving seams during tasks that already touch them (`track-mesh.ts`, `combat.ts`, `nebula-hud.ts`).                                                  |

---

## Open Questions (Please Confirm Before Implementation)

1. **Kerb Racing — Track Unlocks:** Should tracks 2–6 be **open in Free Play** (fixing the server to match `LevelSelect.svelte` copy `"All 6 circuits open in Free Play"`), or **strictly gated by Bronze medal** (adding lock UI to `LevelSelect.svelte` to match `kerb-racing-plugin.ts`)?
2. **Kerb Racing — Car Visuals:** Should we keep lightweight **procedural silhouettes** differentiating GT3 / Drift / V10 (zero extra download), or promote a shared GLB loader into `src/lib/platform/` to reuse select models from `static/models/cars/` _(note: verify trademark/licensing in `ASSET_LICENSES.md` first — e.g. Ferrari/McLaren/F1 liveries)_?
3. **Kerb Racing — Leaderboard Split:** Okay to segment Time Trial leaderboards by **direction** (`forward` / `reverse`) and Race by **spec** (`stock` / `tuned`), while keeping existing boards readable?
4. **Nebula Dash — Theme Alignment:** Should Task 21 shift `nebula-theme.ts` fully to Side Quest's neutral matte carbon `--ka-*` tokens & flat 1px hairlines (per `AGENTS.md`), or keep a slightly cooler slate hangar feel?
5. **Nebula Dash — Did you also mean `Shooter`?** Confirm whether "nebula shooter" meant **Nebula Dash** only, or if we should also plan improvements for `src/lib/games/shooter/`.
