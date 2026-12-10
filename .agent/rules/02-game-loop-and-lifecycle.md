---
trigger: model_decision
description: Fixed-timestep determinism, requestAnimationFrame lifecycle, blur/visibility pause, input polling, and destroy() cleanup.
---

# 02 — Game Loop & Lifecycle

## Deterministic Frame Pacing

- **Fixed timestep and interpolation** — Step gameplay and physics with `FixedStepAccumulator` at `FIXED_DT = 1 / 60` and interpolate rendered transforms using `alpha`. Import the clamp from `src/lib/platform/loop.ts`, where `MAX_FRAME_DT = 0.05` allows up to three simulation steps per frame.
- **`requestAnimationFrame` Only**: Never use `setInterval` or `setTimeout` for gameplay ticks or countdown timers.
- **Pause on hide or blur** — Stop the active loop when `visibilitychange` reports `document.hidden` or when `window` loses focus. Clear held inputs and reset the accumulator. Wait for explicit resume, then initialize the frame timestamp before requesting a new frame. Follow [rule 08](./08-input-audio-mobile.md) for background audio.
- **Single Buffered Input Poll**: Read Keyboard, Gamepad, Mouse, and Touch overrides once per frame at the top of `frame()`. Blur clicked HUD buttons (`event.currentTarget.blur()`) so `Space` gameplay actions never re-click focused UI buttons.

## Lifecycle & Mandatory Teardown (`destroy()`)

- Tear down resources on route exit, account remount, or failed initialization. Make teardown safe to call more than once.
  1. Cancel `requestAnimationFrame`.
  2. Disconnect `ResizeObserver` and remove `window`/`document` event listeners.
  3. Free WASM physics worlds (`world.free()`), dispose GPU resources, and terminate Web Workers if created.
  4. Invalidate pending async work owned by the mount. Audio preload, decode, and playback must check ownership after awaits so an exited game cannot start a loop or refill its released cache.
- See [fixed-loop.ts](../templates/fixed-loop.ts) and [game-module.ts](../templates/game-module.ts).
