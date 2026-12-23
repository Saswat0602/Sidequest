# `.agent/` Index — Side Quest

Shared workspace intelligence for **Antigravity**, **Codex**, and **Claude Code**.

## Resume a phased task

Use the linked project checklist in `tasks/todo.md`. For multi-game polish run `node .agent/scripts/next-task.mjs tasks/multi-game-polish-todo.md`. For a new game follow [the new-game workflow](skills/new-game/SKILL.md). The command reads Markdown with level-two phases, level-three tasks and checkpoints, and standard unchecked boxes.

Keep one short handoff under the active heading with the last verified revision, changed paths, test results, blocker and next action. On resume compare against Git and read only the relevant rules, source and tests. Keep full logs outside the checklist. Resolve the first open checkpoint before moving forward.

## 1. Rules (`.agent/rules/`)

`00-core-behavior.md` uses `trigger: always_on`; rules `01`–`14` use `trigger: model_decision` so agents load only what the current task touches:

| Rule File                                                                      | Scope / When to Read                                                                      |
| :----------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------- |
| [00-core-behavior.md](./rules/00-core-behavior.md)                             | **Always read**: Approved engines, behavior rules, zero `any`, Day/Night restraint        |
| [01-tech-stack-and-architecture.md](./rules/01-tech-stack-and-architecture.md) | Game isolation, pure simulation boundary, `GameShell`, `PlayableGame`, registry parity    |
| [02-game-loop-and-lifecycle.md](./rules/02-game-loop-and-lifecycle.md)         | `FIXED_DT = 1/60`, RAF only, `visibilitychange` blur pause, input poll, `destroy()`       |
| [03-performance-and-memory.md](./rules/03-performance-and-memory.md)           | `16.6 ms` frame budget, zero-GC hot paths, object pooling, DOM avoidance, leak checks     |
| [04-canvas2d.md](./rules/04-canvas2d.md)                                       | Desktop and mobile DPR caps, resize, path batching, offscreen surfaces                    |
| [05-pixi-rapier2d.md](./rules/05-pixi-rapier2d.md)                             | PixiJS v8 app ownership, context recovery, Rapier2D WASM lifecycle, and `world.free()`    |
| [06-threejs.md](./rules/06-threejs.md)                                         | Three.js resizing, shader warm-up, instancing, chunking, GPU ownership                    |
| [07-svelte-ui.md](./rules/07-svelte-ui.md)                                     | Svelte 5 Runes, ~20 Hz HUD bridge, Night default, flat hairline UI, `blur()`, WebGL alert |
| [08-input-audio-mobile.md](./rules/08-input-audio-mobile.md)                   | Play-surface defaults, actual touch, background audio, first play, accessibility          |
| [09-code-quality-typescript.md](./rules/09-code-quality-typescript.md)         | Zero `any`, SvelteKit 3 API rules, complexity caps, `#lib/` aliases                       |
| [10-security-and-scores.md](./rules/10-security-and-scores.md)                 | Guest isolation, storage fallback, schema versions, score integrity                       |
| [11-assets.md](./rules/11-assets.md)                                           | `static/audio/` runtime manifest, WebP/AVIF & Draco `.glb` budgets, untracked `dev/`      |
| [12-testing-and-release.md](./rules/12-testing-and-release.md)                 | Mandatory `verify` + Playwright + `?perf=1` leak checks + memory logging                  |
| [13-database-serverless.md](./rules/13-database-serverless.md)                 | Serverless MongoDB pooling, zero runtime DDL, 40-game schemas, OCC, TTL & retention       |
| [14-security-and-secrets.md](./rules/14-security-and-secrets.md)               | Fail-closed prod secrets, distributed anti-cheat, OAuth guards, CSP, rate limiting        |

## 2. Skills & Slash Workflows (`.agent/skills/`)

_(Note: Antigravity 2.0 unifies legacy `workflows/*.md` and `skills/*/SKILL.md` into Skills, supporting both automatic relevance discovery and direct `/<name>` slash invocation.)_

- [new-game/SKILL.md](./skills/new-game/SKILL.md) (`/new-game`) — End-to-end game creation orchestrator
- [fix-bug/SKILL.md](./skills/fix-bug/SKILL.md) (`/fix-bug`) — Root-cause reproduction, fix, regression test & memory log
- [release/SKILL.md](./skills/release/SKILL.md) (`/release`) — Full pre-release quality, parity & leak audit
- [add-sidequest-game/SKILL.md](./skills/add-sidequest-game/SKILL.md) — Detailed 4-touchpoint game wiring runbook
- [integrate-game-audio/SKILL.md](./skills/integrate-game-audio/SKILL.md) — `static/audio/` + `platformAudio` SFX/BGM/loop integration
- [performance-audit/SKILL.md](./skills/performance-audit/SKILL.md) — `?perf=1`, GPU draw calls & 5× leak stress audit
- [fix-jitter-lag/SKILL.md](./skills/fix-jitter-lag/SKILL.md) — Eliminate stutter, aliasing & variable-dt jitter
- [add-dependency/SKILL.md](./skills/add-dependency/SKILL.md) — Dependency approval & chunking process
- [optimize-assets/SKILL.md](./skills/optimize-assets/SKILL.md) — `.ogg`, WebP/AVIF, and Draco `.glb` compression

## 3. Code Templates (`.agent/templates/`)

- [fixed-loop.ts](./templates/fixed-loop.ts) — Fixed-timestep `FixedStepAccumulator` + `visibilitychange` loop
- [object-pool.ts](./templates/object-pool.ts) — Zero-GC fixed-capacity object pool
- [game-module.ts](./templates/game-module.ts) — Starter `PlayableGame` lifecycle implementation for `GameShell`. Copy alongside the fixed-loop template.

## 4. Institutional Memory (`.agent/memory/`)

- [decisions.md](./memory/decisions.md) — Architecture choices and rationale
- [known-issues.md](./memory/known-issues.md) — Resolved pitfalls and open runtime findings

## 5. Lifecycle Hooks (`.agent/hooks.json`)

- `PreToolUse` (`.agent/scripts/pre-tool-guard.mjs`) — Blocks `any`/`@ts-ignore`/`eslint-disable`, blocks React/R3F/Phaser imports, blocks `setInterval` gameplay loops, blocks `localStorage` guest leaks, blocks rendering/DOM/network inside pure sim and env/DB imports inside static `registry.ts`, blocks `git add dev/`, and prompts on dependency installs, `.env` edits, or reading `.env` secrets.
- `PostToolUse` (`.agent/scripts/post-tool-audit.mjs`) — Flags suspicious paths, `$env/dynamic/private` imports, runtime `createIndex(` DDL inside `src/`, RAF and listener cleanup, literal DPR limits, capability-only touch UI, and missing renderer disposal. These source checks are advisory. Use the release workflow to verify real browser behavior.
