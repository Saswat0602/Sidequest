---
trigger: model_decision
description: Production secret fail-closed validation, distributed anti-cheat, OAuth guards, OWASP validation, CSP/headers, and rate limiting.
---

# 14 — Security, Anti-Cheat & Serverless Secrets

Applies to `src/env.ts`, `src/hooks.server.ts`, `src/lib/server/**`, `src/routes/api/**`, and client auth/score submission modules.

## 1. Secrets & Environment Hygiene (Fail-Closed)

- **Never Read or Commit Secrets**: Never read, print, or commit `.env` values. Declare all private variables in `src/env.ts` (`defineEnvVars`) and import exclusively from `$app/env/private`. Synthetic test fixtures MUST use RFC 2606 reserved domains (`cluster.example.invalid`, `sentry.example`) rather than `.mongodb.net` or live provider domains to avoid secret-scanning false positives.
- **Fail Closed in Production**: Production deployments MUST throw immediately when `AUTH_SESSION_SECRET` or `AUTH_ENCRYPTION_KEY` is missing, `< 32` characters, equal to each other, or uses `.env.example` placeholder strings — never fall back to `ephemeralDevSecret` in production.

## 2. Distributed Anti-Cheat & Server-Authoritative Scoring

- **No Process-Local Anti-Cheat State**: Do NOT rely on in-memory `Set`/`Map` structures (`consumedRunIds`) for single-use replay protection on serverless platforms. Persist consumed `runId`s atomically in MongoDB/Redis with TTL.
- **Bind Run Claims & Tight Physics Bounds**: Bind `userId`, `gameSlug`, and `boardKey` (where applicable) into `runToken` claims, validate physical duration/speed bounds plus deterministic input/replay checks for ranked runs, and compute medals/points server-side.
- **Protect `PUT /api/games/[slug]/state`**: Never allow arbitrary client JSON synced via `/state` to forge competitive medals or server-authoritative ranked unlocks.

## 3. Authentication, Sessions & Authorization

- **Async Password Hashing & Cookie Flags**: Use asynchronous `crypto.scrypt` (`N >= 16384`), and keep `httpOnly: true`, `sameSite: 'lax'`, `path: '/'`, and `secure: true` in production.
- **OAuth Account Linking Guard**: Never auto-link Google OAuth onto an existing local account by email unless `existingUser.emailVerified === true`.
- **Strict Redirect Validation**: Reject open-redirect paths containing `//`, `\`, schemes, or control characters (`!/^\/[/\\]/.test(next)`).

## 4. OWASP Validation, Security Headers & Rate Limiting

- **NoSQL & Payload Discipline**: Parse all JSON payloads through strict allowlists/type guards (never spread raw `request.json()` into Mongo filters or `$set`), strip `$`/`__proto__` keys, and cap request payload sizes.
- **Rate Limiting & Bot Protection**: Enforce distributed rate limits (and Turnstile/CAPTCHA on public forms) across `/api/auth/*`, `/api/support`, and `/api/games/[slug]/*`.
- **Security Headers & Error Hygiene**: Emit strict `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and HTTPS `Strict-Transport-Security` in `hooks.server.ts`, plus `Cache-Control: no-store` on `/api/health`, `/api/account/export`, and `/api/telemetry/game`. Never expose stack traces, `.env` instructions, or un-scrubbed PII/tokens in client-facing responses or logs (`reportServerError` / `SENTRY_DSN`).

## 5. Privacy Compliance, COPPA `13+` & Runtime Kill-Switches

- **COPPA `13+` & Explicit Terms Consent**: Enforce `ageConfirmed === true` and `termsAccepted === true` server-side in `registerLocalUser` and new-user `authenticateGoogleProfile`, recording `ageConfirmedAt`/`termsAcceptedAt` and routing under-13 players strictly to ephemeral Guest mode.
- **Data Portability & Erasure**: Keep `exportAccountData` and `deleteAccountCascade` (`src/lib/server/repositories/mongo-account-repository.ts`) plus logout score-outbox/replay purge (`client-auth.svelte.ts`) synchronized whenever adding user-owned fields or collections.
- **Runtime Kill-Switch & Cookieless Telemetry**: Gate game pages (`src/routes/games/+layout.server.ts`) and `/api/games/[slug]/*` endpoints with `resolveAvailableGamePlugin` (`DISABLED_GAMES` / cached `game_flags` returning `503`), and keep `/api/telemetry/game` strictly cookieless without storing user IDs or IP addresses.
