# Side Quest audit and remediation tracker

The audit covers commit `0506374`. Source links point to line numbers in that baseline. Check off each item after its fix and verification pass, then record the fixing commit or PR and the observed result under that finding.

## Readiness verdict

**All 32 tracked findings passed their local regression checks.** The final release gate covered the seven shipped games, a disposable MongoDB replica set and authenticated browser sessions. This run did not measure a live 40-game deployment, physical GPU memory or sustained device performance. Before rollout, follow the [index and migration instructions](../README.md#verification). See [P2-6](#p2-6) for the final gate results.

### Original assessment at `0506374`

**Fix and verify all nine P0 items before adding game #8.** The seven playable games comprise three PixiJS titles, three Canvas 2D titles, and one Three.js title. The lazy registry and 97.5 kB gzipped Hub cold load support catalog growth. The largest risks are renderer ownership during cancellation and context loss, inconsistent score and progression writes, and unbounded work that current diagnostics miss. [Catalog](../src/lib/platform/game-catalog.ts#L135) · [Lazy registry](../src/lib/platform/registry/client-registry.ts#L124)

## Remediation checklist

Fixing commit for [P0-1](#p0-1) through [P0-6](#p0-6) is `00109f8`. [P0-7](#p0-7) was fixed in `6dcf12a`. [P0-8](#p0-8) was fixed in `864615b`. [P0-9](#p0-9) was fixed in `f8a838e`.

### P0 · Resource leaks and data consistency

- [x] [P0-1](#p0-1) Dispose abandoned Nebula Dash renderers during initialization.
- [x] [P0-2](#p0-2) Make score receipts recover every leaderboard write.
- [x] [P0-3](#p0-3) Bound Kerb Racing ghost recordings.
- [x] [P0-4](#p0-4) Make account deletion recoverable and fence concurrent writes.
- [x] [P0-5](#p0-5) Keep pending score submissions durable and independently retryable.
- [x] [P0-6](#p0-6) Preserve signed-in saves through failed uploads and browser restarts.
- [x] [P0-7](#p0-7) Recover from runtime failures after a game has started.
- [x] [P0-8](#p0-8) Preserve independent progress increments across devices.
- [x] [P0-9](#p0-9) Keep browser tests isolated from application databases.

### P1 · Lifecycle, frame pacing, and scale

- [x] [P1-1](#p1-1) Handle real WebGL loss, restore, and final context retirement.
- [x] [P1-2](#p1-2) Give Pixi tickers and global resources a shared owner.
- [x] [P1-3](#p1-3) Reuse Shooter and Skyhook geometry and throttle HUD updates.
- [x] [P1-4](#p1-4) Use pooled bitmap combat text in Nebula Dash.
- [x] [P1-5](#p1-5) Shorten Skyhook’s cold start and defer optional audio.
- [x] [P1-6](#p1-6) Interpolate Ping Pong and Neon Dash and bound obstacle rendering.
- [x] [P1-7](#p1-7) Bind run tokens to attempts across rapid restart.
- [x] [P1-8](#p1-8) Make leaderboard pagination deterministic and measure rank queries.
- [x] [P1-9](#p1-9) Reduce MongoDB work from account operations, saves, and telemetry.
- [x] [P1-10](#p1-10) Establish a bounded verification contract for ranked games.
- [x] [P1-11](#p1-11) Measure resources owned by previous mounts and frame-time percentiles.
- [x] [P1-12](#p1-12) Reject stale shell registrations from cancelled mounts.
- [x] [P1-13](#p1-13) Coalesce availability refreshes and give outages a bounded policy.
- [x] [P1-14](#p1-14) Exercise the deployed migration command against legacy data.
- [x] [P1-15](#p1-15) Enumerate browser save keys once per bulk operation.
- [x] [P1-16](#p1-16) Handle database failures after connection acquisition.
- [x] [P1-17](#p1-17) Align release checks with the build, database, and deployment contracts.

### P2 · Input, display, and storage

- [x] [P2-1](#p2-1) Track pointer ownership through release and capture loss.
- [x] [P2-2](#p2-2) Refresh DPR and match pointer mapping to the render transform.
- [x] [P2-3](#p2-3) Prefer the newest valid ghost and close late IndexedDB handles.
- [x] [P2-4](#p2-4) Stop background work and guard stale account and leaderboard requests.
- [x] [P2-5](#p2-5) Keep requests for personalized ranks out of the shared cache.
- [x] [P2-6](#p2-6) Version audio manifests and media together across deployments.

## Findings

### P0-1

**Nebula Dash abandons a live renderer on mid-load exit.** Cancellation latches `destroyed` before `initialized`. When texture loading completes, the cancellation branch frees the bank and calls `destroy()` again, but the latch makes it return before disposing the app. A texture-bank rejection after app initialization has the same ownership gap. Chromium reproduced one live WebGL context with zero mounted Hub canvases after delaying 19 SVG loads, exiting, and releasing them. Repeated cancellations can leave detached renderers and their resources alive. [Scene init](../src/lib/games/nebula-dash/renderer/pixi-scene.ts#L52) · [Scene teardown](../src/lib/games/nebula-dash/renderer/pixi-scene.ts#L229) · [Texture bank](../src/lib/games/nebula-dash/renderer/sprites.ts#L110)

**Fix.** Track cancellation and renderer ownership separately. Register the renderer as disposable immediately after successful Pixi initialization. Invoke one idempotent disposer from unmount, late resolution, and failure. Pass a mount signal into decoding, register each acquired texture, and release scene children before freeing owned texture sources. **Verify** both delayed completion and rejection after Pixi init. Check that an already-mounted replacement survives.

**Remediation evidence.** The [Chromium regression](../tests/e2e/nebula-dash/renderer-initialization.spec.ts) verifies context retirement during delayed sprite loading, cleanup and retry after a rasterization failure, and successful deployment in a replacement mount. A warm-up exit and five further SPA exits each retired the old context and left no Nebula canvas on the Hub. Post-GC JS heap samples rose from 6.03 MB to 7.36 MB during that run. Hardware GPU memory and longer heap trends remain part of [P1-11](#p1-11).

### P0-2

**A score retry can acknowledge an incomplete write.** The all-time row records the submission ID before daily and weekly writes. Duplicate handling skips both period writes, and exhausted period revision attempts can return silently. An injected daily-write exception left only the weekly bucket, while retry returned success. A failure after token consumption but before the all-time write can also strand a valid submission. More concurrent writers widen these failure paths. [Period writes](../src/lib/server/services/game-sync-service.ts#L238) · [Submission persistence](../src/lib/server/services/game-sync-service.ts#L298) · [Duplicate and run-claim paths](../src/lib/server/services/game-sync-service.ts#L404)

**Fix.** Store a unique submission receipt with the original bucket keys and result. Use a replica-set transaction for the run claim, receipt, and all-time and period writes. Commit durable work for derived state and rankings in that transaction, and make processing idempotent. Recover acknowledged submissions from their receipts even after token expiry. **Verify** exceptions at each write, lost acknowledgement, concurrent retry, and retry across a UTC boundary. Require one credited result in each original bucket.

**Remediation evidence.** The run claim, all three score rows, derived progress, global ranking, and receipt commit together. Replica-set integration tests interrupted each write and verified complete rollback, then retried successfully. They also verified exhausted period revision retries, concurrent submissions with the same ID, and a retry after token expiry in a new UTC day and week. `npm run test:integration` passed 18 cases and the authenticated Chromium save and restore case passed against a disposable database. Older submissions recorded only in `recentSubmissionIds` retain their existing retry behavior because their original period keys were never stored.

### P0-3

**Kerb Racing records an unlimited unfinished Time Trial lap.** The recorder adds a pose roughly 15 times per second, including while the player is stationary. An hour can add about 54,000 objects. Best-ghost export and load also copy arrays. The memory cost grows with session length and can propagate to other games through shared replay storage. [Time Trial recording](../src/lib/games/kerb-racing/game/session.ts#L343) · [Recorder](../src/lib/games/kerb-racing/game/ghost.ts#L145) · [Copies](../src/lib/games/kerb-racing/game/ghost.ts#L210)

**Fix.** Use a fixed-capacity packed buffer and maximum ghost duration. Stop recording beyond the cap while keeping lap timing active. Persist only complete bounded recordings and validate older records on load. **Verify** a stationary lap beyond the cap, rewind near the cap, and legacy replay loading.

**Remediation evidence.** Time Trial reserves fixed-capacity pose buffers with a ten-minute recording limit. A completed bounded lap includes a finish pose. Focused tests covered stationary timing beyond the limit, rewinding below the limit to finish with a valid ghost, and rejection of malformed legacy samples. `npm run verify` passed 217 unit tests, and the guest browser suite passed 129 cases with nine project-specific skips.

### P0-4

**Account deletion can leave orphaned saves and public scores.** The user row and dependent records are deleted in independent promises. A dependent delete can fail after the user is gone, and an already-authorized write can race the cascade. At 40 games, one failed deletion can leave more records and public entries behind. [Cascade](../src/lib/server/repositories/mongo-account-repository.ts#L51) · [Deletion service](../src/lib/server/services/profile-service.ts#L367) · [State write](../src/routes/api/games/%5Bslug%5D/state/+server.ts#L45)

**Fix.** Atomically mark the account as deleting and create a durable deletion job. Fence commits using the account’s active state within their write transaction. Retry each indexed deletion and remove the user row last. **Verify** a failure in each dependent collection and score and state commits that overlap deletion.

**Remediation evidence.** The account row doubles as the durable deletion job until all dependent collections are cleared. Transactions fence authenticated score, state, session, token, and support writes against the deletion marker. The replica-set suite covered failures in all nine dependent collections and in the final user delete, plus concurrent score and save commits. It passed 31 integration tests. Authenticated Chromium verified removal of an account created in the test and loss of access from another browser context. Deployed retries require `CRON_SECRET` for the daily job.

### P0-5

**A blocked score can stall an account’s entire outbox.** The loop stops at the first `409`, `429`, `503`, or network failure. A terminal conflict or an unavailable title can delay scores for unrelated games. Ordinary logout clears the queue, so unsent scores can disappear. [Outbox flush](../src/lib/platform/progression/score-outbox.ts#L54) · [Logout](../src/lib/platform/auth/client-auth.svelte.ts#L254)

**Fix.** Return machine-readable terminal and retryable outcomes, store per-entry retry times, honor `Retry-After`, and continue with other eligible games. Keep pending entries account-scoped and dormant after logout, and clear them on account deletion. **Verify** mixed terminal and transient responses, reconnect after logout, and isolation when another account signs in.

**Remediation evidence.** The outbox reads old records, preserves their submission IDs, and records each retry schedule independently. The unit suite covered terminal conflicts, transient failures, `Retry-After`, and an in-flight request when the account session ends. Twelve targeted Playwright cases passed across Chromium, WebKit, and Mobile Chrome, including signing out, signing in as a different account, then signing back in to upload the original score.

### P0-6

**A signed-in save can disappear when the player closes the tab after an upload fails.** The account controller stores state and the dirty marker in session storage. A rejected upload returns null, and state writes have no durable equivalent of the score outbox. Runtime call sites can fire-and-forget sync. Logout also clears the account's pending save with other tab state. In an isolated probe, a Pac-Man run still appeared in the original tab after a mocked 503 but was absent in a fresh tab. The impact includes account progression and settings even for games without ranked scores. [Controller state and dirty marker](../src/lib/platform/progression/game-storage.ts#L215) · [Cloud response handling](../src/lib/platform/progression/game-storage.ts#L149) · [Logout cleanup](../src/lib/platform/auth/client-auth.svelte.ts#L254)

**Fix.** Persist coalesced pending writes for signed-in owners separately from guest sessions. A platform worker should resume them on reconnect or the same account's next session, send the intended owner and revision, and retire a record only after server acknowledgement. Surface pending or failed sync in player-facing state and leave guest saves tab-scoped. **Verify** 503, lost acknowledgement, tab close and reopen, account switch, and storage quota failure.

**Remediation evidence.** Pending saves use an account and game key and retain their write revision across retries. Reopening a tab after a 503 restored the queued Kerb Racing save and uploaded it on reconnect in Chromium, WebKit, and Mobile Chrome. Unit tests covered revision mismatches, cross-tab acknowledgement, legacy dirty saves, account isolation, and quota failures. The UI identifies when blocked persistent storage leaves a save available only in the current tab. The authenticated Chromium test passed against an isolated replica set.

### P0-7

**A game can freeze after launch without reaching the shell’s recovery UI.** The imperative lifecycle catches errors from creation, initialization, and start. Later RAF and resize callbacks run outside it. Svelte’s component fallback only covers the component boundary path and cannot catch independent browser RAF callbacks. A one-time exception injected into an active Nebula renderer emitted a page error while its canvas stayed mounted and the retry UI remained absent. Each new runtime that implements its own error path can repeat this. [Imperative lifecycle](../src/lib/platform/engine/imperative-lifecycle.ts#L39) · [Shell failure UI](../src/lib/platform/ui/GameShell.svelte#L255) · [Svelte boundary](../src/lib/platform/ui/GameShell.svelte#L338) · [Nebula render and RAF](../src/lib/games/nebula-dash/renderer/nebula-game.ts#L218)

**Fix.** Give each mount a once-only failure callback used by the frame runner, resize handler, and asynchronous resource work. On failure, stop frame producers, dispose the mount, and report one sanitized error before showing Retry and Hub actions. Make retry establish a fresh mount. **Verify** a thrown simulation step, render, and ResizeObserver callback after the game becomes playable.

**Remediation evidence.** Simulation, Canvas 2D, WebGL, and resize faults reached the mount's recovery handler. Chromium verified retirement of Nebula Dash's failed WebGL context. Browser tests checked Retry, restored pause controls, Hub navigation, and the first guest click after delayed hydration. The final browser run passed 145 cases with 11 expected skips. Deferring Pac-Man's eyes siren kept its raw transfer at 477.1 KiB against the 480 KiB budget. The existing Rapier chunk warning remains tracked in [P1-17](#p1-17).

### P0-8

**Whole-save merging drops valid progress increments from independent devices.** Pac-Man increments games played, dots, and ghosts locally, then reconciles totals by taking the larger snapshot. The probe committed two independently played runs as one run, with 120 dots instead of 230. Server revision checks serialize writes but preserve this merge behavior. Shooter, Nebula, Skyhook, and Kerb also use maximums on fields that represent accumulated play. At catalog scale this loses account history during ordinary concurrent or offline play. [Pac-Man run recording](../src/lib/games/pacman/progression/save.ts#L74) · [Pac-Man server reconciliation](../src/lib/server/games/pacman-plugin.ts#L57) · [Revision write](../src/lib/server/services/game-sync-service.ts#L159) · [Shooter reconciliation](../src/lib/server/games/shooter-plugin.ts#L61) · [Nebula reconciliation](../src/lib/server/games/nebula-dash-plugin.ts#L62) · [Skyhook reconciliation](../src/lib/server/games/skyhook-plugin.ts#L32) · [Kerb lap count reconciliation](../src/lib/server/games/kerb-racing-plugin.ts#L82)

**Fix.** Define each save field’s merge semantics. Use stable attempt IDs and idempotent increments for totals, min/max for personal bests, and versioned updates for mutable settings. Preserve legacy counts as a baseline and count new attempts once. **Verify** two devices with the same starting save, a stale preferences write, and replay of one attempt after reconnect.

**Remediation evidence.** Pac-Man carried a legacy baseline forward to seven plays, 810 dots, and 11 ghosts after three attempts from two offline devices. Replaying an earlier or acknowledged sequence preserved those totals. Replica-set coverage also checked all four per-board counter policies, a preference changed back to its previous value, a ranked score that arrived before its save, and failure between the state write and the receipt. The deploy index command created the receipt index alongside the other platform indexes in the test database. Clients still sending whole snapshots retain the legacy merge semantics.

`npm run verify` passed with 225 unit tests, and coverage and 42 replica-set integration tests passed. The authenticated Chromium fixture passed. The browser matrix passed 144 tests with 11 expected skips. The remaining WebKit geometry assertion measured 69 to 70 in the concurrent run and passed on a single-worker retry with 70 to 69. Deferring Pac-Man’s later chase siren brought the raw cold-load transfer to 474.6 KiB in all three projects. The existing Rapier chunk warning remains tracked in [P1-17](#p1-17).

### P0-9

**The browser harness can inherit an application database.** Playwright falls back to ordinary `MONGODB_URI`, accepts an inherited `MONGODB_DB_NAME`, and enables runtime index sync in a local Mongo-connected run where the application permits it. Browser smoke tests can write telemetry even in guest mode. Local server reuse also accepts whatever is listening on the configured port without checking which database mode it uses. CI explicitly clears the app URI for its guest job. Direct local invocations lack that isolation. This is a configuration finding. The audit used disposable databases. [Playwright URI fallback](../playwright.config.ts#L10) · [Server reuse and database environment](../playwright.config.ts#L46) · [Guest CI environment](../.github/workflows/ci.yml#L65) · [Telemetry writes](../src/lib/server/observability/game-telemetry-service.ts#L92)

**Fix.** Require an explicit test URI and a unique test-only database for live browser checks. Clear application DB settings in guest mode, disable server reuse across modes, and apply test indexes out of band. **Verify** config startup with a synthetic inherited app URI and confirm it never reaches the browser server. Run the authenticated fixture against a fresh test database.

**Remediation evidence.** Guest mode cleared an inherited application URI and database name. The harness refused to start required MongoDB tests with only an application URI and refused to reuse an existing HTTP server on the preview port. A live Chromium run used `TEST_MONGODB_URI`, created 30 indexes across 13 collections in a newly generated database before preview, passed the database-mode and authenticated sync tests, and removed the database at teardown. A direct replica-set query confirmed its removal.

With an inherited synthetic application URI, the full guest matrix passed 148 cases with 11 expected skips. The health endpoint reported MongoDB disabled in Chromium, WebKit, and Mobile Chrome. `npm run verify` passed with 228 unit tests, and coverage and all 42 integration tests passed. The previous WebKit geometry assertion passed in this run.

### P1-1

**WebGL loss and retirement vary by game.** Nebula Dash drops its scene callbacks, leaving simulation active during real WebGL loss in Chromium. Skyhook’s restore callback skips repainting its paused frame. Kerb disposes Three.js resources without explicitly retiring the context. The normal 20-switch probe showed no context count growth, with one active tracked context at each Hub checkpoint. [Nebula callbacks](../src/lib/games/nebula-dash/renderer/nebula-game.ts#L256) · [Skyhook restore](../src/lib/games/skyhook/renderer/skyhook-game.ts#L325) · [Kerb teardown](../src/lib/games/kerb-racing/renderer/viewport.ts#L284)

**Fix.** Centralize loss handling and pause simulation and audio, clear input, and repaint after restore while preserving explicit pause state. Explicitly retire Kerb’s context after detaching listeners and disposing scene resources. **Verify** actual loss and restore in each WebGL title with simulation time, one stable restored frame, and retired contexts checked at the Hub.

**Remediation evidence.** Chromium used `WEBGL_lose_context` in Kerb Racing, Shooter, Skyhook, and Nebula Dash. Each game paused, rejected resume while the context was lost, painted a stable frame after restoration, and waited for explicit resume. The visible Kerb and Skyhook timers stayed frozen across the loss and restore. A second loss preserved the player-controlled pause, and the old context reported lost after returning to the Hub.

Fixing commit `aed2c54`.

Five additional Hub cycles per title confirmed zero live contexts from the retired mounts. Forced-GC samples from the warmed page to cycle five rose by 0.82 MiB for Kerb, 0.94 MiB for Shooter and Skyhook, and 1.00 MiB for Nebula. These samples establish context retirement and leave the broader heap ownership check open in [P1-11](#p1-11). The full browser matrix passed 152 cases with 19 expected skips, and `npm run verify` passed 231 unit tests. Pac-Man’s raw cold load stayed within budget at 474.9 KiB.

### P1-2

**Pixi apps control shared tickers and global pools independently.** Skyhook’s idle menu made 18 RAF requests in 300 ms, dropping to zero after exit. Shooter and Nebula toggle global tickers at scene scope. Shooter and Skyhook omit explicit global resource release. Nebula’s `app.destroy(true, …)` requests global release in the installed Pixi version, which matters if an old app unmounts while a replacement is initializing. [Shooter ticker](../src/lib/games/shooter/renderer/pixi-scene.ts#L107) · [Nebula teardown](../src/lib/games/nebula-dash/renderer/pixi-scene.ts#L229) · [Skyhook init](../src/lib/games/skyhook/renderer/pixi-scene.ts#L101) · [Pixi Application](https://pixijs.download/v8.23.0/docs/app.Application.html)

**Fix.** Give the Pixi host control of mount cancellation, ticker leases, and app shutdown. Release global pools only after the last live or initializing app relinquishes its lease. Disable unused Pixi hit testing for the DOM-input-only canvases. **Verify** idle, paused, and post-exit RAF counts, plus late teardown while a replacement renders.

**Remediation evidence.** All three Pixi titles requested zero animation frames over 200 ms in the idle menu, while paused, and after returning to the Hub. Gameplay requested frames in between. Overlapping host tests verified that cancelling an initializing app preserved the replacement’s scheduler and that global pools stayed available until the last renderer and its scene resources were disposed. The Chromium replacement test released the old Nebula asset work during live play and verified that pause and resume still worked.

Fixing commit `bce5d29`.

`npm run verify` passed 235 unit tests, coverage passed, and the full Playwright matrix passed 161 cases with 19 expected skips. The cold-load transfer budget and five-cycle context retirement checks passed. The existing Rapier chunk warning remains tracked in [P1-17](#p1-17).

### P1-3

**Shooter and Skyhook rebuild geometry and write HUD DOM at display rate.** Shooter recreates graphics instructions for entities, projectiles, beams, and sparks on each paint. Skyhook rebuilds rope, trail, and pod shapes and updates HUD text each gameplay frame. High-refresh displays increase the work despite the same physics step. [Shooter graphics](../src/lib/games/shooter/renderer/pixi-scene.ts#L182) · [Shooter HUD path](../src/lib/games/shooter/renderer/shooter-game.ts#L252) · [Skyhook graphics](../src/lib/games/skyhook/renderer/pixi-scene.ts#L266) · [Skyhook HUD path](../src/lib/games/skyhook/renderer/skyhook-game.ts#L236)

**Fix.** Reuse pooled texture-backed entities and line meshes or scaled sprites. Sample trails on fixed ticks, publish HUD snapshots around 20 Hz, and write only changed values. **Verify** late-wave Shooter and Skyhook under 4× CPU throttling and high refresh, with allocations, DOM writes, and frame time recorded.

**Remediation evidence.** Shooter reuses a trimmed sprite atlas, fixed-capacity sprite pools, and scaled lines. Skyhook samples its trail from the fixed physics step and reuses the rope, trail, pod, and ring shapes. Both publish HUD updates around 20 Hz and skip writes when the displayed value stays the same. Shooter’s weapon bar refreshes the magazine count after a reload even when total ammunition stays constant.

Chromium profiled the same 800 ms workloads with 4× CPU throttling and an emulated 120 Hz callback source. Each sample contained 96–97 rendered frames. Renderer p95 excludes simulation and scheduling work.

| Scenario              | Renderer p95 | Sampled allocations | HUD DOM writes | WebGL buffer traffic |
| --------------------- | -----------: | ------------------: | -------------: | -------------------: |
| Shooter wave 12       | 2.8 → 0.7 ms |     36.71 → 1.72 MB |        412 → 4 |       4.04 → 0.30 MB |
| Skyhook Windmill Span | 1.6 → 1.1 ms |     10.28 → 1.80 MB |       384 → 31 |       7.66 → 1.47 MB |

`npm run verify` passed 235 unit tests. The full browser run passed 158 cases with 19 expected skips. Shooter’s reload test paused before the simulation consumed the reload input. After the fixture waited for reload to start, all three affected browser cases passed with `npm run test:e2e -- tests/e2e/shooter/shooter.spec.ts --grep 'swaps weapons' --workers=2`. Cold-load budgets and WebGL retirement passed in the full run.

Fixing commit `e352918`.

### P1-4

**Nebula shares mutable text styles and rerasterizes combat labels.** Pooled floating labels share a `TextStyle`, so updating one fill can invalidate others and leave their cached colors inconsistent. With vector FX rebuilding nearby, bursty combat raises rasterization and geometry costs together. [Text pool](../src/lib/games/nebula-dash/renderer/pixi-layers.ts#L132) · [Effects and text updates](../src/lib/games/nebula-dash/renderer/pixi-layers.ts#L356)

**Fix.** Use pooled `BitmapText` with per-instance tint and glyphs for actual labels. Apply text and color at activation and update only position and alpha thereafter. Atlas compatible textures if a capture shows batch breaks. **Verify** mixed-color label bursts and compare glyph uploads and frame time under load.

**Remediation evidence.** A Chromium combat burst at 4× CPU throttling verified that simultaneous gold, blue, and ivory labels kept their own tints. Across 1.2 seconds the baseline made 58 Canvas text fills, 58 text strokes, and 61 WebGL texture uploads. The bitmap build made zero text fills or strokes and one texture upload. Renderer p95 fell from 4.1 to 3.0 ms. The shared font stays installed until its last scene releases it.

`npm run verify` passed 237 unit tests. Targeted Playwright coverage passed 14 tests with 10 expected engine-specific skips, including late asset cancellation, WebGL recovery, and transfer budgets. Nebula’s raw cold load measured 1,419.8 KiB against a 1,580 KiB budget.

Fixing commit `0c85149`.

### P1-5

**Skyhook serializes heavy startup and waits for optional audio.** The lazy Rapier chunk measured 3.40 MB minified and 1.30 MB gzipped. Skyhook transferred 1.62 MB gzipped through first play. Its loader waits for WASM, Pixi, and audio in sequence. Shooter also blocks readiness on audio. The audio bank fetches and decodes nondeferred cues concurrently, and the manifest-miss path can refill a pack after its release. [Rapier split](../vite.config.ts#L62) · [Skyhook boot](../src/lib/games/skyhook/renderer/skyhook-game.ts#L318) · [Shooter boot](../src/lib/games/shooter/renderer/shooter-game.ts#L346) · [Audio preload](../src/lib/platform/audio/manifest-loader.ts#L281) · [Manifest-miss path](../src/lib/platform/audio/audio-engine.ts#L168)

**Fix.** Measure a separately served WASM binary, overlap independent prerequisites, expose the menu as soon as it is usable, and defer audio beyond first-action cues. Cap decode concurrency and carry the mount epoch across manifest loads. **Verify** cold transfer and time to first action under mobile throttling, plus silent, uncached completion after a delayed audio load resolves following exit.

**Remediation evidence.** Skyhook loads Rapier and Pixi concurrently. The build serves the existing Rapier binary as a versioned WASM asset using wasm-bindgen's URL initializer. Skyhook and Shooter menus are available while audio loads. The shell preloads first-action cues, and starting a run requests music and warms later effects. The shared audio bank runs at most three decodes at once and discards completions from released game packs, including one-shot requests waiting for manifest metadata.

Three cold Chromium runs per build at 390 × 844, 4× CPU slowdown, 120 ms network latency, and 4 Mb/s downstream measured these medians. Transfer is the sum of response bodies through the menu, gzip-estimated for assets other than compressed audio. First action is the Start tap measured from navigation.

| Game    | Raw transfer      | Gzip-estimated transfer | Guest tap to menu | Navigation to first action |
| ------- | ----------------- | ----------------------- | ----------------- | -------------------------- |
| Skyhook | 4,232 → 3,381 KiB | 1,621 → 1,227 KiB       | 3.817 → 2.813 s   | 5.213 → 4.213 s            |
| Shooter | 967 → 911 KiB     | 396 → 339 KiB           | 1.304 → 1.302 s   | 2.960 → 2.935 s            |

The 2,404,467-byte WASM response matched the old embedded binary byte for byte. Production build output no longer emits the oversized Rapier JavaScript chunk warning.

`npm run verify` passed with 239 unit tests. Targeted Playwright passed 36 cases with six expected Chromium-only skips across Chromium, WebKit, and Mobile Chrome. This covered play while a first-action cue was pending, WebKit audio gestures, delayed Pac-Man audio after exit, pause and recovery, and the production transfer budget. Unit tests verified that neither queued nor active decodes refill a released pack. Chromium retired each WebGL context through five return cycles. Heap growth after warm-up was 0.89 MiB for Skyhook and 1.01 MiB for Shooter, tracked in [P1-11](#p1-11). The Vite development server also served Skyhook's separate asset as `application/wasm`.

Fixing commit `ac4c953`.

### P1-6

**Ping Pong and Neon Dash render stepped poses at high refresh.** Both draw the current fixed-tick state directly. At 120 Hz, adjacent frames can repeat the same pose. Neon Dash also scans every obstacle before rejecting offscreen items, making longer stages cost more to draw. [Ping Pong render loop](../src/lib/games/ping-pong/ui/Court.svelte#L187) · [Neon Dash render loop](../src/lib/games/neon-dash/ui/Playfield.svelte#L163) · [Obstacle drawing](../src/lib/games/neon-dash/renderer/field.ts#L67)

**Fix.** Keep reusable previous and current poses, interpolate using accumulator alpha, and snap on reset or respawn. Visit visible obstacles through a sorted index or spatial buckets that preserve original simulation IDs. **Verify** identical simulation outcomes at different render rates and smooth rendered motion at 120/144 Hz across a long stage.

**Remediation evidence.** Fixed-step tests sampled both renderers at 60, 120 and 144 Hz. Ping Pong snapped to a new serve. Neon Dash tracked the expected 120-second trajectory within 0.000001 tiles at all three rates and completed 7,200 ticks each time. A 10,001-obstacle fixture verified deep seeks, overlapping blocks and original IDs. Type checking, lint, production build, 246 unit tests and all 18 game browser cases passed. Refresh rates were simulated.

Fixing commit `bdaff85`.

### P1-7

**A restarted run can receive the previous run’s token.** Shooter, Skyhook, and Nebula guard token responses by mount and account, so two requests for the same account can resolve out of order. The earlier response can replace the current token and cause a valid score rejection. [Shooter](../src/lib/games/shooter/renderer/shooter-game.ts#L108) · [Skyhook](../src/lib/games/skyhook/renderer/skyhook-game.ts#L121) · [Nebula](../src/lib/games/nebula-dash/renderer/nebula-game.ts#L88)

**Fix.** Reuse Kerb’s `AsyncRequestGuard` with mount, account, attempt generation, and board. Associate the matching token promise with the run’s result and keep local results when ranked submission is unavailable. **Verify** out-of-order responses after restart on the same board and after changing boards. [Kerb guard](../src/lib/games/kerb-racing/ui/KerbRacingApp.svelte#L107)

**Remediation evidence.** Shooter, Skyhook and Nebula now claim the matching token promise once per result. Reversed responses on the same and different boards, duplicate finish calls, missing tokens, account changes and exit passed in unit tests. Check, lint, production build, 253 unit tests, 42 replica-set integration tests, 18 guest browser cases and the authenticated Chromium sync test passed. Token ordering was exercised with controlled promises.

Fixing commit `db25f99`.

### P1-8

**Leaderboard cursors omit exact ties and exact personalized rank costs grow.** Game and global cursors end at a timestamp. Exact ties at a page boundary can be skipped, and displayed row ranks restart at one. Personalized rank counts entries ahead, which becomes more expensive near the bottom of a large board. [Game rank and cursor](../src/lib/server/repositories/mongo-game-repository.ts#L36) · [Global cursor](../src/lib/server/repositories/mongo-global-repository.ts#L37) · [Cursor construction](../src/lib/server/services/leaderboard-query-service.ts#L114)

**Fix.** Add `userId` as the final sort key in indexes, predicates, and versioned cursors. Align rank and tie semantics and project only response fields. Measure the cost of personalized exact rank and use short-lived results or periodic rank snapshots if needed. **Verify** tied boundaries and stable pagination with `explain('executionStats')` across large boards.

**Remediation evidence.** New v2 cursors carry user ID and ordinal rank. Older cursors retain their timestamp boundary. Install the three extended indexes with `npm run db:indexes`. On 100,000 tied records per board, `explain('executionStats')` at user 099900 examined 51 keys and 51 documents for a 51-row page on each board (game 3 ms, global 2 ms). Cold rank counts examined 99,900 and 100,000 documents respectively (50 and 35 ms). Repeated game pages shared one count, and a score change triggered a fresh count. Other players can affect cached rank for up to five seconds. Check, lint, production build, 253 unit tests, 43 replica-set integration tests and two authenticated Chromium cases passed.

Fixing commit `c80599d`.

### P1-9

**Account operations, saves, and telemetry add avoidable database work.** Period-score indexes lack a `userId`-leading key for account-wide rename and deletion. Rename updates the ranking tie-break timestamp. Exports buffer saves and scores and silently cap support history at 100. Launch telemetry increments a document per game per day, while state writes lack a rate limiter. These paths can compete with leaderboard writes at greater volume. [Period indexes](../src/lib/server/db/index-specs.js#L47) · [Account operations](../src/lib/server/repositories/mongo-account-repository.ts#L30) · [State PUT](../src/routes/api/games/%5Bslug%5D/state/+server.ts#L45) · [Telemetry update](../src/lib/server/observability/game-telemetry-service.ts#L92)

**Fix.** Add a `userId`-leading period index and separate achievement timestamps from profile edits. Stream or cursor-page complete exports. Coalesce and rate-limit state writes. Batch or sample telemetry outside score-write capacity and define retention. **Verify** account queries use indexes, renames preserve tie order, exports include all pages, and score p95 holds while telemetry and saves run concurrently.

**Remediation evidence.** MongoDB used the existing `userId_1` period index. Rename preserved the achievement timestamp and a streamed export contained all 129 tickets. State sync coalesces repeated requests with a 60 PUT per account per minute limit. Telemetry uses 40 ms batches on a separate single-connection pool. Run `npm run db:indexes` for the 90-day TTL. In alternating local replica-set trials after warm-up (120 observations per condition), score transaction p95 was 13.90 ms alone and 11.93 ms alongside a save and a burst of 20 events. The run recorded all 2,600 events and completed 130 saves including warm-up. Check, lint, production build, 253 unit tests, 44 replica-set integration tests and two authenticated Chromium cases passed.

Fixing commit `f04b427`.

### P1-10

**Ranked verification is inconsistent between games.** Shooter and Nebula compare compact numeric summaries with submitted metadata. This checks field consistency but does not simulate the submitted run. Copying that contract into more ranked games makes board trust depend on each integration. [Shooter verification](../src/lib/server/games/shooter-plugin.ts#L207) · [Nebula verification](../src/lib/server/games/nebula-dash-plugin.ts#L185) · [Submission service](../src/lib/server/services/game-sync-service.ts#L387)

**Fix.** Require a server-issued seed, a versioned deterministic simulation, and a bounded input log for verified boards. Derive results in a time-budgeted verification worker. Distinguish summary-only submissions in the product until a title implements that contract. **Verify** valid deterministic fixtures, event and tick bounds, and worker time limits.

**Remediation evidence.** Neon Dash v1 uses the signed session ID as its server seed and deterministic fixed stages. The worker checks up to 2,000 input events within the stage tick bound and a 500 ms deadline before opening the transaction. Tests covered a valid replay, score mismatch, version mismatch, invalid event counts and ticks, timeout and recovery. An authenticated Chromium attempt produced a Replay verified row after reload. Other games and historical results display Summary only. Check, lint, build, 256 unit tests, 44 replica-set tests, nine guest browser cases and three Chromium cases in the database run passed.

Fixing commit `2d0781f`.

### P1-11

**Current Pixi counters cannot detect abandoned mounts.** Shooter reports entity count as geometries, Skyhook reports trail length as textures, and Nebula uses a constant texture count while its bank exists. Its stress test compares one mount’s counters to a later mount. The perf overlay reports the last sampled RAF interval, which can miss intermittent stalls. [Shooter metrics](../src/lib/games/shooter/renderer/pixi-scene.ts#L310) · [Skyhook metrics](../src/lib/games/skyhook/renderer/pixi-scene.ts#L355) · [Nebula metrics](../src/lib/games/nebula-dash/renderer/pixi-scene.ts#L221) · [Existing stress assertion](../tests/e2e/nebula-dash/nebula-dash.spec.ts#L81) · [PerfMonitor](../src/lib/platform/ui/PerfMonitor.svelte#L26)

**Fix.** Instrument renderer, WebGL context, texture source, observer, RAF, audio voice, and WASM world ownership. Assert counts at the Hub after teardown and report frame percentiles. **Verify** the counters flag the P0-1 reproduction before the fix and return to baseline after it.

**Remediation evidence.** In Chromium, delaying Nebula scene assignment until sprite loading completed recreated P0-1 and left one renderer and one WebGL context at the Hub. Immediate ownership returned every counter to zero. The five-exit tests inspect renderer, context, texture source, observer, RAF, voice and WASM world counts at the Hub. PerfMonitor shows p50, p95 and p99 across 300 recent frame intervals. Check, lint, production build and 256 unit tests passed. The three-browser Pixi run passed 11 cases with four Chromium-only skips. The wider transfer and stress run passed 17 with four skips.

Fixing commit `e42100c`.

### P1-12

**Cancelled runtimes can still publish shell callbacks.** The mount helper guards progress, resize, and the start decision. It passes metrics, control registration, and notification callbacks directly to the runtime. A cancelled game that resolves late can publish a provider or bridge after the replacement mounts. A controlled unit probe observed metrics registration and notification after the old game was destroyed. [Mount context and guards](../src/lib/platform/engine/imperative-lifecycle.ts#L24) · [Shell registration](../src/lib/platform/ui/GameShell.svelte#L85)

**Fix.** Bind every shell publication and cleanup to the same mount generation and signal. Reject late registrations and unregister by identity for both runtime types. **Verify** a cancelled mount A resolves behind B and tries every callback while B continues handling controls.

**Remediation evidence.** A delayed imperative mount attempted metrics and control registration, cleanup, progress, notification and failure after cancellation. Only the replacement received restart. Both runtime types use the same scoped registrations. Check, lint, production build, 257 unit tests and 31 browser cases passed with two Chromium-only skips.

Fixing commit `7e17422`.

### P1-13

**The availability cache fans out concurrent database misses and retries each failed refresh.** The cache stores the resolved map only. Sixteen concurrent calls on a cold worker triggered sixteen flag lookups in the injected probe. After a failed refresh it returns stale or empty data without advancing a retry window. Launch and game API requests both hit this path, which can compete with save writes for the five-connection pool. API plugin loading also precedes the runtime flag lookup. [Flag cache and fallback](../src/lib/server/games/availability.ts#L36) · [API resolution order](../src/lib/server/games/availability.ts#L123) · [Game route gate](../src/routes/games/+layout.server.ts#L29) · [Mongo pool](../src/lib/server/db/mongo.ts#L38)

**Fix.** Share one refresh promise per configured database, back off after failure, and preserve the last known decision within an explicit stale window. Define the cold-cache outage policy for guests and score writes. Check static registration and availability before loading plugins when the caller needs only that decision. **Verify** concurrent expiry, a slow DB, cached disabled titles during outage, and recovery.

**Remediation evidence.** Tests observed a single database lookup for 16 simultaneous cold requests and another for 16 concurrent expired requests. The caller wait is 500 ms and failed refreshes back off for five seconds. Decisions expire after two minutes including stale time. Without a decision, local play follows catalog and environment gates and configured game APIs return 503. Static registration and availability precede plugin imports. Check, lint, build, 259 unit tests, 44 replica-set tests and three Chromium cases passed.

Fixing commit `0b818ba`.

### P1-14

**The release migration command and its tests exercise different behavior.** `npm run db:migrate` executes a CLI that upgrades rankings. The service tested in the integration suite also backfills state metrics. Running the real CLI on a seeded local MongoDB upgraded the legacy ranking and left the legacy save without metrics. Both paths materialize legacy rows in memory, making migration cost grow with all saved games. [Migration command](../package.json#L27) · [CLI](../scripts/migrate.ts#L39) · [Service backfill](../src/lib/server/db/migrations.ts#L55) · [Integration test](../tests/integration/mongo-repositories.test.ts#L296)

**Fix.** Have the deployed CLI and tests exercise one migrator. Use bounded cursor batches, versioned predicates or checkpoints, and an explicit dry run. **Verify** the real command on legacy rankings and saves, interruption and restart, and idempotent rerun. Include the live CLI result in the release record.

**Remediation evidence.** On a disposable replica set, `npm run db:migrate -- --dry-run` counted one ranking and 65 saves with zero writes. An injected interruption stopped the shared migrator at the first save after the ranking upgrade. With one additional legacy ranking, the live CLI upgraded one ranking and backfilled all 65 saves across three batches. A second run matched zero rows. Check, lint, build, 259 unit tests, 45 integration tests and three Chromium cases passed.

Fixing commit `4841859`.

### P1-15

**Bulk storage cleanup rescans every key twice per iteration.** The resilient adapter rebuilds the complete key collection when reading `length` or `key(index)`. Logout cleanup repeatedly calls both. A probe with 120 keys measured 29,040 underlying key reads. Forty games can produce a similar key count from saves, metrics, and dirty markers alone. Because these reads are synchronous, this can stall logout and account changes on mobile. [Adapter enumeration](../src/lib/platform/storage/json-storage.ts#L46) · [StorageLike methods](../src/lib/platform/storage/json-storage.ts#L115) · [Bulk cleanup](../src/lib/platform/storage/json-storage.ts#L173) · [Logout call sites](../src/lib/platform/auth/client-auth.svelte.ts#L254)

**Fix.** Snapshot keys once per bulk operation and iterate the snapshot. Preserve fallback visibility and prefix semantics. **Verify** a mixed store with hundreds of keys, failed primary enumeration, and isolated guest/account keys. Count native key reads and check that growth is linear.

**Remediation evidence.** The mixed-store test measured 120 native key reads for 120 keys and 480 for 480 keys. A throwing length getter left fallback entries visible and cleanup preserved the other owner. Logout and deletion share one snapshot across both prefixes. Check, lint, build, 262 unit tests, 45 integration tests and three Chromium cases passed.

Fixing commit `4d76a6b`.

### P1-16

**Repository acquisition is guarded, but warm database operation failures escape the request hook.** The cooldown catches connection and repository construction failures. Session and user lookups run outside it, before the request resolves. A failed query on a warm client can therefore turn an otherwise guest-playable page into an error for a visitor carrying a session cookie. The pool bounds connect and server selection time without an application operation deadline for those lookups. At 40 games this affects route and API traffic across the portal. [Request hook](../src/hooks.server.ts#L43) · [Session lookup](../src/lib/server/services/auth-service.ts#L360) · [Acquisition cooldown](../src/lib/server/db/container.ts#L48) · [Pool options](../src/lib/server/db/mongo.ts#L38)

**Fix.** Bound database operation budgets and model database-unavailable separately from unauthenticated. Preserve anonymous/guest launch in a transient outage, and make account writes fail with a retryable response without mutating ownership or marking pending changes complete. **Verify** a warm client whose session lookup throws or times out, including public pages, authenticated mutations, and subsequent recovery.

**Remediation evidence.** Warm session lookup failures and deadlines preserved guest launches. Account mutations returned retryable 503 responses, late lookups could not change ownership, and a later request recovered. Chromium verified a failed logout preserved the account and pending score. Check, lint, production build, 264 unit tests, 45 replica-set integration tests and three Chromium cases passed.

Fixing commit `a31d623`.

### P1-17

**A green convenience verification command does not cover every documented release gate.** `verify` has no chunk-budget assertion, so the existing 3.40 MB Rapier chunk yields a warning and a successful exit, despite the written zero-warning criterion. `verify:full` invokes the guest browser suite with application Mongo disabled and omits the integration command. CI adds integration and authenticated browser coverage separately against a standalone Mongo instance. These checks cannot demonstrate replica-set recovery for the transaction-backed changes proposed in this report. [Package scripts](../package.json#L22) · [Release rule](../.agent/rules/12-testing-and-release.md) · [CI Mongo and test steps](../.github/workflows/ci.yml#L21)

**Fix.** Keep fast verification, release evidence, and feature-specific gates explicit. Add an executable route/chunk budget check or document a measured exception with an owner. Run the shipped migration command on legacy fixtures, and use a disposable replica set for transaction failure and retry coverage when those changes land. **Verify** the gate rejects a deliberate budget regression and records distinct results for guest, live DB, and replica-set checks.

**Remediation evidence.** The release command passed check, lint, build, 264 unit tests, coverage, 45 disposable replica-set tests including migration, 167 guest browser cases (22 expected skips) and three authenticated/database Chromium cases. The largest client JS file was 352,362 bytes. A 500,001-byte probe and missing replica URI each failed as expected. Production audit was clean. The critical gate passed with one high development dependency warning for tar.

Fixing commit `6e53035`.

### P2-1

**Secondary pointers can take over or clear active input.** Ping Pong can clear a paddle when one of two same-side pointers lifts. Nebula can replace its active pointer ID and misses capture loss. Give each control one pointer owner and clear it on capture loss, pause, blur, and release. Verify two fingers on the same side and interrupted gestures. [Ping Pong input](../src/lib/games/ping-pong/ui/Court.svelte#L59) · [Nebula input](../src/lib/games/nebula-dash/renderer/nebula-input.ts#L87)

**Remediation evidence.** Same-side touches, unrelated releases, simultaneous paddles, capture loss, cancellation and pause resets passed. Check, lint, build, chunk limits, 266 unit tests and eight Chromium cases passed.

Fixing commit `68ccc12`.

### P2-2

**DPR and pointer mapping can drift after resize.** Shooter and Skyhook calculate DPR at init but do not recalculate it on resize. Shooter also omits shake and CSS-to-logical scaling from its inverse transform. Refresh DPR on display changes and invert the actual stage transform. Verify orientation, fullscreen, display changes, and aiming during shake. [Shooter resize](../src/lib/games/shooter/renderer/pixi-scene.ts#L138) · [Shooter pointer transform](../src/lib/games/shooter/renderer/pixi-scene.ts#L160) · [Skyhook resize](../src/lib/games/skyhook/renderer/pixi-scene.ts#L184)

**Remediation evidence.** Check, lint, build, chunk limits, 267 unit tests and six Chromium cases passed. Both games tracked DPR 2 and 1.25 and fullscreen. CDP changed density and the harness supplied the missing media change event. Mobile orientation and Shooter aim with CSS scaling, zoom and shake passed. Physical monitor switching remains untested.

Fixing commit `289b486`.

### P2-3

**Replay fallback can lose to older stored data.** A failed write can leave a newer record in memory while reads prefer an older IndexedDB record. An open request that succeeds after falling back can also leave an unused handle open. Compare validated timestamps and close late handles. Verify quota failure over an existing ghost and delayed success after a blocked open. [Open](../src/lib/platform/storage/replay-db.ts#L53) · [Fallback write](../src/lib/platform/storage/replay-db.ts#L127) · [Read priority](../src/lib/platform/storage/replay-db.ts#L159)

**Remediation evidence.** Quota failure over an older lap, newer persisted data, invalid timestamps, malformed samples, mismatched owners and delayed success after a blocked open passed. Check, lint, build, chunk limits, 269 unit tests and the Kerb Chromium Time Trial case passed.

Fixing commit `71acf4f`.

### P2-4

**Work can continue after its UI context changes.** Hiding a game zeros gain while the audio graph runs. Leaderboard selection ignores stale responses but leaves fetches active. Account overview applies a response without checking whether the account changed. Suspend or pause game audio and abort superseded fetches. Recheck account generation before publishing overview data. Verify blur, visibility, quick tab changes, and account switches with delayed responses. [Audio visibility](../src/lib/platform/audio/audio-engine.ts#L311) · [Leaderboard fetch](../src/lib/platform/ui/LeaderboardSection.svelte#L87) · [Overview fetch](../src/lib/platform/auth/client-auth.svelte.ts#L195)

**Remediation evidence.** Check, lint, build, chunk limits, 270 unit tests and three Chromium cases passed. Audio suspended on blur and hidden state, tab changes aborted both leaderboard requests and delayed overview data could not overwrite a later sign-in to the same account.

Fixing commit `f4a9850`.

### P2-5

**Anonymous responses to personalized leaderboard URLs are shared-cacheable.** Both leaderboard endpoints decide cacheability from the presence of a resolved user. When `includeMe` is requested by an anonymous client, the resulting public cache entry can be reused for a signed-in request to the same URL, omitting the player rank. The signed-in rank response itself is already private. Set `private, no-store` for every request that asks for personalized results, or give personal rank a separate account endpoint. Verify across an anonymous-to-signed-in cache transition. [Global leaderboard response](../src/routes/api/leaderboards/global/+server.ts#L18) · [Game leaderboard response](../src/routes/api/games/%5Bslug%5D/scores/+server.ts#L33)

**Remediation evidence.** Guest and signed-in requests to identical global and game includeMe URLs returned private, no-store. Signed-in results included rank one. Public listings retained shared caching. Check, lint, build, chunk limits, 270 unit tests, 45 replica-set integration tests and three authenticated/database browser cases passed.

Fixing commit `5cce0fd`.

### P2-6

**Audio manifests and media can be cached independently across deployments.** The runtime uses stable manifest URLs, and Vercel applies a seven-day freshness policy to all audio paths, including manifests and media. A replacement under the same path can leave older manifest or audio content in browsers after a rollout. Version manifests and assets together or serve mutable manifests with revalidation while using immutable URLs for content-versioned assets. Verify rollout and rollback with a warm cache. [Manifest URLs](../src/lib/platform/audio/manifest-loader.ts#L131) · [Pack fallback](../src/lib/platform/audio/manifest-loader.ts#L214) · [Deployment cache headers](../vercel.json#L4)

**Remediation evidence.** A warm cache served matching pack and fallback URLs and both codec candidates through rollout and rollback. Changing only media or only the manifest changed the build version. The production preview requested versioned cues. Final `verify:release` passed type checks, lint, production build, the 500,000-byte client limit, coverage (79.78% lines), 271 unit tests, 45 replica-set integration tests, 175 guest browser cases (26 expected skips) and three authenticated/database Chromium cases. Production audit was clean. One high-severity development dependency warning for tar remains below the critical gate. Live CDN rollout was not exercised.

Fixing commit `aafe334`.

## Per-game matrix at the audit baseline

All seven use fixed-step simulation with a 50 ms frame clamp. The Pixi games cap initial DPR, use Pixi v8 GC defaults, and have no game-scoped Pixi asset bundles, custom filter chains, or game-created render targets. The shared audio engine uses one browser audio context. MongoDB uses a cached connection promise and pool. Score submission is event-driven with authentication, rate limiting, and a bounded body reader. [Loop](../src/lib/platform/loop.ts#L1) · [Pixi GC](https://pixijs.download/v8.23.0/docs/core-concepts-6.html) · [Audio](../src/lib/platform/audio/audio-engine.ts#L85) · [Mongo](../src/lib/server/db/mongo.ts#L35) · [Score route](../src/routes/api/games/%5Bslug%5D/scores/+server.ts#L62)

| Game        | Cleanup                                                                      | Asset release                                                        | dt-safe                                                   | Listener or input issue                                 | Main performance risk                                        |
| ----------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------ |
| Kerb Racing | Scene resources disposed. Explicit context retirement missing.               | Track geometries, materials, and textures disposed on swap and exit. | Yes, interpolated.                                        | No app-level listener leak found on normal exit.        | Unbounded Time Trial ghost samples and track warm-up.        |
| Ping Pong   | RAF, viewport, and input teardown present.                                   | Procedural Canvas 2D. Shell releases game audio.                     | Yes, stepped rendering.                                   | Same-side multitouch can clear another pointer’s input. | Visible motion judder above 60 Hz.                           |
| Neon Dash   | RAF, viewport, and input teardown present.                                   | Procedural Canvas 2D. Shell releases game audio.                     | Yes, stepped rendering.                                   | No app-level listener leak found on normal exit.        | Full obstacle scan per paint and stepped motion.             |
| Skyhook     | Pixi destroy and Rapier world release present. Restore and idle ticker gaps. | World freed. Rapier module remains tab-resident.                     | Yes. Trail duration follows render rate.                  | No app-level listener leak found on normal exit.        | Cold startup, per-frame geometry, and HUD churn.             |
| Pac-Man     | RAF, viewport, and offscreen maze canvas disposed.                           | Maze backing store cleared. Shell releases game audio.               | Yes, interpolated.                                        | No app-level listener leak found on normal exit.        | Per-frame dot and power-pellet grid scans.                   |
| Shooter     | Ordinary exit disposes the app. Shared Pixi pool policy is incomplete.       | Procedural graphics. Shell releases game audio.                      | Yes, interpolated.                                        | No app-level listener leak found on normal exit.        | Dynamic geometry and display-rate HUD writes in dense waves. |
| Nebula Dash | Mid-init cancellation leaves a live renderer. Ordinary teardown present.     | Owned textures freed on normal exit.                                 | Yes, interpolated. Context loss leaves simulation active. | Pointer capture loss is unhandled.                      | Burst effects, dynamic text, and asset startup.              |

## Verification and stress tests

1. **20 SPA switches and resource baselines.** Serve a production build and warm every title once. In Chrome DevTools → Memory, collect garbage and take a Hub heap snapshot. Alternate through the games for 20 SPA launches and exits, sampling after cycles 5, 10, and 20. Compare retained renderers, textures, detached canvases, audio buffers, RAF callbacks, observers, and WASM worlds. Compare GPU memory in Chrome Task Manager on hardware and use app-owned counters to attribute release. Require zero game-owned canvases, active contexts, and RAF producers at the Hub and stable retained memory after warm-up. [Chrome heap snapshots](https://developer.chrome.com/docs/devtools/memory-problems/heap-snapshots)
2. **Mid-load abort and real context loss.** In Playwright, independently delay dynamic import, Pixi initialization, texture decoding, and audio decoding. Exit, start a replacement game, then release the delayed operation. Repeat with a rejected texture load after Pixi init. Assert that the old app releases its resources and the new runtime still responds. Use `WEBGL_lose_context` to verify frozen game time, cleared input, and a painted restored frame in each WebGL title.
3. **4× CPU and mobile.** In Chrome DevTools → Performance, apply 4× CPU throttling and capture 30 seconds each of late-wave Shooter, a dense Nebula boss, an 11-rival Kerb race, and a Skyhook grapple. Compare p50/p95, long frames, allocations, DOM writes, and GPU submissions. Use 16.7 ms p95 as the 60 Hz target on the reference device. Repeat at 120/144 Hz and DPR 3 at 390×844 and 844×390. Include fullscreen, blur, tab hiding, visibility recovery, and repeatable fixed-tick inputs. [Chrome performance and memory profiling](https://developer.chrome.com/docs/devtools/memory-problems)
4. **MongoDB recovery and growth.** Run fault injection against a disposable replica set. Fail each write before acknowledgement and retry across a UTC bucket boundary. Race deletion with in-flight writes. Seed 40 slugs and realistic board sizes with exact ties crossing page boundaries. Inspect `explain('executionStats')`, rows and keys examined, blocking sorts, and p95 under simultaneous account, telemetry, and score workloads.

### Observed baseline

- `npm run verify` passed with 215 unit tests and a Vite warning for the 3.40 MB Rapier chunk.
- Chromium, Mobile Chrome, and WebKit passed 126 Playwright cases after rerunning against a stable build and installing WebKit. The three authenticated browser cases were skipped with browser-suite MongoDB disabled.
- `npm run test:integration` passed all nine cases against an isolated local MongoDB.
- The Chromium probes reproduced the Nebula renderer surviving delayed initialization, Nebula remaining in play after actual WebGL loss, and idle Skyhook RAF activity. The 20-switch software WebGL probe recorded no growth in tracked active contexts after the first checkpoints. The short Shooter sample saw long frames at both ordinary and 4× CPU settings.
- Score-service fault injection reproduced a successful retry with the daily result missing. Hardware VRAM, sustained device frame time, production-volume database queries, and replica-set recovery still need verification.

### Second-pass evidence

- Five isolated probes observed late shell publication, loss of unsynced progress on a fresh tab, lost Pac-Man totals across devices, 29,040 native key reads for 120 stored keys, and 16 flag loads for 16 concurrent lookups. The probes asserted current behavior and were removed after the audit.
- In Chromium against local production preview, an injected render exception after Nebula launch left an active canvas and no retry UI.
- The documented migration command upgraded one seeded legacy ranking in disposable MongoDB and left the seeded legacy save's metrics missing. No production database or deployment was changed.
- The root instructions, Pixi ownership rules, onboarding, and release workflows were updated from these findings. The checklist above records the subsequent implementation and verification results.
