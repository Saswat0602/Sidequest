---
trigger: model_decision
description: Static binary audio/model/texture organization, compression budgets, runtime manifests, and untracked dev/ prototypes.
---

# 11 — Assets & Compression Standards

- **Static Asset Serving (`static/`)**: Never put large audio files, textures, or `.glb` models inside `src/` Vite JS bundles; serve them from `static/` (`/audio/...`, `/games/<slug>/...`).
- **Audio Assets (`static/audio/`)**:
  - Driven at runtime by `static/audio/audio_manifest.json` (`src`, `loop`, `volume`, `jitter`). Replacing `.wav` files with compressed `.ogg` (`ffmpeg -i file.wav -c:a libvorbis -q:a 4 file.ogg`) or CC0 foley requires updating `audio_manifest.json` only—zero TypeScript edits.
- **2D & 3D Asset Budgets (Future External Assets)**:
  - Keep total initial per-game download under `5–10 MB`.
  - Use WebP/AVIF power-of-two sprite atlases for 2D textures; use Draco or Meshopt compression (`.glb`) and KTX2/Basis compressed textures for 3D models.
- **Untracked Prototypes (`dev/`)**: Keep reference HTML/audio experiments inside `/dev` (ignored in `.gitignore`). Never `git add dev/` or reference `/dev/` from production `src/` or `static/`.
