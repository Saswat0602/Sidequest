# Side Quest Known Issues & Resolved Pitfalls

Log non-obvious bugs and exact root causes/fixes here so future sessions never repeat them.

## Open findings from the platform audit

Use the [40-game readiness tracker](../../audit/side-quest-40-game-readiness.md) for current open issues, source references, reproductions, and regression checks. The [earlier platform audit](../../audit/game-platform-audit.md) and [roadmap](../../tasks/plan.md) retain historical findings.

## Resolved pitfalls

- Stable audio URLs allowed a cached manifest and replacement media to diverge. Test both deployment directions against a warm cache including the fallback manifest and alternate codec.

- A cached guest result could suppress the signed-in player rank on the same URL. Both routes now exclude all personalized results from shared caching.

- A user ID alone cannot distinguish successive sessions for the same account. Abort pending overview reads and verify the generation before publishing.

- An IndexedDB read could mask a newer fallback after quota failure. Compare both records and close a handle delivered after a blocked open.

- A CSS resize alone misses display density changes. Re-arm the resolution query on change and pass the current capped DPR to Pixi resize.

- Secondary touches could replace the ship target or clear the first paddle. Only the owning ID can move or release a claimed control. Pause and blur clear ownership.

- A successful build could hide oversized client chunks. `check:chunks` fails on an empty output or any client JS file above 500,000 bytes.

- **A failed session lookup looked like a signed-out account**
  - Preserve the cookie and client state on transient failures. Only clear owner data after the sign-out endpoint confirms success.

- **Logout repeatedly enumerated the entire storage adapter**
  - Snapshot keys before mutating storage. The 120-key regression now performs 120 native reads, including both cleanup prefixes.

- **The CLI skipped save metrics**
  - `npm run db:migrate -- --dry-run` counts both collections without creating indexes. The live command applies the same version and revision guards as the service, so rerunning after interruption picks up eligible records.

- **Concurrent flag misses exhausted the connection pool**
  - Keep one refresh per configured database, including after the request wait deadline. A failed lookup delays the next refresh by five seconds.

- **A cancelled runtime published controls after its replacement started**
  - Abort the mount before destroying the game. Dispose both registration callbacks and ignore late cleanup releases from an older registration.

- **Fresh Pixi metrics hid abandoned mounts**
  - In a `?perf=1` session inspect `window.sideQuestResources()` on the Hub. The probe spans SPA navigation. A delayed Nebula ownership assignment reproduced a surviving renderer and WebGL context.

- **Compact score summaries cannot prove a replay**
  - Only a server-derived result receives `verifiedVersion`. The Hub and stage picker show older and summary-checked scores as Summary only. A worker timeout returns a retryable response before the database transaction opens.

- **Export history stopped at 100 support tickets**
  - Stream the public archive fields from bounded MongoDB cursor batches. Updating an account handle must preserve the achievement timestamp used to order tied rows.

- **Exact leaderboard ties fell between pages**
  - Use `userId` after the timestamp in both sort directions, the count predicate and the cursor. Run `npm run db:indexes` to install all three extended indexes.

- **A restarted attempt inherited a late score token**
  - Shooter, Skyhook and Nebula now claim a board-specific token promise when recording a result. A missing token leaves the local save intact and skips the ranked outbox.

- **Reusing a ball slot can draw a streak across the court**
  - Compare spawn generations before interpolating. A scored ball can be replaced by a multiball pickup in the same fixed tick.

- **Rapier's Compat Entry Embedded the Entire WASM Binary**
  - `serveRapierWasm` in `vite.config.ts` passes the packaged WASM asset URL to the existing wasm-bindgen initializer. On Rapier upgrades, verify the guarded transform, the single `.wasm` request, and the Skyhook transfer budget in the production browser suite.

- **Nebula Combat Labels Shared One Mutable Canvas Text Style**
  - Combat labels share a preloaded bitmap font and retain individual sprite tints. Release the font after destroying the last scene that owns its glyphs.

- **Shooter and Skyhook Rebuilt Draw Instructions at Display Rate**
  - Shooter caches tightly cropped sprites in a palette-specific atlas and regenerates the atlas on context restore. Skyhook samples its trail during physics and paints reusable segments between those samples. HUD cadence and value checks prevent redundant DOM writes during fast refresh.

- **WebGL Recovery Left Some Games Running or Blank**
  - Each WebGL canvas owns a loss observer. Loss pauses gameplay, clears buffered input, and silences audio through a lease independent of tab visibility and the player's mute preference. Restoration paints the paused scene before controls become available again. Kerb retires its WebGL context after releasing Three.js resources and listeners.

- **Playwright Could Connect to an Inherited Application Database**
  - Guest browser runs can send telemetry, so MongoDB must be explicitly disabled even when no one signs in. The harness reads only `TEST_MONGODB_URI` and provisions indexes before starting the test server.

- **Independent Account Saves Lost Progress**
  - Whole-save maximums are legacy baselines. New increments are added once per stream and sequence. Score reconciliation must preserve these counters because a ranked result can arrive before the gameplay save for the same attempt.

- **Runtime Callback Failures Bypassed the Game Shell**:
  - **Fix**: Route frame and resize failures to a mount-owned handler. The shell discards the crashed mount, releases its audio, and shows a fresh retry action.
- **Guest Launch Could Lose the First Click During Hydration**:
  - **Fix**: Keep guest and sign-in actions disabled until the browser mount installs their handlers. A delayed-hydration test verifies the first eligible click opens the game.

- **One Failed Score Upload Blocked the Account Outbox**:
  - **Fix**: Persist retry timing per submission, honor `Retry-After`, and discard server-marked terminal conflicts. Sign-out stops sending scores and preserves the original account’s queue for its next session. Account deletion clears that queue.

- **Kerb Racing Time Trial Ghost Buffers Grew Throughout Unfinished Laps**:
  - **Fix**: Reserve packed buffers only for Time Trial and stop collecting poses after ten minutes. Rewind can resume recording below the cap. Only a completed bounded ghost emits a save event, and older replay arrays are checked for size, duration, and valid sample ordering and coordinates.

- **Nebula Dash Renderer Survived Cancelled or Failed Initialization**:
  - **Root Cause**: `NebulaPixiScene` owned a Pixi renderer before sprite loading finished, but cleanup depended on the scene having completed initialization.
  - **Fix**: Track acquired renderer ownership separately from scene readiness, abort pending sprite loads on exit, and dispose scene children before destroying the texture bank. Chromium verifies both abandoned and failed mounts release their WebGL contexts.

- **Guest Launch Stalled When `window.sessionStorage` Getter Threw or Quota Exceeded**:
  - **Symptom**: Throwing `SecurityError` from `window.sessionStorage` escaped `getBrowserSessionStorage()` before `authState.refresh()` entered its error handler, freezing `<GameAccessGate>` on `"Preparing..."`, and `setItem` quota failures reset `guestActive` on remount.
  - **Root Cause**: `getBrowserSessionStorage()` lacked `try/catch` and `client-auth.svelte.ts` / `createAccountStateController` had no tab-scoped fallback storage across remounts.
  - **Fix**: Guarded `getBrowserSessionStorage()` and added `createResilientStorage()` + `getResilientSessionStorage()` (`src/lib/platform/storage/json-storage.ts`) backing blocked/full storage with a tab-scoped `Map` cleared on `logout()` and tested in `game-storage.test.ts` + `hub.spec.ts`.

- **Pending Audio Fetch/Decode Outlived Route Exit & `setSlowMo` Filter Leaked**:
  - **Symptom**: Delayed `bgm_lofi.ogg` responses started looping on `/` after exiting Ping Pong, and exiting while paused left `bgmFilter` attenuated at `650 Hz`.
  - **Root Cause**: `SideQuestAudioEngine` did not track pack epochs/abort signals across async awaits, `GameShell.svelte` only called `releaseGame()` in `onDestroy` without `{#key game.slug}`, and `stopBgm()`/`releasePack()` did not reset `setSlowMo(false)`.
  - **Fix**: Added per-pack epochs, `AbortController` cancellation, and `bgmSequence`/`loopRequests` checks in `audio-engine.ts`, keyed `<GameShell {game} />` in `/games/[slug]/+page.svelte`, and reset `setSlowMo(false)` in `stopBgm()` and `releasePack()`.

- **Shared Interpolation Scratch Object Hijacked Chase Camera (Kerb Racing)**:
  - **Symptom**: In Grand Prix Race mode, `Cam: Chase` tracked the brown AI car while the player's red car sat behind or steered blindly off track into grass (`0 KM/H`).
  - **Root Cause**: `GameCanvas.svelte` interpolated both `renderPlayer` and every `renderAi` into the exact same scratch object (`interpScratch`), overwriting `renderPlayer` with `aiSlots[aiSlots.length - 1]`.
  - **Fix**: Keep strictly separate scratch structs (`playerInterpScratch` vs. `aiInterpScratch`) per entity class.

- **Vitest Fails on `$state` / `SvelteMap` Outside `.svelte` Compilation**:
  - **Symptom**: Importing a `.svelte.ts` platform engine module directly into Vitest fails with `ReferenceError: $state is not defined`.
  - **Fix**: Keep shared platform runtime engines (`audio-engine.ts`, `loop.ts`, `game-storage.ts`, `replay-db.ts`) as pure framework-agnostic TypeScript (using standard `Map` and explicit callbacks/getters).

- **SvelteKit v3 Import & Throw Rules**:
  - Import `Handle` from `'@sveltejs/kit/hooks'`, private env from `'$app/env/private'` (`src/env.ts`), and `page` from `'$app/state'` (avoid `'$app/environment'`). Return `new Response(null, { status: 302, headers: { Location } })` in `+server.ts` instead of `throw redirect(...)` so `@typescript-eslint/only-throw-error` passes.

- **Headless Software WebGL (Playwright) Countdown Timing**:
  - **Symptom**: SwiftShader software WebGL renders ~4× slower than wall-clock time on CPU CI, so `FIXED_DT` clamped steps advance slower than real time.
  - **Fix**: Use generous E2E timeouts (`18000 ms`) when waiting on WebGL-backed animation timers like `countdown-overlay` in headless Playwright tests.

- **MongoDB Atlas `SSL alert number 80` (`tlsv1 alert internal error`)**:
  - **Symptom**: Connection drops immediately after TLS `ClientHello` before peer certificates are exchanged.
  - **Root Cause**: Public IPv4 not allowlisted in Atlas Network Access (or paused cluster / port `27017` ISP interference). `container.ts` has a 15-second cooldown fallback so Side Quest keeps working cleanly offline as guest/local.

- **Playwright Strict-Mode Collision Between `<GameShell>` Bar & In-Game Pause/Resume Buttons**:
  - **Symptom**: Substring locators like `getByRole('button', { name: 'Pause' })` match both the shell's pause button and a game's HUD pause button.
  - **Fix**: Target shell buttons via `data-testid="shell-*"` or use `{ exact: true }` for in-game `"Pause"` / `"Resume"` dialog buttons.

- **Neon Dash `onMount` `retry` Shadowing & Transient `220 ms` Crash Status Polling**:
  - **Symptom**: `<GameShell>` `Restart` (`shell-restart-btn` / `KeyR`) failed to restart a run, and Playwright `toBeVisible()` timed out looking for `<span role="status">Retrying…</span>` even though the stage auto-restarted.
  - **Root Cause**: `onMount` declared `const retry = () => void sync()` for the `online` listener, shadowing the component's `retry()` method passed to `onRestart`; separately, `Playfield.svelte` restarts `220 ms` after crash while Playwright's default `toBeVisible()` backoff slows to `1000 ms` polling.
  - **Fix**: Name the online sync listener `retrySync` so `onRestart: retry` invokes stage restart, blur pointer-clicked in-play `Restart` buttons (`detail > 0`), and use `page.waitForFunction` (`raf` polling) for sub-second status assertions.

- **GitHub Secret Scanning False Positive on Synthetic `.mongodb.net` Test Strings**:
  - **Symptom**: GitHub flags `mongodb_atlas_db_uri_with_credentials` on unit test literals like `mongodb+srv://admin:pass@cluster.mongodb.net/sidequest`.
  - **Fix**: Always use RFC 2606 synthetic hostnames (`cluster.example.invalid`, `sentry.example`) in unit tests (`pre-tool-guard.mjs` blocks `.mongodb.net` credential URIs in `src/` and `tests/`).

- **Svelte 5 Mount `$effect` Accidentally Tracking Reactive Props via Helper Calls (`GameCanvas.svelte`)**:
  - **Symptom**: Pausing (`phase === 'paused'`) or firing `webglcontextlost` (`contextLost = true`) caused Kerb Racing's primary mount `$effect` to tear down and recreate the entire `WebGLRenderer` and reset the lap timer (`webgl-context-lost-banner` disappeared immediately).
  - **Root Cause**: Calling `syncKerbLoop()` synchronously inside the primary WebGL mount `$effect` read `$props`/`$state` (`phase`, `contextLost`), subscribing the renderer creation/disposal lifecycle to pause and context-loss state changes.
  - **Fix**: Wrap mount `$effect` initialization bodies that read initial reactive props or invoke loop helpers in `untrack(() => { ... })` so teardown runs only when the canvas element unmounts or changes.

- **SvelteKit `csp` `'script-src': ['self']` Blocks Unhashed Inline Scripts in `src/app.html`**:
  - **Symptom**: Inline theme-init scripts added manually in `src/app.html` are rejected by CSP when `vite.config.ts` uses `csp.mode = 'auto'` because SvelteKit only hashes/nonces its own injected scripts.
  - **Fix**: Protect the inline script block with `<!-- prettier-ignore -->` and include its exact `'sha256-...'` digest in `vite.config.ts` `csp.directives['script-src']`, guarded by a hash parity unit test in `tests/unit/platform/platform-polish.test.ts`.

- **Svelte 5 `<img>` With `onerror={...}` or `use:` Triggers Strict CSP Inline Handler Violations**:
  - **Symptom**: Using `onerror={...}` or a `use:` Svelte action on `<img>` causes Svelte 5's SSR compiler to emit `onload="this.__e=event" onerror="this.__e=event"` inline attributes in HTML, which Chromium blocks under `script-src 'self' 'nonce-...'`.
  - **Fix**: Bind `<img>` via `bind:this` and attach `addEventListener('error', ...)` cleanly inside `$effect` (checking `el.complete && el.naturalWidth === 0` for pre-hydration errors) instead of `onerror=` or `use:` directives.

- **Mutating Module-Scoped Rune Stores (`authState`) During SSR Leaks User Session Context**:
  - **Symptom**: Hydrating `authState` synchronously at top-level or unfiltered inside `+layout.svelte` updates a shared Node module singleton during SSR across concurrent visitors.
  - **Fix**: Guard store hydration against SSR (`typeof window === 'undefined'`) and read per-request `page.data.auth` inside components like `GameAccessGate.svelte` until client hydration runs.

- **`PerfMonitor` `onMount` Misses `showPerf` Flip & Pre-Mount `G:0 T:0` Snapshot Race**:
  - **Symptom**: Enabling `?perf=1` inside `GameShell.onMount` left `PerfMonitor` frozen at `0 FPS 0.0 ms` because its own `onMount` exited while `enabled` was still `false`; additionally, WebKit pointer clicks on `<button>` triggers left `document.activeElement` on `body` so closing `AuthModal` via `Escape` failed trigger focus return, and `CanvasTexture` default `flipY = true` tripped WebKit `texImage3D` `INVALID_OPERATION` on `webglcontextrestored`.
  - **Fix**: Drive `PerfMonitor`'s `requestAnimationFrame` loop with `$effect` inside `{#if showPerf}`, keep a module SPA `?perf=1` session flag in `GameShell`, call `e.currentTarget.focus()` on dialog trigger clicks in `GameHub`, and set `flipY = false` on symmetric procedural `CanvasTexture` instances (`materials.ts`, `car-mesh.ts`).

- **PixiJS v8 CSP `unsafe-eval`, Rolldown `__vitePreload` Hoist & Imperative `GameShell` Reactivity**:
  - **Symptom**: Under SvelteKit's strict `script-src 'self'`, `pixi.js` v8 threw `Current environment does not allow unsafe-eval` (`Application`), forcing `maxSize` inside a manual `vendor-pixi` group threw `Class extends value undefined`, omitting `vite/preload-helper` separation pulled `540 kB` (`154 kB` gz) of Pixi into `start.js` / `/` on every route, and imperative `PlayableGame` closures never invalidated `GameShell`'s `$derived(shellBridge?.canPause?.())`.
  - **Fix**: Import `'pixi.js/unsafe-eval'` once in the Pixi renderer alongside `'wasm-unsafe-eval'` CSP for Rapier2D, isolate only `vendor-rapier2d` in `vite.config.ts` so Rolldown keeps `pixi.js` strictly under lazy dynamic game chunks, and trigger `GameShellContext.notifyStateChange?.()` cleanly from imperative games.

- **Flex `container-type: size` Height Collapse & Mid-Tap Touch D-Pad Layout Shift (`PacmanGame.svelte`)**:
  - **Symptom**: Using `container-type: size` on a flex child `<div class="flex-1">` collapsed the Pac-Man stage height to `0px`, and mounting `PacmanTouchPad` synchronously on `pointerdown` during `'MENU'` shifted `pacman-start-btn` upward before `pointerup`/`click` completed on touch viewports.
  - **Fix**: Compute exact `560 / 620` stage box pixels via `ResizeObserver` on the flex slot (`stageBoxStyle`) and gate `<PacmanTouchPad>` on `touchControlsEnabled && phase !== 'MENU'` so menu buttons remain stationary throughout a tap.
- **PixiJS v8 `Ticker.system` Spins 60 Hz `requestAnimationFrame` Despite `autoStart: false, sharedTicker: false` (`ShooterPixiScene`)**:
  - **Symptom**: Even when creating `new Application()` with `{ autoStart: false, sharedTicker: false }` and canceling the game's own loop on pause, `window.requestAnimationFrame` still fired ~8–9 times per 140 ms (~60 Hz) across Chromium, WebKit, and Mobile Chrome.
  - **Root Cause**: PixiJS v8 `SchedulerSystem` (`GCSystem`) and `EventTicker` attach listeners to global `Ticker.system`, whose default `autoStart = true` starts a background `requestAnimationFrame` loop independent of `app.ticker`.
  - `PixiHost` disables automatic ticker starts before renderer initialization and runs the system scheduler for active gameplay leases. It keeps global pools available until all renderer leases end, including cancelled initializations that settle late.

- **macOS `afconvert` & Homebrew `ffmpeg 9.1` Mono Vorbis Encoding Gotcha**:
  - **Symptom**: `afconvert` fails with `ExtAudioFileSetProperty ('cfmt') failed ('fmt?')` when encoding `.ogg`/`.mp3`, and Homebrew `ffmpeg 9.1`'s native `vorbis` encoder rejects mono (`only supports 2 channels`).
  - **Fix**: Use `vorbis-tools` (`oggenc -q 2 --downmix`) for compact mono `22050 Hz` `.ogg` Vorbis assets and `ffmpeg -c:a libmp3lame` for Safari `.mp3` fallbacks.

- **Kerb Racing `stepVehicle` Zero Lateral Slip Bug (Missing Velocity Frame Rotation)**:
  - **Symptom**: `state.slipAngle`, `state.tyreSlip`, `state.tyreHeat`, skid marks, and drift tyre smoke stayed stuck at `0` / `0.15` during full-steer cornering and handbrake drifts unless the car impacted a barrier.
  - **Root Cause**: `stepVehicle` computed `(vLong, vLat)` in the old yaw basis, updated `state.yaw += state.yawRate * dt`, then reconstructed world `(vx, vz)` directly in the _new_ basis without re-projecting velocity into the rotated body frame.
  - **Fix**: Re-project `preVx/preVz` onto `(nextF, nextR)` right after updating `state.yaw` and before lateral tyre damping (`src/lib/games/kerb-racing/physics/vehicle.ts`).

- **Shooter arena mismatch** — The reused renderer snapshot retained Warehouse after sector changes, while collision and HUD used the new sector. Refresh its arena during reset. Test menu selection and direct restarts, then inspect actual cover against barrel and spawn positions. HUD text alone missed the defect.

- **Nebula Dash `markEnemyDamaged` vs Direct `hp = 0` & Pac-Man Remix Row Alignment** — In headless Nebula Dash tests, setting `bossSlot.hp = 0` directly bypasses `pendingKill = true` (use `markEnemyDamaged` so `sweepKilledEnemiesInPools` triggers Hangar/Victory). In Pac-Man alternate 28×31 mazes, keep rows `10`/`11` and `17`/`18` open at cols `6` and `21` alongside ghost-house rows `12–16`, guarded by the BFS reachability test (`tests/unit/pacman/variants.test.ts`).

- **Dev-Only `tar@7.5.24` Audit Advisory**: `npm audit --omit=dev --audit-level=critical` reports `0` vulnerabilities; the full `npm audit` flags 1 high advisory on `tar@7.5.24` pulled strictly through build-time `@sveltejs/adapter-vercel@7.0.5 -> @vercel/nft@1.11.22 -> @mapbox/node-pre-gyp@2.0.3`. Do not bump blindly during feature/polish tasks.

- **Nebula Dash `reconcileState` Overwriting Rewards & Skin Re-Bake Texture Safety** — Always apply `computeAndApplyRunReward` _inside_ `refreshAuthoritativeGameState` after `reconcileState` within the same OCC/transaction loop (never before it). On runtime skin swaps (`pixi-scene.ts`), call `rebindPlayerTextures()` before releasing replaced `Texture` sources so active sprites never reference destroyed GPU textures. In headless Boss Rush E2E tests, holding `KeyW` sends the fighter to `y = 76` _above_ Iron Vanguard's hitbox (`y = 175`); target the boss lane with pointer coordinates (`topPad + usableH * (175 / 920)`) for deterministic contact-damage termination.
- **PixiJS `tint = 0xffffff` White Hit-Flash No-Op** — Assigning `sprite.tint = 0xffffff` leaves a sprite unchanged in PixiJS; render enemy and boss-turret hit-flashes via pooled `blendMode = 'add'` overlay sprites synced to `flashTimer` instead of per-enemy `ColorMatrixFilter` instances. Also guard local `Escape` pause handlers against open `[role="dialog"]` controls modals so closing Controls never toggles pause simultaneously.
- **Space Waves 144 Hz `WaveFixedAccumulator` Float Residual & ESLint on `.mjs` Scripts** — At `144 Hz`, accumulating `1/144` against `FIXED_DT = 1/240` can miss the final sub-tick due to IEEE-754 float drift; `WaveFixedAccumulator.advance()` uses a `1e-9` epsilon (`this.accumulator + 1e-9 >= FIXED_DT`). Also note `scripts/*.mjs` are linted by `recommendedTypeChecked` ESLint, so wrap `JSON.parse` via a typed `/** @returns {unknown} */` helper plus JSDoc `@typedef` annotations (zero `any` / `eslint-disable`).
- **Space Waves Vite `INEFFECTIVE_DYNAMIC_IMPORT` & WebKit Abort Notice** — `w1-01.json` is both statically imported as the default starter level in `space-waves-game.ts` and matched by `import.meta.glob` in `level-loader.ts` (harmless single-chunk warning; keep in mind if optimizing bundle splits further). In Playwright WebKit tests, calling `page.goto()` while `/` still has an in-flight `/api/auth/me` logs an access-control cancellation message; navigate directly to `/games/<slug>` or wait for the Hub auth probe before navigating.
- **Space Waves `slope45` Inverted `'tl'`/`'br'` Hitboxes (Single Source of Truth)** — Earlier `resolveSlope45` inverted the signed-distance signs for `'tl'` and `'br'` relative to `pixi-scene.ts`'s `drawSlope`, making the open-air half of `s1`/`s2` (at `21%` of `w1-01`) kill players in mid-air. Both physics and rendering now share `getSlope45WorldVertices()` in `swept-collision.ts` with exact triangle-vs-circle distance tests, guarded by regression tests across all 4 orientations in `physics-determinism.test.ts`.
- **Space Waves `InputQueue` Wall-Clock vs `simTimeSec` Drift Delay** — Resetting `WaveFixedAccumulator` to `performance.now() / 1000` while clamping slow frames at `MAX_FRAME_DT = 0.05` caused `simTimeSec` to fall permanently behind wall clock after any hitch, trapping `e.timeStamp / 1000` inputs in the ring buffer with growing latency. `space-waves-game.ts` now resets `simTimeSec` to `0` and maps event timestamps into the accumulator's own clock domain via `mapEventToSimTime()` (offset clamped to `<= 0.72 * lastFrameDtSec`, `0` on `READY -> PLAYING`), delivering presses/releases on the very next frame even after stalls.
- **Space Waves 2.0 Parallax Zero-GC & Overlay HUD Hygiene** — Calling `Graphics.clear()` every frame for `grid` / `void` parallax causes continuous vector re-triangulation; `pixi-scene.ts` now builds `parallaxGrid` once on resize/theme change (scrolling only `.x`) and pools 14 `glowLinear` `Sprite` speed lines. Hide `sw-hud` (`setHudVisible(false)`) whenever any full-screen overlay (`Dashboard`, `SKIN`, `SHOP`, `GIFT`, `SETTINGS`, `Stages`) is active so chips never bleed behind overlay headers on desktop or mobile. In `scripts/lint-space-waves-levels.mjs`, include `id?` and `count?` on the JSDoc `@typedef Obstacle` so `svelte-check` passes with 0 errors.

- **Torque Trials Bridge Creak Threshold & Audio Option Names** — At upgraded Hill Climb speeds (`760+ px/s`), rigs crossed `80 px` bridge planks in `< 0.14s`, preventing the old `0.35 * breakDelaySec` creak trigger from firing; creaking now triggers at `Math.min(0.08, breakDelaySec * 0.2)`. Also note `platformAudio.updateLoopParams` uses `{ volume, rate, timeConstantSec }` (not `playbackRate`) and `playSynthTone` uses `{ fromFreq, toFreq, durationSec }` (not `freqStart`/`freqEnd`).
