# Midnight Apex 3D — 43-Car Real `.glb` Pipeline Task Breakdown

Source plan: [`tasks/midnight-apex-43-cars-plan.md`](./midnight-apex-43-cars-plan.md)
Artifact plan: `midnight-apex-43-cars-plan.md`

Use `npm run verify:game -- midnight-apex --unit-only` during inner loops, `npm run verify:game -- midnight-apex` at checkpoints, and `npm run verify` at release. **Local commits only — NO `git push`.**

> **Pending user confirmation before Task 1:** legacy 10-car migration strategy (`schemaVersion: 2` + `LEGACY_CAR_ID_MAP`), whether to gitignore `static/models/cars/*.glb`, price-only vs class-tiered `unlockStage` gates, and real vs unbranded display names.

---

## Phase 1: Assets, CSP-Local Draco & Offline `.glb` Pipeline

### Task 1: Vendor local Draco decoder, cache headers, `.gitignore`, and license ledger

**Description:** Copy the Apache-2.0 glTF Draco decoder files (`draco_decoder.js`, `draco_decoder.wasm`, `draco_wasm_wrapper.js`, ~763 KB total) from `node_modules/three/examples/jsm/libs/draco/gltf/` to `static/draco/gltf/` so Draco decoding complies with Side Quest's CSP (`'self'` + `'wasm-unsafe-eval'`). Add cache headers in `vercel.json`, ignore `/raw-downloads/` (and `static/models/cars/*.glb` if confirmed) in `.gitignore`, and document Draco + pending Sketchfab model provenance in `ASSET_LICENSES.md`.

**Acceptance criteria:**

- [x] All 3 decoder files exist verbatim under `static/draco/gltf/`.
- [x] `vercel.json` configures immutable caching for `/draco/(.*)`, `no-cache, must-revalidate` for `/models/cars/available-cars.json`, and 7-day SWR caching for `/models/cars/(.*)\\.glb` and `/models/cars/thumbs/(.*)\\.png`.
- [x] `.gitignore` ignores `/raw-downloads/` (plus optional GLB/thumb patterns per Open Question 2) and `ASSET_LICENSES.md` records Apache-2.0 Draco and the Sketchfab commercial trademark warning.

**Verification:**

- [x] Confirm file listing & sizes in `static/draco/gltf/`.
- [x] Validate `vercel.json` parses cleanly via `node -e "JSON.parse(require('fs').readFileSync('vercel.json','utf8'))"`.

**Dependencies:** None

**Files likely touched:**

- `static/draco/gltf/draco_decoder.js`
- `static/draco/gltf/draco_decoder.wasm`
- `static/draco/gltf/draco_wasm_wrapper.js`
- `vercel.json`
- `.gitignore`
- `ASSET_LICENSES.md`

**Estimated scope:** Small (3 static vendor files + 3 config/ledger files)

---

### Task 2: Move and fix `cars-43-roster.json`, `optimize-all-cars.sh`, and `optimize-all-cars.ps1`

**Description:** Copy `cars-43-roster.json` and both batch optimization scripts from `dev/midnight-apex-3d-43-cars-pipeline/` into `scripts/midnight-apex/` (leaving `dev/` untouched). Update `modelsDirectory` and default output paths from `public/models/cars` to `static/models/cars`, fix the unescaped inner-quote `awk` syntax bug in `optimize-all-cars.sh`, read roster `needsSimplify` (plus optional `simplifyRatio`, default `0.18`) in addition to the `> 12 MB` threshold, and quote all file paths safely in `optimize-all-cars.ps1`.

**Acceptance criteria:**

- [x] `scripts/midnight-apex/cars-43-roster.json` sets `"modelsDirectory": "static/models/cars/"` and keeps all 43 cars + 2 police interceptors intact.
- [x] `optimize-all-cars.sh` passes `bash -n` with fixed `awk -v b=... 'BEGIN { ... }'` and defaults to `static/models/cars`.
- [x] Both `.sh` and `.ps1` honor roster `needsSimplify` / `simplifyRatio` overrides and safely quote paths containing spaces.

**Verification:**

- [x] `bash -n scripts/midnight-apex/optimize-all-cars.sh` exits `0`.
- [x] `node -e "const r=JSON.parse(require('fs').readFileSync('scripts/midnight-apex/cars-43-roster.json','utf8')); if(r.cars.length!==43||r.police.length!==2||r.modelsDirectory!=='static/models/cars/') process.exit(1)"` exits `0`.

**Dependencies:** None

**Files likely touched:**

- `scripts/midnight-apex/cars-43-roster.json`
- `scripts/midnight-apex/optimize-all-cars.sh`
- `scripts/midnight-apex/optimize-all-cars.ps1`

**Estimated scope:** Small (3 new files)

---

### Task 3: Harden `verify-roster.mjs` and generate initial zero-404 `available-cars.json`

**Description:** Create `scripts/midnight-apex/verify-roster.mjs` resolving `cars-43-roster.json` relative to `import.meta.url` (independent of CWD) and defaulting `modelsDir` to `static/models/cars`. Export a reusable `validateGlbHeader(buffer)` helper checking non-empty size, magic `0x46546C67` (`'glTF'`), version `2`, and header byte length match (rejecting renamed HTML login pages or truncated files). Emit deterministic JSON without a volatile `generatedAt` timestamp, warn on files `> 2500 KB`, and generate the initial empty `static/models/cars/available-cars.json` (`readyCount: 0, missingCount: 45`).

**Acceptance criteria:**

- [x] Running `verify-roster.mjs` from any CWD resolves `scripts/midnight-apex/cars-43-roster.json` and writes `static/models/cars/available-cars.json`.
- [x] Invalid/corrupted `.glb` files (e.g., HTML text or truncated buffer) are rejected with an actionable error instead of added to `available-cars.json`.
- [x] Output JSON is deterministic across repeated runs (zero diff noise) and includes `flipY180`, `targetLengthM`, `isF1`, `file`, `id`, and `fileSizeKB`.

**Verification:**

- [x] `node scripts/midnight-apex/verify-roster.mjs` produces `readyCount: 0, missingCount: 45` and exits `0`.
- [x] Unit test (`tests/unit/midnight-apex/verify-roster.test.ts`) confirms valid GLB header passes and HTML/truncated files fail.

**Dependencies:** Task 2

**Files likely touched:**

- `scripts/midnight-apex/verify-roster.mjs`
- `static/models/cars/available-cars.json`
- `tests/unit/midnight-apex/verify-roster.test.ts`

**Estimated scope:** Small (3 files)

---

## Checkpoint 1: Pipeline & Static Compliance

- [x] `bash -n scripts/midnight-apex/optimize-all-cars.sh` passes.
- [x] `node scripts/midnight-apex/verify-roster.mjs` runs idempotently twice with `git diff` unchanged.
- [x] `npm run test:unit -- tests/unit/midnight-apex/verify-roster.test.ts` passes.
- [x] Local commit created for Phase 1.

---

## Phase 2: Pure 43-Car Data, F1 Physics, Save v2 Migration & Server Plugin

### Task 4: Extend pure domain types for `'S+' | 'F1'`, `CarPowerTraits`, and manifest refs

**Description:** Update `src/lib/games/midnight-apex/game/types.ts` (zero `three`, DOM, or Svelte imports) to expand `CarClass` to `'C' | 'B' | 'A' | 'S' | 'S+' | 'F1'`, add `CarPowerTraits` (replacing ad-hoc `car.id` branches), add `CarModelRef`, `PoliceModelRef`, and `AvailableCarsManifest` types, and extend `CarDefinition` with `brand`, `rank`, `modelFile`, `isF1`, `flipY180`, `powerName`, and `powerTraits`.

**Acceptance criteria:**

- [x] Zero `any`, `@ts-ignore`, or `eslint-disable`; strict readonly fields throughout.
- [x] Zero imports from `three`, `window`, `document`, or Svelte in `types.ts`.
- [x] `CarModelRef` and `PoliceModelRef` share a minimal base interface cleanly so `police` entries never fake missing playable-car fields.

**Verification:**

- [x] `npm run check` runs cleanly (expected follow-up updates completed in Tasks 5–7 before final green checkpoint).

**Dependencies:** Task 3

**Files likely touched:**

- `src/lib/games/midnight-apex/game/types.ts`

**Estimated scope:** Small (1 file)

---

### Task 5: Expand `game/cars.ts` to 43 cars, 2 police refs, normalized stats, and legacy aliases

**Description:** Replace the 10-car baseline in `src/lib/games/midnight-apex/game/cars.ts` with all 43 cars from `scripts/midnight-apex/cars-43-roster.json` (`{ C: 6, B: 9, A: 8, S: 10, 'S+': 5, F1: 5 }`, prices `$0`–`$550,000`, `isF1`, `targetLengthM`, `powerName`, `powerDesc`, and mapped `powerTraits`) plus distinct procedural `mesh3D` fallback specs so every car reads cleanly before `.glb` files exist. Normalize `0–100` roster stats deterministically into simulation physics units, export `POLICE_MODEL_REFS` (`cop_charger`, `cop_diablo`), and export `LEGACY_CAR_ID_MAP` + `resolveCarId()` for seamless migration from the original 10 fictional IDs.

**Acceptance criteria:**

- [x] `CARS.length === 43` with 43 unique `id`s and 43 unique `modelFile`s; `POLICE_MODEL_REFS.length === 2` with unique `id`s/`file`s.
- [x] `LEGACY_CAR_ID_MAP` maps every one of the 10 legacy IDs (`car_01_apex_gtr` .. `car_10_omega_apex`) to a valid entry in `CARS`.
- [x] All 43 entries include valid `mesh3D` fallback geometry colors/dimensions/spoiler and strictly typed `powerTraits`.

**Verification:**

- [x] Pure Node check confirms `CARS` class counts match `{ C: 6, B: 9, A: 8, S: 10, 'S+': 5, F1: 5 }` and zero DOM/`three` imports exist in `cars.ts`.

**Dependencies:** Task 4

**Files likely touched:**

- `src/lib/games/midnight-apex/game/cars.ts`

**Estimated scope:** Medium (1 large structured catalog file; keep stat-mapping helper pure & concise)

---

### Task 6: Wire `powerTraits`, F1 downforce/DRS physics, and `chopperMineJammer`

**Description:** Update `upgrades.ts` so `computeEffectiveStats()` reads `car.powerTraits` instead of hardcoded `car.id` checks. Update `simulation.ts` so `isF1: true` cars get `2.2×` lateral downforce grip, minimal chassis roll (`0.22×` street roll, capping around `0.02 rad`), and DRS Nitro peak speed up to `535 km/h` (`nitroSpeedKmh`). Update `ai-pursuit.ts` so cars with `chopperMineJammer: true` disable helicopter EMP mine drops cleanly.

**Acceptance criteria:**

- [x] Zero hardcoded legacy `car.id === '...'` checks remain in `upgrades.ts`.
- [x] F1 cars measurably outperform street cars in lateral grip and exhibit `<= 0.03 rad` roll while reaching `nitroSpeedKmh` (`522–535 km/h`) under Nitro.
- [x] `chopperMineJammer` prevents helicopter `emp_mine` spawns without breaking boss phase transitions or chopper rendering.

**Verification:**

- [x] `npm run test:unit -- tests/unit/midnight-apex/simulation.test.ts tests/unit/midnight-apex/pursuit-boss.test.ts` passes with new F1 & mine-jammer assertions.

**Dependencies:** Task 5

**Files likely touched:**

- `src/lib/games/midnight-apex/game/upgrades.ts`
- `src/lib/games/midnight-apex/game/simulation.ts`
- `src/lib/games/midnight-apex/game/ai-pursuit.ts`

**Estimated scope:** Medium (3 files)

---

### Task 7: Upgrade `save.ts` (v1 → v2 migration), server plugin, and pure unit tests

**Description:** Bump `MIDNIGHT_APEX_SAVE_SCHEMA_VERSION` in `src/lib/games/midnight-apex/progression/save.ts` from `1` → `2` (or keep read-time alias if chosen in Open Question 1), migrating legacy IDs via `LEGACY_CAR_ID_MAP` inside `parseMidnightApexSave()` and updating `summarizeMidnightApexSave()` to use `/${CARS.length} cars`. Update `src/lib/server/games/midnight-apex-plugin.ts` fallback car ID and `resolveCarId()` handling while validating canonical `$0`–`$550,000` prices and unlock policy. Update unit tests in `tests/unit/midnight-apex/{catalog,save}.test.ts` and `tests/unit/server/midnight-apex-plugin.test.ts`.

**Acceptance criteria:**

- [x] Parsing a saved `schemaVersion: 1` payload migrates `selectedCarId` and `unlockedCarIds` cleanly without losing cash, liveries, upgrades, or scores.
- [x] `midnightApexServerPlugin` accepts canonical + legacy `carId`s in score payloads, rejects forged prices or locked car purchases, and stays within `MIDNIGHT_APEX_MAX_CASH = 5_000_000` and `topSpeed <= 680`.
- [x] Catalog, save, and server plugin unit tests pass 100% with 43-car coverage.

**Verification:**

- [x] `npm run verify:game -- midnight-apex --unit-only` passes (unit suite green; `apex-ui.ts:371` `'X'` resolved in Task 11).

**Dependencies:** Task 6

**Files likely touched:**

- `src/lib/games/midnight-apex/progression/save.ts`
- `src/lib/server/games/midnight-apex-plugin.ts`
- `tests/unit/midnight-apex/catalog.test.ts`
- `tests/unit/midnight-apex/save.test.ts`
- `tests/unit/server/midnight-apex-plugin.test.ts`

**Estimated scope:** Medium (5 files)

---

## Checkpoint 2: Pure Simulation, Save & Server Validation

- [x] `npm run verify:game -- midnight-apex --unit-only` unit suite passes (including `verify-roster`, `catalog`, `save`, `simulation`, `pursuit-boss`, and `midnight-apex-plugin` tests).
- [x] Confirm zero `three`/DOM/Svelte imports inside `src/lib/games/midnight-apex/game/`.
- [x] Local commit created for Phase 2.

---

## Phase 3: Hardened `RealCarLoader` & `ApexScene` Integration

### Task 8: Port and harden `renderer/real-car-loader.ts`

**Description:** Create `src/lib/games/midnight-apex/renderer/real-car-loader.ts` fixing every defect from `dev/midnight-apex-3d-43-cars-pipeline/src/RealCarLoader.ts`. Extract pure helper logic (`hasTrackedAncestor`, `selectEvictionIds`) so LRU and wheel-hierarchy rules are unit-testable in Node. Implement CSP-local `/draco/gltf/`, cached single `loadManifest()` fetch, `disposed` + generation cancellation guards, in-flight promise deduplication, `flipY180` rotation, specular translucent glass (no `transmission`), disposal of replaced materials, in-place `applyPaintOverride()` livery recoloring, multi-pin `pinnedIds: ReadonlySet<string>` LRU (`maxCachedCars = 4`), deduplicated `Set` GPU disposal, optional `castShadow = false` default, and safe `captureGarageCardPng()` that restores `size`, `pixelRatio`, `clearColor`, and `clearAlpha` while disposing temporary lights/clones.

**Acceptance criteria:**

- [x] Zero `any`, `@ts-ignore`, or `eslint-disable`; strict Three.js `@types/three@0.187.0` typing.
- [x] Default `dracoDecoderPath` is `'/draco/gltf/'` and `basePath` is `'/models/cars/'` (zero external CDN URLs).
- [x] Glass uses `transparent: true, opacity: 0.48, metalness: 0.15, roughness: 0.05` with **no `transmission`** property.
- [x] Multi-pin LRU never drops pinned IDs from `lruOrder` and never evicts active player/cop/boss rigs.
- [x] `disposeAll()` clears `scene.environment`, nulls `envRT`, disposes `DRACOLoader`, and deduplicates geometry/material/texture `.dispose()`.

**Verification:**

- [x] `npm run check` passes on `real-car-loader.ts` with zero errors.
- [x] Confirm grep finds zero `gstatic.com` or `transmission:` references in `src/lib/games/midnight-apex/`.

**Dependencies:** Tasks 1, 3, 4

**Files likely touched:**

- `src/lib/games/midnight-apex/renderer/real-car-loader.ts`

**Estimated scope:** Medium (1 focused module under ~400 lines)

---

### Task 9: Add unit tests for `real-car-loader.ts` pure helpers

**Description:** Write `tests/unit/midnight-apex/real-car-loader.test.ts` testing the pure helpers exported from `real-car-loader.ts`: multi-pin LRU eviction (preserves pinned player/cop/boss IDs inside `lruOrder` and evicts only oldest unpinned IDs), `hasTrackedAncestor` nested wheel skipping (no 2× wheel spin), and `computeModelNormalization` (`flipY180` flag + target length scale + centering).

**Acceptance criteria:**

- [x] Covers loading 5+ cars with `maxCachedCars = 4` and 2 pinned IDs without losing track of pinned IDs.
- [x] Covers 3-level nested wheel child mesh skipping.
- [x] Covers street (`4.7m`) vs F1 (`5.55m`) scaling and `flipY180: true` rotation.

**Verification:**

- [x] `npm run test:unit -- tests/unit/midnight-apex/real-car-loader.test.ts` passes.

**Dependencies:** Task 8

**Files likely touched:**

- `tests/unit/midnight-apex/real-car-loader.test.ts`

**Estimated scope:** Small (1 file)

---

### Task 10: Integrate `RoomEnvironment`, async GLB swaps, police lightbars & F1 FOV into `apex-scene.ts`

**Description:** Update `src/lib/games/midnight-apex/renderer/apex-scene.ts` to enable `ACESFilmicToneMapping`, `SRGBColorSpace`, and `RoomEnvironment` IBL via `RealCarLoader`, fetch `/models/cars/available-cars.json` once at init, keep instant procedural fallback (`car-factory.ts`) on first frame, and swap in real `.glb` player/cop rigs asynchronously using a monotonic `playerSwapSeq` token so stale loads are discarded cleanly. Apply livery recolors via `applyPaintOverride()`, mount procedural flashing red/blue lightbars above `cop_charger` / `cop_diablo` `bounds.y`, apply F1 DRS FOV kick (`62° → 84°`) and damped roll, and wire full teardown in `dispose()`.

**Acceptance criteria:**

- [x] Showroom mounts the procedural rig on frame 1 with zero blank frame and zero HTTP 404 requests when `readyCount === 0`.
- [x] Rapidly switching cars before async load settles never leaves the wrong car mounted or leaks VRAM.
- [x] `dispose()` cancels pending swap tokens, clears `pinnedIds`, invokes `realCarLoader.disposeAll()`, and leaves zero leaked geometries/textures on unmount.

**Verification:**

- [x] `npm run check` and scoped ESLint/Prettier pass on `src/lib/games/midnight-apex/renderer/`.

**Dependencies:** Tasks 5, 8, 9

**Files likely touched:**

- `src/lib/games/midnight-apex/renderer/apex-scene.ts`
- `src/lib/games/midnight-apex/renderer/apex-game.ts` (pass manifest ready-count callback to UI if needed)

**Estimated scope:** Medium (2 files)

---

## Checkpoint 3: Renderer & Memory Safety

- [x] `npm run check` passes with zero errors (except `apex-ui.ts:371` `'X'` resolved next in Task 11).
- [x] `npm run test:unit -- tests/unit/midnight-apex/` passes (including `real-car-loader.test.ts`).
- [x] Local commit created for Phase 3.

---

## Phase 4: 43-Car Scalable Garage UI, E2E & Optional Thumbnail Capture

### Task 11: Upgrade `apex-ui.ts` & `apex-ui.css` for 43 cars

**Description:** Update the Garage tab in `src/lib/games/midnight-apex/renderer/apex-ui.ts` and `apex-ui.css` to scale cleanly to 43 cars without spawning extra WebGL canvases. Use a dynamic `` `Garage (${CARS.length})` `` tab label, add `ALL | C | B | A | S | S+ | F1` class filter pills, brand/model search input, and a `3D Ready` filter toggle (visible when `readyCount > 0`). Render lazy-loaded 2D card thumbnails (`<img loading="lazy" decoding="async">` when thumbnail PNG exists in manifest, otherwise crisp inline SVG/CSS silhouette swatch keyed to `mesh3D.bodyHex` — zero 404 requests). Show `brand`, `rank`, `isF1` badge, `powerName`, `powerDesc`, and compact stat bars while respecting Day/Night `--ka-*` and teal accent tokens.

**Acceptance criteria:**

- [x] Zero extra `<canvas>` elements created in the Garage grid (strictly 1 WebGL canvas total).
- [x] Filtering by class (`ALL`, `C`, `B`, `A`, `S`, `S+`, `F1`) and searching by brand/name updates the grid instantaneously with an explicit empty-filter state.
- [x] Zero HTTP 404 thumbnail requests when `static/models/cars/thumbs/` is empty; responsive layout has zero horizontal overflow at `390×844` and `1280×720`.

**Verification:**

- [x] `npm run check` and Prettier/ESLint pass on `apex-ui.ts` and `apex-ui.css`.

**Dependencies:** Task 10

**Files likely touched:**

- `src/lib/games/midnight-apex/renderer/apex-ui.ts`
- `src/lib/games/midnight-apex/renderer/apex-ui.css`

**Estimated scope:** Medium (2 files)

---

### Task 12: Update E2E spec, add optional `capture-thumbs.mjs`, and run full verification gate

**Description:** Update `tests/e2e/midnight-apex/midnight-apex.spec.ts` to check `Garage (43)`, exercise class filter pills (`F1`, `S+`, `ALL`) and search input, verify zero HTTP 404/console errors with `available-cars.json` (`readyCount: 0`), capture fresh Night/Day/F1/Playing/Mobile screenshots, and run 5× `?perf=1` Hub exit/re-entry cycles. Add an optional standalone `scripts/midnight-apex/capture-thumbs.mjs` script (for offline use after the user downloads `.glb` files) to bake 640×360 transparent PNG thumbnails into `static/models/cars/thumbs/` without hijacking live gameplay canvases.

**Acceptance criteria:**

- [x] `tests/e2e/midnight-apex/midnight-apex.spec.ts` passes with `0` console errors, `0` 404 network failures, and `0` horizontal overflow on mobile.
- [x] `check:chunks` passes (`< 500,000` B; largest `352,408` B across 134 chunks) confirming `DRACOLoader` URLs point to `/draco/gltf/` and `vendor-three` stays lazily split off `/`.
- [x] `npm run verify` passes (`check`, `lint`, `test:unit`, `build`).
- [x] Screenshots visually inspected for Night, Day, Garage (43 / F1 filter), active racing, and mobile layout (caught and fixed `RoomEnvironment` brightness & Hood cam clipping).

**Verification:**

- [x] `npm run verify:game -- midnight-apex` passes.
- [x] `npm run verify` passes.
- [x] Visually inspect `ma-showroom-night.png`, `ma-garage-night.png`, `ma-garage-f1-night.png`, `ma-showroom-day.png`, `ma-playing-night.png`, `ma-mobile-night.png`.

**Dependencies:** Task 11

**Files likely touched:**

- `tests/e2e/midnight-apex/midnight-apex.spec.ts`
- `vite.config.ts` (`externalizeThreeDraco` redirects `DRACOLoader` top-level `new URL` refs to `/draco/gltf/`)
- `src/lib/games/midnight-apex/renderer/real-car-loader.ts` (`scene.environmentIntensity = 0.24`)
- `src/lib/games/midnight-apex/renderer/apex-scene.ts` (Hood cam nose clearance)

**Estimated scope:** Small (4 files)

---

## Checkpoint 4: Full Verification Gate & Release Ready

- [x] `npm run verify:game -- midnight-apex` green (unit, E2E, 5× `?perf=1` cycles, `check:chunks`).
- [x] `npm run verify` green (`check`, `lint`, `test:unit`, `build`).
- [x] All phase commits created locally (NO `git push`).

---

## Post-Download Manual QA (After User Places `.glb` Files in `raw-downloads/`)

- [ ] Run `./scripts/midnight-apex/optimize-all-cars.sh` (or `.ps1` on Windows).
- [ ] Run `node scripts/midnight-apex/verify-roster.mjs` and confirm `readyCount` updates and no file exceeds `2.5 MB`.
- [ ] Launch `/games/midnight-apex` and spot-check orientation (add `"flipY180": true` for any backward car), single-speed wheel spin, livery recolor, police lightbar placement, VRAM stability across 10+ car switches, and F1 DRS handling at `500+ km/h`.
