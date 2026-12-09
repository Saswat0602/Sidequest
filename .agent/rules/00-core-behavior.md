---
trigger: always_on
description: Core behavior, approved engine stack, dependency rules, strict TypeScript, and visual restraint for Side Quest.
---

# 00 — Core Behavior & Approved Stack

## Stack (Zero React / R3F / Phaser Bloat)

- **Platform UI, Routing & API**: SvelteKit 3 + Svelte 5 (Runes mode) + TypeScript (`strict`) + Tailwind CSS v4 + MongoDB.
- **UI Grids & Puzzle Boards** _(2048, Minesweeper, Connect 4)_: Svelte 5 + accessible HTML/CSS grids.
- **Classic 2D Arcade** _(Ping Pong, Neon Dash, Pac-Man, Tetris, Snake, Air Hockey, Tron)_: HTML5 `<canvas>` 2D + `FixedStepAccumulator` (`src/lib/platform/loop.ts`).
- **Physics / Particle 2D** _(Angry Birds, Ragdoll Archer, Devil Door, Neon Blade, Shooter, Skyhook 2D)_: PixiJS v8 (`pixi.js`) + Rapier2D (`@dimforge/rapier2d-compat`) + GSAP when approved for a game.
- **All 3D Games** _(Kerb Racing, Space Dash 3D, Fighter Jet, Skyhook 3D)_: Vanilla Three.js (`three`) (+ Rapier3D only if 3D rigid-body physics are needed).
- **Never introduce React, `@react-three/*`, or Phaser** — they conflict with Svelte 5, `GameShell`, `FixedStepAccumulator`, and `platformAudio`.

## Behavior Rules

- **Don't add dependencies blindly**: Explain the benefit and get approval first (`/add-dependency`).
- **Minimal, Surgical Changes**: Understand existing code before altering it; don't rewrite unrelated modules.
- **Zero `any` Policy**: Never use `any`, `@ts-ignore`, `@ts-nocheck`, or `eslint-disable`.
- **Server-Side Security**: Never trust `localStorage` for leaderboards or progression; enforce server plugins + signed `runToken`s.
- **Institutional Memory**: Check `.agent/memory/decisions.md` and `.agent/memory/known-issues.md` before debugging tricky subsystems, and append newly discovered pitfalls/decisions afterward.
- **Visual Restraint**: Respect `--ka-*` Day (`#F5F5F2`) / Night (`#121211`) tokens and non-neon `GameManifest.theme` accents.
