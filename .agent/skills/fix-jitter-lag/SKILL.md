---
name: fix-jitter-lag
description: >-
  Diagnose and eliminate stutter, uneven frame pacing, teleporting after tab switches, or camera jitter
  on 60/120/144 Hz displays.
---

# Fix Jitter & Frame-Pacing Lag

## Root-Cause Checklist

1. **Variable vs. Fixed Timestep**:
   - Confirm simulation runs inside `FixedStepAccumulator` at `FIXED_DT = 1 / 60` and uses the shared `MAX_FRAME_DT` from `src/lib/platform/loop.ts`.
2. **Render Interpolation (`alpha`) & Scratch Aliasing**:
   - Verify visuals interpolate between `prevPose` and `currPose` using `stepResult.alpha` and shortest-angle yaw wrapping (`Math.atan2(Math.sin(diff), Math.cos(diff))`).
   - Verify player and AI interpolation use **separate** scratch structs (never overwrite player pose inside an AI mesh loop).
3. **Exponential Camera Smoothing**:
   - Camera tracking must use frame-rate-independent smoothing (`1 - Math.exp(-rate * dt)`), never raw linear `lerp(target, 0.1)`.
4. **Tab Blur & Event Isolation**:
   - Confirm hide and blur cancel the active frame loop, clear held inputs, and reset the accumulator. Check that explicit resume starts with a fresh timestamp.
5. **UI Focus / DOM Thrash**:
   - Confirm interactive HUD buttons call `.blur()` on click so `Space` doesn't retrigger DOM focus, and HUD sync stays throttled (`~20 Hz`).
6. **Verify**: Run `npm run check && npm run lint && npm run test:unit && npm run test:e2e`.
