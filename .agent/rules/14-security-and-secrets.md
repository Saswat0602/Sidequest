---
trigger: model_decision
description: Production secret fail-closed validation, distributed anti-cheat, OAuth guards, OWASP validation, CSP/headers, and rate limiting.
---

# 14 — Security, Anti-Cheat & Serverless Secrets

Applies to `src/env.ts`, `src/hooks.server.ts`, `src/lib/server/**`, `src/routes/api/**`, and client auth/score submission modules.

## 1. Secrets & Environment Hygiene (Fail-Closed)

- **Never Read or Commit Secrets**: Never read, print, or commit `.env` values. Declare all private variables in `src/env.ts` (`defineEnvVars`) and import exclusively from `$app/env/private`.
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
- **Security Headers & Error Hygiene**: Emit strict `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and HTTPS `Strict-Transport-Security` in `hooks.server.ts`. Never expose stack traces or `.env` configuration instructions in client-facing responses.
