---
trigger: model_decision
description: Strict TypeScript discipline, SvelteKit 3 API conventions, size/complexity caps, and ESLint rules.
---

# 09 — Code Quality & TypeScript

- **Zero `any` Policy**: Never write `any`, `@ts-ignore`, `@ts-nocheck`, or `eslint-disable`. Use strict interfaces, generics, discriminated unions, or `unknown` + type guards.
- **SvelteKit 3 Correctness**:
  - Import `Handle` from `'@sveltejs/kit/hooks'` (NOT `'@sveltejs/kit'`).
  - Import private env from `'$app/env/private'` defined in `src/env.ts` (NOT `'$env/dynamic/private'`).
  - Use `$app/state` (not deprecated `$app/stores`) and avoid `$app/environment` (use `typeof window !== 'undefined'`).
  - In `+server.ts`, return `new Response(null, { status: 302, headers: { Location } })` instead of `throw redirect(...)`.
- **Size & Complexity Caps**: Keep standard modules concise (< 300–500 lines), functions <= 75 lines, nesting <= 3 levels, and extract repeated logic rather than duplicating across games or handlers.
- **Typed Path Aliases**: Use `#lib/...` for all cross-module imports under `src/lib/`.
