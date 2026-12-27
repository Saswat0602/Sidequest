# Side Quest Architectural Decisions Log

Append major cross-cutting architectural choices here so future agents preserve rationale rather than reversing decisions accidentally.

- **Audio deployment** uses one content digest for shipped manifests and media. Apply the version after codec selection and revalidate mutable audio paths.

- **Leaderboard caching** follows the validated request for personalization regardless of session state.

- **Background work** follows focus, visibility, leaderboard selection and account generation. Only resume a context suspended by visibility handling.

- **Replay selection** validates both candidates before comparing timestamps. Legacy records without a timestamp rank oldest and memory wins ties.

- **Pixi display changes** use a mount-scoped resolution query alongside host resize observation. Shooter inverts the current stage translation and zoom.

- **Pointer ownership** belongs to each paddle or ship until release or interruption. Solo mouse hover remains available while the paddle is free.

- **Release verification** uses `verify:release` with a disposable writable replica set. CI separates guest, transaction and authenticated checks.

- **Warm session lookup** has a two-second overall wait and a one-second driver budget per lookup. The hook distinguishes an unavailable database from a missing session. Public pages can render while account and game APIs return retryable 503 responses.

- **Storage enumeration** uses one deduplicated snapshot of native and fallback keys per bulk operation. Preserve readable entries when length or key access throws.

- **Migration execution** uses the existing Jiti runtime as a direct dependency so the Node CLI can load the shared TypeScript migrator and game plugins. Ranking and state cursors fetch batches of 64 and 32 respectively.

- **Game availability** waits up to 500 ms on a shared refresh. Reuse a successful decision for 15 seconds and during failures up to a total age of two minutes. With no usable database decision, allow local play subject to catalog and environment gates. Configured game APIs return 503 so queued writes can retry.

- **Shell registrations** belong to the individual imperative instance or keyed Svelte mount. Each gets a fresh abort signal, scoped metrics and bridge registrations, and idempotent cleanup by identity.

- **Runtime diagnostics** track Pixi renderer lifetime, live WebGL contexts through weak references, owned texture sources, imperative resize and theme observers, scheduled game frames, platform voices and Rapier worlds. Report p50, p95 and p99 over the latest 300 RAF intervals.

- **Ranked replay verification** binds the simulation version to a signed board session and uses its server-generated run ID as the seed. Neon Dash v1 has fixed stage geometry. The Node worker shares the pure game simulation and limits work to two active jobs per process, 500 ms per job, 2,000 events and the stage tick budget.

- **Background database traffic** uses one dedicated telemetry connection with a 250 ms queue timeout. Aggregate each game and day for 40 ms and await the flush before responding. Expire daily totals after 90 days. Coalesce sync requests by save version and limit state PUTs to 60 per account per minute.

- **Leaderboard positions** use ordinal ranks and v2 cursors with the last user ID and rank. Read the current score on every personalized request. Reuse up to 512 count promises per database client for five seconds, keyed by namespace and the full ranking predicate.

- **Ranked attempts** share the platform request guard with Kerb. Each mount owns its attempt and each completed result retains its own token promise through a restart. Check the mount and owner again when the promise settles.

- **Canvas interpolation** uses the simulation as the current pose. Capture the previous pose before each fixed tick and reset it on resume. Keep the Neon Dash draw order in a separate index so replay and pickup IDs stay stable.

- **Independent game startup and audio loading**:
  - **Decision**: Overlap required startup tasks and expose the menu as soon as they complete. Load first-action audio through the shell and request larger cues during play. Limit shared decoding to three cues concurrently and retain the originating pack epoch across manifest fetches and decode completion.
  - **Why**: Slow audio must leave game controls usable. A manifest or decode completing after exit must leave the released pack silent and uncached.

- **Svelte 5 + SvelteKit 3 + Pure TS Game Isolation**:
  - **Decision**: Use HTML5 `<canvas>` 2D (simple arcade), PixiJS v8 + Rapier2D (physics 2D when added), and vanilla Three.js (3D) hosted inside `<GameShell>`. Avoid React, R3F, and monolithic Phaser wrappers.
  - **Why**: Keeps pure simulation testable in Vitest without DOM/WebGL, avoids duplicate UI frameworks, and gives deterministic `destroy()` GPU cleanup.

- **Guest Ephemeral `sessionStorage` vs. Cloud MongoDB**:
  - **Decision**: Active per-game progression lives in `sessionStorage` (`sq_game_v1_<slug>/${owner ?? 'guest'}`) via `createAccountStateController`. Only signed-in users persist to MongoDB (`/api/games/[slug]/state`), IndexedDB replays (`replay-db.ts`), and `score-outbox.ts`.
  - **Why**: Guarantees guest progress automatically vanishes when the browser session/tab closes without mixing guest data into signed-in accounts.

- **Signed Run-Session Anti-Cheat Tokens (`anti-cheat.ts`)**:
  - **Decision**: Public leaderboard submissions (`POST /api/games/[slug]/scores`) validate single-use HMAC-SHA256 `runToken`s (`POST /api/games/[slug]/session`) against user identity, game slug, expiry, and `getMinRunDurationMs`.
  - **Why**: Blocks client-fabricated score submissions and instant replay cheating while staying backwards-compatible with offline `score-outbox.ts` retries.

- **Atomic Score Submissions**:
  - **Decision**: Commit the run claim, score rows, derived progress, global ranking, and account-scoped submission receipt in one MongoDB transaction. A retry uses the receipt to return the original outcome and bucket assignment.
  - **Why**: A failed write leaves the run available for retry, and a lost response cannot add another result or put the result in a newer period. CI runs transaction recovery tests against a MongoDB replica set.

- **Recoverable Account Deletion**:
  - **Decision**: Save the deletion marker and retry time on the account row, then delete dependent records before removing that row. Account-owned writes update the active account in their transaction to serialize with the deletion marker. The scheduled retry job claims due work with a lease.
  - **Why**: A failed cleanup leaves enough information to retry, and a write that overlaps deletion either commits before cleanup or observes the inactive account.

- **Pending Account Saves**:
  - **Decision**: Keep the newest pending save per account and game in durable browser storage and retry it with its original write revision. Convert older tab dirty markers once. Keep a memory fallback and expose its limits in the UI when durable storage fails.
  - **Why**: An upload failure can outlive a tab or sign-out, and an earlier acknowledgement must preserve any newer queued state.

- **Cross-device Progress Increments**
  - Coalesced saves carry a stable stream ID, a sequence, and cumulative increments. Commit the game state and the stream's acknowledged counters in one account-fenced transaction. Retain receipts until account deletion so a late replay can still be recognized.
  - Store the last write revision for each editable preference so a stale update cannot replace a setting changed on another device, even if it was changed back. Recognize a newer edit from the same pending stream after an earlier sequence commits. Ranked scores still determine ranked bests and unlocks.

- **Playwright Database Isolation**
  - Guest browser runs explicitly clear the application database settings. Live browser runs require `TEST_MONGODB_URI`, generate a disposable database name, and run the index command before starting preview. Each run starts its own server and tears down its generated database.

- **WebGL Context Recovery**
  - Each canvas observes loss and restoration at the renderer boundary. Game runtimes stop their own simulation and preserve pause state. A temporary audio-output lease composes with other losses, visibility changes, and user mute. Runtime recovery handles exceptions during asynchronous restoration.

- **Pixi Application Ownership**
  - A shared host counts initializing and live Pixi applications. It releases the global pools after the last renderer and its scene resources are destroyed. The system scheduler runs while any game is playing. Pixi's built-in pointer bindings are disabled because these games use DOM input.

- **Fixed-step Trails and Pooled Combat Sprites**
  - Shooter bakes its actor sprites, projectiles, and reload rings into one trimmed atlas for the current palette. The scene owns and recreates that texture after a WebGL restoration. Skyhook stores trail positions on physics ticks and updates the transforms of its existing trail and grapple shapes on render. Both throttle HUD snapshots to roughly 20 Hz.

- **Static Audio Pack & Runtime Manifest (`static/audio/audio_manifest.json`)**:
  - **Decision**: Serve 168 sound cues across 14 packs cleanly from `static/audio/` through `platformAudio` (`src/lib/platform/audio/audio-engine.ts`), reading `src` / `loop` / `volume` / `jitter` from `/audio/audio_manifest.json` at runtime.
  - **Why**: Zero JS bundle bloat, lazy per-game loading (~0.4–1 MB per game), non-BGM continuous loop tracking (`playLoop` / `stopLoop`), buffer eviction on exit (`releaseGame`), and zero-code `.wav` -> `.ogg` / CC0 replacements.

- **Vite Rolldown Chunk Splitting (`vite.config.ts`)**:
  - **Decision**: Split `three` cleanly into isolated vendor chunks (`vendor-three-core`, `vendor-three`) with `maxSize: 380_000`.
  - **Why**: Eliminates `> 500 kB` build warnings and prevents Hub & 2D games from downloading WebGL code.

- **Untracked Prototypes (`dev/`)**:
  - **Decision**: `dev/` is ignored in `.gitignore` and kept untracked in Git (`git rm -r --cached dev`).
  - **Why**: Keeps raw HTML experiments & source assets separate from production SvelteKit routes.

- **Unified `<GameShell>` Bridge & Compressed Dual-Codec Audio**:
  - `GameShell.svelte` owns the toolbar through `sidequest:shellBridge`. The fixed-step accumulator uses `MAX_FRAME_DT = 0.05`, and audio serves Ogg with MP3 fallback. Shared procedural audio can use `platformAudio.playSynthTone(...)`.
  - Mount-scoped audio pack epochs + `AbortController` signals (`audio-engine.ts`) invalidate delayed fetches/decodes on `releasePack`/`releaseGame`, and `createResilientStorage()` (`json-storage.ts`) backs blocked/full `sessionStorage` with tab-scoped memory cleared on logout. Existing gameplay input/DPR/disposal work continues in Phase 12 per [rule 08](../rules/08-input-audio-mobile.md) and [rule 02](../rules/02-game-loop-and-lifecycle.md).

- **Account Recovery, Minimalist Email Templates & Profile Preferences**:
  - **Decision**: `auth_tokens` (hashed single-use TTL tokens) and `support_tickets` live alongside `users`, using `nodemailer` (`src/lib/server/email/mailer.ts`) with flat single-column editorial templates (`templates.ts`, zero box-in-box nesting). Player profiles (`/profile`) store geometric emblem/accent, bio, encrypted recovery email, and synced display/audio preferences.
  - **Why**: Supports email verification, password recovery, support contact forms, and device-synced preferences cleanly without uploading user files or exposing unencrypted PII.

- **Phase 11 Legal Compliance, Kill-Switch & Cookieless Operations**:
  - **Decision**: Added GDPR self-service export (`GET /api/account/export`), cascading deletion (`DELETE /api/account` + client outbox/replay purge), COPPA `13+` & explicit Terms consent across local/OAuth signup, `GET /api/health` readiness checks without runtime DDL, PII-scrubbed server/client error hooks (native `fetch` `SENTRY_DSN` envelope option), `DISABLED_GAMES` + cached `game_flags` availability gating (`src/lib/server/games/availability.ts` + `/games/+layout.server.ts`), cookieless daily telemetry (`POST /api/telemetry/game`), dynamic `/sitemap.xml`, absolute OG/canonical SEO tags, and `ASSET_LICENSES.md`.
  - **Why**: Satisfies privacy portability/erasure and COPPA obligations, enables instant incident kill-switching without rebuilds, isolates per-game runtime errors with `<svelte:boundary>`, and keeps `registry.ts` free of env/DB imports so pure Vitest catalog tests run without SvelteKit env mocks.

- **Vercel Node 24 Serverless Adapter, Fail-Closed Secrets & Out-of-Band DB Indexes**:
  - **Decision**: Deploy via `@sveltejs/adapter-vercel` pinned to `nodejs24.x` in `iad1` (`vite.config.ts`, `vercel.json`, `.nvmrc`), enforce fail-closed distinct `32+` char secrets in production (`src/lib/server/config/env.ts`), cap serverless MongoDB pools (`maxPoolSize: 5`, `minPoolSize: 0`, `maxIdleTimeMS: 30_000`) with `close`/`topologyClosed` cache eviction, run zero runtime DDL in production via `scripts/db-indexes.mjs` (`src/lib/server/db/index-specs.js`), and skip MongoDB connection in `hooks.server.ts` unless `sq_session` passes HMAC signature verification.
  - **Why**: Prevents Atlas connection storms, eliminates cold-start DDL overhead and ephemeral production secret signing, keeps anonymous SSR requests at zero DB hits, and enables repeatable CI verification (`.github/workflows/ci.yml`).

- **Distributed Anti-Cheat, Authoritative State Reconciliation, Mongo Rate Limits & Strict CSP**:
  - **Decision**: Persist single-use `runToken` consumption in MongoDB `run_tokens` (TTL + unique `runId`) with `boardKey` binding, release unclaimed `runId`s on pre-commit score OCC `409` retries, verify competitive Neon Dash clears deterministically via `replayDashRun` (`DashRun`), reconcile `PUT /api/games/[slug]/state` against verified `game_scores`, aggregate global medals via `perGameBreakdown`, enforce outbox `submissionId` idempotency, store fixed-window rate limits in MongoDB `rate_limits` TTL with optional `TURNSTILE_SECRET_KEY` checks, and lock responses with SvelteKit `csp` + defensive headers in `hooks.server.ts` alongside async `scrypt`, verified-email OAuth linking guards, `APP_ORIGIN` email link allowlisting, `8 KB`/`64 KB` bounded JSON readers, and password-change session rotation.
  - **Why**: Eliminates serverless replay/cheat vectors, client medal spoofing, OAuth pre-hijacking, open redirects, and brute-force abuse without adding external Redis/vendor dependencies.

- **Phase 12 Runtime Stability, Unified Audio/Input/DPR, Bounded Saves & Modal A11y**:
  - **Decision**: Suspend paused/hidden RAF loops across all 3 games (`document.hidden` silences BGM + SFX via `platformAudio.setHiddenSilenced()` without mutating user mute), route Kerb synth audio onto `platformAudio`'s single `AudioContext` (`connectSynthBus()` / `getSfxOutputNode()`) with WebKit `'interrupted'` recovery and deferred BGM/loop flushing, standardize `P` pause policy + real `pointerType === 'touch'` detection (`touch-presence.svelte.ts`) + play-surface `wheel`/`contextmenu`/`touch-action` guards (`surface-guards.ts`), cap mobile canvas DPR at `<= 1.5` (`resolveMaxCanvasDpr`), merge Kerb car/wheel geometries (`createCarMesh`), skip directional shadow maps on coarse/low-core tiers (`quality.ts`) + call `renderer.compile()` on `mountTrack()`, handle `webglcontextlost`/`restored` + `InstancedMesh.dispose()`, bound `PongSave` via `recentWinIds` (64 cap) + `soloWins` on `createAccountStateController` + post-merge `64 KB` check + IndexedDB fallbacks (`replay-db.ts`), eliminate Night FOUC via CSP-hashed `app.html` script, add reusable `use:trapFocus`, and harden `--ka-ink-muted` WCAG `>= 4.5:1`.
  - **Why**: Prevents mobile battery/thermal throttling, dual-`AudioContext` drift, pause/fullscreen shortcut clashes, unbounded document growth, and focus-trap / contrast regressions across every playable route.

- **Phase 13 40-Game Decoupling, Edge Caching, Split Audio & Mongo Scaling**:
  - **Decision**: Scope Hub card metrics via `sq_game_metrics_v1_<slug>/<suffix>` write-through summaries + reserved `h-5` card metrics slot (`CLS = 0`), remove all static `#lib/games/*` imports from `src/lib/platform/` (`GameManifest` now owns metadata, `/thumbnails/*.svg`, and `leaderboard` schemas; `LeaderboardSection` lazy-activates via `IntersectionObserver`), extract pure `timing.ts` from `.svelte.ts`, convert `server/games/registry.ts` to cached `() => import(...)`, delete redundant static per-game routes in favor of `/games/[slug]` (+ `+page.ts` HTTP `404`), hydrate SSR `data.auth` via `+layout.server.ts` + per-request `page.data.auth` without mutating server module singletons, scope `PlayableGame` init/disposal per mount in `mountImperativeGame`, prerender legal/support pages + emit safe `Cache-Control` headers, split `/audio/<pack>/manifest.json` (archiving unshipped packs to gitignored `dev/audio/`), and project `{ state: 0 }` in `listUserGameStates` alongside persisted `metrics`, daily/weekly `game_period_scores` TTL buckets, indexed `getPlayerRank`, cursor pagination, and `scripts/migrate.ts`.
  - **Why**: Keeps `+layout.svelte` completely free of game bundles (`0` bytes `kerb-racing`), slashes initial transfer budgets below targets across `/`, `/games/*`, and `static/audio/`, prevents async race/double-destroy bugs and DB bloat across 40+ games, and supports daily/weekly leaderboards safely.

- **Phase 14 Verification Gate, <=450-Line Modular Splits, PixiJS v8 + Rapier2D WASM Lazy Runtime & Game #4 (`Skyhook`)**:
  - **Decision**: Enforce `@vitest/coverage-v8` unit thresholds (`vitest.config.ts`) and 22-route API + `mongo:7` repository integration suites (`vitest.integration.config.ts`, `.github/workflows/ci.yml`), run Chromium + WebKit + `390x844` Mobile Chrome Playwright matrices including shared `GameShell` lifecycle (`shared-shell-lifecycle.spec.ts`), `TEST_MONGODB_URI` unmocked sync E2E, and `5x` `?perf=1` leak checks, split every module under `src/lib/` below `450` lines, add `loadAssetBatch` (`src/lib/platform/assets/asset-loader.ts`) and `GameShellContext.notifyStateChange()` so non-Svelte imperative `PlayableGame` runtimes drive toolbar/shortcut state reactively, and onboard Game #4 (`skyhook`) using lazily loaded `pixi.js` (`pixi.js/unsafe-eval` + `'wasm-unsafe-eval'` CSP + no custom `vendor-pixi` `maxSize` bucket so `__vitePreload` never pulls Pixi into `start.js` / `/`) alongside `@dimforge/rapier2d-compat` in its isolated `vendor-rapier2d` chunk.
  - **Why**: Guarantees real browser/CSP/WASM/DB parity across engines (`three`, `canvas2d`, `pixi-rapier2d`), proves Hub & non-Pixi games pay `0` bytes for WebGL/WASM libraries (`hub ~90.4 kB gz`), and verifies Game #5–#40 can onboard imperatively or declaratively without platform shell/hub/API edits.
- **Game #6 (`Shooter`) Pure-TS Pooled 60 Hz Simulation + `engine: 'pixi'` (`PixiJS v8` Without Rapier2D)**:
  - **Decision**: Built Game #6 (`shooter`, `gunmetal` accent `#3b4d5e`, `warehouse`/`foundry` boards) with a zero-GC pure-TS 60 Hz swept circle/AABB simulation (`src/lib/games/shooter/game/*.ts`) backed by pre-allocated typed pools (`Float64Array`/`Uint8Array`), lightweight `ShooterPixiScene` (`pixi.js/unsafe-eval` + explicit `Ticker.system` / `Ticker.shared` lifecycle control, zero Rapier2D WASM import), active-play-only `ShooterTouchControls`, `<GameShell>`-safe keybindings (`WASD`/Arrows, Mouse, `E` reload, `Space`/`Shift` dodge, `1`–`4`/`Q`/Wheel weapon swap), and 7-int replay verification in `shooterServerPlugin` (every file `<= 448` lines).
  - **Why**: Keeps `/games/shooter` cold-load transfer down to `384.0 kB gz` (`929.6 kB` raw) vs `1614.6 kB gz` for Rapier2D WASM titles while keeping `/` (`GameHub`) at `94.6 kB gz` (`0` Pixi/Three/Rapier bytes) and maintaining `0` `requestAnimationFrame` callbacks while paused.

- **Game #5 (`pacman`) Onboarding & 1980 Arcade Fidelity (`src/lib/games/pacman/`)**:
  - **Decision**: Integrate Pac-Man as a Canvas 2D Svelte 5 runtime (`kind: 'svelte'`, `viewportMode: 'fill'`, `GAME_ACCENT_PRESETS.cobalt`) with deterministic pure simulation and ghost AI (`game/`, `ai/`), an offscreen `<canvas>` static maze cache + zero-allocation render path (`renderer/`), 12 dual-codec (`ogg` + `mp3`) sound cues and 4 siren loops under `static/audio/pacman/`, a `3.8s` `INTRO` phase synced to `intro_jingle.ogg`, `pacmanServerPlugin` (`classic` global ranking with `bronze >= 2,500`, `silver >= 10,000`, `gold >= 25,000`), and `< 450`-line modules (`PacmanTouchPad.svelte`, `snapshot.ts`, `pac-stepper.ts`).
  - **Why**: Keeps pure 1980 arcade rules and ghost targeting testable in Node without DOM/WebGL coupling, preserves `243.3 kB` gz (`453.5 kB` raw) cold route transfer budget, and honors Side Quest Day/Night `--ka-*` and `GameShell` lifecycle contracts.

- **Night Default Theme, Wide 4-Column Portal Grid & Anti-Boxiness Flat Hairline UI (`src/lib/platform/ui/`, `src/routes/`, `.agent/rules/07-svelte-ui.md`)**:
  - **Decision**: Default anonymous visitors to **Night** mode (`#121211`, synced inline before paint in `src/app.html` + CSP hash in `vite.config.ts`), expand desktop container ceilings (`max-w-[1760px]`) with a 4-column Hub grid (`lg:grid-cols-4`), pair Pac-Man's maze stage cleanly beside its compact companion console on desktop (`lg:flex-row`), replace boxed ASCII `←` navigation with crisp borderless SVG chevron links, and flatten `/profile`, `/support`, `/privacy`, `/terms`, `LeaderboardSection`, `GameShellHeader`, and Pac-Man telemetry/guide panels from nested bordered cards onto `--ka-canvas` separated by 1px hairlines (`border-t`, `divide-y`, `lg:border-l`).
  - **Why**: Eliminates artificial side gutters on `1280p`–`1920p` desktops and removes heavy card-inside-card chrome so game art, scores, and interactive controls lead without visual noise.

- **Game #7 (`Nebula Dash`) Pure-TS Pooled 60 Hz Vertical Bullet-Hell + `engine: 'pixi'` (`PixiJS v8` Without Rapier2D) & Per-Pack Audio Budgets**:
  - **Decision**: Onboarded Game #7 (`nebula-dash`, `teal` accent `#136f75`, `veteran`/`ace`/`nightmare` leaderboards) with a canonical `760 × 920` tactical corridor centered inside a full-bleed parallax deep-space backdrop (`NebulaPixiScene` using pre-baked `1.5x` SVG vector textures + fixed Sprite pools + `alpha` interpolation + `Ticker.system` pause safety + `swapCooldown` UI feedback). Transcoded 64 curated cues via `oggenc` (`vorbis-tools`) at mono `22050 Hz` (`765,436` bytes `.ogg`), migrated `audio-manifest.test.ts` to scalable per-pack `.ogg` budgets (`<= 850_000` bytes for `nebula-dash`), reserved `P`/`R`/`M`/`F` strictly for `<GameShell>` (`T` toggles Auto-Fire), and enforced 7-int replay verification in `nebulaDashServerPlugin`.
    - **Why**: Eliminates `ctx.shadowBlur` stalls, mid-loop `enemies.splice` corruption, viewport-coupled bullet density, and `localStorage` / Google Font CSP violations from the prototype while keeping `/` at `97.2 kB gz` (`0` Pixi/Three/Rapier bytes) and `/games/nebula-dash` at `1072.1 kB gz` (`~325 kB gz` app/Pixi + `~747 kB` 64-cue preloaded Vorbis audio).

- **Static Built-In Levels vs. Single Shared `game_levels` Collection (No Per-Game Tables)**:
  - **Decision**: Keep core game levels/tracks/sectors as lazy-loaded static TypeScript inside `src/lib/games/<slug>/` (CDN-cached, guest/offline-safe, anti-cheat deterministic), and document one shared `game_levels` MongoDB collection (`{ gameSlug, levelId, version, status, sortOrder, payload }`) in [rule 13](../rules/13-database-serverless.md) for any future live-ops, CMS, or UGC levels — strictly forbidding per-game collections.
  - **Why**: Prevents 40+ fragmented collections, avoids breaking offline/anonymous SSR zero-DB guarantees, and preserves versioned anti-cheat integrity.

- **Kerb Racing 2.0 Circuit Overhaul, `RaceConfig` & Flat Editorial Garage (`src/lib/games/kerb-racing/`)**:
  - **Decision**: Expanded `TRACK_CATALOG` to 6 geometrically distinct circuits (`club-circuit`, `azure-bay`, `stelvio-park`, `kerbstone-gp`, `monza-straights`, `suzuka-esses`) with pure `buildDirectedTrack` forward/reverse spline generation, matte carbon/ivory/crimson night lighting (`kerbstone-gp` + `scenery.ts`), backwards-compatible `RaceConfig` (`1/3/5/10` laps, `rookie/club/pro/ace` AI, `0..11` rivals, `auto`/`manual` `Q`/`E` shifting, racing line toggle), per-car chassis physics + DRS zones + tyre heat, live 5-light start gantry (`gantry.ts`), dynamic vertex-colored racing-line ribbon (`racing-line-mesh.ts`), Free Play access to all 6 circuits in a flat right-anchored setup sheet leaving the live 3D car turntable unobstructed, and compact `S1/S2/S3` sector split + input/tyre-heat telemetry HUD.
  - **Why**: Replaces cloned track loops and scalar car multipliers with production sim-cade depth while keeping every runtime buffer pre-allocated, strictly disposed, and aligned with Side Quest's non-neon Day/Night `--ka-*` design system.

- **Shooter arena compatibility** — Keep summary codes stable in `ARENA_CODE` independently of menu order. Existing Warehouse and Foundry results use 0 and 1. Reactor and Courtyard use 2 and 3. Missing arena records default to empty when loading older saves.

- **Neon Dash speed gates** — All speed gates span the full field and change speed on the tick after leading-edge contact. Keep gates sorted in travel order. Server duration uses the same fixed-step integration to each percent. Preserve the two existing v1 inputs and add a worker and browser clear fixture for every new stage.

- **Multi-Game Polish 2.0 (Ping Pong, Nebula Dash Boss Rush, Pac-Man Optional Extras)** — Kept every static level/maze/course in `src/lib/games/<slug>/` with zero new dependencies and zero per-game MongoDB collections:
  - **Ping Pong 2.0** adds `wood`/`slate`/`clay`/`glass` Day/Night table themes (`court-themes.ts`), typed-array spin trails & sparks, serve arrows, 3-tier Arcade Cup (`Rookie -> Pro -> Overlord`) isolated from `soloWins`, and flat hairline stats (`PongResultOverlay.svelte`).
  - **Nebula Dash** splits `engine-waves.ts` and `nebula-pause-modal.ts` so every `.ts` file is `<= 445` lines, and adds optional **Boss Rush** (`vanguard -> citadel -> omega` with `backdropTier` `2 | 4 | 6`) on an isolated `'boss-rush'` board rejecting mismatched board/mode pairs with 8-int replay digests.
  - **Pac-Man** keeps `Classic 1980` `MAZE_TEMPLATE` and `classic` leaderboard untouched as default, adds opt-in `Remix` and `Speed` (`1.15×`) 28×31 mazes verified 100% BFS pellet-reachable plus `carbon`/`blueprint`/`amber` palettes (`maze-variants.ts`), crisp `drawScoreCallout` badges, flat `--ka-*` overlays, and extracts `PacmanHudPanel.svelte` (`PacmanGame.svelte` 356 lines).

- **Shared Server-Authoritative Economy, Idempotent Purchases & Nebula Dash 8-Ship Fleet (`Kit3` SVG Vault)** — Stored each game's `wallet`, unlocks, `permUpgrades`, and bounded `recentPurchaseIds` (max `30`) inside existing `user_game_states.state` (zero new MongoDB collections; automatically covered by GDPR export & deletion).
  - **Transaction & Anti-Cheat Design**: Pure shared curve/unlock helpers live in `src/lib/platform/progression/economy.ts`. `computeAndApplyRunReward` runs **inside `refreshAuthoritativeGameState`** within `scoreTransactions.transact` (preventing `reconcileState` from clobbering freshly credited XP/Credits) and returns `rewards` directly from `POST /api/games/[slug]/scores`. `POST /api/games/[slug]/purchase` enforces `RATE_LIMIT_POLICIES.gamePurchase` (`30/60s`), account fencing, server-authoritative pricing, and `purchaseId` idempotency; guest `sessionStorage` balances never merge into MongoDB accounts.
  - **Curated `Kit3` Asset Vault & Gameplay**: Extracted 68 unique sanitized SVGs (`57.4 KB raw`, 75 `nd_*`-prefixed IDs, zero `<filter>` tags) under `src/lib/games/nebula-dash/renderer/assets/` with runtime hex-token skin swaps (`skins.ts`), two-wave incremental texture baking + safe sprite rebind before disposing replaced sources (`sprites.ts`, `pixi-scene.ts`), 8-ship fleet (`fleet-catalog.ts`) with legacy aliases (`valkyrie`/`titan`/`spectre`) and append-only replay indices `0..7`, 7-track Armory (`armory-catalog.ts`), Daily Op stock normalization (`mk1_viper` / zero Armory ranks), 3-bay dock swaps, Mega Nuke Bombs (`B`), Active Ultimates (`X`), Campaign Sector 5 `leviathan` boss, and cookieless daily economy telemetry counters (`levelUps`, `purchases`, `unlocks`).
  - **Arcade Combat & Perf Guardrails (Phases 6–9)**: Standardized forgiving `PLAYER_HURTBOX_RADIUS = 8` (`27.6%` of `58px` ship) with a glowing cockpit core dot (`pixi-fx.ts`), generous enemy hurtboxes, `0.72` player bullet opacity, pooled additive white hit-flash sprites (`pixi-layers.ts` / `pixi-fx.ts`), boss entrance invulnerability (`y < targetY`), phase-break bullet-to-alloy cancel & stagger, staggered chain-explosion finale inside the `1.45s` wave-clear window, boss HP bar phase notches (`65%/30%` or `50%`), pure parametric/Bezier wave paths (`wave-paths.ts`) with `2.0s` wave breathing room and `0.70–0.75s` sniper telegraphs, `0.2× / 0.5× / 1.2×` parallax + foreground speed lines, zero-allocation `Int32Array` spatial grid (`spatial-grid.ts`), pickup/combo pitch escalation via `opts.combo`, `-64px` touch drag thumb offset, local `Escape` pause/resume, and local `S / A / B / C` accuracy-weighted Rank Grades alongside Bronze/Silver/Gold medals (leaving save schema v2 and server replay tuples unchanged).

- **Game #8 (`Space Waves`) 240 Hz Sub-Tick Core, `TrailRibbonMesh`, Corner-Bevel Forgiveness & Zero-Asset Audio**:
  - **Decision**: Added `space-waves` (`/games/space-waves`, `cobalt` preset `#255387`, zero new npm deps) with a pure TypeScript `240 Hz` simulation (`src/lib/games/space-waves/game/`), 64-slot typed ring-buffer `InputQueue` for `4.17 ms` sub-tick input resolution on `60 Hz` displays, dual-hitbox radii (`FATAL_CORE_RADIUS = 0.14`, `SLIDE_HALO_RADIUS = 0.22`), `0.06`-block corner-bevel lip forgiveness (fixing the classic Level 39 ceiling-slide snag), World 3 `allowSafeSlide: false` lethal mode, boot-baked CSP-safe SVG atlas (`36` assets, zero `<filter>`/`<text>`), zero-allocation `256`-anchor `TrailRibbonMesh` (`Float32Array` triangle-strip, 1 draw call), `128`-slot `ParticleContainer` pool, `3` non-interactive `RenderGroup` layers, `35` linted Classic levels across 4 worlds + `40` Reachability-Cone Endless chunks + `5` deterministic Race AI ghosts + PB-delta Diamond Shop & UTC Daily Wheel, and synthesized Web Audio micro-SFX via `platformAudio.playSynthTone()` (keeping `audioPack` omitted like `kerb-racing` so `audio-manifest.test.ts` stays green).
  - **Why**: Guarantees deterministic `(x, y)` trajectories across 30/60/144 Hz monitors, zero GC stutter, zero WebGL/listener leaks across 5× Hub cycles, and clean separation between `space-waves` and the Hub (`/` loads `0` Space Waves/PixiJS bytes).

- **Space Waves 2.0 Overhaul (`schemaVersion: 2`, Mode Dashboard, 18/12/16 Cosmetics, Hex Biomes & Zero-Timer BGM)**:
  - **Decision**: Upgraded `space-waves` with monotonic Pilot XP (`Lv.1–30`, `progression/leveling.ts`), milestone auto-unlocks (`Lv.2–30` + `Lv.15` Special World), backward-compatible `v1 -> v2` saves, seamless `96×84` repeating hex-grid tile baker (`hex-pattern.ts`) using PixiJS v8 `textureSpace: 'global'`, 4-biome zero-GC static parallax (`stars`, `grid`, `embers`, `void`), shockwave/shard crash FX + Race ghost crash bursts + `PB N%` HUD tick marker, 18 unique Arrow SVGs, 12 repeating baked trail textures (`trail-styles.ts`), live Canvas 2D preview (`sw-preview.ts`), full-bleed `SELECT A GAME MODE` Dashboard (`sw-dashboard.ts`) opening on initial entry with Race difficulty tiers, separate `SKIN` Wardrobe & `SHOP` Store, animated SVG `GIFT` Daily Wheel (`sw-gift.ts`), `SETTINGS` backdrop switcher (`sw-settings.ts`), `spikeStrip`/`orbMine`/`starCoin` primitives across all 35 enriched Classic levels (35/35 bot-verified), Endless biome transitions (`150m/350m/600m`) & `1.0× -> 1.25×` speed ramp (`endless-stream.ts`), server-authoritative `validateSpaceWavesPurchase`/`computeAndApplySpaceWavesRunReward` helpers (`space-waves-plugin.ts`), and zero-timer BPM-synced synthwave BGM + visual rim beat pulse (`sound-engine.ts`).
  - **Why**: Delivers a complete, modern arcade release with zero new npm dependencies, zero GC hot-loop churn, strict client/server anti-cheat parity, and verified cross-browser zero-leak lifecycle hygiene.

- **Space Waves Audio Pack (`static/audio/space-waves/`, Opus `.ogg` + MP3 `.mp3`)**:
  - **Decision**: Transcoded `20` unique cues from `dev/space-waves-audio-pack/` (6 gapless BPM BGM loops + 14 SFX; reusing `static/audio/shared/` for UI/countdown cues and omitting unused `portal_speed_down`/`portal_wave_mode` SFX) via `ffmpeg` (`libopus` `24 kHz` mono `32–40k` `.ogg` = `465.1 KB` total <= `520 KB` cap; `libmp3lame` `22.05 kHz` mono Safari fallback). Upgraded `SpaceWavesSoundEngine` to route all BGM, `slide_loop`, and SFX through `platformAudio` with procedural fallback and automatic `tickBgm()` suppression while decoded BGM is active.
  - **Why**: Delivers authentic BPM-locked synthwave audio under Side Quest's single `AudioContext`, mute, visibility-silence, and late-decode cancellation guarantees.

- **Game #9 (`Stack Tower 3D`, Vanilla Three.js Isometric + `static/audio/stack-tower/`)**:
  - **Decision**: Added `stack-tower` (`/games/stack-tower`, `indigo` accent, `engine: 'three'`, `viewportMode: 'fill'`) with pure zero-DOM simulation (`game/`), **Classic** + **Rush 60s** modes, `3+` Perfect slab regrow, `8+` Fever, in-world Best Height marker, `1` shared `BoxGeometry` + `InstancedMesh` tower (`1` draw call) + pooled tumbling debris, `4` harmonic Day/Night palettes (`dawn`, `harbor`, `amber`, `nocturne`), `21`-cue Opus `.ogg`/MP3 audio pack (`363.0 KB` `.ogg` <= `420 KB` cap, `chill -> high` crossfade at floor `20+` / Fever), `schemaVersion: 1` save & `stackTowerServerPlugin`, and `45/45` all-browser Playwright + Hub + `5×` leak verification.
  - **Why**: Reuses already-installed `three` cleanly behind dynamic chunk splitting (`check:chunks` max `352,367 / 500,000` bytes; Hub `/` loads `0` Three.js bytes).

- **Game #10 (`Ricochet Breaker`, HiDPI Canvas 2D + `static/audio/ricochet-breaker/`)**:
  - **Decision**: Added `ricochet-breaker` (`/games/ricochet-breaker`, `forest` accent, `engine: 'canvas2d'`, `viewportMode: 'fill'`) with pure zero-GC pooled simulation (`MAX_BALLS = 250`, `MAX_PARTICLES = 180`, `MAX_POPUPS = 40`), sub-stepped closest-point circle-vs-AABB collision + horizontal-loop anti-stall nudge, 1-bounce wall + first-brick aim raycast (drag-below-baseline cancel), Armored/Bomb (`3×3`)/Laser (row/col)/Scatter/All-Clear specials, `2×` fast-forward & smooth Recall, `28`-cue Opus `.ogg`/MP3 audio pack (`299.1 KB` `.ogg` <= `360 KB` cap with `>= 65 ms` `brick_hit` throttling & `bgm_danger_low` crossfade), `schemaVersion: 1` save & `ricochetBreakerServerPlugin`, and `45/45` all-browser Playwright + Hub + `5×` leak verification.
  - **Why**: Keeps Canvas 2D crisp and zero-GC under heavy ball volleys while expanding Side Quest to 10 playable games (`196` active audio cues across 10 packs) with `0` new npm dependencies.

- **Shooter 2.0 Tactical Arena Overhaul (`schemaVersion: 2`, Flow-Field AI, Decal Atlas Rebind, Gadgets & 11 Perks)**:
  - **Decision**: Upgraded `shooter` with a zero-allocation `40×40` px BFS flow-field navigator (`15 Hz`) + `80×80` px spatial-hash enemy separation (`navigation.ts`), `0.9s` non-colliding spawn portal telegraphs, orthogonal Trooper strafing & Bruiser lead-aim, `sniper` class (`0.8s` clipped laser lock, replacing trooper slots so historical wave totals stay exact), 2-phase `juggernaut` boss FSM (`ENFORCING -> ENRAGED @ 50%` with burst-safe transition, `BOSS_MINIONS_PER_WAVE = 2` anti-cheat allowance in `shooter-plugin.ts`, 16-bolt ring & chain explosion finale), fixed `96`-slot floor decal ring buffer (`pixi-decals.ts`) with **`refreshAtlas` rebinding on theme switch / context restore / dispose** (fixing PixiJS v8 `Cannot read properties of null (reading 'addressModeU')` when atlas textures are rebuilt mid-run), rechargeable Frag Grenade (`G` / Right-Click), Cryo Canisters (`35%` chill slow) & Shock Nodes (`<= 4` arcs), clipped Railgun sightline + visual recoil + Gears-style Active Reload (`45–65%` sweet spot), `11` build-defining perks with flat non-recursive loops (`Ricochet` max `1` bounce, `Chain Lightning` max `2` jumps, `Explosive Rounds`, `Cryo Ammo`, `Vampiric Edge`, `Tactical Drone`), zero-blur bottom-center dock + Boss HP bar (`50%` notch) + low-HP vignette + arena mini-SVG cards, kill-streak callouts + `1.4s` wave breather (timer cleaned up on unmount), and `v1 -> v2` save migration adding canonical server-verified `S/A/B/C` Rank Grades while preserving `ARENA_CODE` `0..3` and 7-element replay tuples.
  - **Why**: Fixes cover-snagging/blobbing AI and flat gunplay feel while keeping pure-TS 60 Hz determinism, strict server anti-cheat & DB reconciliation, zero GPU `backdrop-blur` during active play, and `0` new npm dependencies.
