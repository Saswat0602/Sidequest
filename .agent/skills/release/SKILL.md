---
name: release
description: >-
  Slash workflow (/release) running pre-release checks, static/manifest/registry parity, chunk size audit,
  full Playwright E2E + 5x leak stress cycle, and walkthrough/memory updates.
---

# `/release` Workflow

1. Read `.agent/rules/12-testing-and-release.md`.
2. Verify zero leftover debug code, zero `any`/`@ts-ignore`/`eslint-disable`, and zero tracked files under `dev/`.
3. Format changed files and run `npm run verify` (or `npm run verify:full` for dependency & full release sign-off), confirming manifest, registry, sitemap/SEO, `ASSET_LICENSES.md`, anti-cheat, and agent hook unit tests pass.
4. Run `npm run test:e2e`, check `/api/health` readiness and `/sitemap.xml` / absolute OG tags, and log the applicable targeted checks from [rule 12](../../rules/12-testing-and-release.md). Use [the performance audit](../performance-audit/SKILL.md) for cold transfers and measured lifecycle checks. Treat unmeasured heap or GPU cleanup as unverified.
5. Run the live database, authenticated browser, or migration checks specified by [rule 12](../../rules/12-testing-and-release.md) for the release. Use an explicit disposable test database and apply production migrations through the same command verified on fixtures. Record test counts, existing bundle warnings, and skipped checks.
6. Update the [audit tracker](../../../audit/side-quest-40-game-readiness.md), task checklist, and memory entries that apply to the release.
