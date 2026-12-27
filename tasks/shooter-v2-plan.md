# Implementation Plan: Shooter 2.0 — Tactical Arena Overhaul

**Target Game:** `shooter` (`src/lib/games/shooter/`, `/games/shooter`)  
**Task List Target:** [`tasks/shooter-v2-todo.md`](./shooter-v2-todo.md)  
**Status:** Plan only — zero Shooter code modified yet.  
**Commit rule:** 1 task = 1 local commit (`git commit --only ...`), **no push**.

---

## Deep Diagnosis: Why Shooter Feels Flat / "Stupid" Right Now

Every flaw below was confirmed directly in `src/lib/games/shooter/`:

| #   | Category           | What's Broken Today (Exact Code Evidence)                                                                                                                                    | Player-Facing Impact                                                               |
| --- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| 1   | **Enemy AI**       | `combat.ts:271-306` moves enemies along raw `normalize(player - enemy)` with **zero obstacle avoidance/pathfinding** and **zero enemy-vs-enemy separation**.                 | Enemies get stuck head-first on cover crates and stack into one overlapping blob.  |
| 2   | **Enemy Spawns**   | `waves.ts:36` teleports enemies straight onto fixed corner gates with **zero spawn telegraph ring/delay**.                                                                   | Cheap sudden damage if player is near a gate.                                      |
| 3   | **Combat Feel**    | `combat.ts:104-118` instantly sets `e.active = false` on kill — **zero death bursts, zero floor scorch/debris decals, zero hit-stop punch on normal shotguns/barrels**.      | Guns feel like clicking disappearing stickers instead of visceral tactical combat. |
| 4   | **Weapon Loop**    | `weapons.ts:30-128` unlocks all 4 weapons with no **secondary gadget** (Grenade/EMP), no **Railgun aim line**, no **Active Reload** bonus, and no **ricochet/pierce**.       | Nothing tactical to do beyond holding Left Click and walking backward.             |
| 5   | **Boring Perks**   | `perks.ts:3-46` only offers 5 tiny math tweaks (`+12% reload`, `+20% mag`, `+0.25× crit`, `-10% dash`, `+35 HP`).                                                            | Wave-clear perk draft feels pointless — builds never change how you play.          |
| 6   | **Boss / Waves**   | `rules.ts:36` just swaps 1 slot for `juggernaut` on wave 5 with a plain 12-bolt ring and straight charge. **No boss HP bar, no phases, no wave pacing/breather.**            | Wave 5 doesn't feel like a boss event.                                             |
| 7   | **Arena & Props**  | `pixi-arena.ts` is flat checkerboards + rectangles. Only red barrels exist; **zero persistent scorch decals, zero ambient vignette, zero cover destruction/hazard variety**. | Every arena looks and plays identically.                                           |
| 8   | **HUD & Perf**     | `shooter-hud.ts:74,83,93` uses **`backdrop-blur-sm` over live WebGL**, plain monospace `HP: 100` text, crowded top bar, no **low-HP vignette** or **kill-streak banner**.    | Frame pacing hitches on Retina/Safari/mobile + weak situational awareness.         |
| 9   | **No Progression** | No **Rank Grades (S/A/B/C)**, no **multi-wave campaign/endless clarity**, no **loadout unlocks/armory upgrades**, no **kill-feed/streak announcer**.                         | Zero reason to replay after 1 run.                                                 |

---

## Target Vision: "Tactical Top-Down Action Arena" (Hotline Miami × Nuclear Throne × Brotato)

Keep Shooter **zero new npm deps**, **pure-TS deterministic 60 Hz sim**, **PixiJS v8 atlased**, and **Day/Night `--ka-*` editorial** — while transforming every second of gameplay:

1. **Smart Squad AI:**
   - **Pre-baked per-arena Flow Field / Wall-Slide Navigation Grid** (`40×40` px cells computed once on arena load — zero allocations per frame!) so enemies smoothly route **around cover** instead of nose-bumping walls.
   - **O(1) Spatial-Grid Enemy Separation** so hordes spread cleanly into flanking arcs instead of collapsing into 1 pixel.
   - **Distinct Enemy Roles:** Flanker (rushes diagonally around cover), Trooper (peeks/strafes + aimed burst), Bruiser (suppressing spread fan), Shielder (rotates slowly; vulnerable to explosions/flanks/pierce), Bomber (telegraphed fuse + chain reaction), **Sniper** (new! laser sightline telegraph `0.8s` -> fast bolt!), and **Multi-Phase Boss Juggernaut** (`ENFORCING -> ENRAGED @ 50%` with dedicated top-center Boss HP bar, minion call-ins, and chain explosion finale!).
   - **Telegraphed Spawn Portals:** `0.9s` floor hazard ring before every enemy materializes.
2. **Visceral Gunplay & Persistent Battlefield:**
   - **Weapon-specific tactile juice:** Shotgun knockback + directional kick + brass shells; Railgun faint **targeting line** + piercing electric arc + micro hit-stop; **Frag Grenade / EMP Charge** (`G` / Right-Click) on cooldown with parabolic arc, bounce, and blast radius telegraph!
   - **Persistent Arena Decal Layer** (ring-buffered `Sprite` pool of `<= 96` decals): barrel scorch craters, dark shell casings, and enemy impact marks that stay on the floor for the whole run!
   - **Death Bursts & Debris:** directional spark/shard pools + subtle enemy knock-corpse fade + floating crisp **DOUBLE / TRIPLE / RAMPAGE** kill-streak banner.
   - **Environmental Props:** Explosive **Fuel Drums** + **Cryo Canisters** (chills/slows nearby enemies in blue frost ring for `3.5s`!) + **Shock Nodes** (arcs lightning between nearby enemies!).
3. **Build-Defining Roguelite Perks (10 Fun Perks Replacing 5 Boring Numbers):**
   - Keep existing 5 refined slightly + add 5 **game-changing perks**: **Chain Lightning** (crits arc to 2 nearby enemies), **Explosive Rounds** (kills pop tiny blast), **Ricochet Slugs** (bullets bounce once off walls/cover!), **Vampiric Edge** (every 6th kill heals `+10 HP`), **Tactical Drone** (auto-firing orbiting mini-turret!), **Cryo Ammo** (shots slow targets 35%).
4. **Clean, Zero-Blur Edge-Pinned HUD + Boss Bar + Meta Progression:**
   - **Remove all `backdrop-blur-sm`** from active-play HUD; disable WebGL MSAA at `dpr >= 1.5`.
   - **Visual HP & Dash Bars**, diegetic **cursor reload ring**, low-HP **crimson edge pulse**, top-center **Boss HP Bar** (with 50% phase notch) only during Wave 5/10/15..., compact **bottom-center weapon dock** (`1–4` + `G` Grenade pip) so the top stays clean!
   - **Arena Cards** showing layout mini-SVG + best Medal/Rank (`S/A/B/C`) + **Active Reload** sweet-spot bar inside the reload ring!
   - **Server-safe Meta Mastery (`schemaVersion: 2`):** keep existing `warehouse`/`foundry`/`reactor`/`courtyard` score wires backwards-compatible while adding **Rank Grade (`S/A/B/C`)** persistence.

---

## Dependency Graph

```text
Phase 1: Smart AI, Separation & Spawn Telegraphs (Fixes "Stupid Enemies")
  S1: Spatial grid + enemy-vs-enemy separation + wall-slide/BFS flow field
  S2: Telegraphed spawn portals (0.9s ring) + smart Trooper/Flanker/Bruiser tactics
  S3: New Sniper class (0.8s laser sight telegraph) & Boss Juggernaut 2-phase FSM
  └── Checkpoint 1 (Unit + Chromium E2E)

Phase 2: Gunplay Juice, Gadgets, Decals & Props
  S4: Persistent decal pool (scorch marks, casings, splatters) + directional death bursts
  S5: Frag Grenade / EMP Gadget (G / Right-Click) + Cryo Canister & Shock Node props
  S6: Railgun sightline, weapon recoil kick, Active Reload sweet-spot & hit-stop tune
  └── Checkpoint 2 (Unit + Chromium E2E + visual check)

Phase 3: Build-Defining Perks & Streak Pacing
  S7: Expand perks (Chain Lightning, Explosive Kills, Ricochet, Vampiric, Cryo, Drone)
  S8: Wave pacing breather, kill-streak announcer (DOUBLE/TRIPLE/RAMPAGE) & Rank S/A/B/C
  └── Checkpoint 3 (Unit + Playwright)

Phase 4: Zero-Blur HUD, Boss Bar, Perf & Cross-Browser QA
  S9:  Remove backdrop-blur-sm, bottom weapon+gadget dock, HP/Dash bars & low-HP vignette
  S10: Top-center Boss HP bar (phase notch), diegetic reload/grenade arc & upgraded Menu cards
  S11: Audio polish (enemy shoot/sniper lock, gadget blast, streak stings, boss horn) + E2E
  └── Checkpoint 4 (All-browser E2E + 5x leak check + full npm run verify)
```

---

## Risks and Mitigations

| Risk                                                            | Impact | Mitigation                                                                                                                                   |
| --------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Flow-field BFS recalculations cause frame spikes                | High   | Pre-compute/cache grid once per arena + update distance field on a **15 Hz throttle** (every 4 ticks) with pre-allocated `Int16Array`!       |
| Anti-cheat `shooter-plugin.ts` rejects higher scores from perks | High   | Keep score-ceiling formula in `rules.ts` updated alongside `Sniper`/gadget/combo bonuses & preserve existing `ARENA_CODE` integers `0..3`.   |
| Ricochet bullets / chain lightning cause recursive loop bugs    | Med    | Cap `bouncesLeft = 1` per projectile and run chain lightning in a flat single-pass `for` loop (zero recursion).                              |
| Too many decals hurt PixiJS fill-rate on mobile                 | Med    | Fixed ring buffer (`MAX_DECALS = 96`) drawn inside 1 batched `Container` with atlas textures (1 draw call).                                  |
| Existing Shooter unit/E2E tests break during HUD move           | Low    | Preserve `data-testid` attributes (`shooter-wave`, `shooter-hp`, `shooter-score`, `shooter-ammo`, `shooter-weapon-slot-*`, `shooter-perks`). |

---

## Open Questions (Confirm Before Starting S1)

1. **Secondary Gadget default:** **Frag Grenade** (area blast + knockback, recommended), **EMP Shock Pulse** (stuns + clears enemy bullets + shatters shields), or selectable on the Menu?
2. **Wave structure:** Keep **Endless escalating waves with Boss every 5 waves**, or add a short **5-Wave Tactical Blitz** mode with victory screen + `S/A/B/C` Rank?
3. **Meta Progression:** Keep upgrades run-scoped via the 10 new roguelite perks (cleanest & fastest), or also add persistent **Armory Stat Upgrades** (like Nebula Dash)?
4. **Remaining `tasks/plan.md` & `tasks/todo.md`:** Kept untouched because `todo.md` still has 8 unchecked Nebula Dash manual checks — confirm if you want those deleted too.
