# Task Checklist: Shooter 2.0 — Tactical Arena Overhaul

Source plan: [`tasks/shooter-v2-plan.md`](./shooter-v2-plan.md)

**Commit rule:** 1 task = 1 local commit (`git commit --only ...`). **DO NOT push** unless explicitly requested.  
**Verification:** `npm run verify:game -- shooter --unit-only` after inner tasks, `npm run verify:game -- shooter` at Checkpoints 1–3, and `npm run verify:game -- shooter --all-browsers --with-hub` at Checkpoint 4.

---

## Phase 1: Smart AI, Separation & Spawn Telegraphs

### Task S1: Pre-allocated flow-field navigation & enemy separation grid

**Description:** Replace raw straight-line enemy movement (`combat.ts`) with a pure-TS `40×40` px arena navigation flow field (`Int16Array` BFS updated at `15 Hz`) and a coarse spatial separation pass so enemies smoothly route around cover crates and spread out instead of stacking onto one pixel.

**Acceptance criteria:**

- [x] `src/lib/games/shooter/game/navigation.ts` computes flow vectors around all 4 arenas' `covers[]` with zero allocations inside `stepFixed()`.
- [x] Enemies stuck behind a warehouse/foundry/reactor/courtyard cover block cleanly navigate around it within `<= 2.5s` in a headless Vitest test.
- [x] Active enemies apply soft separation impulses so 15+ simultaneous rushers maintain readable spacing instead of collapsing to distance `< radius`.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/shooter/navigation.test.ts`
- [x] Build succeeds: `npm run check`

**Dependencies:** None

**Files likely touched:**

- `src/lib/games/shooter/game/navigation.ts` (new)
- `src/lib/games/shooter/game/combat.ts`
- `src/lib/games/shooter/game/engine.ts`
- `tests/unit/shooter/navigation.test.ts` (new)

**Estimated scope:** Medium (4 files)

---

### Task S2: Telegraphed spawn portals & flanking/strafing tactics

**Description:** Add a `0.9s` spawn telegraph ring (`spawnDelay`) before enemies materialize and become solid/lethal, plus tactical behaviors: Troopers strafe perpendicular when in LOS, Flankers bias left/right around the player, and Bruisers lead slow targets slightly.

**Acceptance criteria:**

- [x] Enemies enter a non-colliding `spawning` state for `0.9s` with pulsing floor gate marker rendered in `pixi-actors.ts`.
- [x] Player cannot take unfair touch damage from a spawning enemy before its telegraph finishes.
- [x] Troopers strafe orthogonally at preferred range instead of standing motionless.

**Verification:**

- [x] Tests pass: `npm run verify:game -- shooter --unit-only`

**Dependencies:** Task S1

**Files likely touched:**

- `src/lib/games/shooter/game/pools.ts`
- `src/lib/games/shooter/game/waves.ts`
- `src/lib/games/shooter/game/combat.ts`
- `src/lib/games/shooter/renderer/pixi-actors.ts`

**Estimated scope:** Medium (4 files)

---

### Task S3: New Sniper enemy class & 2-phase Boss Juggernaut FSM

**Description:** Add the `sniper` enemy class (`0.8s` bright red laser sightline telegraph -> locked fast bolt) and upgrade `juggernaut` on every 5th wave into a true 2-phase boss (`PHASE_1 -> ENRAGED @ 50% HP` with brief stagger flash, minion call-in, wider spread + faster charge, and chain-explosion defeat event). Keep `rules.ts` score ceilings aligned.

**Acceptance criteria:**

- [x] `sniper` locks aim with a visible warning line for `0.8s` before firing a high-speed bolt.
- [x] `juggernaut` transitions cleanly at `<= 50%` HP into Phase 2 without stalling even under burst railgun damage.
- [x] `rules.ts` & `shooter-plugin.ts` validate `sniper` kills & boss phase bonuses cleanly.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/shooter/special-enemies.test.ts tests/unit/server/shooter-plugin.test.ts`

**Dependencies:** Task S2

**Files likely touched:**

- `src/lib/games/shooter/game/types.ts`
- `src/lib/games/shooter/game/weapons.ts`
- `src/lib/games/shooter/game/combat.ts`
- `src/lib/games/shooter/game/rules.ts`
- `src/lib/games/shooter/renderer/pixi-atlas.ts`

**Estimated scope:** Medium (5 files)

---

### Checkpoint 1: After Tasks S1–S3

- [x] `npm run verify:game -- shooter` passes (check, lint, unit, Chromium E2E, chunks)
- [x] Verify enemies navigate around cover and spread apart cleanly in real gameplay

---

## Phase 2: Gunplay Juice, Gadgets, Decals & Interactive Props

### Task S4: Persistent floor decal pool & directional death bursts

**Description:** Add a fixed ring-buffered floor decal pool (`MAX_DECALS = 96`) rendered beneath actors for barrel scorch craters, spent brass casings, and enemy elimination splatters, plus directional spark/debris bursts on every kill (scaled up for Bruisers/Bombers/Bosses).

**Acceptance criteria:**

- [x] Killed enemies burst into directional debris particles and leave subtle Theme-safe floor marks instead of vanishing instantly.
- [x] Barrel/bomb explosions stamp persistent scorch craters clamped to `MAX_DECALS = 96` (zero memory growth over long runs).
- [x] Decals clear cleanly on arena switch / restart and preserve `0` GC allocations per tick.

**Verification:**

- [x] Tests pass: `npm run verify:game -- shooter --unit-only`

**Dependencies:** Checkpoint 1

**Files likely touched:**

- `src/lib/games/shooter/renderer/pixi-decals.ts` (new)
- `src/lib/games/shooter/renderer/pixi-actors.ts`
- `src/lib/games/shooter/renderer/combat-effects.ts`
- `src/lib/games/shooter/renderer/pixi-scene.ts`

**Estimated scope:** Medium (4 files)

---

### Task S5: Secondary Gadget (`G` / Right-Click) & Cryo/Shock arena props

**Description:** Add a rechargeable **Frag Grenade** gadget (`G` or Right-Click, `8s` cooldown, bounces once off walls/cover with pulsing blast ring -> big AoE damage + knockback + scorch decal) and upgrade arena props with **Cryo Canisters** (chills enemies `35%` slower for `3.5s`) and **Shock Nodes** (arcs lightning to nearby foes).

**Acceptance criteria:**

- [x] Pressing `G` / Right-Click throws a grenade toward the cursor with visible fuse ring and detonation knockback.
- [x] Cryo blast slows affected enemies visibly (frost tint) and Shock Nodes chain up to 4 targets.
- [x] Touch UI exposes a dedicated Gadget button during active play.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/shooter/gadgets-and-props.test.ts`

**Dependencies:** Task S4

**Files likely touched:**

- `src/lib/games/shooter/game/gadgets.ts` (new)
- `src/lib/games/shooter/game/barrels.ts`
- `src/lib/games/shooter/game/engine.ts`
- `src/lib/games/shooter/renderer/shooter-input.ts`
- `src/lib/games/shooter/renderer/shooter-touch.ts`

**Estimated scope:** Medium (5 files)

---

### Task S6: Railgun sightline, weapon recoil kick & Active Reload sweet-spot

**Description:** Add a crisp subtle laser targeting line while holding the Railgun, directional recoil kick + brief muzzle flash cone per weapon, and a **Gears-style Active Reload** (pressing `E` again inside the highlighted `45–65%` window finishes reload instantly and grants `+20%` damage on that mag!).

**Acceptance criteria:**

- [x] Railgun draws a clipped cover-aware sightline matching its exact hitscan trajectory.
- [x] Pressing `E` inside the active reload window snaps reload complete immediately with chime & visual pulse; missing briefly locks reload attempt.
- [x] Subtle hit-stop (`30–55 ms`) triggers on shotgun multi-kills, barrel detonations, and Railgun crits.

**Verification:**

- [x] Tests pass: `npm run verify:game -- shooter --unit-only`

**Dependencies:** Task S5

**Files likely touched:**

- `src/lib/games/shooter/game/player-step.ts`
- `src/lib/games/shooter/renderer/pixi-player.ts`
- `src/lib/games/shooter/renderer/shooter-game.ts`
- `tests/unit/shooter/perks.test.ts`

**Estimated scope:** Medium (4 files)

---

### Checkpoint 2: After Tasks S4–S6

- [x] `npm run verify:game -- shooter` passes
- [x] Visual screenshot check confirms decals, spawn rings, Sniper sightline, Grenade ring & Railgun aim line

---

## Phase 3: Build-Defining Perks, Streak Announcer & Rank Grades

### Task S7: Expand perk pool to 10 build-defining roguelite perks

**Description:** Upgrade `perks.ts` and `perk-draft.ts` with 5 game-changing perks alongside the existing 5: **Chain Lightning** (crits arc to 2 nearby enemies), **Explosive Rounds** (kills pop small AoE), **Ricochet Slugs** (`1` bounce off walls/cover), **Vampiric Edge** (every 6th kill heals `+10 HP`), **Cryo Ammo** (shots chill targets `35%`), and **Tactical Drone** (orbiting mini-turret firing at nearest LOS foe).

**Acceptance criteria:**

- [x] All new perks execute deterministically in `src/lib/games/shooter/game/` with flat non-recursive loops.
- [x] `Ricochet Slugs` caps bounces at `1` per bullet; `Chain Lightning` caps jumps at `2`.
- [x] Perk draft UI highlights synergistic category tags (`OFFENSE`, `TACTICAL`, `SURVIVAL`).

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/shooter/perks.test.ts`

**Dependencies:** Checkpoint 2

**Files likely touched:**

- `src/lib/games/shooter/game/perks.ts`
- `src/lib/games/shooter/game/combat.ts`
- `src/lib/games/shooter/game/engine.ts`
- `src/lib/games/shooter/renderer/perk-draft.ts`
- `tests/unit/shooter/perks.test.ts`

**Estimated scope:** Medium (5 files)

---

### Task S8: Kill-streak announcer, wave breather & Rank Grades (`S/A/B/C`)

**Description:** Add crisp ephemeral kill-streak callouts (`DOUBLE KILL`, `TRIPLE`, `QUAD`, `RAMPAGE`), a `1.4s` dramatic wave-clear breather before the perk draft, and accuracy/combo/damage-weighted **Rank Grades (`S / A / B / C`)** displayed on Game Over and stored per arena in `save.ts` (`schemaVersion: 2`, migrating `v1 -> v2` safely!).

**Acceptance criteria:**

- [x] Multi-kills within the combo window pop clean fading callouts without blocking the crosshair.
- [x] End-of-run computes deterministic `S / A / B / C` grade from accuracy, peak combo, and wave reached.
- [x] `save.ts` migrates `v1` saves cleanly without losing existing best scores or medals.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/shooter/progression.test.ts`

**Dependencies:** Task S7

**Files likely touched:**

- `src/lib/games/shooter/game/rules.ts`
- `src/lib/games/shooter/progression/save.ts`
- `src/lib/games/shooter/progression/types.ts`
- `src/lib/games/shooter/renderer/shooter-hud.ts`
- `tests/unit/shooter/progression.test.ts`

**Estimated scope:** Medium (5 files)

---

### Checkpoint 3: After Tasks S7–S8

- [x] `npm run verify:game -- shooter` passes
- [x] Perk draft (`1.4s` breather + category tags), Run #2 kill-streak reset, and Wave 5 Boss HP bar (`ENRAGED` 50% notch + perk badges, centered cleanly across desktop `1280×720`/`1024×768`, tablet `768×1024`, `640×480`, and mobile `844×390`/`390×844` via `lg:grid-cols-[1fr_auto_1fr]`) visually verified in Chromium via live simulation/HUD modules; subjective balance feel playtest remains optional manual QA.

---

## Phase 4: Zero-Blur HUD, Boss Bar, Audio Polish & Full QA

### Task S9: Remove `backdrop-blur-sm`, streamline HUD & add low-HP vignette

**Description:** Strip GPU-expensive `backdrop-blur-sm` from active-play HUD pills, move weapon slots (`1–4` + `G` Gadget cooldown pip) into a compact **bottom-center dock**, replace monospace `HP: 100` with a crisp visual **HP bar + Dash pip**, add a pulsing crimson edge vignette when HP `< 30%`, and disable PixiJS MSAA when `dpr >= 1.5`.

**Acceptance criteria:**

- [x] Zero `backdrop-blur-*` classes remain on active-play HUD elements.
- [x] Preserves all existing `data-testid` attributes for E2E compatibility.
- [x] Low-HP vignette pulses subtly only when `hp / maxHp < 0.3` and respects `screenShake` preference / Day mode.

**Verification:**

- [x] Tests pass: `npm run verify:game -- shooter`

**Dependencies:** Checkpoint 3

**Files likely touched:**

- `src/lib/games/shooter/renderer/shooter-hud.ts`
- `src/lib/games/shooter/renderer/pixi-scene.ts`

**Estimated scope:** Small (2 files)

---

### Task S10: Top-center Boss HP bar & upgraded arena selection Menu

**Description:** Add a sleek top-center **Boss HP Bar** (visible only when a `juggernaut` boss is active, with a `50%` Phase 2 notch and warning pulse) and upgrade the Menu overlay with clean arena cards displaying mini-layout SVGs, best Score/Medal/Rank Grade (`S/A/B/C`), and weapon stat bars.

**Acceptance criteria:**

- [x] Boss HP bar animates smoothly on damage and displays clear Phase 2 notch + `ENRAGED` state.
- [x] Arena selection cards fit cleanly on both `1280×720` desktop and `390×844` / `844×390` mobile with zero overflow.

**Verification:**

- [x] Tests pass: `npm run verify:game -- shooter`

**Dependencies:** Task S9

**Files likely touched:**

- `src/lib/games/shooter/renderer/shooter-hud.ts`
- `src/lib/games/shooter/renderer/arena-preview.ts` (new lightweight SVG helper)

**Estimated scope:** Small (2 files)

---

### Task S11: Audio cue polish, E2E expansion, visual QA & memory sync

**Description:** Wire pitch-escalating `hit_marker` / `crit_kill` combos, Sniper lock warning, Grenade/Cryo/Shock cues, and Boss phase transition cues via existing `static/audio/shooter/` (+ optional procedural synth accents via `platformAudio.playSynthTone` so zero pack bloat!). Expand `tests/e2e/shooter/` to verify flow-field cover navigation, Gadget throw, Perk draft, Boss bar, Day/Night themes, mobile portrait/landscape, and 5× leak check. Update `.agent/memory/decisions.md`.

**Acceptance criteria:**

- [x] `npm run verify:game -- shooter --all-browsers` passes with zero console/page errors (`--with-hub` ran earlier: 45/48 passed, 3 pre-existing `pacman` 357-byte cold-load budget failures).
- [x] 5× SPA enter/exit leak cycle stays flat on contexts, textures, and heap.
- [x] Full repo `npm run verify` passes with zero chunks over `500,000` bytes.

**Verification:**

- [x] `npm run verify:game -- shooter --all-browsers` (12/12 passed)
- [x] `npm run verify` (exit 0)

**Dependencies:** Task S10

**Files likely touched:**

- `src/lib/games/shooter/renderer/shooter-game.ts`
- `tests/e2e/shooter/shooter.spec.ts`
- `.agent/memory/decisions.md`

**Estimated scope:** Medium (3 files)

---

### Checkpoint 4: Final (Shooter 2.0 Complete)

- [x] `npm run verify:game -- shooter --all-browsers` passes (`--with-hub` had 3 pre-existing `pacman` 357-byte cold-load budget failures, untouched by Shooter)
- [x] `npm run verify` passes cleanly
- [x] Screenshots reviewed (Menu, active combat w/ decals, spawn rings & grenade ring + `G 8s`/`G 7s` countdown, `?perf=1` non-overlapping `PerfMonitor`, Day mode w/ laser & scorch craters, mobile portrait & landscape, Wave 1 breather, Perk draft w/ category tags, Run #2 kill-streak reset, and Wave 5 Boss `ENRAGED` bar w/ perk badges & 50% notch)
- [x] Report exact results & remaining manual checks
