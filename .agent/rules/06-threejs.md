---
trigger: model_decision
description: Three.js WebGL rendering, shader warm-up, instancing, chunk splitting, mobile quality, and strict GPU disposal.
---

# 06 — Three.js 3D Standards

Use Vanilla Three.js (already installed) for all 3D simulations (Kerb Racing, Space Dash 3D, Fighter Jet, Skyhook 3D).

- **DPR, Lighting & Shadows**:
  - Apply [the shared HiDPI policy](./04-canvas2d.md) when setting renderer pixel ratio, including the mobile limit and resize behavior.
  - Keep lights minimal (1 hemisphere + 1 directional key light); cap shadow maps at `<= 1024x1024` and allow disabling shadows or lowering fidelity on mobile / `low` quality presets.
- **Minimal Draw Calls**: Merge static environment geometry, share materials/geometries across instances, use `THREE.InstancedMesh` pools for scenery, particles, skid marks, clouds, and projectiles, and enable frustum culling / LOD on large worlds.
- **Eliminate First-Frame Stutter**: Pre-warm shaders (`renderer.compile(scene, camera)`) after mounting track/level meshes before active countdown/play begins.
- **Bundle & Code Splitting**: Keep `three` isolated cleanly behind Vite Rolldown `codeSplitting` (`vite.config.ts`) and dynamic `() => import(...)` in `client-registry.ts` so the Hub & 2D games never download WebGL libraries.
- **Strict GPU disposal** — Dispose owned geometries, materials, textures, instance buffers (`InstancedMesh.dispose()`), and render targets, including shadow targets. Release track-owned resources on track swap and dispose renderer-owned resources and the renderer at unmount.
