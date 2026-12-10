---
trigger: model_decision
description: PixiJS v8 rendering and Rapier2D WASM physics rules for physics-heavy 2D games.
---

# 05 — PixiJS + Rapier2D Standards _([PLANNED — NOT INSTALLED])_

> **Status:** Neither `pixi.js` nor `@dimforge/rapier2d-compat` is currently installed in `package.json`. Do not import them without explicit `/add-dependency` approval, Vite Rolldown `codeSplitting` chunks, and WASM bundling verification.

Use PixiJS v8 + Rapier2D (`@dimforge/rapier2d-compat`) when approved for physics-driven 2D games (Angry Birds, Ragdoll Archer, Devil Door, Neon Blade, Shooter, Skyhook 2D).

- **Singleton WASM Initialization**: Load Rapier2D WASM once per session asynchronously inside `init()` with a visible loading indicator; never block initial Hub load.
- **Fixed-Step Synchronization**: Step `world.step()` strictly at `FIXED_DT = 1 / 60` inside `FixedStepAccumulator`, keep entity transforms in pure TS structures for interpolation, and copy poses to Pixi sprites/containers during `render(alpha)`.
- **Batching & Sprites**: Use texture atlases/spritesheets (`PIXI.Spritesheet`), pooled `ParticleContainer` or sprite pools for bullets/debris, and Pixi additive blending (`blendMode = 'add'`) sparingly for glow effects.
- Apply [the shared HiDPI policy](./04-canvas2d.md) to Pixi renderer resolution and resize it on layout and orientation changes.
- **Mandatory Disposal (`destroy()`)**:
  - Call `world.free()` on the Rapier2D world.
  - Call `app.destroy(true, { children: true, texture: true })` (passing `{ texture: false }` only for explicitly shared atlas caches).
