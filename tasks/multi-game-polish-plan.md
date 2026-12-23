# Multi-game polish roadmap

This is feature work for six games followed by a seven-game review. The [32 readiness findings](../audit/side-quest-40-game-readiness.md) are closed. Preserve their regression tests. Keep the two open Kerb screenshot checks in [the main tracker](todo.md) until reviewed in 7.2.

## Resume

Run `node .agent/scripts/next-task.mjs tasks/multi-game-polish-todo.md` from the repository root. The [checklist](multi-game-polish-todo.md) owns progress. Read only the returned section, its phase row below, the matching rules, and relevant code and tests. Compare the handoff with `git status -sb` and the latest diff before resuming. Reuse evidence for unchanged work. Recheck affected gates if code, dependencies or test conditions changed.

## Order and scope

Each phase depends on the previous checkpoint. Within a task, implement the smallest playable change first, verify it, then extend the remaining content. Keep incomplete modes off public boards. Retain the existing engine and dependencies.

| Phase         | First change                                                                                                          | Regression to prevent                                                                                                                       |
| ------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 Shooter     | Start with Reactor from the two-arena baseline, then Courtyard. Add enemies before perks and HUD effects.             | Keep existing boards valid. Check spawn clearance, pool exhaustion and deterministic perk choices.                                          |
| 2 Neon Dash   | Prove one speed transition in a replay before authoring four stages. Then add practice and visuals.                   | Replace constant-speed duration assumptions for new stages. Preserve old replays and exercise the worker and browser with identical inputs. |
| 3 Skyhook     | Validate one hazard course, extend to three new courses, then anchors and ghosts.                                     | Reset physics on restart. Bound ghost samples by owner and course. Keep guest data in memory and trajectories out of synced saves.          |
| 4 Ping Pong   | Verify table contrast and controls before Cup progression and recap.                                                  | Keep Solo and Duo compatible. Default old saves safely. Keep Cup results separate from existing boards.                                     |
| 5 Nebula Dash | Characterize Campaign and Daily Op, extract simulation and modal code separately, then add Boss Rush.                 | Preserve seeded behavior and audio. Validate the new board separately.                                                                      |
| 6 Pac-Man     | Preserve existing default behavior and isolate optional settings before display changes.                              | Keep alternate results out of Classic saves and rankings. Verify layout reachability and accessibility.                                     |
| 7 Release     | Inspect cold Hub requests and release gates, then inspect 28 game/theme/viewport combinations plus named Kerb tracks. | Record actual evidence. Repeat affected checks after fixes. Keep untested devices explicit.                                                 |

## Shared acceptance criteria

- Apply [architecture](../.agent/rules/01-tech-stack-and-architecture.md) and [lifecycle](../.agent/rules/02-game-loop-and-lifecycle.md). Keep content in lazy game modules, use pooled render data, and target at most 450 lines per changed game module.
- For each ranked change, test catalog, client, plugin, board key, duration and invalid submissions together. Use replay verification where supported. Keep summary scores labeled accurately. Practice must never request a ranked token or submit a score.
- Follow [rule 12](../.agent/rules/12-testing-and-release.md) for every task. Run focused tests while iterating and `npm run verify` after the final edit. A passing superset covers its constituent commands on the same revision.
- At every game checkpoint run scoped Playwright, check Day/Night desktop and mobile input, cold loading and five Hub round trips with `?perf=1`. Compare live resources and heap after exits. Apply additional lifecycle, storage, audio and database checks when touched. Use only an explicit disposable test replica set for database tests.
- Record results, revision, skips and remaining blockers in the active section. Check items only with evidence. Keep a failed checkpoint open. Update project memory for durable decisions or pitfalls.
