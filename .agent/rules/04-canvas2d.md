---
trigger: model_decision
description: HTML5 Canvas 2D rendering, HiDPI scaling, state batching, and zero-allocation draw loops.
---

# 04 — HTML5 Canvas 2D Standards

Use HTML5 `<canvas>` 2D for lightweight classic arcade titles (Ping Pong, Neon Dash, Pac-Man, Tetris, Snake, Air Hockey, Tron).

- **HiDPI Sizing**: Scale backing canvas pixels using `Math.min(window.devicePixelRatio || 1, 2)` and sync cleanly on `ResizeObserver` / window resize cleanly.
- **Batch Draw Operations**: Group fills/strokes by color/material (`beginPath()` per batch), pre-render static tile grids or backgrounds onto offscreen `<canvas>` surfaces, and cache gradients outside the render loop.
- **Zero Per-Frame Garbage**: Reuse color strings, sprite rect lookups, and camera transform values; never create `Path2D` or `CanvasGradient` inside the 60 FPS draw tick.
- **Pause/Blur Cleanly**: Expose `paused` clearly to pause RAF simulation accumulation cleanly while still rendering crisp pause overlays.
