# Implementation Plan: Side Quest Production Hardening & 40-Game Platform Scaling

**Source Specs:**

- [`docs/audit/00-executive-summary.md`](../docs/audit/00-executive-summary.md) & [`docs/audit/09-prioritized-roadmap.md`](../docs/audit/09-prioritized-roadmap.md) (`89` findings: `13 P0`, `36 P1`, `31 P2`, `9 P3`)
- [`audit/README.md`](../audit/README.md) & [`audit/game-platform-audit.md`](../audit/game-platform-audit.md) (`8` runtime/source findings, `4` architecture findings, Chromium cold-load baseline)
- [`game-engine/multi_game_web_platform_architecture.md`](../game-engine/multi_game_web_platform_architecture.md) (20–40 game scalability blueprint, engine options, `PlayableGame` & 7-point release gate)

## Overview

Side Quest currently ships **3 playable games** (`kerb-racing`, `ping-pong`, `neon-dash`) on SvelteKit 3 + Svelte 5 (runes mode) + TypeScript strict + Three.js (`0.187.0`) + Canvas 2D + native MongoDB (`7.10.0`). Phases 1–7 established pure deterministic simulation (`1/60` `FixedStepAccumulator`), basic account/guest isolation, and `platformAudio`. Before public serverless launch and scaling from 3 to **20–40+ games**, Phases 8–14 resolve all launch blockers (`P0`), browser-reproduced guest/audio failures (`audit/`), serverless security/DB/anti-cheat gaps, and 40-game platform coupling.

## Architecture Decisions

1. **Preserve Working Custom Core Until Benchmarked (`multi_game_web_platform_architecture.md §1`)**: Keep Kerb Racing's tested pure-TS vehicle physics/AI, Vanilla Three.js renderer, and `platformAudio` engine. Do **not** install `pixi.js`, `@dimforge/rapier2d-compat`, `@threlte/*`, `howler`, `gsap`, or `dexie` unless a concrete new game (e.g. Game #4) demonstrates a gap and receives explicit `/add-dependency` user approval.
2. **Serverless Adapter & Fail-Closed Secrets**: Move off `@sveltejs/adapter-auto` onto an explicit deployment adapter (default recommendation: `@sveltejs/adapter-vercel` with Node `24.x` for native `mongodb`/`nodemailer` TCP compatibility, co-located with Atlas; Cloudflare requires HTTP/Hyperdrive/TCP validation). Fail closed in production when `AUTH_SESSION_SECRET` or `AUTH_ENCRYPTION_KEY` is missing or weak.
3. **Zero Cold-Start DDL & Serverless DB Pooling**: Extract `ensureIndexesOnce` (`15` `createIndex` calls) into `scripts/db-indexes.mjs`, lower `maxPoolSize` to `<= 5` with dropped-client cache eviction, and skip `getServerRepositories()` in `hooks.server.ts` when no `sq_session` cookie exists.
4. **Distributed Anti-Cheat & Server-Verifiable Runs**: Persist single-use `runId` consumption in MongoDB (`run_tokens` with TTL) instead of in-memory `Set`, bind `boardKey` into `runToken`, enforce physical speed/duration bounds + deterministic input/replay checks for competitive modes, add `submissionId` idempotent outbox retries, and keep `PUT /api/games/[slug]/state` cosmetic/career-safe without self-granted competitive medals.
5. **Single Shell & Lazy 40-Game Isolation**: Keep `src/lib/platform/` (`client-auth`, `LeaderboardSection`, `GameThumbnail`, `GAME_CATALOG`) 100% free of game-specific imports, standardize on `src/routes/games/[slug]/+page.svelte`, fix Hub `ownerId` metric keys and `GameShell` imperative init cancellation, and guard browser storage + audio async lifetimes against blocked storage and route exits.
6. **Consistent Play-Surface Policy & Mobile DPR**: Guard `window.sessionStorage`, cancel `wheel` (non-passive) and `contextmenu` on play surfaces, unify pause on `P` (leaving `Escape` for fullscreen/modals per `.agent/rules/08`), reveal touch controls on real `pointerType === 'touch'`, enforce `1–1.5` mobile DPR cap (`<= 2` desktop), and handle WebGL context loss/restore + full `InstancedMesh`/shadow target disposal.

## Completed Baseline (Phases 1–7)

| Phases              | Scope Delivered                                                                                                          | Status                                                 | Archive                                                            |
| :------------------ | :----------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------- | :----------------------------------------------------------------- |
| Phases 1–4.5        | Vitest/Playwright harness, fixed-step loop, Kerb Racing 4 tracks/cars/career, Game Hub `/`, Day/Night neutral tokens     | Complete                                               | [`tasks/archive/phases-1-7-todo.md`](./archive/phases-1-7-todo.md) |
| Phases 5–6          | Kerb AI grid racing, soft collisions, F1 countdown, Time Trial ghost & 3s rewind, instanced FX, touch controls           | Complete                                               | [`tasks/archive/phases-1-7-todo.md`](./archive/phases-1-7-todo.md) |
| Phase 7 + Neon Dash | MongoDB account auth/sync, `score-outbox`, `anti-cheat.ts` run tokens, `platformAudio`, Ping Pong & Neon Dash onboarding | Complete (`3` open follow-ups rolled into Phases 8–10) | [`tasks/archive/phases-1-7-todo.md`](./archive/phases-1-7-todo.md) |

## Task List Index (Detailed Checklists in [`tasks/todo.md`](./todo.md))

### Phase 8: Runtime Hotfixes & Governance Foundation _(Complete)_

- [x] **Task 8.1**: Fix `.agent/hooks.json` script paths & root execution test (`P0-AGENT-01`)
- [x] **Task 8.2**: Guard `getBrowserSessionStorage()` & add tab-scoped guest/progression memory fallback (`audit/#1`, `tasks/todo.md#L743`)
- [x] **Task 8.3**: Add mount-scoped audio cancellation tokens & reset `setSlowMo(false)` on exit (`audit/#2`, `P1-GAME-02`)
- [x] **Task 8.4**: Reconcile `AGENTS.md`, `.agent/rules/*` (`db-rules`, `security-rules`, `conventions`), & templates (`P1-AGENT-02..05`, `P2-AGENT-07`)
- [x] **Task 8.5**: Expand `.agent/scripts/{pre-tool-guard,post-tool-audit}.mjs` & template type-checking (`P2-AGENT-08`)
- [x] **Checkpoint 8**: `npm run verify`, root hook test, denied-storage + delayed-audio Chromium checks

### Phase 9: Serverless Adapter, Fail-Closed Env, CI/CD & DB Pooling _(`P0` Infra)_

- [x] **Task 9.1**: Pin serverless adapter, Node `24` `"engines"`, `.nvmrc` & region config (`P0-OPS-02`, `P1-ARCH-05`, `P2-OPS-02`, `tasks/todo.md#L745`)
- [x] **Task 9.2**: Fail-closed production env validation & remove `ephemeralDevSecret` fallback (`P0-OPS-03`, `P0-SEC-04`, `tasks/todo.md#L745`)
- [x] **Task 9.3**: Harden MongoDB serverless pool (`maxPoolSize <= 5`), drop-cache eviction & `scripts/db-indexes.mjs` (`P0-DB-01`, `P2-DB-03`)
- [x] **Task 9.4**: Skip MongoDB connect in `hooks.server.ts` when `sq_session` absent & add `handleError` (`P1-ARCH-04`, `P1-PERF-01`)
- [x] **Task 9.5**: Add GitHub Actions CI workflow (`.github/workflows/ci.yml`) (`P0-OPS-01`, `P1-TEST-04`)
- [x] **Checkpoint 9**: `npm run verify` (zero adapter warning), prod env fail-closed tests, zero DB hit on guest SSR

### Phase 10: Security, Auth Hardening & Distributed Anti-Cheat _(`P0` Security)_

- [x] **Task 10.1**: Fix Google OAuth unverified linking, async `scrypt`, OAuth `next` redirect & `E11000` handling (`P0-SEC-03`, `P1-SEC-01`, `P2-SEC-03`, `P2-DB-01`)
- [x] **Task 10.2**: Persist single-use `runToken` consumption in MongoDB (`run_tokens` TTL), bind `boardKey` & preserve tokens on OCC retry (`P0-SEC-01`, `P1-DB-04`)
- [x] **Task 10.3**: Tighten Kerb/Neon server score bounds, add deterministic competitive replay verification & aggregate cross-game medals (`P0-SEC-02`, `P1-DB-02`, `tasks/todo.md#L744`)
- [x] **Task 10.4**: Add idempotent `submissionId` score retries & Kerb client token/ghost generation guards (`audit`, `P1-DB-04`, `P2-SEC-01`)
- [x] **Task 10.5**: Implement distributed rate limiting & Turnstile/CAPTCHA hooks on auth, support & score routes (`P0-SEC-05`)
- [x] **Task 10.6**: Add strict CSP (`kit.csp`) & HTTP security headers in `hooks.server.ts` (`P1-SEC-02`)
- [x] **Task 10.7**: Strip `.env` errors from API/UI, cap score body (`8 KB`), validate `APP_ORIGIN` & revoke sessions on password change (`P2-SEC-02`, `P2-SEC-04`)
- [x] **Checkpoint 10**: `npm run verify`, full anti-cheat/OAuth/rate-limit/CSP unit & integration tests

### Phase 11: Legal, Privacy Compliance & Operations Readiness _(`P0` Legal + `P1` Ops)_

- [x] **Task 11.1**: Implement `GET /api/account/export`, `DELETE /api/account`, outbox wipe on logout & honest `503` on `/api/support` (`P0-LEGAL-01`, `P2-SEC-03`)
- [x] **Task 11.2**: Add operator legal identity, sub-processors, COPPA 13+ age gate & explicit Terms consent (`P0-LEGAL-02`, `P1-LEGAL-01`, `P1-LEGAL-03`, `P2-LEGAL-02`)
- [x] **Task 11.3**: Add `GET /api/health` readiness endpoint, structured logging & `hooks.client.ts` Sentry hooks (`P1-OPS-01`, `P1-OPS-02`)
- [ ] **Task 11.4**: Add per-game runtime kill-switch (`DISABLED_GAMES`/`game_flags`) & cookieless game telemetry (`P1-OPS-03`, `P1-OPS-04`)
- [ ] **Task 11.5**: Add dynamic `/sitemap.xml`, absolute OG/canonical URLs, `noindex` on auth routes & `ASSET_LICENSES.md` (`P1-LEGAL-02`, `P2-LEGAL-01`)
- [ ] **Checkpoint 11**: `npm run verify`, GDPR export/delete & `/api/health` checks, `/sitemap.xml` check

### Phase 12: Engine, Input, Audio, Mobile DPR & GPU Stability _(`P0` WebGL + `audit` Runtime)_

- [ ] **Task 12.1**: Add `webglcontextlost`/`restored` recovery + `InstancedMesh.dispose()` & shadow target disposal in Kerb (`P0-GAME-01`, `audit/#7`)
- [ ] **Task 12.2**: Suspend paused RAF loops across all 3 games & silence audio when `document.hidden` (`P1-GAME-01`, `audit/#3`)
- [ ] **Task 12.3**: Unify Kerb `sound-engine.ts` onto single `platformAudio` context, sync reactive mute & WebKit interruption recovery (`P1-GAME-03`, `P2-GAME-02`, `audit/#3`)
- [ ] **Task 12.4**: Enforce play-surface `wheel`/`contextmenu` cancellation, `P` pause policy, real `pointerType === 'touch'` & mobile `1.5` DPR cap (`audit/#4`, `P2-GAME-01`, `P2-GAME-03`)
- [ ] **Task 12.5**: Merge Kerb car sub-meshes, add mobile quality tier & `renderer.compile()` warm-up (`P1-GAME-04`)
- [ ] **Task 12.6**: Version local saves/replays, add IndexedDB abort/memory fallbacks, cap `PongSave.winIds` & migrate Ping Pong onto `createAccountStateController` (`audit/#8`, `P1-DB-01`, `P2-TEST-04`)
- [ ] **Task 12.7**: Fix Night FOUC, add modal `use:trapFocus`, WCAG AA `--ka-ink-muted` contrast & `prefers-reduced-motion` (`P2-ARCH-03`, `P2-PERF-03`)
- [ ] **Checkpoint 12**: `npm run verify`, DPR 3 mobile portrait/landscape E2E, wheel/contextmenu/touch & WebGL context-loss tests

### Phase 13: 40-Game Platform Decoupling, Caching & Scaling Architecture _(`P1` Scaling)_

- [ ] **Task 13.1**: Fix Hub metrics `ownerId` key mismatch, avoid importing full game catalogs on `/` & fix `GameCard` CLS (`audit/README.md`, `P1-PERF-02`, `P2-PERF-02`)
- [ ] **Task 13.2**: Decouple `client-auth` & `LeaderboardSection` from game modules; make `GameManifest`/`GameThumbnail` data-driven (`P1-ARCH-01`, `P1-ARCH-02`, `audit/#6`)
- [ ] **Task 13.3**: Delete redundant static game routes, extract `timing.ts`, lazy-load server plugins & hydrate auth in `+layout.server.ts` (`P1-ARCH-03`, `P2-ARCH-02`, `P2-ARCH-04`, `audit` 0–1 click UX)
- [ ] **Task 13.4**: Fix `GameShell` imperative init cancellation race, add `<svelte:boundary>` + `+error.svelte` + preload progress UI (`audit/#5`, `P2-ARCH-01`, `P2-ARCH-05`, `P2-PERF-01`)
- [ ] **Task 13.5**: Enable static prerendering, CDN `Cache-Control` headers, per-pack audio manifests & trim unbuilt `static/audio/` packs (`P1-ARCH-06`, `P1-PERF-03`, `P1-PERF-04`)
- [ ] **Task 13.6**: Add MongoDB `metrics` projection on `listUserGameStates`, daily/weekly leaderboards, rank/cursor pagination & `scripts/migrate.ts` (`P1-DB-03`, `P1-DB-05`, `P2-DB-04`)
- [ ] **Checkpoint 13**: `npm run verify` (`0` game bytes in `+layout` chunk), Hub cold-load transfer re-measurement vs baseline

### Phase 14: Integration/E2E Verification Suite & Game #4 Readiness Gate _(`P1` Testing + Architecture Blueprint)_

- [ ] **Task 14.1**: Add real MongoDB repository & 18-route API integration tests + Vitest coverage thresholds (`P1-TEST-01`, `P1-TEST-02`, `P1-TEST-04`)
- [ ] **Task 14.2**: Add unmocked authenticated E2E, shared `GameShell` lifecycle adapter E2E, WebKit/mobile Playwright & `G:`/`T:`/`MB` 5× leak assertions (`P1-TEST-03`, `P2-TEST-01..03`, `audit`)
- [ ] **Task 14.3**: Remove empty legacy API dirs, fix `--ka-surface-subtle`, split `>500`-line modules (`session.ts`, `GameCanvas.svelte`, `audio-engine.ts`) & standardize naming (`P2-AGENT-07`, `P2-TEST-05`, `P3-ARCH-01`, `P3-TEST-01`, `P3-AGENT-09`)
- [ ] **Task 14.4**: Execute Game #4 onboarding gate (`/add-dependency` evaluation for PixiJS/Rapier2D/GSAP, Vite chunks, `AssetLoader`, 7-point Production Gate) (`P3-GAME-01`, `multi_game_web_platform_architecture.md`)
- [ ] **Checkpoint 14 (Release Ready)**: Full `npm run verify`, `tests/integration/*`, Chromium + WebKit + mobile E2E, 5× `?perf=1` leak check, & `.agent/memory/` updates

### Optional Phase 15: Post-Scale Enhancements (`P3` Backlog)

- `P3-OPS-01`: Offload 40+ game binary media packs to external R2/S3 CDN with immutable URLs.
- `P3-SEC-01`: Shared `RealtimeTransport` contract + Cloudflare Durable Objects / external WS room gateway before adding networked multiplayer.
- `P3-LEGAL-01..03`: PWA `manifest.webmanifest` + Service Worker, Paraglide i18n, and consent-gated `AdSlot` monetization hooks.

## Risks and Mitigations

| Risk                                                                  | Impact | Mitigation                                                                                                              |
| :-------------------------------------------------------------------- | :----- | :---------------------------------------------------------------------------------------------------------------------- |
| Serverless runtime mismatch (Vercel Node vs Cloudflare TCP)           | High   | Confirm target host before Phase 9; validate `mongodb` + `nodemailer` connectivity in preview before prod               |
| Anti-cheat `submissionId` / replay breaks offline `score-outbox`      | High   | Keep replay payload compact (`InputFrame[]` / run digest) and verify backward compatibility with existing queued scores |
| Pause shortcut switch (`Esc` -> `P`) surprises existing players/tests | Medium | Update `GameShell` tooltips/badges, game modals, and Playwright selectors together in Task 12.4                         |
| Premature PixiJS/Rapier/Howler/Threlte installation bloats bundles    | Medium | Enforce `/add-dependency` benchmark + explicit user approval gate in Task 14.4                                          |

## Open Questions (Confirm Before Executing Affected Phases)

1. **Primary Deployment Host (Phase 9.1):** Confirm **Vercel** (`@sveltejs/adapter-vercel`, recommended for current `mongodb`/`nodemailer`) vs **Cloudflare Pages/Workers** (`@sveltejs/adapter-cloudflare`, requires HTTP/TCP proxy changes).
2. **Pause Key Policy (Phase 12.4):** Confirm removing `Escape` from in-game pause in favor of `P` only (leaving `Escape` for browser fullscreen & modal dismissal per `.agent/rules/08` and `audit/#4`), vs keeping `Escape` outside fullscreen.
3. **Rate Limiter Backend (Phase 10.5):** Prefer MongoDB TTL `rate_limits` collection (zero new vendor) or Upstash Redis (`@upstash/ratelimit`)?
4. **Legal Operator & Age Gate (Phase 11.2):** Provide operator name, contact email, and governing law for `/privacy` & `/terms`, and confirm 13+ account gate routing younger players to Guest mode.
5. **Game #4 Engine Selection (Phase 14.4):** Confirm which game will be #4 and whether to evaluate `pixi.js` + `@dimforge/rapier2d-compat` (+ `gsap`) via `/add-dependency`.

## Project-Wide Definition of Done

1. Zero `any`, `@ts-ignore`, `@ts-nocheck`, or `eslint-disable`.
2. `npm run format && npm run verify` passes with zero errors/warnings and zero `>500 kB` unexpected shared chunks.
3. Relevant Vitest unit, integration, and Playwright E2E + `?perf=1` 5× leak assertions pass after final edits.
4. `.agent/memory/decisions.md` and `.agent/memory/known-issues.md` are updated on architectural decisions or pitfalls.
