---
trigger: model_decision
description: Multi-input (Keyboard/Gamepad/Touch), mobile layout, static Web Audio API engine, and accessibility standards.
---

# 08 — Input, Audio, Mobile & Accessibility

## Gameplay input

- Support keyboard alternatives such as WASD and arrows where relevant, Gamepad API, and responsive touch controls. Bind pause to `P` and the shell pause button. Leave Escape available to the browser in fullscreen and preserve browser shortcuts such as Ctrl/Command+W.
- In automatic mode, reveal on-screen touch controls after a real pointer event with `pointerType === 'touch'`. Honor explicit Always and Off preferences. Pointer media queries, `ontouchstart`, and `maxTouchPoints` describe capabilities and cannot establish the current input mode.
- Within the active play surface, prevent Space and arrow scrolling when those keys are used in gameplay. Cancel wheel with a non-passive listener and cancel the context menu. Apply `touch-action: none` and `user-select: none` within the play surface. Keep normal page scrolling, keyboard navigation, and focused form controls working.

## Audio

- Use the shared `platformAudio` layer for decoded and procedural sounds. Resume the shared `AudioContext` from a trusted pointer or keyboard gesture, including the next gesture after a background interruption. Verify recovery in WebKit when changing unlock behavior.
- Stop or silence both music and SFX when the document is hidden. Keep foreground pause ducking and the persisted user mute preference independent of temporary background silence.
- After game selection, preload shared cues and the selected game's cues through the shell. On exit, release game audio and invalidate pending preload, decode, and playback as described in [rule 02](./02-game-loop-and-lifecycle.md).

## First play and accessibility

- Aim for playable action within one deliberate choice after any required access gate. Provide a visible default play action, visual control cues, immediate feedback, and quick retry.
- Verify controls at 390 × 844 and in landscape. Keep menus keyboard navigable, maintain contrast in both themes, and respect reduced-motion preferences where applicable.
