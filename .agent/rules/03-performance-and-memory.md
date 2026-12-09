---
trigger: model_decision
description: 16.6 ms frame budget, zero-GC hot loops, object pooling, DOM avoidance, and worker offloading.
---

# 03 — Performance & Memory Discipline

## 16.6 ms Frame Budget (60 FPS Floor)

- Profile before tuning (`?perf=1` `PerfMonitor.svelte`, Chrome DevTools Performance & Memory tabs, Spector.js).
- **Zero Per-Frame Allocations in Hot Loops**:
  - Inside `update(dt)` or `render(alpha)`, NEVER use `new` objects/arrays/`Vector3`, object/array literals (`{}` / `[]`), spread syntax (`{...}`), `.map()`, `.filter()`, or `JSON.parse`.
  - Pre-allocate scratch vectors, `Float64Array` tables, and fixed-capacity object pools (see `.agent/templates/object-pool.ts`) for bullets, particles, skids, sparks, and enemies.
  - Keep separate interpolation scratch structs for player vs. AI/entities (never overwrite player state in an AI loop).
- **Keep the DOM Out of the 60 Hz Loop**:
  - Draw fast gauges on canvas or throttle Svelte HUD state syncs (~20 Hz), updating DOM only when displayed values change. Zero forced DOM layout reads inside RAF.
- **Offload Heavy Work**: Move expensive terrain generation, AI pathfinding grids, or heavy WASM steps off the main thread cleanly if profiling approaches `16.6 ms`.
- **Leak Check**: Navigating `/` ↔ `/games/<slug>` 5 times consecutively must return heap, geometries, and textures back to baseline.
