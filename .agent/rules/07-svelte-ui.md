---
trigger: model_decision
description: Svelte 5 Runes mode, reactive HUD throttling, Day/Night CSS tokens, focus discipline, and WebGL fallbacks.
---

# 07 — Svelte 5 UI & Theme Standards

- **Runes Mode Across Workspace**: Use Svelte 5 runes (`$state`, `$derived`, `$effect`, `$props`). Note that pure platform TS modules imported directly by Vitest (without Svelte preprocessor) must NOT use `$state` runes — keep runes in `.svelte` and `.svelte.ts` UI state bridges only.
- **Throttled HUD Sync**: Keep 60 Hz simulation data in plain TS objects; sync reactive `.svelte.ts` UI state at ~20 Hz or only when values change.
- **Day & Night Tokens (`src/routes/layout.css`)**:
  - **Night (Default)**: Neutral Matte Carbon `#121211` canvas, `#1A1A18` cards, `#F4F4F1` ink.
  - **Day**: Warm Alabaster `#F5F5F2` canvas, `#FFFFFF` cards, `#141413` carbon ink.
  - Each game uses its own non-neon accent from `GAME_ACCENT_PRESETS` in `game-catalog.ts`.
- **Anti-Boxiness & Flat Hairline Hierarchy**:
  - Never wrap entire pages, legal prose, account forms, leaderboard tables, or side consoles inside multi-layered bordered card boxes (`rounded-xl border bg-(--ka-surface)` wrapping `rounded-lg border bg-(--ka-subtle)` inner tiles).
  - Reserve filled card surfaces solely for scannable collection grids (`GameCard` in the 4-column Hub) and floating mobile HUD overlays (`<lg`).
  - Structure sections, settings rows, leaderboards, support FAQs, and companion consoles directly on `--ka-canvas` using spacing, typography, `divide-y divide-(--ka-border)`, `border-t`, and `lg:border-l` 1px hairlines.
  - Use quiet borderless/chevron navigation links (`<svg>` chevron) and compact segmented tracks instead of boxed `← Back to ...` or bordered button clutter.
- **Keyboard Focus Safety**: Blur clicked HUD buttons (`event.currentTarget.blur()`) so `Space` (handbrake/jump/smash) never triggers focused UI actions.
- **Crash Isolation & Graceful Fallback**: Wrap game viewports in `<svelte:boundary>` (`GameShell.svelte`), wrap 3D renderer init in `try/catch`, and show an accessible fallback alert (`role="alert"`) rather than crashing the platform route.
- **SEO & Utility Route Indexing**: Emit canonical links and absolute `og:image`/`og:url` metadata via `GameHead.svelte` and `+page.svelte`, and include `<meta name="robots" content="noindex, nofollow" />` on non-public account/auth routes (`/profile`, `/verify-email`, `/reset-password`).
