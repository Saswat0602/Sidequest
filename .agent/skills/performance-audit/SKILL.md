---
name: performance-audit
description: >-
  Audit frame time, draw calls, GC allocations, shader compilation, and WebGL/Canvas memory leaks
  across a Side Quest game using ?perf=1 telemetry and hot-path inspection.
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
   - Confirm `Math.min(window.devicePixelRatio || 1, 2)`.
   - Verify 3D scenery/particles use `InstancedMesh` or merged static geometry and shadow maps `<= 1024x1024`.
   - Confirm shader pre-warming (`renderer.compile(scene, camera)`) runs during initial mount rather than on first frame.
4. **5× Enter/Exit Leak Check**:
   - Run Playwright stress cycle (`tests/e2e/hub.spec.ts`) navigating `/` ↔ `/games/<slug>` 5 times and confirm zero console/page errors and baseline `G` / `T` counts in `viewport.getInfo()`.
