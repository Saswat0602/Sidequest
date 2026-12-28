# Implementation Plan: Midnight Apex 3D — 43-Car Real `.glb` Pipeline Fix & Integration

Source kit: `dev/midnight-apex-3d-43-cars-pipeline/` (untracked reference)
Tasks tracked in: [`tasks/midnight-apex-43-cars-todo.md`](./midnight-apex-43-cars-todo.md)
Note: Dedicated files are used so unchecked items in [`tasks/todo.md`](./todo.md) and completed baseline records in [`tasks/midnight-apex-todo.md`](./midnight-apex-todo.md) stay untouched.

## Overview

Fix every defect found in `dev/midnight-apex-3d-43-cars-pipeline/` (CSP-blocked Draco CDN, `public/` vs `static/` directory mismatch, `RealCarLoader.ts` memory/race/glass `transmission`/LRU/livery/wheel/thumbnail bugs, `optimize-all-cars.sh` `awk` quoting bug, and `verify-roster.mjs` GLB validation) and integrate its **43 playable cars + 2 police interceptors** into **Midnight Apex 3D** (`src/lib/games/midnight-apex/`) with zero new npm runtime dependencies.

Because `0` `.glb` files are currently downloaded, the runtime is **partial-safe and zero-404**: `static/models/cars/available-cars.json` ships initialized with `{ schemaVersion: 1, readyCount: 0, missingCount: 45, cars: [], police: [] }`, procedural rigs (`car-factory.ts`) render immediately with zero 404s, and any downloaded subset swaps in seamlessly after running `scripts/midnight-apex/optimize-all-cars.sh` and `scripts/midnight-apex/verify-roster.mjs`.

## Architecture Decisions

1. **CSP-Local Draco Decoder (`static/draco/gltf/`):** Vendor Apache-2.0 glTF Draco files (`763,341` B total) from `node_modules/three/examples/jsm/libs/draco/gltf/` and default `DRACOLoader` to `'/draco/gltf/'`. Loaded strictly on demand when a Draco `.glb` is present; satisfies `vite.config.ts` CSP (`'self'` + `'wasm-unsafe-eval'`).
2. **SvelteKit `static/` Paths & Zero-404 Manifest:** Target `static/models/cars/` (served at `/models/cars/`) everywhere instead of `public/models/cars/`. Ship an empty `available-cars.json` so browsers and Playwright never log HTTP 404 errors before models are downloaded.
3. **Zero-`transmission` PBR Glass & Multi-Pin LRU:** Replace `transmission: 0.55` (extra opaque render-target pass every frame) with specular translucent glass. Pin player + active cops + boss via `ReadonlySet<string>` without dropping pinned IDs from `lruOrder`. Deduplicate disposed geometries, materials, and textures via `Set`s.
4. **Pure Domain Isolation & Data-Driven Car Powers:** Replace hardcoded `car.id` ternaries in `computeEffectiveStats()` with `CarPowerTraits` on all 43 `CarDefinition` entries. Zero `three`, DOM, or Svelte imports in `src/lib/games/midnight-apex/game/`.
5. **Instant Procedural Mount + Race-Guarded Async GLB Swap:** Mount `car-factory.ts` synchronously on showroom/car switch; if the car is present in `available-cars.json`, load `.glb` asynchronously guarded by a monotonic `playerSwapSeq` token and `disposed` check.
6. **Single-Canvas 43-Car Garage:** Keep one WebGL turntable in the Showroom and render the 43-car Garage as a scrollable DOM grid with lazy 2D PNG thumbnails (or SVG silhouette fallbacks when no PNG exists), class filter pills (`ALL | C | B | A | S | S+ | F1`), and brand/model search.
7. **Zero New Runtime Dependencies:** Reuse installed `three@^0.187.0` (`GLTFLoader`, `DRACOLoader`, `RoomEnvironment`). `@gltf-transform/cli` is invoked offline via `npx` only.

## Task List

### Phase 1: Assets, CSP-Local Draco & Offline `.glb` Pipeline

- Task 1 — Vendor local Draco decoder, cache headers, `.gitignore`, and license ledger
- Task 2 — Move and fix `cars-43-roster.json`, `optimize-all-cars.sh`, and `optimize-all-cars.ps1`
- Task 3 — Harden `verify-roster.mjs` with GLB binary header validation and emit initial empty `available-cars.json`
- Checkpoint 1 — Pipeline & Static Compliance

### Phase 2: Pure 43-Car Data, F1 Physics, Save v2 Migration & Server Plugin

- Task 4 — Extend pure domain types for `'S+' | 'F1'`, `CarPowerTraits`, and model manifest refs
- Task 5 — Expand `game/cars.ts` to 43 cars, 2 police refs, normalized stats, and `LEGACY_CAR_ID_MAP`
- Task 6 — Wire `powerTraits`, F1 downforce/roll/DRS physics, and `chopperMineJammer` into sim modules
- Task 7 — Upgrade `save.ts` (v1 → v2 migration), `midnight-apex-plugin.ts`, and pure unit tests
- Checkpoint 2 — Pure Simulation, Save & Server Validation

### Phase 3: Hardened `RealCarLoader` & `ApexScene` Integration

- Task 8 — Port and harden `renderer/real-car-loader.ts` (LRU, disposal, glass, livery recolor, `flipY180`)
- Task 9 — Add unit tests for `real-car-loader.ts` pure helpers
- Task 10 — Integrate `RoomEnvironment`, async GLB swaps, police lightbar overlay, and F1 FOV into `apex-scene.ts`
- Checkpoint 3 — Renderer & Memory Safety

### Phase 4: 43-Car Scalable Garage UI, E2E & Optional Thumbnail Capture

- Task 11 — Upgrade `apex-ui.ts` & `apex-ui.css` for 43 cars with class filters, search, and zero-404 2D thumbnails
- Task 12 — Update Playwright E2E spec, add optional `capture-thumbs.mjs`, and run full verification gate
- Checkpoint 4 — Full Verification Gate & Visual Review

## Risks and Mitigations

| Risk                                                                         | Impact                   | Mitigation                                                                                                                 |
| ---------------------------------------------------------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| Sketchfab trademarked brands (Ferrari, Porsche, Red Bull F1)                 | High (commercial launch) | Keep attribution in `ASSET_LICENSES.md` / `CREDITS.md` for portfolio use; require logo strip / CC0 swap before paid launch |
| Unbounded `.glb` repo bloat (~15–40 MB)                                      | Medium                   | Gitignore `raw-downloads/` (and `static/models/cars/*.glb` if approved in Open Question 2)                                 |
| Renamed Sketchfab HTML login pages saved as `.glb`                           | Medium                   | `verify-roster.mjs` rejects any file failing magic `0x46546C67` (`glTF`), version `2`, and byte-length match               |
| Mobile/Chromebook GPU stall from `transmission` glass or multi-canvas garage | High                     | Use specular translucent glass (`opacity: 0.48`, no `transmission`) and strictly 1 WebGL canvas                            |
| Async GLB load race on rapid car switches or route exit                      | High                     | Monotonic `playerSwapSeq` token, `disposed` check, in-flight promise dedup, and immediate disposal of stale GLTFs          |
| Client chunk budget regression (`> 500,000` B)                               | Medium                   | Three.js loaders already split into `vendor-three` (`maxSize: 380_000`); verify via `check:chunks`                         |

## Open Questions (Confirm Before Starting Task 1)

1. **Legacy 10-car compatibility:** Migrate `schemaVersion: 1` saves to `2` via `LEGACY_CAR_ID_MAP` (recommended), or treat legacy IDs strictly as read-time aliases dropped on next save?
2. **`.glb` binary storage in Git:** Gitignore `static/models/cars/*.glb` and captured thumbnails (recommended), or commit optimized `.glb`s directly?
3. **Unlock policy:** Keep **price-only** unlocks (`$0`–`$550,000`, matching `cars-43-roster.json`), or add class-tiered `unlockStage` campaign gates (`C: 0` → `F1: 5`)?
4. **Branding:** Keep real automaker/F1 names from `cars-43-roster.json` (private/portfolio with attribution), or use unbranded/fictional display aliases now?
