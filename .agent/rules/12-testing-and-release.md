---
trigger: model_decision
description: Mandatory verification gates, ?perf=1 leak checks, mobile/touch E2E tests, and memory updates before finishing.
---

# 12 — Testing & Release Definition of Done

Never mark a task or game complete until **every** applicable gate passes **after your final edit**:

1. **Full Static & Unit Gate**:
   - `npm run format && npm run verify` (`svelte-check`, `prettier --check`, `eslint` with zero errors & warnings, `vitest run` passing cleanly, `vite build` with zero >500 kB chunk warnings).
   - Confirm `.agent/` parity tests (`agent-hooks.test.ts`, `client-registry.test.ts`, `audio-manifest.test.ts`).
2. **Playwright E2E & Stress Verification**:
   - `npm run test:e2e`:
     - Auth/Guest gate flow & ephemeral guest `sessionStorage` check across fresh context.
     - Real input gameplay, pause (`Escape`), restart, results modal, and clean exit to `/`.
     - Mobile (`390x844`) zero horizontal/vertical overflow and touch control checks.
     - `?perf=1` `PerfMonitor.svelte` + 5× enter/exit cycle (`/` ↔ `/games/<slug>`) with zero console/page errors or leaked GPU resources.
3. **Update Institutional Memory & Report Honestly**:
   - Record major architectural decisions in `.agent/memory/decisions.md` and non-obvious resolved bugs in `.agent/memory/known-issues.md`.
   - Report only exact observed commands, counts, and failures from the final post-edit run.
