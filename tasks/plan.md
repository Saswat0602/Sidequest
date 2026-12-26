# Implementation Plan: Nebula Dash Overhaul

Source spec: [audit/nebula-dash-audit-and-redesign-spec.md](../audit/nebula-dash-audit-and-redesign-spec.md)

## Overview

Overhaul **Nebula Dash** (`src/lib/games/nebula-dash/` plus its server plugin and single catalog entry) to eliminate movement lag and MacBook M5 ProMotion frame-pacing stutter, fix HUD/boss overlaps, achieve full visual and gameplay parity with the `Sky Shooter Complete SVG Asset Kit` references, replace `"Cr"` / `"SCR"` with a balanced **Aether Shards (`◈ SHD`)** and **Salvage Alloy (`ALY`)** multi-run economy with server-verified banking, and redesign the cramped fleet modal into a full-viewport **Command Hangar Dashboard**.

All work stays strictly inside the Nebula-editable boundary; shared platform modules (`GameShell.svelte`, `loop.ts`, `pixi-host.ts`, `layout.css`, shared purchase routes) remain read-only.

## Architecture Decisions

- **Keep imperative PixiJS v8 + `FixedStepAccumulator` (`FIXED_DT = 1/60`)**: Optimize the existing renderer (1–2 `PIXI.Spritesheet` atlases, pooled sprites instead of per-frame `Graphics.clear()`, single RAF loop, no `backdrop-blur` over live WebGL) instead of switching engines.
- **No modifications to shared `PixiHost` or purchase API routes**: Disable the redundant `Ticker.system` loop from `nebula-game.ts` by omitting `scene?.setTickerActive(true)`, and normalize `"Credits"` → `"Aether Shards"` inside `nebula-economy-bridge.ts`.
- **Vector parity without `<filter>` or external fonts**: Upgrade `MK-I..VI` and `boss_01..04` SVGs from `Kit.html`/`Kit1.html` (desaturated, zero `<filter>` tags) and convert the 6 embedded `Orbitron` `<text>` labels into pure `<path>` glyphs for strict CSP compliance.
- **Platform-aligned Command Hangar (Option A default)**: Use flat `1px` `--ka-*` hairlines (`lg:border-r`, `border-t`, `divide-y`), Day/Night parity via `--ka-*` tokens, `teal` primary CTA (`#136f75` / `#68c3c9`), muted `FLEET_SHIPS[id].accent` 2 px identity bars, and amber `#d49a4c` for `SHD`—letting the live PixiJS deep-space canvas provide sci-fi depth without violating `AGENTS.md` / `07-svelte-ui.md`.
- **Anti-farm & Endless-clamped economy**: Gate `PerformanceBonus` on `durationMs >= 20_000`, `score >= 500`, and `(kills >= 5 || bossesDefeated > 0)`. Keep ranked leaderboard floor at `NEBULA_MIN_RUN_DURATION_MS = 10_000`. Clamp `bankedCrystals` and `unbankedCrystals` consistently under the `60` total cap so `bankedCrystals + unbankedCrystals === starCrystalsCollected` always holds.
- **Modular imperative DOM**: Construct all Hangar/Armory UI with `document.createElement` + `textContent` (zero dynamic `innerHTML`), preserving existing `data-testid` hooks and keeping files `< 350` lines.

## Task List

Tasks and checkpoints are tracked in [`tasks/todo.md`](./todo.md):

- **Phase 1: Controls, Frame Pacing & Zero-GC Hot Path (P0/P1 Lag Fixes)** — Tasks 1–3
- **Phase 2: Texture Atlasing, Sprite VFX & HUD Safe Zones** — Tasks 4–7
- **Phase 3: SVG Asset Kit Fidelity & Full Gameplay Parity** — Tasks 8–10
- **Phase 4: Aether Shards (`SHD`) Economy, Banking & Anti-Cheat** — Tasks 11–13
- **Phase 5: Command Hangar Dashboard & Final Verification** — Tasks 14–16

## Risks and Mitigations

| Risk | Impact | Mitigation |
| :--- | :---: | :--- |
| Fast pointer pursuit (`2100 px/s`) causes bullet/enemy tunneling | High | Add swept segment-vs-circle collision check in `combat.ts` in the same task as raising `MAX_POINTER_PURSUIT_SPEED`. |
| Packing SVGs into 1–2 `2048×2048` atlases overflows or blurs on Retina (`dpr = 2`) | High | Pack at `padding: 4`, `resolution: 2` with explicit overflow check to split into a second atlas sheet before uploading; keep alias keys pointing to the same UV frame. |
| Removing `Graphics.clear()` breaks boss turret or shield visual clarity | Medium | Replace with dedicated pooled sprites (`env_boss_turret`, `vfx_shield_dome`, `vfx_emp_ring`, `env_laser_telegraph`) verified visually in Playwright screenshots. |
| Economy formula / crystal cap change breaks existing server anti-cheat tests | High | Update `rules.ts`, `save.ts`, `nebula-dash-plugin.ts`, and `tests/unit/server/nebula-dash-plugin.test.ts` atomically within Phase 4. |
| Hangar redesign breaks existing E2E selectors (`data-testid`) | Medium | Preserve all documented `data-testid` hooks (`nebula-menu-overlay`, `nebula-ship-<id>`, `nebula-bay-toggle-<id>`, `nebula-unlock-<id>`, `nebula-skin-<id>`, `nebula-open-armory`, `nebula-armory-overlay`, `nebula-armory-buy-<id>`, `nebula-diff-<id>`, `nebula-daily-toggle`, `nebula-boss-rush-toggle`, `nebula-deploy-btn`). |
| Existing `nebula-dash` tests enforce old caps (`moved <= 14`, `270 Cr`, `topPad = 48`) | Medium | Update affected unit assertions alongside each phase and update E2E assertions in Phase 5 before running full `verify:game -- nebula-dash`. |

## Open Questions

1. **Hangar Aesthetic Exception**: Proceed with **Option A** (rule-compliant matte `--ka-*` hairlines + transparent stage over live PixiJS space backdrop), or request **Option B** (scoped subtle sci-fi reticle corner brackets on the ship showcase viewport only)? *(Defaulting to Option A unless specified otherwise.)*
2. **Desktop Mouse Steering**: Keep click-and-drag steering (now zero-drag at `2100 px/s`) or also support passive hover steering toggle? *(Defaulting to keeping click-and-drag + touch drag so cursor movement outside the canvas or clicking HUD never jerks the ship.)*
