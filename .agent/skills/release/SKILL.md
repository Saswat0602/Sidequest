---
name: release
description: >-
  Slash workflow (/release) running pre-release checks, static/manifest/registry parity, chunk size audit,
  full Playwright E2E + 5x leak stress cycle, and walkthrough/memory updates.
---

# `/release` Workflow

1. Read `.agent/rules/12-testing-and-release.md`.
2. Verify zero leftover debug code, zero `any`/`@ts-ignore`/`eslint-disable`, and zero tracked files under `dev/`.
3. Run `npm run format && npm run verify` (`svelte-check`, Prettier, ESLint, all Vitest unit suites including `audio-manifest.test.ts`, `client-registry.test.ts`, `anti-cheat.test.ts`, `agent-hooks.test.ts`, and `vite build` confirming zero >500 kB chunk warnings).
4. Run `npm run test:e2e` confirming all Hub, per-game, mobile viewport, and 5× leak stress tests pass.
5. Update `tasks/todo.md` / `.agent/memory/` cleanly and report exact verified test counts.
