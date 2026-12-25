---
trigger: model_decision
description: Mandatory verification gates, ?perf=1 leak checks, mobile/touch E2E tests, and memory updates before finishing.
---

# 12 — Testing & Release Definition of Done

Never mark a task or game complete until **every** applicable gate passes **after your final edit**:

1. **Scoped Game vs. Platform Verification Gate**:
   - **When working on a single game** (scaling to 20–40+ games): run **`npm run verify:game -- <slug>`** (scoped Prettier, ESLint, Vitest `tests/unit/<slug>/` + `<slug>-plugin.test.ts`, and Chromium Playwright `tests/e2e/<slug>/` + `check:chunks`). Add `--all-browsers` and/or `--with-hub` at main phase checkpoints. Do NOT re-run all unrelated games' E2E suites during single-game iteration.
   - **When changing shared platform/auth/DB/layout code or cutting a release**: run `npm run verify` / `npm run verify:full` (and `verify:release` with `TEST_MONGODB_URI` for DB/auth/transaction changes). Treat a new chunk-size warning as a regression and record existing warnings separately.
   - Confirm `.agent/`, catalog, SEO, and asset ledger parity tests (`agent-hooks.test.ts`, `client-registry.test.ts`, `audio-manifest.test.ts`, `sitemap-and-seo.test.ts`) whenever touching registries, hooks, audio manifests, or routes.
2. **Playwright E2E & Operational Checks**:
   - Use `npm run verify:game -- <slug> --all-browsers` for single-game checkpoints and `npm run test:e2e` for platform-wide/release sweeps covering auth/guest entry, ephemeral guest saves, real input, pause with `P`, restart, results, mobile controls, clean exit to `/`, `/api/health` readiness, and `/sitemap.xml` / absolute OG tags.
   - For a new game or a change to input or rendering, check play-surface default behavior, touch on a fine-pointer device, and effective canvas DPR in portrait (390 × 844) and landscape.
   - For a new game or changes to shared loading or lifecycle, follow [the performance audit](../skills/performance-audit/SKILL.md). Capture cold requests and collect heap and live resource counts through five SPA enter/exit cycles. A console/page-error smoke test alone leaves the memory check open.
   - For lifecycle changes, inject a failure after the first successful frame and during resize. Leave during asset initialization, then let the old mount resolve after its replacement. Verify recovery UI, controls, and resource counts after exit.
   - For persistence, auth, and schema changes, run `npm run test:integration` and authenticated browser coverage with an explicit `TEST_MONGODB_URI` and a disposable test database. Clear ordinary app DB settings for guest-only runs. Test the shipped migration command and recovery from failed or duplicate writes when those paths change. Transaction recovery requires a replica set or sharded test deployment.
   - For audio changes, delay a game cue until after exit and check that it stays silent and uncached. Check explicit pause/resume, background silence, and gesture recovery in WebKit when available.
   - For storage changes, test denied storage getters, quota errors, relevant IndexedDB failure paths, old save formats, remount, and guest/account isolation.
3. **Update Institutional Memory & Report Honestly**:
   - Record major architectural decisions in `.agent/memory/decisions.md` and non-obvious resolved bugs in `.agent/memory/known-issues.md`.
   - Report exact observed commands, counts, failures, and any browser or hardware checks still unverified.
