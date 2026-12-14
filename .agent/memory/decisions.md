# Side Quest Architectural Decisions Log

Append major cross-cutting architectural choices here so future agents preserve rationale rather than reversing decisions accidentally.

- **Svelte 5 + SvelteKit 3 + Pure TS Game Isolation**:
  - **Decision**: Use HTML5 `<canvas>` 2D (simple arcade), PixiJS v8 + Rapier2D (physics 2D when added), and vanilla Three.js (3D) hosted inside `<GameShell>`. Avoid React, R3F, and monolithic Phaser wrappers.
  - **Why**: Keeps pure simulation testable in Vitest without DOM/WebGL, avoids duplicate UI frameworks, and gives deterministic `destroy()` GPU cleanup.

- **Guest Ephemeral `sessionStorage` vs. Cloud MongoDB**:
  - **Decision**: Active per-game progression lives in `sessionStorage` (`sq_game_v1_<slug>/${owner ?? 'guest'}`) via `createAccountStateController`. Only signed-in users persist to MongoDB (`/api/games/[slug]/state`), IndexedDB replays (`replay-db.ts`), and `score-outbox.ts`.
  - **Why**: Guarantees guest progress automatically vanishes when the browser session/tab closes without mixing guest data into signed-in accounts.

- **Signed Run-Session Anti-Cheat Tokens (`anti-cheat.ts`)**:
  - **Decision**: Public leaderboard submissions (`POST /api/games/[slug]/scores`) validate single-use HMAC-SHA256 `runToken`s (`POST /api/games/[slug]/session`) against user identity, game slug, expiry, and `getMinRunDurationMs`.
  - **Why**: Blocks client-fabricated score submissions and instant replay cheating while staying backwards-compatible with offline `score-outbox.ts` retries.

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

- **Game #5 (`pacman`) Onboarding & 1980 Arcade Fidelity (`src/lib/games/pacman/`)**:
  - **Decision**: Integrate Pac-Man as a Canvas 2D Svelte 5 runtime (`kind: 'svelte'`, `viewportMode: 'fill'`, `GAME_ACCENT_PRESETS.cobalt`) with deterministic pure simulation and ghost AI (`game/`, `ai/`), an offscreen `<canvas>` static maze cache + zero-allocation render path (`renderer/`), 12 dual-codec (`ogg` + `mp3`) sound cues and 4 siren loops under `static/audio/pacman/`, a `3.8s` `INTRO` phase synced to `intro_jingle.ogg`, `pacmanServerPlugin` (`classic` global ranking with `bronze >= 2,500`, `silver >= 10,000`, `gold >= 25,000`), and `< 450`-line modules (`PacmanTouchPad.svelte`, `snapshot.ts`, `pac-stepper.ts`).
  - **Why**: Keeps pure 1980 arcade rules and ghost targeting testable in Node without DOM/WebGL coupling, preserves `243.3 kB` gz (`453.5 kB` raw) cold route transfer budget, and honors Side Quest Day/Night `--ka-*` and `GameShell` lifecycle contracts.

- **Night Default Theme, Wide 4-Column Portal Grid & Anti-Boxiness Flat Hairline UI (`src/lib/platform/ui/`, `src/routes/`, `.agent/rules/07-svelte-ui.md`)**:
  - **Decision**: Default anonymous visitors to **Night** mode (`#121211`, synced inline before paint in `src/app.html` + CSP hash in `vite.config.ts`), expand desktop container ceilings (`max-w-[1760px]`) with a 4-column Hub grid (`lg:grid-cols-4`), pair Pac-Man's maze stage cleanly beside its compact companion console on desktop (`lg:flex-row`), replace boxed ASCII `←` navigation with crisp borderless SVG chevron links, and flatten `/profile`, `/support`, `/privacy`, `/terms`, `LeaderboardSection`, `GameShellHeader`, and Pac-Man telemetry/guide panels from nested bordered cards onto `--ka-canvas` separated by 1px hairlines (`border-t`, `divide-y`, `lg:border-l`).
  - **Why**: Eliminates artificial side gutters on `1280p`–`1920p` desktops and removes heavy card-inside-card chrome so game art, scores, and interactive controls lead without visual noise.
