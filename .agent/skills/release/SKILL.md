---
name: release
description: >-
  Slash workflow (/release) running pre-release checks, static/manifest/registry parity, chunk size audit,
  full Playwright E2E + 5x leak stress cycle, and walkthrough/memory updates.
---

# `/release` Workflow

1. Read `.agent/rules/12-testing-and-release.md`.
2. Verify zero leftover debug code, zero `any`/`@ts-ignore`/`eslint-disable`, and zero tracked files under `dev/`.
3. Format changed files and run `npm run verify`, including the manifest, registry, anti-cheat, and agent hook unit tests.
4. Run `npm run test:e2e` and log the applicable targeted checks from [rule 12](../../rules/12-testing-and-release.md). Use [the performance audit](../performance-audit/SKILL.md) for cold transfers and measured lifecycle checks. Treat unmeasured heap or GPU cleanup as unverified.
5. Update the task and memory entries relevant to the release. Report exact test counts and any targeted checks still open.
