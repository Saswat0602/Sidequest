---
trigger: model_decision
description: HTML5 Canvas 2D rendering, HiDPI scaling, state batching, and zero-allocation draw loops.
---

# 04 — HTML5 Canvas 2D Standards

Use HTML5 `<canvas>` 2D for lightweight classic arcade titles (Ping Pong, Neon Dash, Pac-Man, Tetris, Snake, Air Hockey, Tron).

- **HiDPI sizing** — Use [the shared canvas viewport](../../src/lib/platform/display/canvas-viewport.ts) or the same cap policy. Set the desktop limit to 2 and the mobile limit to 1.5, or 1 for a lower quality preset. Recompute backing size on layout resize and orientation changes. Keep resolution budgeting independent of touch-control visibility.
- **Batch Draw Operations**: Group fills/strokes by color/material (`beginPath()` per batch), pre-render static tile grids or backgrounds onto offscreen `<canvas>` surfaces, and cache gradients outside the render loop.
- **Zero Per-Frame Garbage**: Reuse color strings, sprite rect lookups, and camera transform values; never create `Path2D` or `CanvasGradient` inside the 60 FPS draw tick.
- **Pause and blur** — Follow [the lifecycle rules](./02-game-loop-and-lifecycle.md). Present pause overlays in the UI without requiring an active game loop.
