---
trigger: always_on
description: Core behavior, approved engine stack, dependency rules, strict TypeScript, and visual restraint for Side Quest.
---

# 00 — Core Behavior & Approved Stack

## Stack (Zero React / R3F / Phaser Bloat)

- **Platform UI, Routing & API**: SvelteKit 3 + Svelte 5 (Runes mode) + TypeScript (`strict`) + Tailwind CSS v4 + MongoDB.
- **UI Grids & Puzzle Boards** _(2048, Minesweeper, Connect 4)_: Svelte 5 + accessible HTML/CSS grids.
- **Classic 2D Arcade** _(Ping Pong, Neon Dash, Pac-Man, Tetris, Snake, Air Hockey, Tron)_: HTML5 `<canvas>` 2D + `FixedStepAccumulator` (`src/lib/platform/loop.ts`).
- **Physics / Particle 2D** _(Angry Birds, Ragdoll Archer, Devil Door, Neon Blade, Shooter, Skyhook 2D)_: _[PLANNED — NOT CURRENTLY INSTALLED; requires `/add-dependency` approval]_ PixiJS v8 (`pixi.js`) + Rapier2D (`@dimforge/rapier2d-compat`) + GSAP when benchmarked and approved for a game.
- **All 3D Games** _(Kerb Racing, Space Dash 3D, Fighter Jet, Skyhook 3D)_: Vanilla Three.js (`three`) (+ Rapier3D only if 3D rigid-body physics are benchmarked and approved via `/add-dependency`).
- **Never introduce React, `@react-three/*`, or Phaser** — they conflict with Svelte 5, `GameShell`, `FixedStepAccumulator`, and `platformAudio`.

## Behavior Rules

- **Don't add dependencies blindly**: Explain the benefit, verify an identified gap/benchmark, and get approval first (`/add-dependency`).
- **Minimal, Surgical Changes**: Understand existing code before altering it; don't rewrite unrelated modules.
- **Zero `any` Policy**: Never use `any`, `@ts-ignore`, `@ts-nocheck`, or `eslint-disable`.
- **Server-Side Security & Persistence**: Follow [rule 13](./13-database-serverless.md) and [rule 14](./14-security-and-secrets.md); never trust `localStorage` or process-local serverless memory for leaderboards or anti-cheat.
- **Institutional Memory**: Check `.agent/memory/decisions.md` and `.agent/memory/known-issues.md` before debugging tricky subsystems, and append newly discovered pitfalls/decisions afterward.
- **Visual Restraint**: Default to **Night** (`#121211`), respect `--ka-*` Night/Day tokens and non-neon `GameManifest.theme` accents, and keep UI hierarchy flat with open canvas + 1px hairline dividers (`border-t`, `divide-y`, `lg:border-l`) instead of nested bordered card boxes (see [rule 07](./07-svelte-ui.md)).
