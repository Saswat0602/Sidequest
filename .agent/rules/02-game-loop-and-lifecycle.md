---
trigger: model_decision
description: Fixed-timestep determinism, requestAnimationFrame lifecycle, blur/visibility pause, input polling, and destroy() cleanup.
---

# 02 — Game Loop & Lifecycle

## Deterministic Frame Pacing

- **Fixed Timestep + Render Interpolation**: Step gameplay logic and physics using `FixedStepAccumulator` (`FIXED_DT = 1 / 60`, clamped `MAX_FRAME_DT = 0.1` in `src/lib/platform/loop.ts`), then interpolate transforms by `alpha` (`0..1`) so motion is identical across 60 Hz, 120 Hz, and 144+ Hz monitors.
- **`requestAnimationFrame` Only**: Never use `setInterval` or `setTimeout` for gameplay ticks or countdown timers.
- **Pause on Tab Blur (`visibilitychange`)**: Automatically pause active gameplay, clear held input states, and reset the frame accumulator timestamp when `document.hidden` becomes true or `window` loses focus.
- **Single Buffered Input Poll**: Read Keyboard, Gamepad, Mouse, and Touch overrides once per frame at the top of `frame()`. Blur clicked HUD buttons (`event.currentTarget.blur()`) so `Space` gameplay actions never re-click focused UI buttons.

## Lifecycle & Mandatory Teardown (`destroy()`)

- Every game module must cleanly implement `init()` → `update()` → `destroy()`:
  1. Cancel `requestAnimationFrame`.
  2. Disconnect `ResizeObserver` and remove `window`/`document` event listeners.
  3. Free WASM physics worlds (`world.free()`), dispose GPU buffers, stop looping audio (`platformAudio.releaseGame(slug)`), and terminate Web Workers if created.
- See reusable skeletons in `.agent/templates/fixed-loop.ts` and `.agent/templates/game-module.ts`.
