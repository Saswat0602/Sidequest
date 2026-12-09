# Multi-Game Web Platform — Final Production Blueprint

Side Quest keeps each game in its own route and domain module. The platform provides shared input, fixed-step timing, account services, and a server plugin registry. Preserve those boundaries as new games are added.

Complete the persistence milestones in [the task checklist](../tasks/todo.md), then integrate one 2D title through the hub, save API, and teardown flow. Share code after both games demonstrate the same need.

## 1. Engine and Library Options

Evaluate the options below against a game's requirements, bundle size, and target devices. Kerb Racing already has vehicle physics, AI, rendering, input, and audio. A replacement needs an identified gap and a benchmark that demonstrates an improvement.

### Core Engines

| Layer                 | Package / Tool                                                        | Role Across All 20–30 Games                                                        |
| :-------------------- | :-------------------------------------------------------------------- | :--------------------------------------------------------------------------------- |
| **App, UI & Backend** | **SvelteKit + TypeScript**                                            | _(Existing)_ Zero-VDOM HUDs, game hub, auth, API, and server plugins.              |
| **2D Rendering**      | **PixiJS (`pixi.js` v8+)**                                            | All 2D games (Pac-Man, Ragdoll Archer, Angry Birds style, Devil Door, Space Dash). |
| **3D Rendering**      | **Three.js + Threlte (`@threlte/core`, `@threlte/extras`)**           | All 3D simulations (Kerb/F1 Racing, Fighter Plane Simulation).                     |
| **Physics (2D & 3D)** | **Rapier (`@dimforge/rapier2d-compat`, `@dimforge/rapier3d-compat`)** | Rust/WASM physics. Identical API for 2D and 3D; deterministic and fast.            |
| **Audio**             | **Howler.js (`howler`)**                                              | Overlapping SFX, pitch-shifted gunshots/impacts, looping RPM/jet audio.            |

### Supporting Subsystems

| Subsystem                    | Package / Tool                                       | Why You Need It                                                                                       |
| :--------------------------- | :--------------------------------------------------- | :---------------------------------------------------------------------------------------------------- |
| **Tweening & Game Juice**    | **GSAP (`gsap`)**                                    | Camera shake, recoil, slingshot snap-backs, moving traps, animated score popups.                      |
| **AI & Pathfinding**         | **`pathfinding`** (2D) + **`yuka`** (3D)             | Pac-Man ghost grid navigation; F1 racing-line AI & fighter jet dogfight steering.                     |
| **Visual Effects / Post-FX** | **`postprocessing`** (3D) + **`pixi-filters`** (2D)  | Laser bloom, high-speed motion blur, heat haze, damage flashes, glow trails.                          |
| **Level Editors (External)** | **LDtk** or **Tiled** (2D) + **Blender** (3D `.glb`) | Author 30+ levels visually as JSON / Draco-compressed `.glb` instead of hardcoding arrays.            |
| **Mobile & Gamepad Input**   | **`nipplejs`** + Native Gamepad API                  | Virtual touch joysticks/buttons for mobile + automatic Xbox/PS controller support.                    |
| **Offline & Replay Storage** | **Dexie.js (`dexie`)** (IndexedDB)                   | Store large local assets, offline progress, and F1 ghost lap telemetry before syncing to `server/db`. |

---

## 2. What to Add to Your Existing Folder Structure

The following layout illustrates where additional capabilities can live. Extend the current loop, input, and progression modules when those already own the capability.

```text
static/
└── audio/                              # [EXISTING] Served at /audio/... (14 packs, 168 WAVs)
    ├── audio_manifest.json             # [EXISTING] Runtime source of truth (src, loop, volume, jitter)
    ├── shared/                         # [EXISTING] 12 UI/countdown/star cues
    └── <pack>/                         # [EXISTING] 13 game audio packs + BGMs/loops

src/
├── lib/
│   ├── assets/                         # [EXISTING] Small icons, thumbnails, SVG UI assets
│   │
│   ├── platform/                       # [EXISTING] Shared client engine & UI host
│   │   ├── audio/                      # [EXISTING] Typed Sound & BGM engine
│   │   │   ├── types.ts                # ManifestSoundEntry, PlaySfxOptions, AudioPrefs
│   │   │   ├── manifest.ts             # AUDIO_PACK_CUES & resolveAudioPack(slug)
│   │   │   └── audio-engine.ts         # platformAudio (play, playBgm, playLoop, setSlowMo, releaseGame)
│   │   ├── engine/                     # [EXISTING] PlayableGame lifecycle types
│   │   │   └── types.ts                # PlayableGame & ClientGameRuntimeEntry
│   │   ├── progression/                # [EXISTING] Account state + outbox
│   │   │   ├── game-storage.ts         # createGameProgressClient + createAccountStateController
│   │   │   └── score-outbox.ts         # Offline localStorage queue -> /api/games/[slug]/scores
│   │   ├── storage/                    # [EXISTING] Safe browser persistence
│   │   │   ├── json-storage.ts         # sessionStorage guest isolation + localStorage theme/outbox
│   │   │   └── replay-db.ts            # IndexedDB best-lap ghost replays (signed-in only)
│   │   ├── registry/                   # [EXISTING] Lazy client loader
│   │   │   └── client-registry.ts      # () => import(...) map mirrored with server/games/registry.ts
│   │   └── ui/                         # [EXISTING] Shared Svelte shell & telemetry
│   │       ├── GameAccessGate.svelte   # Auth / Guest entry guard
│   │       ├── GameShell.svelte        # Unified loader, audio preload/eviction, ResizeObserver, destroy()
│   │       └── PerfMonitor.svelte      # ?perf=1 FPS, frame time, heap, GPU drawCalls/geometries
│   │
│   ├── games/
│   │   └── kerb-racing/                # [EXISTING] Template for all future games
│   │       ├── ai/                     # [EXISTING]
│   │       ├── audio/                  # [EXISTING] Procedural RPM/tyre engine + shared cues
│   │       ├── game/                   # [EXISTING]
│   │       ├── physics/                # [EXISTING]
│   │       ├── progression/            # [EXISTING]
│   │       ├── renderer/               # [EXISTING]
│   │       ├── track/                  # [EXISTING] (Swap per genre: levels/, waves/, sky/)
│   │       └── ui/                     # [EXISTING] GameCanvas + KerbRacingApp
│   │
│   └── server/                         # [EXISTING]
│       ├── auth/                       # [EXISTING]
│       ├── config/                     # [EXISTING]
│       ├── db/                         # [EXISTING]
│       ├── games/                      # [EXISTING]
│       │   ├── kerb-racing-plugin.ts   # [EXISTING]
│       │   ├── neon-dash-plugin.ts     # [EXISTING]
│       │   ├── ping-pong-plugin.ts     # [EXISTING]
│       │   ├── registry.ts             # [EXISTING]
│       │   ├── types.ts                # [EXISTING]
│       │   └── anti-cheat.ts           # [EXISTING] HMAC-SHA256 signed runTokens + min-duration check
│       ├── repositories/               # [EXISTING]
│       ├── services/                   # [EXISTING]
│       └── index.ts                    # [EXISTING]
│
└── routes/
    ├── api/
    │   └── games/[slug]/
    │       ├── session/+server.ts      # [EXISTING] Issues signed anti-cheat runToken
    │       ├── state/+server.ts        # [EXISTING] GET/PUT unified game state
    │       └── scores/+server.ts       # [EXISTING] GET/POST unified validated scores
    └── games/
        ├── kerb-racing/+page.svelte    # [EXISTING] Thin wrapper -> <GameShell>
        ├── ping-pong/+page.svelte      # [EXISTING] Thin wrapper -> <GameShell>
        ├── neon-dash/+page.svelte      # [EXISTING] Thin wrapper -> <GameShell>
        └── [slug]/+page.svelte         # [EXISTING] Dynamic fallback route for future games 4–30
```

---

## 3. Mandatory Contracts to Keep 30 Games Stable

### A. Client Lifecycle Contract (`platform/engine/types.ts`)

Every game's `index.ts` must implement one strict interface so `GameShell.svelte` can boot, pause, and destroy any game identically:

```typescript
export interface PlayableGame {
	readonly slug: string;
	init(container: HTMLElement, onProgress?: (pct: number) => void): Promise<void>;
	start(): void;
	pause(): void;
	resume(): void;
	restart(): void;
	resize(width: number, height: number): void;
	destroy(): void; // MANDATORY: zero leaks allowed
}
```

### B. Strict Memory Disposal Checklist (Inside `destroy()`)

Switching between 5–10 WebGL games in one browser tab will crash RAM if anything leaks. Every game's `destroy()` must:

1. Stop `GameLoop` (`cancelAnimationFrame`).
2. Call `world.free()` on the Rapier2D / Rapier3D physics world.
3. Dispose rendering GPU buffers:
   - **PixiJS:** `app.destroy(true, { children: true, texture: true })`.
   - **Three.js:** Traverse scene and `.dispose()` every geometry, material, texture, and postprocessing `EffectComposer`.
4. Unload or stop all game-specific looping Howler sounds and clear `InputManager` listeners.
5. Terminate any active Web Workers created by that game.

### C. Server Plugin Validation (`server/games/anti-cheat.ts`)

The unified API currently derives public standings from accepted scores and keeps browser career imports private. Future ranked modes should issue an account- and game-bound run ID with an expiry, and record submissions idempotently:

1. **`POST /api/games/[slug]/session`:** Issues a signed `runId` + server timestamp when a match starts.
2. **`POST /api/games/[slug]/scores`:** The game plugin validates the run ID, duration, and score bounds. Competitive modes require evidence the server can verify, such as deterministic input replay.

### D. Unified Static Audio & BGM Standard (`static/audio/` + `src/lib/platform/audio/`)

All 168 cues across 14 packs live in `static/audio/` (`.wav`, or drop-in `.ogg`/CC0 swaps updated in `static/audio/audio_manifest.json` with zero game code edits):

| Pack              | Files | BGM & Continuous `[LOOP]` Cues                             | Scenario SFX Keys                                                                                                                                                                                                                                                                      |
| :---------------- | :---- | :--------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shared/`         | 12    | —                                                          | `ui_hover`, `ui_click`, `ui_back`, `ui_toggle`, `modal_open`, `modal_close`, `countdown_321`, `countdown_go`, `star_1`, `star_2`, `star_3`, `error_buzz`                                                                                                                               |
| `angrybird/`      | 19    | `bgm_meadow`                                               | `sling_stretch`, `sling_release`, `bird_launch_red`, `bird_ability_turbo`, `bird_ability_split`, `bird_ability_bomb`, `bird_ability_egg`, `ice_hit`, `ice_break`, `wood_hit`, `wood_break`, `stone_hit`, `stone_break`, `tnt_explode`, `pig_hit`, `pig_pop`, `level_win`, `level_fail` |
| `devil/`          | 14    | `bgm_troll`, `trap_saw_loop`                               | `step`, `jump`, `land`, `trap_floor_drop`, `trap_spikes`, `trap_crusher`, `trap_spring`, `trap_door_flee`, `death_pop`, `key_pickup`, `door_enter`, `crown_win`                                                                                                                        |
| `pacman/`         | 12    | `siren_tier1`, `siren_tier2`, `siren_fright`, `siren_eyes` | `intro_jingle`, `waka_1`, `waka_2`, `power_pellet`, `ghost_eaten`, `fruit_bonus`, `extra_life`, `death`                                                                                                                                                                                |
| `tresure/`        | 14    | `bgm_island`, `bgm_ruins`                                  | `step_sand`, `step_grass`, `step_stone`, `step_water`, `sonar_ping`, `shovel_dig`, `bottle_map`, `relic_found`, `coin_shop`, `rune_gate`, `lantern_flash`, `sentinel_hit`                                                                                                              |
| `ragdoll-archer/` | 11    | `bgm_duel`                                                 | `bow_draw`, `bow_release`, `arrow_whoosh`, `arrow_wood`, `arrow_armor`, `arrow_body`, `headshot_crit`, `ragdoll_thud`, `slowmo_whoosh`, `match_win`                                                                                                                                    |
| `skyhook/`        | 9     | `bgm_skyhook`, `wind_loop`                                 | `hook_fire`, `hook_latch`, `hook_release`, `boost_ring`, `bounce_pad`, `hazard_zap`, `finish_portal`                                                                                                                                                                                   |
| `neon-blade/`     | 11    | `bgm_cyber`                                                | `slash_1`, `slash_2`, `slash_charged`, `parry_slice`, `dash_zip`, `enemy_telegraph`, `enemy_cleave`, `combo_ping`, `slowmo_enter`, `stage_clear`                                                                                                                                       |
| `neon-dash/`      | 8     | `bgm_dash`                                                 | `jump`, `air_dash`, `gravity_flip`, `speed_pad`, `orb_pickup`, `near_miss`, `crash_shatter`                                                                                                                                                                                            |
| `space-dash/`     | 9     | `bgm_space`, `thruster_loop`                               | `lane_shift`, `hyper_boost`, `energy_cell`, `shield_hit`, `shield_down`, `hull_alarm`, `ship_explode`                                                                                                                                                                                  |
| `shooter/`        | 13    | `bgm_combat`                                               | `gun_pistol`, `gun_shotgun`, `gun_smg`, `gun_railgun`, `dry_click`, `reload`, `hit_marker`, `crit_kill`, `barrel_explode`, `pickup_ammo`, `dodge_roll`, `wave_clear`                                                                                                                   |
| `pingpong/`       | 9     | `bgm_lofi`                                                 | `paddle_hit_1`, `paddle_hit_2`, `table_bounce`, `power_smash`, `net_cord`, `point_win`, `point_lose`, `match_win`                                                                                                                                                                      |
| `arcade1-10/`     | 13    | `bgm_retro_upbeat`, `bgm_retro_action`, `ufo_warble`       | `tetris_rotate`, `tetris_drop`, `tetris_clear`, `retro_laser`, `retro_explode`, `invader_step`, `apple_blip`, `dash_jump`, `mine_flag`, `suika_merge`                                                                                                                                  |
| `arcade11-20/`    | 14    | `bgm_puzzle_chill`, `bgm_versus_pulse`                     | `tile_slide`, `crate_push`, `turret_zap`, `tank_cannon`, `ricochet_ping`, `heal_chime`, `golf_putt`, `golf_cup`, `puck_clack`, `tron_turn`, `disc_drop`, `goal_horn`                                                                                                                   |

- Optional production compression: batch-convert `.wav` → `.ogg` (`ffmpeg -i file.wav -c:a libvorbis -q:a 4 file.ogg`) and update `"src"` inside `static/audio/audio_manifest.json` (~7.8 MB → ~1.5 MB).

---

## 4. Custom Simulation Modules (No Extra Engine Needed)

Your 3D and physics-heavy genres require small domain modules inside each game's `physics/` folder:

- **Kerb / F1 Racing (`kerb-racing/physics/`):**
  - Use Rapier3D's `DynamicRayCastVehicleController` for suspension and wheels.
  - Add a custom vehicle dynamics module for **speed-based downforce**, **lateral tire grip / slip curves**, **kerb rumble impulses**, and **RPM-to-gear audio modulation**.
  - Use **Yuka** waypoint paths + rubber-banding/overtake steering for AI racers.
- **Fighter Plane Simulation (`fighter-jet/physics/`):**
  - Apply 4 calculated forces each fixed physics tick ($dt = 1/60$): **Thrust**, **Aerodynamic Drag**, **Lift** (airspeed $\times$ angle of attack), and **Pitch/Roll/Yaw torque**.
  - Use Three.js `InstancedMesh` for volumetric clouds, flak, and missiles to keep draw calls low.
- **Ragdoll Archer (`ragdoll-archer/physics/`):**
  - Assemble limbs via Rapier2D **Revolute Joints** with angle limits; apply impulse + brief **hit-stop** ($35\text{ ms}$) on arrow collision.
- **Angry Birds Style (`slingshot-siege/physics/`):**
  - Trigger destructible block damage from Rapier2D contact force magnitude (`totalForceMagnitude`), with material presets (glass, wood, stone) and pooled debris particles.
- **Devil Door (`devil-door/physics/`):**
  - Use Rapier2D's **Kinematic Character Controller** (never a dynamic rolling body) with **coyote time** ($100\text{ ms}$), **jump buffering** ($100\text{ ms}$), and GSAP-driven trap triggers loaded from LDtk/Tiled JSON.
- **Pac-Man & Space Dash (`pacman/`, `space-dash/`):**
  - Pac-Man: Pure tile grid + `pathfinding` (no heavy physics engine needed) with authentic ghost personality states (Chase, Scatter, Frightened).
  - Space Dash: Heavy `ObjectPool` usage, PixiJS additive blending (`blendMode = 'add'`) for lasers, and wave-director pacing.

---

## 5. "Full Playable Game" Production Gate (Per Game)

Before marking any game complete in `client-registry.ts` and `server/games/registry.ts`, verify all 7 items:

- [ ] **Full State Loop:** Title screen / level select $\rightarrow$ Tutorial or visual controls hint $\rightarrow$ Gameplay $\rightarrow$ Pause $\rightarrow$ Win/Lose modal $\rightarrow$ Instant Restart.
- [ ] **60+ FPS Floor:** Locked 60 FPS on integrated graphics; physics runs on a fixed timestep independent of 60Hz/120Hz/144Hz monitors.
- [ ] **Game Juice Pass:** Screen shake, hit-stop on big impacts, particle bursts, pitch-varied SFX, and smooth camera lerping are wired in.
- [ ] **Leak Stress Test:** Enter and exit the game 5 times in a row while watching `PerfMonitor.svelte` and Chrome Memory tab—heap and GPU textures return to baseline.
- [ ] **Bundle Discipline:** Game code is dynamically imported (`() => import(...)`) and total initial game asset download stays under **5–10 MB** (`.webp`, `.ogg`, Draco `.glb`).
- [ ] **Multi-Input Ready:** Playable with Keyboard/Mouse, Gamepad, and (where applicable) `TouchOverlay.svelte`.
- [ ] **Server Synced:** High scores, unlocks, or fastest laps validate cleanly through `server/games/<slug>-plugin.ts` and persist in `server/db` (with offline fallback in Dexie).
