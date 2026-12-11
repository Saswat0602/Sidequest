---
trigger: model_decision
description: Svelte 5 Runes mode, reactive HUD throttling, Day/Night CSS tokens, focus discipline, and WebGL fallbacks.
---

# 07 — Svelte 5 UI & Theme Standards

- **Runes Mode Across Workspace**: Use Svelte 5 runes (`$state`, `$derived`, `$effect`, `$props`). Note that pure platform TS modules imported directly by Vitest (without Svelte preprocessor) must NOT use `$state` runes — keep runes in `.svelte` and `.svelte.ts` UI state bridges only.
- **Throttled HUD Sync**: Keep 60 Hz simulation data in plain TS objects; sync reactive `.svelte.ts` UI state at ~20 Hz or only when values change.
- **Day & Night Tokens (`src/routes/layout.css`)**:
  - **Day**: Warm Alabaster `#F5F5F2` canvas, `#FFFFFF` cards, `#141413` carbon ink.
  - **Night**: Neutral Matte Carbon `#121211` canvas, `#1A1A18` cards, `#F4F4F1` ink.
  - Each game uses its own non-neon accent from `GAME_ACCENT_PRESETS` in `game-catalog.ts`.
- **Keyboard Focus Safety**: Blur clicked HUD buttons (`event.currentTarget.blur()`) so `Space` (handbrake/jump/smash) never triggers focused UI actions.
- **Crash Isolation & Graceful Fallback**: Wrap game viewports in `<svelte:boundary>` (`GameShell.svelte`), wrap 3D renderer init in `try/catch`, and show an accessible fallback alert (`role="alert"`) rather than crashing the platform route.
- **SEO & Utility Route Indexing**: Emit canonical links and absolute `og:image`/`og:url` metadata via `GameHead.svelte` and `+page.svelte`, and include `<meta name="robots" content="noindex, nofollow" />` on non-public account/auth routes (`/profile`, `/verify-email`, `/reset-password`).
