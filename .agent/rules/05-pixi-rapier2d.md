---
trigger: model_decision
description: PixiJS v8 rendering and Rapier2D WASM physics rules for physics-heavy 2D games.
---

# 05 — PixiJS + Rapier2D Standards _(`pixi.js` + `@dimforge/rapier2d-compat` Installed)_

> **CSP & Lazy Chunk Rules (`vite.config.ts`):** Keep `'wasm-unsafe-eval'` in `csp.directives['script-src']` for `@dimforge/rapier2d-compat` WASM initialization and import `'pixi.js/unsafe-eval'` before creating `new Application()` so PixiJS shader uniform evaluators do not require JS `'unsafe-eval'`. Isolate `vendor-rapier2d` in `codeSplitting.groups`, and do NOT add a manual `vendor-pixi` bucket or `maxSize` split to `pixi.js` (Rolldown would otherwise hoist `vite/preload-helper` into Pixi and leak PixiJS onto `/`, or break `class extends` across circular chunks).

Use PixiJS v8 where 2D rendering needs it. Shooter and Nebula Dash run pure TypeScript simulation. Skyhook uses Rapier2D for physics.

- **Singleton WASM Initialization**: Load Rapier2D WASM once per session asynchronously inside `init()` via `loadAssetBatch` (`src/lib/platform/assets/asset-loader.ts`) with a visible loading indicator; never block initial Hub load.
- **Imperative `PlayableGame` Reactivity**: Call `ctx.notifyStateChange?.()` whenever phase or mute state changes in non-Svelte runtimes so `GameShell` toolbar buttons and `P`/`R`/`M` shortcuts stay live.
- **Fixed-Step Synchronization**: Step `world.step()` strictly at `FIXED_DT = 1 / 60` inside `FixedStepAccumulator`, keep entity transforms in pure TS structures for interpolation, and copy poses to Pixi sprites/containers during `render(alpha)`.
- **Batching & Sprites**: Use texture atlases/spritesheets (`PIXI.Spritesheet`), pooled `ParticleContainer` or sprite pools for bullets/debris, and Pixi additive blending (`blendMode = 'add'`) sparingly for glow effects.
- Apply [the shared HiDPI policy](./04-canvas2d.md) to Pixi renderer resolution and resize it on layout and orientation changes.
- **Renderer ownership.** Record successful app initialization before starting further asset work. On failure, cancellation, or exit, stop producers, detach listeners and stage children, and dispose each owned resource once. Call `world.free()` for an owned Rapier2D world.
- **Destroy options.** Pass `{ removeView: true }` to remove the canvas. Release global Pixi resources only when no other live or initializing app needs them. Where sprites reference a shared texture bank, destroy the scene children with texture disposal off and release the owned bank at its own boundary.
- **Ticker and context ownership.** Coordinate shared/system ticker state through one lifecycle owner. On actual context loss, stop the loop and audio and clear held inputs. Paint a stable frame on restore and preserve the paused state until the player resumes. Verify an abort after renderer creation and context loss in active play using [the performance audit](../skills/performance-audit/SKILL.md).
