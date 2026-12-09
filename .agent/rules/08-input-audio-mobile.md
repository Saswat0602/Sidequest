---
trigger: model_decision
description: Multi-input (Keyboard/Gamepad/Touch), mobile layout, static Web Audio API engine, and accessibility standards.
---

# 08 — Input, Audio, Mobile & Accessibility

- **Triple-Input Support**: Support Keyboard (`WASD`/Arrows/`Space`/`Esc`), Gamepad API (`src/lib/platform/input/controller.ts`), and responsive Touch controls on mobile (`390x844` zero horizontal/vertical overflow).
- **Web Audio via `platformAudio` (`src/lib/platform/audio/audio-engine.ts`)**:
  - Unlock `AudioContext` on the first pointer/keydown interaction (never `<audio>` tags for low-latency SFX).
  - Preload `'shared'` + current game's pack lazily via `GameShell`; evict game buffers + stop all BGM/continuous loops (`playLoop` / `stopLoop`) via `releaseGame(slug)` on exit.
  - Provide Mute & Pause lowpass ducking (`setSlowMo(paused)`).
- **Arcade Polish & Accessibility**:
  - Pause menu, instant restart, fullscreen/resize responsiveness, clear control hints on first screen.
  - Accessible contrast across Day & Night modes, keyboard-navigable menus (`Escape` pause), colorblind-distinct HUD states, and respect `prefers-reduced-motion` where applicable.
