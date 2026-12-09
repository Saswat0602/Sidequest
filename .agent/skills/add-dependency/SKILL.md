---
name: add-dependency
description: >-
  Evaluate, justify, and get explicit user approval before adding any new npm dependency (e.g., pixi.js,
  @dimforge/rapier2d-compat, gsap) to Side Quest.
---

# Add a New Dependency Safely

Side Quest's `PreToolUse` hook prompts for explicit confirmation before `npm install` commands. Never install packages silently.

## Steps

1. **Check If Already Covered**:
   - Platform already provides fixed loop (`loop.ts`), keyboard/gamepad input (`input/controller.ts`), Web Audio (`platformAudio`), IndexedDB (`replay-db.ts`), Three.js (`three`), MongoDB (`mongodb`), and Tailwind CSS v4.
   - Do **NOT** propose React, React Three Fiber (`@react-three/*`), or Phaser.
2. **Present Tradeoff First**:
   - Explain clearly to the user: package name, minified+gzip bundle impact, which game(s) require it, whether dynamic import (`client-registry.ts`) keeps it out of `/`, and alternative zero-dependency options.
3. **After User Approval**:
   - Install with exact version, configure Vite Rolldown `codeSplitting` in `vite.config.ts` if >300 kB, verify SSR safety (`typeof window !== 'undefined'`), and run `npm run verify`.
