---
name: fix-bug
description: >-
  Slash workflow (/fix-bug) for systematic root-cause debugging, reproduction, minimal surgical fix,
  regression test, memory update, and full verification.
---

# `/fix-bug` Workflow

1. **Check Context**: Read `.agent/memory/known-issues.md` and `.agent/rules/00-core-behavior.md`.
2. **Reproduce & Trace Root Cause**: Inspect failing tests, console/network output, or screenshots before guessing. Never patch symptoms blindly.
3. **Minimal Surgical Fix**: Keep edits local to the broken subsystem; apply `.agent/skills/fix-jitter-lag/SKILL.md` if frame-pacing/rendering related.
4. **Add Regression Guard**: Write a unit or Playwright regression test that fails without the fix and passes with it.
5. **Verify & Record**: Run `npm run format && npm run verify && npm run test:e2e`, and append non-obvious root causes to `.agent/memory/known-issues.md`.
