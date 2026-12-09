# Side Quest Architectural Decisions Log

Append major cross-cutting architectural choices here so future agents preserve rationale rather than reversing decisions accidentally.

- **Svelte 5 + SvelteKit 3 + Pure TS Game Isolation**:
  - **Decision**: Use HTML5 `<canvas>` 2D (simple arcade), PixiJS v8 + Rapier2D (physics 2D when added), and vanilla Three.js (3D) hosted inside `<GameShell>`. Avoid React, R3F, and monolithic Phaser wrappers.
  - **Why**: Keeps pure simulation testable in Vitest without DOM/WebGL, avoids duplicate UI frameworks, and gives deterministic `destroy()` GPU cleanup.

- **Guest Ephemeral `sessionStorage` vs. Cloud MongoDB**:
  - **Decision**: Active per-game progression lives in `sessionStorage` (`sq_game_v1_<slug>/${owner ?? 'guest'}`) via `createAccountStateController`. Only signed-in users persist to MongoDB (`/api/games/[slug]/state`), IndexedDB replays (`replay-db.ts`), and `score-outbox.ts`.
  - **Why**: Guarantees guest progress automatically vanishes when the browser session/tab closes without mixing guest data into signed-in accounts.

- **Signed Run-Session Anti-Cheat Tokens (`anti-cheat.ts`)**:
  - **Decision**: Public leaderboard submissions (`POST /api/games/[slug]/scores`) validate single-use HMAC-SHA256 `runToken`s (`POST /api/games/[slug]/session`) against user identity, game slug, expiry, and `getMinRunDurationMs`.
  - **Why**: Blocks client-fabricated score submissions and instant replay cheating while staying backwards-compatible with offline `score-outbox.ts` retries.

- **Static Audio Pack & Runtime Manifest (`static/audio/audio_manifest.json`)**:
  - **Decision**: Serve 168 sound cues across 14 packs cleanly from `static/audio/` through `platformAudio` (`src/lib/platform/audio/audio-engine.ts`), reading `src` / `loop` / `volume` / `jitter` from `/audio/audio_manifest.json` at runtime.
  - **Why**: Zero JS bundle bloat, lazy per-game loading (~0.4–1 MB per game), non-BGM continuous loop tracking (`playLoop` / `stopLoop`), buffer eviction on exit (`releaseGame`), and zero-code `.wav` -> `.ogg` / CC0 replacements.

- **Vite Rolldown Chunk Splitting (`vite.config.ts`)**:
  - **Decision**: Split `three` cleanly into isolated vendor chunks (`vendor-three-core`, `vendor-three`) with `maxSize: 380_000`.
  - **Why**: Eliminates `> 500 kB` build warnings and prevents Hub & 2D games from downloading WebGL code.

- **Untracked Prototypes (`dev/`)**:
  - **Decision**: `dev/` is ignored in `.gitignore` and kept untracked in Git (`git rm -r --cached dev`).
  - **Why**: Keeps raw HTML experiments & source assets separate from production SvelteKit routes.

- **Unified `<GameShell>` Bridge & Compressed Dual-Codec Audio**:
  - **Decision**: `GameShell.svelte` renders the unified top bar (`← Game Library`, Title, Controls + Screen Shake popover, Pause `Esc`, Restart `R`, Mute `M`, Theme, Fullscreen `F`) connected via `sidequest:shellBridge`, while `static/audio/` serves `.ogg` (`1293 KB`) with automatic `.mp3` fallback in `audio-engine.ts` for older Safari, and `MAX_FRAME_DT = 0.05` (3 substeps max). Oscillator fallbacks route through `platformAudio.playSynthTone(...)` so games avoid duplicate `AudioContext`s.
  - **Why**: Prevents per-game nav duplication, standardizes tab/blur pause & HiDPI scaling (`canvas-viewport.ts`) + juice (`effects.ts`), and keeps audio downloads tiny without sacrificing Safari playback or leaking multiple Web Audio contexts.

- **Account Recovery, Minimalist Email Templates & Profile Preferences**:
  - **Decision**: `auth_tokens` (hashed single-use TTL tokens) and `support_tickets` live alongside `users`, using `nodemailer` (`src/lib/server/email/mailer.ts`) with flat single-column editorial templates (`templates.ts`, zero box-in-box nesting). Player profiles (`/profile`) store geometric emblem/accent, bio, encrypted recovery email, and synced display/audio preferences.
  - **Why**: Supports email verification, password recovery, support contact forms, and device-synced preferences cleanly without uploading user files or exposing unencrypted PII.
