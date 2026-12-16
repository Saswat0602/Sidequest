# Side Quest — Phase-Wise Remediation & 40-Game Scaling Checklist

> **Execution Rule:** Work strictly **one phase (and one task) at a time** in dependency order. Do not start Phase `N + 1` until Phase `N`'s Checkpoint passes completely.  
> **Completed History:** Phases 1–7 (`Tasks 1–20`, `R1–R5`, Ping Pong, Neon Dash) are archived in [`tasks/archive/phases-1-7-todo.md`](./archive/phases-1-7-todo.md); the 3 open follow-up items from Phase 7 (`L743–745`) are integrated directly into Tasks `8.2`, `9.1–9.3`, and `10.2–10.3`.

---

## Phase 8: Critical Runtime Hotfixes & Governance Foundation

### Task 8.1: Fix `.agent/hooks.json` Relative Script Paths (`P0-AGENT-01`)

**Description:** Update `.agent/hooks.json` command paths from `./scripts/*.mjs` to `node .agent/scripts/*.mjs` so IDE/CLI harnesses resolve hooks from the repository root, and update `tests/unit/platform/agent-hooks.test.ts` to run them with `cwd: ROOT`.

**Acceptance criteria:**

- [x] `.agent/hooks.json` executes `.agent/scripts/pre-tool-guard.mjs` and `.agent/scripts/post-tool-audit.mjs` cleanly from repo root.
- [x] `agent-hooks.test.ts` parses the exact command strings from `hooks.json` and executes them with `cwd: ROOT`.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/platform/agent-hooks.test.ts`
- [x] Build succeeds: `npm run check && npm run lint`
- [x] Manual check: Run `node .agent/scripts/pre-tool-guard.mjs` from repo root via stdin test payload.

**Dependencies:** None

**Files likely touched:**

- `.agent/hooks.json`
- `tests/unit/platform/agent-hooks.test.ts`

**Estimated scope:** Small (2 files)

---

### Task 8.2: Guard `getBrowserSessionStorage()` & Add Tab-Scoped Guest/Progression Memory Fallback (`audit/#1`)

**Description:** Wrap `window.sessionStorage` access in `try/catch` inside `getBrowserSessionStorage()`, maintain tab-scoped in-memory guest activation and owner-scoped progression fallback in `client-auth.svelte.ts` and `createAccountStateController` when browser storage throws or hits quota, and verify remount/logout isolation.

**Acceptance criteria:**

- [x] Throwing `window.sessionStorage` getter or `setItem` quota error never prevents guest launch on `/` or `/games/<slug>`.
- [x] Guest decision and in-tab progression survive game remounts within the tab when storage is denied, and clear cleanly on logout/account switch.
- [x] Denied-storage regression test passes in Vitest and Chromium Playwright.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/platform/game-storage.test.ts`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Stub `Object.defineProperty(window, 'sessionStorage', { get() { throw new DOMException('denied', 'SecurityError'); } })` in Playwright and verify guest launch + remount.

**Dependencies:** None

**Files likely touched:**

- `src/lib/platform/storage/json-storage.ts`
- `src/lib/platform/auth/client-auth.svelte.ts`
- `src/lib/platform/progression/game-storage.ts`
- `tests/unit/platform/game-storage.test.ts`

**Estimated scope:** Medium (4 files)

---

### Task 8.3: Add Mount-Scoped Audio Cancellation Tokens & Reset `setSlowMo` on Exit (`audit/#2`, `P1-GAME-02`)

**Description:** Bind async audio preload, decode, `playBgm`, and `playLoop` calls in `SideQuestAudioEngine` to a mount/ownership token invalidated by `GameShell` on unmount/route switch, and reset `setSlowMo(false)` inside `stopBgm()` and `releasePack()`.

**Acceptance criteria:**

- [x] Delayed BGM/loop fetches or decodes resolved after `GameShell` exits never start playback or repopulate the evicted buffer cache.
- [x] Exiting Ping Pong or Neon Dash while paused (`setSlowMo(true)`) restores `bgmFilter` (`20_000 Hz`) and `bgmGain` for subsequent games.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/platform/audio-engine.test.ts`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Throttle `bgm_lofi.ogg` in Chromium, exit to `/`, release response, verify silence and `getCachedBufferCount()`.

**Dependencies:** None

**Files likely touched:**

- `src/lib/platform/audio/audio-engine.ts`
- `src/lib/platform/ui/GameShell.svelte`
- `tests/unit/platform/audio-engine.test.ts`

**Estimated scope:** Medium (3 files)

---

### Task 8.4: Align `AGENTS.md`, `.agent/rules/`, Skills & Templates With Verified Architecture (`P1-AGENT-02..05`, `P2-AGENT-07`)

**Description:** Promote reviewed drafts from `docs/audit/drafts/` (`AGENT.md` -> `AGENTS.md`, `13-database-serverless.md`, `14-security-and-secrets.md`), update `.agent/skills/add-sidequest-game/SKILL.md`, tag uninstalled `pixi.js`/`rapier2d` as `[PLANNED]`, and align `CLAUDE.md` & `.agent/README.md`.

**Acceptance criteria:**

- [x] Root `AGENTS.md` and `.agent/rules/` match `MAX_FRAME_DT = 0.05`, `kind: 'svelte'` + `PlayableGame` contract, `/games/[slug]`, `13-database-serverless.md`, and `14-security-and-secrets.md`.
- [x] Zero broken file references across `.agent/skills/*/SKILL.md` and `.agent/README.md`.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/platform/agent-hooks.test.ts`
- [x] Build succeeds: `npm run check && npm run lint`
- [x] Manual check: Audit all rule links in `AGENTS.md` and `.agent/README.md`.

**Dependencies:** Task 8.1

**Files likely touched:**

- `AGENTS.md`
- `CLAUDE.md`
- `.agent/README.md`
- `.agent/rules/13-database-serverless.md`
- `.agent/rules/14-security-and-secrets.md`

**Estimated scope:** Medium (5+ doc/rule files; no runtime logic changes)

---

### Task 8.5: Expand `.agent/scripts/` Guardrails & Template Type-Checking (`P2-AGENT-08`)

**Description:** Expand `pre-tool-guard.mjs` across `src/` + `tests/` and pure-sim boundaries (`rapier2d`, `fetch`, `RAF`, `Storage`), expand `post-tool-audit.mjs` to `.ts` files and `document.addEventListener`, and type-check `.agent/templates/*.ts` cleanly.

**Acceptance criteria:**

- [x] Guardrail unit tests fail on `any`, `localStorage`, or uncleaned RAF inside `.ts` imperative game files and `src/routes/`.
- [x] `.agent/templates/*.ts` pass strict TypeScript checking.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/platform/agent-hooks.test.ts`
- [x] Build succeeds: `npm run check && npm run lint`
- [x] Manual check: Run `npm run check` after updating `tsconfig.json` / `eslint.config.js` template inclusion.

**Dependencies:** Task 8.1, Task 8.4

**Files likely touched:**

- `.agent/scripts/pre-tool-guard.mjs`
- `.agent/scripts/post-tool-audit.mjs`
- `tsconfig.json`
- `eslint.config.js`
- `tests/unit/platform/agent-hooks.test.ts`

**Estimated scope:** Medium (5 files)

---

### Checkpoint 8: Governance & Critical Browser Hotfixes Complete

- [x] `npm run verify` passes (`check`, `lint`, `test:unit`, `build`)
- [x] Denied `sessionStorage` guest launch + remount verified in Chromium
- [x] Delayed-audio exit cancellation verified in Chromium
- [x] Confirm Phase 9 serverless deployment target with user before proceeding (`@sveltejs/adapter-vercel`)

---

## Phase 9: Serverless Adapter, Fail-Closed Env, CI/CD & DB Foundation

### Task 9.1: Pin Serverless Adapter, Node 24 Engine & Deployment Config (`P0-OPS-02`, `P1-ARCH-05`, `P2-OPS-02`)

**Description:** Replace `@sveltejs/adapter-auto` with the confirmed target adapter (`@sveltejs/adapter-vercel` or verified Cloudflare target), pin `"engines": { "node": ">=24 <25" }` + `.nvmrc`, and add co-located serverless region/runtime config (`vercel.json` or `wrangler.toml`).

**Acceptance criteria:**

- [x] `npm run build` produces zero `adapter-auto` missing-environment warnings.
- [x] Target host runtime supports `mongodb` + `nodemailer` (or documented proxy) and pins region co-located with Atlas.

**Verification:**

- [x] Tests pass: `npm run test:unit`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Inspect build output adapter step and `package.json` `"engines"`.

**Dependencies:** Checkpoint 8 + User Deployment Target Decision

**Files likely touched:**

- `package.json`
- `vite.config.ts`
- `.nvmrc`
- `vercel.json` (or `wrangler.toml`)

**Estimated scope:** Medium (4 files)

---

### Task 9.2: Fail-Closed Production Secret Validation (`P0-OPS-03`, `P0-SEC-04`)

**Description:** Remove silent `getEphemeralDevSecret()` and `encryptionKey || sessionSecret` fallbacks in production (`NODE_ENV === 'production'` or `VERCEL_ENV`), throwing on missing, short (`< 32` chars), identical, or `.env.example` placeholder secrets.

**Acceptance criteria:**

- [x] Production config resolution throws immediately when `AUTH_SESSION_SECRET` or distinct `AUTH_ENCRYPTION_KEY` is invalid/missing.
- [x] Dev/test ephemeral fallback works cleanly only when `NODE_ENV !== 'production'` and `MONGODB_URI` is not production.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/server/env.test.ts`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Run `NODE_ENV=production` unit probe asserting startup error on missing secret.

**Dependencies:** Task 9.1

**Files likely touched:**

- `src/env.ts`
- `src/lib/server/config/env.ts`
- `tests/unit/server/env.test.ts`

**Estimated scope:** Medium (3 files)

---

### Task 9.3: Serverless MongoDB Pooling & Out-of-Band Index Script (`P0-DB-01`, `P2-DB-03`)

**Description:** Lower `maxPoolSize` to `<= 5`, set `minPoolSize: 0` & `maxIdleTimeMS: 30_000`, evict dropped clients from `globalThis` on `close` (or `@vercel/functions`), extract the 15 `createIndex` DDL calls + `support_tickets` userId/replyEmailHash/TTL indexes into `scripts/db-indexes.mjs`, and gate runtime index creation behind dev-only flag.

**Acceptance criteria:**

- [x] Request paths perform `0` `createIndex` DDL calls in production (`ENABLE_RUNTIME_INDEX_SYNC` unset).
- [x] `scripts/db-indexes.mjs` idempotently creates all required indexes across all collections (`support_tickets` included).

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/server/`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Inspect `getMongoCollections()` for zero runtime DDL calls and test `scripts/db-indexes.mjs` against disposable MongoDB.

**Dependencies:** Task 9.1

**Files likely touched:**

- `src/lib/server/db/mongo.ts`
- `src/lib/server/db/container.ts`
- `scripts/db-indexes.mjs`
- `package.json`

**Estimated scope:** Medium (4 files)

---

### Task 9.4: Lazy DB Resolution in `hooks.server.ts` & `handleError` Hook (`P1-ARCH-04`, `P1-PERF-01`)

**Description:** Skip `getServerRepositories()` in `src/hooks.server.ts` whenever the `sq_session` cookie is absent so anonymous SSR/static routes make `0` MongoDB calls, and add `export const handleError` for structured server error sanitization.

**Acceptance criteria:**

- [x] Requests without `sq_session` cookie to `/`, `/privacy`, `/terms`, and `/support` trigger `0` MongoDB connections.
- [x] Unhandled exceptions in server hooks emit sanitized structured logs without leaking stack traces to clients.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/server/`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Hit `/` without cookie and verify `getServerRepositories()` is not invoked.

**Dependencies:** Task 9.3

**Files likely touched:**

- `src/hooks.server.ts`
- `tests/unit/server/hooks.test.ts`

**Estimated scope:** Small (2 files)

---

### Task 9.5: Add GitHub Actions CI Pipeline (`.github/workflows/ci.yml`) (`P0-OPS-01`, `P1-TEST-04`)

**Description:** Create `.github/workflows/ci.yml` executing `npm ci`, `npm run verify`, `npm audit --audit-level=high`, and `MONGODB_URI= npm run test:e2e` on PRs and pushes to `master`.

**Acceptance criteria:**

- [x] Workflow file validates YAML syntax and runs check, lint, unit tests, build, vulnerability audit, and Playwright E2E.

**Verification:**

- [x] Tests pass: `npm run verify`
- [x] Build succeeds: `npm run lint` (Prettier formatting check on `.github/workflows/ci.yml`)
- [x] Manual check: Validate workflow steps and action versions against Node 24.

**Dependencies:** Task 8.1, Task 9.1

**Files likely touched:**

- `.github/workflows/ci.yml`
- `package.json` (`verify:full` script optional)

**Estimated scope:** Small (1–2 files)

---

### Checkpoint 9: Serverless Runtime, Secrets, Pooling & CI Verified

- [x] `npm run verify` passes with zero `adapter-auto` warnings
- [x] Fail-closed env tests pass for `NODE_ENV=production`
- [x] Anonymous SSR requests perform zero MongoDB handshakes/DDL

---

## Phase 10: Security, Auth Hardening & Distributed Anti-Cheat

### Task 10.1: Fix Google OAuth Pre-Hijacking, Async `scrypt`, `next` Redirect & `E11000` Races (`P0-SEC-03`, `P1-SEC-01`, `P2-SEC-03`, `P2-DB-01`)

**Description:** Require `byEmail.emailVerified === true` before auto-linking Google OAuth in `authenticateGoogleProfile`, switch `scryptSync` to async `promisify(scrypt)`, block `/\evil.com` backslash open redirects in `google/+server.ts` & `callback/+server.ts`, and map MongoDB `E11000` collisions cleanly to HTTP `409` or suffix retry.

**Acceptance criteria:**

- [x] Google OAuth never attaches `googleSubHash` to an unverified local account (`emailVerified === false`).
- [x] Password hashing/verification runs asynchronously without blocking the Node event loop.
- [x] Concurrent duplicate register/OAuth tests return `409` / clean retry instead of `500`, and `/\evil.com` redirects normalize to `'/'`.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/server/auth-and-sync.test.ts`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Inspect `google.ts` / `auth-service.ts` edge cases.

**Dependencies:** Task 9.3

**Files likely touched:**

- `src/lib/server/auth/crypto.ts`
- `src/lib/server/services/auth-service.ts`
- `src/routes/api/auth/google/+server.ts`
- `src/routes/api/auth/google/callback/+server.ts`
- `src/lib/server/repositories/mongo-user-repository.ts`

**Estimated scope:** Medium (5 files)

---

### Task 10.2: Persist Distributed Anti-Cheat `runToken`s & Bind `boardKey` (`P0-SEC-01`, `P1-DB-04` Token Burn)

**Description:** Persist single-use `runId` consumption in MongoDB (`run_tokens` with unique `{ runId: 1 }` and TTL `{ expiresAt: 1 }`) instead of in-memory `Set`, bind optional/required `boardKey` into `SignedRunClaims`, tighten TTL (30 min), and consume the token only after DB persistence succeeds (preventing OCC `409` retries from burning valid tokens).

**Acceptance criteria:**

- [x] Replaying a `runToken` across separate instances/restarts or across mismatched `boardKey`s fails with `400`/`409`.
- [x] Transient OCC `409` write retries do not burn an unused `runToken`.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/server/anti-cheat.test.ts tests/unit/server/game-sync.test.ts`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Clear module caches in test and verify Mongo `run_tokens` still rejects replay.

**Dependencies:** Task 9.3

**Files likely touched:**

- `src/lib/server/games/anti-cheat.ts`
- `src/lib/server/db/mongo.ts`
- `scripts/db-indexes.mjs`
- `src/routes/api/games/[slug]/session/+server.ts`
- `src/lib/server/services/game-sync-service.ts`

**Estimated scope:** Medium (5 files)

---

### Task 10.3: Server-Verifiable Bounds, Deterministic Replay Verification & Cross-Game Medal Sum (`P0-SEC-02`, `P1-DB-02`, `tasks/todo.md#L744`)

**Description:** Calibrate realistic minimum lap/stage bounds for `kerb-racing-plugin.ts` & `neon-dash-plugin.ts`, add compact deterministic input-replay verification for competitive ranked submissions (reusing pure Node `DashRun` / `RaceSession`), prevent `PUT /api/games/[slug]/state` from self-granting competitive medals/unlocks, and fix `recomputeGlobalRanking` (`perGameBreakdown`) so medals/wins sum across games rather than overwriting.

**Acceptance criteria:**

- [x] Impossible Kerb/Neon times and spoofed `playerPosition` / replay-mismatched payloads are rejected server-side.
- [x] Submitting scores across 2 medal-awarding games sums `goldMedals`/`silverMedals`/`bronzeMedals`/`raceWins` cleanly.
- [x] `PUT /state` cannot elevate server-authoritative medals or ranked unlocks.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/server/game-sync.test.ts tests/unit/neon-dash/progression.test.ts`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Verify deterministic Neon Dash clear replay runs cleanly in Node plugin.

**Dependencies:** Task 10.2

**Files likely touched:**

- `src/lib/server/games/kerb-racing-plugin.ts`
- `src/lib/server/games/neon-dash-plugin.ts`
- `src/lib/server/services/game-sync-service.ts`
- `src/lib/server/repositories/types.ts`
- `tests/unit/server/game-sync.test.ts`

**Estimated scope:** Medium (5 files)

---

### Task 10.4: Idempotent Score Retries (`submissionId`) & Kerb Client Token/Ghost Race Guards (`audit`, `P1-DB-04`, `P2-SEC-01`)

**Description:** Add stable `submissionId` per logical score attempt in `score-outbox.ts` so retries after lost acknowledgements or partial ranking failures return idempotently without double-crediting or dropping valid runs; wrap `game_scores` + `global_rankings` updates cleanly; and add request-generation / track-mode guards to Kerb's `issueNextRunToken()` and `hydrateSavedGhost()`.

**Acceptance criteria:**

- [x] Score retry after lost response or ranking conflict leaves one credited result, consistent global ranking, and an empty outbox.
- [x] Resolving an older Kerb token or ghost fetch out of order never overwrites a newer run or switched track.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/platform/score-outbox.test.ts tests/unit/server/game-sync.test.ts`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Simulate out-of-order token & ghost promises in unit/component check.

**Dependencies:** Task 10.2, Task 10.3

**Files likely touched:**

- `src/lib/platform/progression/score-outbox.ts`
- `src/lib/server/services/game-sync-service.ts`
- `src/lib/games/kerb-racing/ui/KerbRacingApp.svelte`
- `tests/unit/platform/score-outbox.test.ts`

**Estimated scope:** Medium (4 files)

---

### Task 10.5: Distributed Rate Limiting & Bot Protection (`P0-SEC-05`)

**Description:** Implement a distributed serverless rate limiter (`rate_limits` Mongo TTL / Upstash Redis per user decision) and Turnstile/CAPTCHA verification hook across `/api/auth/{login,register,forgot-password,reset-password}`, `/api/support`, and `/api/games/[slug]/{session,scores}`.

**Acceptance criteria:**

- [x] Burst traffic exceeding threshold returns HTTP `429` with `Retry-After` header across serverless invocations.
- [x] Unauthenticated spam on `/api/support` and `/api/auth/register` / `forgot-password` is throttled and Turnstile-validated when configured.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/server/rate-limit.test.ts`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Verify `429` response and `Retry-After` headers.

**Dependencies:** Task 9.3 + User Rate-Limit Store Decision

**Files likely touched:**

- `src/lib/server/auth/rate-limit.ts`
- `src/routes/api/auth/{login,register,forgot-password}/+server.ts`
- `src/routes/api/support/+server.ts`
- `src/routes/api/games/[slug]/scores/+server.ts`
- `tests/unit/server/rate-limit.test.ts`

**Estimated scope:** Medium (5 files)

---

### Task 10.6: Strict CSP & HTTP Security Headers (`P1-SEC-02`)

**Description:** Enable SvelteKit `kit.csp` (nonce/hash mode) in `vite.config.ts` and attach `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy` (`no-referrer` on `/reset-password` & `/verify-email`), `Permissions-Policy`, and HTTPS `Strict-Transport-Security` in `src/hooks.server.ts`.

**Acceptance criteria:**

- [x] All HTML/API responses include defensive security headers and strict CSP without blocking Three.js, WebGL, Web Audio, or Google OAuth.

**Verification:**

- [x] Tests pass: `npm run test:unit`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Inspect response headers on `/`, `/games/kerb-racing`, and `/reset-password` in `vite preview` + Playwright console check.

**Dependencies:** Task 9.4

**Files likely touched:**

- `vite.config.ts`
- `src/hooks.server.ts`
- `tests/e2e/hub.spec.ts`

**Estimated scope:** Medium (3 files)

---

### Task 10.7: Sanitize `.env` Errors, Cap Score Body, Validate `APP_ORIGIN` & Revoke Sessions (`P2-SEC-02`, `P2-SEC-04`)

**Description:** Replace internal `.env`/`MONGODB_URI` strings returned in 503 responses and UI modals with player-safe copy, enforce `Content-Type: application/json` + `8 KB` max body on `scores/+server.ts` & `state/+server.ts`, validate `APP_ORIGIN` allowlist for auth emails, clear query `?token=` via `history.replaceState`, and revoke other sessions on password change.

**Acceptance criteria:**

- [x] Zero `.env` or `MONGODB_URI` strings appear in API JSON errors or `AuthModal`/`profile` UI.
- [x] Score payloads `> 8 KB` or non-JSON `state` bodies return `413`/`415`; password updates revoke sibling sessions.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/server/`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Grep `src/` for `MONGODB_URI in .env` returning 0 user-facing occurrences.

**Dependencies:** Task 10.1

**Files likely touched:**

- `src/lib/server/config/env.ts`
- `src/lib/server/services/profile-service.ts`
- `src/routes/api/games/[slug]/scores/+server.ts`
- `src/routes/api/games/[slug]/state/+server.ts`
- `src/lib/platform/ui/AuthModal.svelte`

**Estimated scope:** Medium (5 files)

---

### Checkpoint 10: Security, Auth & Anti-Cheat Hardened

- [x] `npm run verify` passes
- [x] OAuth pre-hijack, persistent `runToken`, score bounds, `submissionId` idempotency, rate limit `429`, and CSP tests pass

---

## Phase 11: Legal, Privacy Compliance & Operations Readiness

### Task 11.1: Implement GDPR Export/Deletion & Honest Support Errors (`P0-LEGAL-01`, `P2-SEC-03` Logout Cleanup)

**Description:** Add `GET /api/account/export` and `DELETE /api/account` (cascading deletion across all 7 MongoDB collections + `clearAccountReplays` + clearing `sq_score_outbox_v1/<userId>/` on `logout()`), and return HTTP `503` from `POST /api/support` when both MongoDB persistence and SMTP delivery fail.

**Acceptance criteria:**

- [x] Authenticated users can export all stored account/game/support data as JSON and delete their account across all collections.
- [x] `POST /api/support` never claims `"Request recorded"` (`201`) when both DB and SMTP fail; `logout()` clears user outbox entries.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/server/profile-and-recovery.test.ts`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Test offline `/support` submit UI displays honest error on `503`.

**Dependencies:** Task 9.3, Task 10.1

**Files likely touched:**

- `src/routes/api/account/export/+server.ts`
- `src/routes/api/account/+server.ts`
- `src/lib/server/repositories/mongo-account-repository.ts`
- `src/routes/api/support/+server.ts`
- `src/lib/platform/auth/client-auth.svelte.ts`

**Estimated scope:** Medium (5 files)

---

### Task 11.2: Legal Operator Disclosures, COPPA Age Gate & Explicit Terms Consent (`P0-LEGAL-02`, `P1-LEGAL-01`, `P1-LEGAL-03`, `P2-LEGAL-02`)

**Description:** Update `/privacy` and `/terms` with operator legal identity, jurisdiction, sub-processor disclosures (hosting, MongoDB Atlas, Google OAuth, SMTP), and accurate `localStorage`/`IndexedDB` descriptions; add age-eligibility gate on registration/OAuth (routing minors under threshold to ephemeral Guest mode); and add explicit Terms/Privacy agreement copy in `AuthModal.svelte` + subtle storage notice link.

**Acceptance criteria:**

- [x] `/privacy` and `/terms` render operator contact, governing law, sub-processors, and accurate storage tables.
- [x] Registration enforces age eligibility confirmation and explicit Terms/Privacy acknowledgment.

**Verification:**

- [x] Tests pass: `npm run test:unit`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Walk registration and guest fallback in browser on `/`.

**Dependencies:** Task 11.1 + User Legal Operator Details

**Files likely touched:**

- `src/routes/privacy/+page.svelte`
- `src/routes/terms/+page.svelte`
- `src/lib/platform/ui/AuthModal.svelte`
- `src/routes/api/auth/register/+server.ts`

**Estimated scope:** Medium (4 files)

---

### Task 11.3: Add `/api/health` Readiness Endpoint & Structured Error Tracking (`P1-OPS-01`, `P1-OPS-02`)

**Description:** Implement `GET /api/health` (lightweight DB ping with short timeout + `Cache-Control: no-store`, returning `503` if configured DB is unreachable) and add `src/hooks.client.ts` + structured PII-scrubbed logging / optional Sentry (`SENTRY_DSN`) hooks across server and client.

**Acceptance criteria:**

- [x] `/api/health` reports `{ ok, db, version }` without triggering runtime `createIndex` DDL.
- [x] Unhandled client and server errors emit structured sanitized logs (and Sentry events if configured).

**Verification:**

- [x] Tests pass: `npm run test:unit`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Query `/api/health` in preview server with `MONGODB_URI=` and verify `Cache-Control: no-store`.

**Dependencies:** Task 9.4

**Files likely touched:**

- `src/routes/api/health/+server.ts`
- `src/hooks.server.ts`
- `src/hooks.client.ts`
- `src/env.ts`

**Estimated scope:** Medium (4 files)

---

### Task 11.4: Per-Game Runtime Kill-Switch & Privacy-Safe Game Telemetry (`P1-OPS-03`, `P1-OPS-04`)

**Description:** Add a `DISABLED_GAMES` env / cached `game_flags` kill-switch checked by `getGameServerPlugin` & `/games/[slug]` (returning `503` maintenance state without redeploying) and wire lightweight cookieless per-game telemetry (`game_load_ms`, `game_start`, `game_crash`).

**Acceptance criteria:**

- [x] Flagging a game slug disabled immediately blocks its `/games/[slug]` launch and `/api/games/[slug]/*` endpoints without rebuild.
- [x] Game load duration and crash events emit cookieless telemetry without PII.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/server/`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Toggle `DISABLED_GAMES=ping-pong` locally and verify `/api/games/ping-pong/scores` returns `503`.

**Dependencies:** Task 11.3

**Files likely touched:**

- `src/lib/server/games/registry.ts`
- `src/routes/api/games/[slug]/scores/+server.ts`
- `src/lib/platform/ui/GameShell.svelte`
- `src/env.ts`

**Estimated scope:** Medium (4 files)

---

### Task 11.5: Dynamic `/sitemap.xml`, Absolute SEO Tags & Asset License Ledger (`P1-LEGAL-02`, `P2-LEGAL-01`)

**Description:** Add `src/routes/sitemap.xml/+server.ts` generated from playable `GAME_CATALOG` routes, update `GameHead.svelte` & `+page.svelte` to emit absolute `og:image`/`og:url`/`canonical` tags, add `noindex` on `/profile`/`/verify-email`/`/reset-password`, update `static/robots.txt`, and create `ASSET_LICENSES.md` auditing `static/audio/` and `static/og/`.

**Acceptance criteria:**

- [x] `/sitemap.xml` returns valid XML listing `/` and all playable game URLs; auth utility pages emit `noindex, nofollow`.
- [x] All kept audio/OG assets are cataloged in `ASSET_LICENSES.md` with commercial license provenance.

**Verification:**

- [x] Tests pass: `npm run test:unit`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Fetch `/sitemap.xml` and inspect OG tags on `/games/kerb-racing`.

**Dependencies:** None

**Files likely touched:**

- `src/routes/sitemap.xml/+server.ts`
- `src/lib/platform/ui/GameHead.svelte`
- `src/routes/+page.svelte`
- `static/robots.txt`
- `ASSET_LICENSES.md`

**Estimated scope:** Medium (5 files)

---

### Checkpoint 11: Legal & Operational Readiness Verified

- [x] `npm run verify` passes
- [x] GDPR export/deletion, COPPA age gate, `/api/health`, kill-switch, and `/sitemap.xml` verified

---

## Phase 12: Engine, Input, Audio, Mobile DPR & GPU Stability

### Task 12.1: Kerb Racing WebGL Context Loss/Restore & Full `InstancedMesh`/Shadow Disposal (`P0-GAME-01`, and `audit/#7`)

**Description:** Register `webglcontextlost` (`preventDefault()`, pause session, stop rendering, show recovery notice) and `webglcontextrestored` (rebuild/re-compile track & resume) in `viewport.ts` / `GameCanvas.svelte`, remove listeners in `dispose()`, and add missing `InstancedMesh.dispose()` (`scenery.ts`, `particles.ts`) and directional light shadow target disposal (`viewport.ts`).

**Acceptance criteria:**

- [x] Dispatching `webglcontextlost` on Kerb canvas pauses simulation, avoids unhandled errors, and cleanly restores on `webglcontextrestored`.
- [x] `scenery.ts`, `particles.ts`, and `viewport.ts` explicitly dispose every `InstancedMesh` buffer and `shadow.map`.

**Verification:**

- [x] Tests pass: `npm run test:e2e -- tests/e2e/kerb-racing/viewport.spec.ts`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Trigger WebGL context lose/restore in Chromium DevTools/Playwright.

**Dependencies:** Checkpoint 8

**Files likely touched:**

- `src/lib/games/kerb-racing/renderer/viewport.ts`
- `src/lib/games/kerb-racing/renderer/scenery.ts`
- `src/lib/games/kerb-racing/renderer/particles.ts`
- `src/lib/games/kerb-racing/ui/GameCanvas.svelte`

**Estimated scope:** Medium (4 files)

---

### Task 12.2: Suspend Paused RAF Loops & Silence Background Audio When Hidden (`P1-GAME-01`, `audit/#3`)

**Description:** Stop scheduling `requestAnimationFrame` while paused (`phase === 'paused'`, `!playing`, `!running`) across all 3 games (painting one paused frame and resetting `lastTimeMs` + `FixedStepAccumulator` on resume), and mute/silence both BGM and SFX via shared hidden-tab state when `document.hidden === true` without mutating user mute preferences.

**Acceptance criteria:**

- [x] Zero `requestAnimationFrame` callbacks run while paused or hidden across Kerb Racing, Ping Pong, and Neon Dash.
- [x] Hiding tab silences BGM and SFX immediately while preserving foreground pause ducking and saved `muted` preference on return.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/platform/audio-engine.test.ts`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Pause and hide tab with held input; verify 0 RAF ticks, silence, and clean resume without timing spike.

**Dependencies:** Task 8.3

**Files likely touched:**

- `src/lib/platform/audio/audio-engine.ts`
- `src/lib/games/kerb-racing/ui/GameCanvas.svelte`
- `src/lib/games/ping-pong/ui/Court.svelte`
- `src/lib/games/neon-dash/ui/Playfield.svelte`

**Estimated scope:** Medium (4 files)

---

### Task 12.3: Unify Kerb Audio Onto Single `platformAudio` Context & WebKit Interruption Recovery (`P1-GAME-03`, `P2-GAME-02`, `audit/#3`)

**Description:** Route `kerb-racing/audio/sound-engine.ts` through a shared `connectSynthBus()`/`getSfxOutputNode()` on `platformAudio` (single `AudioContext` honoring `masterVolume`/`sfxVolume`), sync `GameShell` mute state reactively, recover Safari/WebKit `'interrupted'` `AudioContext` state on next real gesture, and defer `playBgm`/`playLoop` until context is `'running'`.

**Acceptance criteria:**

- [x] Only **1** `AudioContext` exists across the platform; profile `sfxVolume` and mute control Kerb synth sounds.
- [x] `unlock()` handles `'suspended'` and `'interrupted'` WebKit states and starts deferred BGM cleanly after gesture.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/platform/audio-engine.test.ts`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Adjust Profile SFX volume, play Kerb Racing, and verify mute label syncs in `GameShell`.

**Dependencies:** Task 12.2

**Files likely touched:**

- `src/lib/platform/audio/audio-engine.ts`
- `src/lib/games/kerb-racing/audio/sound-engine.ts`
- `src/lib/games/kerb-racing/ui/GameCanvas.svelte`
- `src/lib/platform/ui/GameShell.svelte`

**Estimated scope:** Medium (4 files)

---

### Task 12.4: Standardize Play-Surface Input, `P` Pause Policy, Real Touch Detection & Mobile `1.5` DPR (`audit/#4`, `P2-GAME-01`, `P2-GAME-03`)

**Description:** Cancel non-passive `wheel` & `contextmenu` events with `touch-action: none` + `user-select: none` on all 3 play surfaces; unify pause shortcut on `P` (leaving `Escape` for fullscreen/modals per `.agent/rules/08`); reveal Kerb touch controls on actual `pointerType === 'touch'`; guard `setPointerCapture`; clear queued edge flags on `blur`; and cap mobile DPR at `<= 1.5` (desktop `<= 2`) across `canvas-viewport.ts`, `Playfield.svelte` (migrating onto `observeCanvasViewport`), and `viewport.ts`.

**Acceptance criteria:**

- [x] Wheel and contextmenu events on play surfaces do not scroll or open browser menus; `P` pauses consistently and `Escape` stays free for fullscreen/modals.
- [x] Automatic touch controls reveal on fine-pointer desktop after receiving a `pointerType === 'touch'` event.
- [x] Under DPR 3 mobile emulation (portrait `390x844` and landscape `844x390`), backing canvas DPR stays `<= 1.5`.

**Verification:**

- [x] Tests pass: `npm run test:unit && npm run test:e2e`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Verify DPR 3 portrait/landscape canvas dimensions and `wheel`/`contextmenu` cancellation in Playwright.

**Dependencies:** Checkpoint 8 + User Pause Key Decision

**Files likely touched:**

- `src/lib/platform/display/canvas-viewport.ts`
- `src/lib/platform/input/controller.ts`
- `src/lib/platform/ui/GameShell.svelte`
- `src/lib/games/kerb-racing/renderer/viewport.ts`
- `src/lib/games/neon-dash/ui/Playfield.svelte`

**Estimated scope:** Medium (5 files)

---

### Task 12.5: Merge Kerb Car Meshes, Add Mobile Quality Tier & Shader Warm-Up (`P1-GAME-04`)

**Description:** Merge static chassis geometries by material in `car-mesh.ts` (`BufferGeometryUtils.mergeGeometries`) to slash ~29 draw calls/car, add a Low/Medium/High quality preset disabling directional shadow maps on coarse/low-core devices (relying on radial contact shadow), and call `renderer.compile(scene, camera)` in `mountTrack()`.

**Acceptance criteria:**

- [x] Car draw calls per 8-car grid drop by >= 50% in `?perf=1`.
- [x] `renderer.compile()` executes on track load and low/mobile quality skips directional shadow pass cleanly.

**Verification:**

- [x] Tests pass: `npm run test:unit && npm run test:e2e -- tests/e2e/kerb-racing/`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Inspect `?perf=1` `DC:` readout before/after merge.

**Dependencies:** Task 12.1

**Files likely touched:**

- `src/lib/games/kerb-racing/renderer/car-mesh.ts`
- `src/lib/games/kerb-racing/renderer/viewport.ts`
- `src/lib/games/kerb-racing/renderer/materials.ts`

**Estimated scope:** Medium (3 files)

---

### Task 12.6: Version Local Saves/Replays, Add IndexedDB Fallbacks & Migrate Ping Pong Sync (`audit/#8`, `P1-DB-01`, `P2-TEST-04`)

**Description:** Embed explicit schema versions & legacy migrations inside `ping-pong`, `neon-dash`, and `replay-db.ts` payloads; add IndexedDB `onblocked`/`onabort` & owner-scoped in-memory fallbacks; cap `PongSave.winIds` (`recentWinIds` ring buffer + `soloWins` counter) with post-merge `MAX_STATE_BYTES` check; and migrate `PongGame.svelte` onto `createAccountStateController`.

**Acceptance criteria:**

- [x] Legacy unversioned local saves migrate cleanly, and IndexedDB aborts/blocks fall back cleanly in-tab without crashing.
- [x] `PongSave` stays bounded (`<= 64 KB` enforced post-merge) and uses `createAccountStateController` instead of custom `fetch` sync.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/ping-pong/ tests/unit/neon-dash/ tests/unit/server/game-sync.test.ts`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Load legacy save fixtures and test IndexedDB blocked/aborted mocks.

**Dependencies:** Task 8.2

**Files likely touched:**

- `src/lib/platform/storage/replay-db.ts`
- `src/lib/games/ping-pong/progression/state.ts`
- `src/lib/games/ping-pong/ui/PongGame.svelte`
- `src/lib/games/neon-dash/progression/save.ts`
- `src/lib/server/services/game-sync-service.ts`

**Estimated scope:** Medium (5 files)

---

### Task 12.7: Polish UX, Accessibility, Night FOUC & Contrast (`P2-ARCH-03`, `P2-PERF-03`)

**Description:** Add synchronous Night-theme init script in `src/app.html` (eliminating FOUC) and defer `matchMedia` overrides to `onMount`; create reusable `use:trapFocus` action for all `role="dialog"` modals (plus `Escape` close on `AuthModal`); darken `--ka-ink-muted` to `>= 4.5:1` contrast; and gate `scroll-behavior: smooth` + Kerb orbit spin under `prefers-reduced-motion`.

**Acceptance criteria:**

- [x] Zero Day-mode flash on hard reload in Night mode and zero hydration warnings.
- [x] All modals trap `Tab` focus and restore trigger focus on close; Day/Night muted contrast passes `>= 4.5:1`.

**Verification:**

- [x] Tests pass: `npm run test:unit && npm run test:e2e -- tests/e2e/hub.spec.ts`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Keyboard Tab-cycle `AuthModal` and `PauseModal` in browser.

**Dependencies:** None

**Files likely touched:**

- `src/app.html`
- `src/routes/layout.css`
- `src/lib/platform/preferences.svelte.ts`
- `src/lib/platform/ui/AuthModal.svelte`
- `src/lib/games/kerb-racing/ui/PauseModal.svelte`

**Estimated scope:** Medium (5 files)

---

### Checkpoint 12: Rendering, Input, Audio, Save & Accessibility Stability Verified

- [x] `npm run verify` and `npm run test:e2e` pass across all 3 games
- [x] DPR 3 mobile orientation, `wheel`/`contextmenu`, `pointerType === 'touch'`, WebGL context-loss, and legacy save migrations verified

---

## Phase 13: 40-Game Platform Decoupling, Caching & Scaling Architecture

### Task 13.1: Fix Hub Metrics `ownerId` Bug, Lazy Card Summaries & Card CLS (`audit/README.md`, `P1-PERF-02`, `P2-PERF-02`)

**Description:** Fix `kerb-racing` and `neon-dash` Hub `loadMetrics(ownerId)` ignoring `ownerId` (reading legacy unscoped keys instead of `/guest` or `/<ownerId>`), read lightweight owner-scoped Hub summaries without eagerly importing 40 full game progression/track catalogs on `/` boot, and reserve fixed metrics row height in `GameCard.svelte` (`CLS = 0`).

**Acceptance criteria:**

- [x] Guest and signed-in progress saved in Kerb Racing, Ping Pong, and Neon Dash immediately match Hub card summaries across reload and account switches.
- [x] Loading `/` does not fetch full game progression/track catalogs until a game is launched or scrolled/cached cleanly.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/platform/client-registry.test.ts`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Save guest & signed-in Kerb/Neon progress, return to `/`, and verify card stats + cold network requests.

**Dependencies:** Task 12.6

**Files likely touched:**

- `src/lib/platform/registry/client-registry.ts`
- `src/lib/platform/ui/GameHub.svelte`
- `src/lib/platform/ui/GameCard.svelte`
- `tests/unit/platform/client-registry.test.ts`

**Estimated scope:** Medium (4 files)

---

### Task 13.2: Decouple `src/lib/platform/` From Games & Make Catalog/Thumbnails Data-Driven (`P1-ARCH-01`, `P1-ARCH-02`, `audit/#6`)

**Description:** Remove `kerb-racing` / `neon-dash` static imports from `client-auth.svelte.ts`, `LeaderboardSection.svelte` (lazy-mount via `IntersectionObserver`), and `leaderboard/types.ts`; extend `GameManifest` with `version`, `engine`, `enabled`, `thumbnailSrc`, `audioPack`, and `leaderboards` specs; replace `GameThumbnail.svelte` `if/else` slug switch with `<img>`; and block disabled/`coming-soon` games in `/games/[slug]` & APIs.

**Acceptance criteria:**

- [x] `grep` across `src/lib/platform/` returns `0` static imports from `src/lib/games/*` (aside from dynamic `() => import()` in `client-registry.ts`).
- [x] `+layout.svelte` chunk contains `0` `kerb-racing` bytes; adding Game #41 needs zero edits to `client-auth`, `LeaderboardSection`, or `GameThumbnail`.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/platform/`
- [x] Build succeeds: `npm run verify` (inspect build output chunk breakdown)
- [x] Manual check: Visit `/games/pacman` (`coming-soon`) and verify gated 404/disabled state.

**Dependencies:** Task 13.1

**Files likely touched:**

- `src/lib/platform/game-catalog.ts`
- `src/lib/platform/auth/client-auth.svelte.ts`
- `src/lib/platform/ui/LeaderboardSection.svelte`
- `src/lib/platform/ui/GameThumbnail.svelte`
- `src/lib/platform/leaderboard/types.ts`

**Estimated scope:** Medium (5 files)

---

### Task 13.3: Remove Redundant Static Game Routes, Purify Server Plugins & Hydrate Auth SSR (`P1-ARCH-03`, `P2-ARCH-02`, `P2-ARCH-04`)

**Description:** Delete redundant `src/routes/games/{kerb-racing,ping-pong,neon-dash}/+page.svelte` routes in favor of `src/routes/games/[slug]/+page.svelte` (+ `+page.ts` 404 guard); extract `timing.ts` out of `hud-state.svelte.ts` for `kerb-racing-plugin.ts`; switch `server/games/registry.ts` to lazy `() => import(...)`; and add `+layout.server.ts` passing initial `{ user, dbOnline, googleEnabled }` so `GameAccessGate` does not stall on an `/api/auth/me` RTT.

**Acceptance criteria:**

- [x] All 3 games serve cleanly via `/games/[slug]`; unknown/disabled slugs return HTTP `404`.
- [x] `src/lib/server/` has `0` `.svelte.ts` imports; direct `/games/<slug>` entry does not block behind an extra `/api/auth/me` waterfall.

**Verification:**

- [x] Tests pass: `npm run test:unit && npm run test:e2e -- tests/e2e/hub.spec.ts`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Verify `GameAccessGate` instant guest/auth continuation and 0–1 click play flow (`audit/#8`).

**Dependencies:** Task 9.4, Task 13.2

**Files likely touched:**

- `src/routes/+layout.server.ts`
- `src/routes/games/[slug]/+page.ts`
- `src/lib/platform/ui/GameAccessGate.svelte`
- `src/lib/server/games/registry.ts`
- `src/lib/server/games/kerb-racing-plugin.ts`

**Estimated scope:** Medium (5 files + deleting 3 redundant `+page.svelte` files)

---

### Task 13.4: Fix `GameShell` Imperative Cancellation Race, Add `<svelte:boundary>` & `+error.svelte` (`audit/#5`, `P2-ARCH-01`, `P2-ARCH-05`, `P2-PERF-01`)

**Description:** Scope imperative `PlayableGame` ownership, `ResizeObserver`, and partial-init cleanup strictly per `$effect` mount in `GameShell.svelte` so out-of-order `init()` resolves cannot destroy replacements; wrap `<GameComponent>` in `<svelte:boundary>` with Retry/Hub recovery; create themed `src/routes/+error.svelte`; show preload progress UI; and replace `SvelteMap`/`SvelteSet` in `Court.svelte` with plain `Map`/`Set`.

**Acceptance criteria:**

- [x] Out-of-order `PlayableGame` mount A -> B destroys A cleanly without touching B; rejected `init()` disposes partial resources immediately.
- [x] Throwing inside a game renders a contained Retry/Hub fallback without breaking portal navigation or `+error.svelte`.

**Verification:**

- [x] Tests pass: `npm run test:unit`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Exercise mock `PlayableGame` cancellation race & error boundary in unit/E2E test.

**Dependencies:** Task 8.3

**Files likely touched:**

- `src/lib/platform/ui/GameShell.svelte`
- `src/routes/+error.svelte`
- `src/lib/games/ping-pong/ui/Court.svelte`
- `src/lib/platform/engine/types.ts`

**Estimated scope:** Medium (4 files)

---

### Task 13.5: Static Prerendering, CDN `Cache-Control` & Lean Audio Asset Footprint (`P1-ARCH-06`, `P1-PERF-03`, `P1-PERF-04`)

**Description:** Add `export const prerender = true` on `/privacy`, `/terms`, `/support` (and edge cache on `/`); emit `Cache-Control: public, s-maxage=15, stale-while-revalidate=60` on leaderboard `GET` APIs + long-lived caching headers for `/audio/*` & `/og/*` in `vercel.json`/`_headers`; split `audio_manifest.json` per pack; and remove unimplemented game audio packs from active `static/audio/` deploy artifacts (archiving unused source packs cleanly until built).

**Acceptance criteria:**

- [x] Active `static/audio/` ships only `shared`, `pingpong`, and `neon-dash` (with `audio-manifest.test.ts` passing); `audio_manifest` splits per pack.
- [x] Leaderboard `GET`s and static routes emit explicit `Cache-Control` headers.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/platform/audio-manifest.test.ts`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Inspect build output prerendered HTML files and preview response headers.

**Dependencies:** Task 9.1, Task 13.2

**Files likely touched:**

- `src/routes/{privacy,terms,support}/+page.ts`
- `src/routes/api/leaderboards/global/+server.ts`
- `src/routes/api/games/[slug]/scores/+server.ts`
- `src/lib/platform/audio/manifest.ts`
- `static/audio/audio_manifest.json`

**Estimated scope:** Medium (5 files + archiving unused audio folders)

---

### Task 13.6: MongoDB Projections, Daily/Weekly Leaderboards, Cursor Pagination & Migrations (`P1-DB-03`, `P1-DB-05`, `P2-DB-04`)

**Description:** Persist extracted `metrics` on `GameStateDoc` and add `{ state: 0 }` projection on `listUserGameStates`; add daily/weekly leaderboard period buckets with TTL + "player's own rank" query + Zod service-boundary validation; and add `scripts/migrate.ts` to backfill `GLOBAL_RANKING_VERSION`.

**Acceptance criteria:**

- [x] `fetchAccountOverview` never fetches full `state` blobs across 40+ games.
- [x] Leaderboards support `all-time`, `daily`, and `weekly` periods and player rank lookup; `scripts/migrate.ts` upgrades v1 docs cleanly.

**Verification:**

- [x] Tests pass: `npm run test:unit -- tests/unit/server/`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Verify `listUserGameStates` projection in repository unit/integration tests.

**Dependencies:** Task 9.3, Task 10.3

**Files likely touched:**

- `src/lib/server/repositories/types.ts`
- `src/lib/server/repositories/mongo-game-repository.ts`
- `src/lib/server/repositories/mongo-global-repository.ts`
- `src/lib/server/services/game-sync-service.ts`
- `scripts/migrate.ts`

**Estimated scope:** Medium (5 files)

---

### Checkpoint 13: 40-Game Isolation, Hub Transfer & Caching Verified

- [x] `npm run verify` passes with zero game imports in `src/lib/platform/`
- [x] Re-measure Hub and game cold-load transfer sizes in Chromium vs `audit/` baseline (`98.3 kB` Hub, `< 0.32 MB` games)
- [x] Confirm Hub card metrics match guest and signed-in game saves identically

---

## Phase 14: Integration/E2E Suite & Game #4 Readiness Gate

### Task 14.1: Real MongoDB & 18-Route API Integration Tests + Coverage Gates (`P1-TEST-01`, `P1-TEST-02`, `P1-TEST-04`)

**Description:** Add `tests/integration/mongo-repositories.test.ts` (running against `TEST_MONGODB_URI` / disposable MongoDB) verifying indexes, `E11000`, OCC retries, and atomic `runToken`/`authToken` consumption; add `tests/integration/api-routes.test.ts` testing all API `+server.ts` endpoints; and enable `@vitest/coverage-v8` thresholds in `vitest.config.ts`.

**Acceptance criteria:**

- [x] Real MongoDB repository suite passes all constraints, TTLs, and OCC races (live via `TEST_MONGODB_URI` / CI `mongo:7` service container; skipped cleanly offline when unset).
- [x] Every `+server.ts` endpoint passes HTTP status (`400`/`401`/`403`/`413`/`429`/`503`) and cookie flag assertions.

**Verification:**

- [x] Tests pass: `npm run test:unit && npm run test:integration && npm run test:coverage`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Review coverage output on `src/lib/server/` and `src/lib/platform/`.

**Dependencies:** Phase 10, Task 9.3

**Files likely touched:**

- `tests/integration/mongo-repositories.test.ts`
- `tests/integration/api-routes.test.ts`
- `vitest.config.ts`
- `package.json`

**Estimated scope:** Medium (4 files)

---

### Task 14.2: Unmocked Auth E2E, Shared Lifecycle Adapter, WebKit/Mobile & Real Leak Assertions (`P1-TEST-03`, `P2-TEST-01..03`, `audit`)

**Description:** Add `tests/e2e/authenticated-sync.spec.ts` against test MongoDB; create a reusable `GameShell` lifecycle E2E suite testing launch -> input -> hide/pause (`P`) -> resume -> restart -> exit across all 3 games; enable `webkit` and mobile-device projects in `playwright.config.ts`; assert zero net `G:`/`T:`/heap growth across 5× `?perf=1` cycles in `hub.spec.ts`; and move `clear-replays.ts` to `tests/fixtures/`.

**Acceptance criteria:**

- [x] Chromium + WebKit + mobile (`390x844`) Playwright suites pass, including unmocked register/login/score-submit persistence (`87` passing across all 3 projects offline; unmocked `authenticated-sync.spec.ts` runs against `mongo:7` in CI when `TEST_MONGODB_URI` is set).
- [x] 5× enter/exit `?perf=1` test asserts `G:` and `T:` return to cycle-1 baseline (`delta <= 0`).

**Verification:**

- [x] Tests pass: `npm run test:e2e`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Inspect Playwright report across Chromium, WebKit, and mobile touch emulation.

**Dependencies:** Phase 12, Phase 13, Task 14.1

**Files likely touched:**

- `playwright.config.ts`
- `tests/e2e/hub.spec.ts`
- `tests/e2e/authenticated-sync.spec.ts`
- `tests/e2e/shared-shell-lifecycle.spec.ts`
- `tests/fixtures/neon-dash-replays.ts`

**Estimated scope:** Medium (5 files)

---

### Task 14.3: Repo Hygiene, Split Oversized Modules & Standardize Naming (`P2-AGENT-07`, `P2-TEST-05`, `P3-ARCH-01`, `P3-TEST-01`, `P3-AGENT-09`)

**Description:** Delete empty `src/routes/api/games/kerb-racing/{career,records}` directories; fix `--ka-surface-subtle` -> `--ka-subtle` in `[slug]/+page.svelte`; split `kerb-racing/game/session.ts` (`663` lines), `GameCanvas.svelte` (`633` lines), and `audio-engine.ts` (`509` lines) cleanly `<= 450` lines; and fix audio/module naming parity (`tresure`, entrypoint conventions).

**Acceptance criteria:**

- [x] Every `.ts`/`.svelte` file under `src/lib/` is `<= 450–500` lines; zero empty legacy API route folders remain.

**Verification:**

- [x] Tests pass: `npm run test:unit && npm run test:e2e`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Verify `wc -l src/lib/**/*.{ts,svelte}` line counts.

**Dependencies:** Phase 12, Phase 13

**Files likely touched:**

- `src/routes/games/[slug]/+page.svelte`
- `src/lib/games/kerb-racing/game/session.ts`
- `src/lib/games/kerb-racing/ui/GameCanvas.svelte`
- `src/lib/platform/audio/audio-engine.ts`

**Estimated scope:** Medium (5 files)

---

### Task 14.4: Game #4 Onboarding & Engine Expansion Gate (`multi_game_web_platform_architecture.md`, `P3-GAME-01`)

**Description:** Run `/add-dependency` evaluation with explicit user approval for Game #4's required engine(s) (e.g., `pixi.js` v8 + `@dimforge/rapier2d-compat` + optional `gsap`), configure Vite Rolldown chunk splitting + WASM handling so `/` and other games download `0` bytes of unused engines, build shared `src/lib/platform/assets/` loader (`WebP`/Draco-ready with progress bar) when needed, and validate Game #4 against all 7 items in the "Full Playable Game" production gate (`<= 5–10 MB` payload, 60 FPS, juice, 5× leak check, multi-input, server sync).

**Acceptance criteria:**

- [x] New engine dependencies (`pixi.js` + `@dimforge/rapier2d-compat` approved via A4) isolate cleanly into lazy game chunks (`0` bytes downloaded on `/` or existing 3 games; Pixi split `< 160 kB` chunks cleanly once `maxSize` circularity removed, Rapier2D WASM in dedicated `vendor-rapier2d` chunk).
- [x] Game #4 (`skyhook`) onboards with **zero edits** to `GameHub.svelte`, `hooks.server.ts`, or `/api/games/[slug]/*` and clears all 7 production gate checks (plus a 1-time `notifyStateChange` reactivity fix in `GameShell.svelte` / `imperative-lifecycle.ts` so imperative `PlayableGame` closures update shell toolbar buttons & shortcuts for all future games #5–#40).

**Verification:**

- [x] Tests pass: `npm run test:unit && npm run test:e2e`
- [x] Build succeeds: `npm run verify`
- [x] Manual check: Verify `audit/README.md` 7-point gate and cold-load `< 5–10 MB` payload in Chromium.

**Dependencies:** Phase 13, Task 14.2 + User Game #4 / Dependency Approval

**Files likely touched:**

- `package.json` (only upon explicit `/add-dependency` approval)
- `vite.config.ts`
- `src/lib/platform/assets/` (if texture/model loader needed)
- `src/lib/games/<game-4>/`

**Estimated scope:** Medium (4+ files scoped cleanly in sub-tasks once Game #4 is chosen)

---

### Checkpoint 14: Full Production & 40-Game Scale Release Gate

- [x] `npm run format && npm run verify` passes with zero errors/warnings and zero `>500 kB` shared chunks (`/` `90.4 kB` gz; lazy `vendor-rapier2d` & Pixi chunks isolated to `/games/skyhook`)
- [x] `tests/integration/*` (all 22 HTTP API route integration tests pass; 5 real MongoDB repository specs run when `TEST_MONGODB_URI` is provided in CI `mongo:7` service) passes
- [x] `npm run test:e2e` passes across Chromium, WebKit, and mobile (`390x844`), including 5× `?perf=1` leak checks (`G:`/`T:` delta `<= 0`)
- [x] `.agent/memory/decisions.md` and `.agent/memory/known-issues.md` updated with all architectural resolutions
