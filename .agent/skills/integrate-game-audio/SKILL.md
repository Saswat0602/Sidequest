---
name: integrate-game-audio
description: >-
  Runbook for storing, accessing, preloading, looping, ducking, and releasing Side Quest sound effects
  and BGM from static/audio/ through platformAudio without memory leaks or bundle bloat.
---

# Side Quest Multi-Game Audio Integration

All 168 sounds across 14 packs (`shared` + 13 game packs) live in `static/audio/` and are driven at runtime by `static/audio/audio_manifest.json`.

## Core Storage & Swapping Rules

- **Static Serving (`static/audio/`)**: Place binary audio files under `static/audio/<pack>/`, never inside `src/lib/` or `public/`. SvelteKit serves them at `/audio/<pack>/<file>`.
- **Zero-Code Swaps**: To replace `.wav` files with `.ogg` or Kenney/Pixabay CC0 files, replace the file under `static/audio/` and update `"src"`, `"volume"`, `"loop"`, or `"jitter"` inside `static/audio/audio_manifest.json`. Never hardcode `.wav` paths inside TypeScript.

## Runtime API (`src/lib/platform/audio/audio-engine.ts`)

1. **Automatic Preload & Teardown**: `<GameShell {game}>` automatically calls `platformAudio.preloadForGame(game.slug)` on entry and `platformAudio.releaseGame(game.slug)` on unmount (stopping active BGM/loops and evicting game buffers while keeping `'shared'` cached).
2. **Synchronous One-Shot SFX**:
   - `platformAudio.play('pacman', 'waka_1', { velocity: 0.9, combo: 2, pan: -0.3 })`
   - Returns `boolean`: returns `true` when played synchronously from decoded memory, or `false` if muted/uncached (allowing procedural Web Audio fallback).
3. **BGM (`playBgm` / `stopBgm`)**:
   - `void platformAudio.playBgm('angrybird', 'bgm_meadow', 0.6)` — crossfades smoothly and avoids retriggering if already playing.
   - `platformAudio.setSlowMo(isPausedOrSlowMo)` — smoothly sweeps lowpass filter (`650 Hz` vs `20 kHz`) and ducks BGM volume.
4. **Continuous Non-BGM SFX Loops (`playLoop` / `stopLoop`)**:
   - Use for `wind_loop` (`skyhook`), `trap_saw_loop` (`devil`), `thruster_loop` (`space-dash`), `siren_tier1..2` / `siren_fright` / `siren_eyes` (`pacman`), and `ufo_warble` (`arcade1-10`):
   - `void platformAudio.playLoop('skyhook', 'wind_loop')`
   - `platformAudio.stopLoop('skyhook', 'wind_loop', 0.2)`

## Verification

Run `npm run test:unit -- tests/unit/platform/audio-manifest.test.ts tests/unit/platform/audio-engine.test.ts` after any audio or manifest change.
