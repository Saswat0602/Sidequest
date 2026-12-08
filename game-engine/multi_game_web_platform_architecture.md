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
└── games/                              # [ADD] Heavy binary assets served outside Vite bundles
    ├── shared/                         # [ADD] Draco decoder WASM, shared UI SFX, fonts
    └── kerb-racing/                    # [ADD] .glb cars/tracks, .webp textures, .ogg engine audio

src/
├── lib/
│   ├── assets/                         # [EXISTING] Small icons, thumbnails, SVG UI assets
│   │
│   ├── platform/                       # [EXISTING] Expand this as your shared client engine
│   │   ├── engine/                     # [ADD] Build ONCE, import into all 30 games
│   │   │   ├── GameLoop.ts             # Fixed-timestep physics + clamped deltaTime render loop
│   │   │   ├── InputManager.ts         # Unified Keyboard, Mouse, Touch (nipplejs) & Gamepad
│   │   │   ├── AudioManager.ts         # Howler wrapper (master/SFX/music channels, mute, pitch)
│   │   │   ├── ObjectPool.ts           # Zero-GC pooling for bullets, sparks, smoke, enemies
│   │   │   ├── StateMachine.ts         # Standard FSM (LOADING -> MENU -> PLAYING -> PAUSED -> END)
│   │   │   ├── CameraJuice.ts          # Reusable screen shake, hit-stop (freeze frames), lerp
│   │   │   └── types.ts                # Shared PlayableGame lifecycle interface
│   │   │
│   │   ├── physics/                    # [ADD] Singleton WASM loaders
│   │   │   ├── rapier2d.ts             # Initializes Rapier2D WASM once per session
│   │   │   └── rapier3d.ts             # Initializes Rapier3D WASM once per session
│   │   │
│   │   ├── loaders/                    # [ADD] Unified asset & level parsers
│   │   │   ├── AssetPreloader.ts       # Progress-tracked loader for Pixi, GLTF/Draco, Audio
│   │   │   └── MapParser.ts            # Parses LDtk / Tiled JSON into sprites + Rapier colliders
│   │   │
│   │   ├── storage/                    # [ADD] Client-side caching & API sync
│   │   │   ├── local-db.ts             # Dexie (IndexedDB) for ghost laps & offline saves
│   │   │   └── sync-client.ts          # Talks cleanly to src/routes/api/ for scores & unlocks
│   │   │
│   │   ├── registry/                   # [ADD] Client-side mirror of server/games/registry.ts
│   │   │   └── client-registry.ts      # Lazy dynamic import() map + thumbnails/controls metadata
│   │   │
│   │   └── ui/                         # [ADD] Shared Svelte overlays for every game
│   │       ├── GameShell.svelte        # Fullscreen, Pause, Mute, Restart, Exit + lifecycle host
│   │       ├── LoadingOverlay.svelte   # Asset/WASM loading progress bar
│   │       ├── PauseMenu.svelte        # Settings, volume sliders, control bindings
│   │       ├── ResultsModal.svelte     # Score, PB, leaderboard submit, Next Level / Retry
│   │       ├── TouchOverlay.svelte     # Auto-enabled virtual joystick/buttons on touchscreens
│   │       └── PerfMonitor.svelte      # Dev-only FPS, draw calls & memory leak counter
│   │
│   ├── games/
│   │   └── kerb-racing/                # [EXISTING] Great template for all future games
│   │       ├── ai/                     # [EXISTING]
│   │       ├── audio/                  # [EXISTING]
│   │       ├── game/                   # [EXISTING]
│   │       ├── physics/                # [EXISTING]
│   │       ├── progression/            # [EXISTING]
│   │       ├── renderer/               # [EXISTING]
│   │       ├── track/                  # [EXISTING] (Swap per genre: levels/, waves/, sky/)
│   │       ├── ui/                     # [EXISTING] Game-specific HUD (speedometer, mini-map)
│   │       ├── workers/                # [ADD - Optional] Off-thread physics/AI for heavy 3D games
│   │       └── index.ts                # [ADD] Exports standard PlayableGame interface + manifest
│   │
│   └── server/                         # [EXISTING]
│       ├── auth/                       # [EXISTING]
│       ├── config/                     # [EXISTING]
│       ├── db/                         # [EXISTING]
│       ├── games/                      # [EXISTING]
│       │   ├── kerb-racing-plugin.ts   # [EXISTING]
│       │   ├── registry.ts             # [EXISTING]
│       │   ├── types.ts                # [EXISTING] -> Add score-validation & session hooks
│       │   └── anti-cheat.ts           # [ADD] Run-session tokens & sanity bounds per game
│       ├── repositories/               # [EXISTING]
│       ├── services/                   # [EXISTING]
│       └── index.ts                    # [EXISTING]
│
└── routes/
    ├── api/                            # [EXISTING]
    └── games/
        ├── kerb-racing/+page.svelte    # [EXISTING] Keep custom routes when needed
        └── [slug]/+page.svelte         # [ADD - Recommended] Auto-mounts the other 25+ games lazily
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
