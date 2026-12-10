---
name: performance-audit
description: >-
  Verify Side Quest frame pacing, allocations, cold-load requests, mobile DPR, and resource teardown
  when adding a game or investigating performance and route-transition regressions.
---

# Performance & Memory Audit

Use this skill whenever FPS drops below 60, draw calls climb, or entering/exiting a game leaks memory.

## Steps

1. **Inspect Live `?perf=1` Telemetry**:
   - Open `/games/<slug>?perf=1` (`PerfMonitor.svelte`) and inspect FPS, frame ms (`<= 16.6 ms`), JS heap MB, and WebGL `DC / G / T` (draw calls, geometries, textures).
2. **Audit Hot Paths (`update(dt)` / `render(alpha)`)**:
   - Grep `src/lib/games/<slug>/` for object literals `{}`, array literals `[]`, `new THREE.Vector3`, `.map(`, `.filter(`, or spread `{...}` inside `step`/`update`/`render` callbacks. Move all scratch structs outside the loop or use `.agent/templates/object-pool.ts`.
   - Confirm reactive `.svelte.ts` UI state updates are throttled (~20 Hz) rather than mutating DOM every frame.
3. **Audit GPU & Asset Budget**:
   - Emulate a DPR 3 mobile viewport in portrait and landscape. Measure backing pixels divided by CSS pixels and confirm the 1.5 mobile cap. Check the desktop cap of 2 independently.
   - Verify 3D scenery/particles use `InstancedMesh` or merged static geometry and shadow maps `<= 1024x1024`.
   - Confirm shader warm-up (`renderer.compile(scene, camera)`) runs during initialization. Use fresh browser contexts and a production preview to record the Hub and each tested game through first play. Compare total transfer and requested modules and audio against [rule 11](../../rules/11-assets.md).
4. **5× Enter/Exit Leak Check**:
   - Use the Hub test as a navigation smoke check. Separately collect a warmed-up Hub baseline and sample heap and live resources across five SPA enter/exit cycles. For WebGL, also repeat track or level swaps where applicable and inspect geometry, texture, instance-buffer, and shadow-target ownership.
   - Record how resource release was measured. A fresh renderer's `getInfo()` counts can describe the new mount but cannot establish release for the previous one. Report unavailable measurements separately from observed failures.
