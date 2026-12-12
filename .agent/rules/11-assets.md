---
trigger: model_decision
description: Static binary audio/model/texture organization, compression budgets, runtime manifests, and untracked dev/ prototypes.
---

# 11 — Assets & Compression Standards

- **Static Asset Serving (`static/`)**: Never put large audio files, textures, or `.glb` models inside `src/` Vite JS bundles; serve them from `static/` (`/audio/...`, `/games/<slug>/...`).
- **Audio Assets (`static/audio/`)**:
  - Driven lazily per active pack by split `/audio/<pack>/manifest.json` (`src`, `loop`, `volume`, `jitter`), keeping `static/audio/audio_manifest.json` limited to shipped packs only (`shared`, `pingpong`, `neon-dash`). Replacing `.wav` files with compressed `.ogg` (`ffmpeg -i file.wav -c:a libvorbis -q:a 4 file.ogg`) or CC0 foley requires updating only the pack manifest—zero TypeScript edits. Unimplemented packs stay archived in local `.gitignore`d `dev/audio/`.
- **Initial transfer budget**:
  - Target under 5 MB and keep each game's initial transfer below 10 MB, including HTML, JS, CSS, and media requested through first playable action. Measure from a fresh browser context against the production build.
  - Check the Hub and direct launch of the selected game for unrelated runtime, rendering engine, and audio transfers. When games share an audio pack, limit preloading to the selected game's cues and the shared platform cues.
  - Use WebP/AVIF power-of-two sprite atlases for 2D textures; use Draco or Meshopt compression (`.glb`) and KTX2/Basis compressed textures for 3D models.
- **Asset Provenance & License Ledger (`ASSET_LICENSES.md`)**: Catalog every shipped binary pack (`static/audio/*`, `static/og/*`, icons, models) and third-party media library in `ASSET_LICENSES.md`, and verify commercial/CC0 provenance before launching any new game using pre-staged packs.
- **Untracked Prototypes (`dev/`)**: Keep reference HTML/audio experiments inside `/dev` (ignored in `.gitignore`). Never `git add dev/` or reference `/dev/` from production `src/` or `static/`.
