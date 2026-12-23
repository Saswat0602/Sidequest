# Game delivery checklist for <slug>

Replace placeholders and add feature-specific tasks before use. Keep one checklist per project. Run `npm run verify` after each task and apply `.agent/rules/12-testing-and-release.md` for changed paths. Add evidence under each heading before checking it off.

## Phase 1 — Playable foundation

### Task 1.1 — Define the game contract

- [ ] Record the core action, win/loss condition, intended session length, controls, renderer and accessibility options.
- [ ] List modes and stable board IDs, which are unranked, supported verification method, bounded save schema and compatibility fixtures. Identify relevant source paths and tests.

### Task 1.2 — Build one playable round

- [ ] Test deterministic input, pause, restart and results. Compare fixed-step outcomes at 60/120/144 Hz for real-time play.
- [ ] Wire catalog, lazy client, static plugin and audio together. Verify owner-scoped summaries and registry, SEO and asset tests. Keep public availability gated until ready.

### Checkpoint 1 — End-to-end round

- [ ] Verify Hub launch, real input, results, replay and exit in Playwright. Check cold requests and teardown. Record revision and results.

## Phase 2 — Content and resilience

### Task 2.1 — Extend the playable round

- [ ] Add one task per additional mechanic with a measurable player outcome, affected files, regression test and dependency.
- [ ] Verify valid and invalid board submissions, token races and no ranked traffic from unranked modes. Test old saves, offline retry and account switches where supported.

### Task 2.2 — Exercise interruptions

- [ ] Test cancellation during load, late completion after replacement, frame and resize faults, audio after exit, touch cancellation and renderer recovery where applicable.
- [ ] Inspect Day/Night desktop, portrait and landscape, controls, focus, reduced motion and DPR. Record five Hub exit measurements and long-session bounds.

### Checkpoint 2 — Release

- [ ] Run the release workflow, including applicable replica and authenticated checks. Record commands, commit, results, warnings, skipped hardware checks and evidence. Document lessons in project memory.
