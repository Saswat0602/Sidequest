---
trigger: model_decision
description: Strict TypeScript discipline, SvelteKit 3 API conventions, size/complexity caps, and ESLint rules.
---

# 09 — Code Quality & TypeScript

- **Zero `any` Policy**: Never write `any`, `@ts-ignore`, `@ts-nocheck`, or `eslint-disable`. Use strict interfaces, generics, discriminated unions, or `unknown` + type guards.
- **SvelteKit 3 Correctness**:
  - Import `Handle`, `HandleServerError`, and `HandleClientError` (using `{ kind, error, event }`) from `'@sveltejs/kit/hooks'` (NOT `'@sveltejs/kit'`).
  - Import private env from `'$app/env/private'` defined in `src/env.ts` (NOT `'$env/dynamic/private'`).
  - Keep `src/lib/server/games/registry.ts` free of `$app/env/private` or MongoDB imports (`availability.ts` handles runtime flags) so pure catalog parity unit tests run without SvelteKit env mocks.
  - Use `$app/state` (not deprecated `$app/stores`) and avoid `$app/environment` (use `typeof window !== 'undefined'`).
  - In `+server.ts`, return `new Response(null, { status: 302, headers: { Location } })` instead of `throw redirect(...)`.
- **PII-Scrubbed Error Logging**: Sanitize unhandled server/client errors via `scrubSensitiveText` / `reportServerError` (`src/lib/platform/observability/error-sanitizer.ts`, `src/lib/server/observability/error-reporter.ts`); never emit raw secrets, tokens, connection URIs, or emails to console logs.
- **Size & Complexity Caps**: Keep standard modules concise (< 300–500 lines), functions <= 75 lines, nesting <= 3 levels, and extract repeated logic rather than duplicating across games or handlers.
- **Typed Path Aliases**: Use `#lib/...` for all cross-module imports under `src/lib/`.
