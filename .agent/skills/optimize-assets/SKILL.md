---
name: optimize-assets
description: >-
  Compress and organize audio (.wav -> .ogg), 2D textures (WebP/AVIF atlases), and 3D models (Draco .glb)
  under static/ within Side Quest's per-game download budget.
---

# Optimize & Organize Game Assets

## Storage Placement

- Audio packs & manifest live in `static/audio/` (`/audio/...`). Never place raw media inside `src/` or `public/`.
- Per-game binary bundles (models/atlases) belong in `static/games/<slug>/` under a `5–10 MB` per-game cap.
- Reference prototypes stay strictly in untracked `dev/`.

## Optimization Steps

1. **Audio Compression (Optional Production Pass)**:
   - Compress `.wav` -> `.ogg` cleanly (`ffmpeg -i input.wav -c:a libvorbis -q:a 4 output.ogg`), update `"src"` inside `static/audio/audio_manifest.json` (zero TypeScript changes), and run `npm run test:unit -- tests/unit/platform/audio-manifest.test.ts`.
2. **2D Textures & Atlases**:
   - Convert PNG/JPG assets to WebP/AVIF (`power-of-two` dimensions where helpful) and combine sprites into texture atlases cleanly.
3. **3D Models (Future External `.glb`)**:
   - Run `gltf-transform` / `gltfpack` with Draco or Meshopt compression and KTX2/Basis textures.
4. **Verify**: Check chunk & static footprint via `npm run build` and `tests/unit/platform/audio-manifest.test.ts`.
