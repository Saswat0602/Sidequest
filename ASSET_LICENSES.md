# Asset & Media License Ledger (`ASSET_LICENSES.md`)

Tracks license provenance, runtime codec delivery, and audit status for all binary media, artwork, typography, and runtime libraries shipped in Side Quest.

> **Verification Policy:** No asset pack is marked commercially cleared unless its source origin or in-repo synthesis provenance has been verified by the platform operator prior to public commercial launch.

## 1. Visual & Brand Assets

| Asset Path                       | Scope                            | Format          | Origin / Provenance                                                                                                                                                               | License / Audit Status                           |
| -------------------------------- | -------------------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `src/lib/assets/favicon.svg`     | Site icon                        | SVG             | First-party project vector                                                                                                                                                        | Original repository asset (Side Quest)           |
| `static/og/hub.png`              | Game Hub social preview          | PNG (1200x630)  | First-party project render/artwork                                                                                                                                                | Operator-owned; verify final release attribution |
| `static/og/kerb-racing.png`      | Kerb Racing social preview       | PNG (1200x630)  | First-party project render/artwork                                                                                                                                                | Operator-owned; verify final release attribution |
| `static/og/neon-dash.png`        | Neon Dash social preview         | PNG (1200x630)  | First-party project render/artwork                                                                                                                                                | Operator-owned; verify final release attribution |
| `static/og/ping-pong.png`        | Ping Pong social preview         | PNG (1200x630)  | First-party project render/artwork                                                                                                                                                | Operator-owned; verify final release attribution |
| `static/og/skyhook.png`          | Skyhook social preview           | PNG (1200x630)  | First-party project render/artwork                                                                                                                                                | Operator-owned; verify final release attribution |
| `static/og/pacman.png`           | Pac-Man social preview           | PNG (1200x630)  | First-party project render/artwork                                                                                                                                                | Operator-owned; verify final release attribution |
| `static/og/shooter.png`          | Shooter social preview           | PNG (1200x630)  | First-party project render/artwork                                                                                                                                                | Operator-owned; verify final release attribution |
| `static/og/nebula-dash.png`      | Nebula Dash social preview       | PNG (1200x630)  | First-party project render/artwork                                                                                                                                                | Operator-owned; verify final release attribution |
| `static/og/space-waves.png`      | Space Waves social preview       | PNG (1200x630)  | First-party procedural PNG render (Side Quest)                                                                                                                                    | Original repository asset (Side Quest)           |
| `static/og/stack-tower.png`      | Stack Tower 3D social preview    | PNG (1200x630)  | First-party procedural PNG render (Side Quest)                                                                                                                                    | Original repository asset (Side Quest)           |
| `static/og/ricochet-breaker.png` | Ricochet Breaker social preview  | PNG (1200x630)  | First-party procedural PNG render (Side Quest)                                                                                                                                    | Original repository asset (Side Quest)           |
| `static/og/flip-slice.png`       | Flip Slice social preview        | PNG (1200x630)  | First-party procedural PNG render (Side Quest)                                                                                                                                    | Original repository asset (Side Quest)           |
| `static/og/torque-trials.png`    | Torque Trials social preview     | PNG (1200x630)  | First-party procedural PNG render (Side Quest)                                                                                                                                    | Original repository asset (Side Quest)           |
| `static/thumbnails/*.svg`        | Data-driven game card thumbnails | SVG (400x180)   | First-party project vectors (`kerb-racing`, `ping-pong`, `neon-dash`, `skyhook`, `pacman`, `shooter`, `nebula-dash`, `space-waves`, `stack-tower`, `ricochet-breaker`, `flip-slice`, `torque-trials`, `default`) | Original repository asset (Side Quest)           |
| UI Typography                    | System font stack (`layout.css`) | OS native fonts | Platform system stack (zero external webfont CDN fetches)                                                                                                                         | No third-party webfont license required          |

## 2. Static Audio Packs (`static/audio/audio_manifest.json`)

Audio assets are served lazily per game via `platformAudio` (`Ogg` primary with `MP3` fallback).

### Actively Used by Shipped Titles

| Pack Directory                   | Used By                                                         | Format                     | Provenance / Commercial Audit Action                                                                                                                                                                                  |
| -------------------------------- | --------------------------------------------------------------- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `static/audio/shared/`           | Global UI, countdowns, stars, error ticks                       | `.ogg` + `.mp3`            | Generated/bundled pack — **Verify commercial provenance or swap with documented CC0 pack before paid release**                                                                                                        |
| `static/audio/pingpong/`         | Ping Pong (`src/lib/games/ping-pong/`)                          | `.ogg` + `.mp3`            | Generated/bundled pack — **Verify commercial provenance or swap with documented CC0 pack before paid release**                                                                                                        |
| `static/audio/neon-dash/`        | Neon Dash (`src/lib/games/neon-dash/`)                          | `.ogg` + `.mp3`            | Generated/bundled pack — **Verify commercial provenance or swap with documented CC0 pack before paid release**                                                                                                        |
| `static/audio/skyhook/`          | Skyhook (`src/lib/games/skyhook/`)                              | `.ogg` + `.mp3`            | Generated/bundled pack — **Verify commercial provenance or swap with documented CC0 pack before paid release**                                                                                                        |
| `static/audio/pacman/`           | Pac-Man (`src/lib/games/pacman/`)                               | `.ogg` + `.mp3`            | Generated/bundled pack — **Verify commercial provenance or swap with documented CC0 pack before paid release**                                                                                                        |
| `static/audio/shooter/`          | Shooter (`src/lib/games/shooter/`)                              | `.ogg` + `.mp3`            | Generated/bundled pack — **Verify commercial provenance or swap with documented CC0 pack before paid release**                                                                                                        |
| `static/audio/nebula-dash/`      | Nebula Dash (`src/lib/games/nebula-dash/`)                      | `.ogg` + `.mp3`            | Transcoded from local `dev/nebula-dash-all-audio-v2/` (`64` unique cues, `q2`/`q1` `22050 Hz` mono) — **Verify commercial provenance or swap with documented CC0 pack before paid release**                           |
| `Kerb Racing` runtime cues       | Kerb Racing (`src/lib/games/kerb-racing/audio/sound-engine.ts`) | Web Audio procedural synth | First-party TypeScript synthesis (`AudioContext` oscillators/noise)                                                                                                                                                   | First-party code (Side Quest)                                                             |
| `static/audio/space-waves/`      | Space Waves (`src/lib/games/space-waves/`)                      | `.ogg` + `.mp3`            | Transcoded from local `dev/space-waves-audio-pack/` (`20` unique cues: 6 gapless BPM BGM loops + 14 SFX, Opus `24 kHz` mono `.ogg` / MP3 `22.05 kHz` fallback; reuses `shared/` UI & countdown cues)                  | First-party project audio pack (`dev/`); verify commercial provenance before paid release |
| `static/audio/stack-tower/`      | Stack Tower 3D (`src/lib/games/stack-tower/`)                   | `.ogg` + `.mp3`            | Transcoded from local `dev/stack-tower-and-ricochet-breaker-audio-pack/stack-tower/` (`21` unique cues: 4 BGM/stingers + 17 SFX, Opus `24 kHz` mono `.ogg` / MP3 `22.05 kHz` fallback; reuses `shared/ui_click`)      | First-party project audio pack (`dev/`); verify commercial provenance before paid release |
| `static/audio/ricochet-breaker/` | Ricochet Breaker (`src/lib/games/ricochet-breaker/`)            | `.ogg` + `.mp3`            | Transcoded from local `dev/stack-tower-and-ricochet-breaker-audio-pack/ricochet-breaker/` (`28` unique cues: 4 BGM/stingers + 24 SFX, Opus `24 kHz` mono `.ogg` / MP3 `22.05 kHz` fallback; reuses `shared/ui_click`) | First-party project audio pack (`dev/`); verify commercial provenance before paid release |
| `static/audio/flip-slice/`       | Flip Slice (`src/lib/games/flip-slice/`)                        | `.ogg` + `.mp3`            | Transcoded from local `dev/torque-trials-and-flip-slice-complete-kit/flip-slice/` (`24` unique cues: 4 BGM/stingers + 20 SFX, Opus `.ogg` / MP3 fallback)                                                               | First-party project audio pack (`dev/`); verify commercial provenance before paid release |
| `static/audio/torque-trials/`    | Torque Trials (`src/lib/games/torque-trials/`)                  | `.ogg` + `.mp3`            | Transcoded from local `dev/torque-trials-and-flip-slice-complete-kit/torque-trials/` (`24` unique cues: 4 BGM/stingers + 20 SFX incl. RPM engine/skid loops, Opus `.ogg` / MP3 fallback)                                | First-party project audio pack (`dev/`); verify commercial provenance before paid release |

### Pre-Staged Audio Packs (Archived in Local `dev/audio/` Until Future Games Launch)

Unimplemented audio packs are archived outside `static/audio/` in gitignored `dev/audio/` (with their backup cue map in `dev/audio/audio_manifest.unshipped.json`) so production deployments ship only the active audio packs (`shared`, `pingpong`, `neon-dash`) and split per-pack manifests (`static/audio/<pack>/manifest.json`).

- `dev/audio/angrybird/`
- `dev/audio/arcade1-10/`
- `dev/audio/arcade11-20/`
- `dev/audio/devil/`
- `dev/audio/neon-blade/`
- `dev/audio/ragdoll-archer/`
- `dev/audio/space-dash/`
- `dev/audio/treasure/`

> **Pre-Release Action Item:** Before shipping any new game that activates a pre-staged pack above, record the exact source URL/receipt (or CC0/in-house synth confirmation) in this ledger, or swap `.ogg`/`.mp3` files in place without code edits per `.agent/skills/integrate-game-audio/SKILL.md`.

## 3. Third-Party Runtime Libraries (`package.json`)

| Package                                                                 | Role                                                              | License            |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------- | ------------------ |
| `three`                                                                 | 3D WebGL rendering (Kerb Racing only, dynamically chunked)        | MIT License        |
| `pixi.js`                                                               | 2D WebGL/Canvas rendering (Skyhook, dynamically chunked)          | MIT License        |
| `@dimforge/rapier2d-compat`                                             | 2D Rust/WASM rigid-body & rope physics (Skyhook, lazy WASM chunk) | Apache-2.0 License |
| `mongodb`                                                               | Official MongoDB Node.js driver (server only)                     | Apache-2.0 License |
| `nodemailer`                                                            | Transactional SMTP mail sender (server only)                      | MIT-0 License      |
| `svelte` / `@sveltejs/kit` / `@sveltejs/adapter-vercel` / `tailwindcss` | Application framework & UI styling                                | MIT License        |
