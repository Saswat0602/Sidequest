#!/usr/bin/env bash
# Midnight Apex 3D — Batch 3D Car Optimizer (macOS / Linux)
# Compresses Sketchfab .glb cars into web-ready Draco + 768px WebP .glb files targeting <=50k tris
# WITHOUT merging materials (--palette false), joining meshes (--join false), or
# flattening wheel pivots (--flatten false). Runtime RealCarLoader batches static meshes by material.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
ROSTER_PATH="$SCRIPT_DIR/cars-43-roster.json"

RAW_DIR="${1:-$REPO_ROOT/raw-downloads}"
OUT_DIR="${2:-$REPO_ROOT/static/models/cars}"
TARGET_TRIS="${TARGET_TRIS:-50000}"
SIMPLIFY_TRIGGER_TRIS="${SIMPLIFY_TRIGGER_TRIS:-65000}"
TEX_SIZE="${TEX_SIZE:-768}"

mkdir -p "$OUT_DIR"

shopt -s nullglob
FILES=("$RAW_DIR"/*.glb)
if [ ${#FILES[@]} -eq 0 ]; then
  echo "No .glb files found in $RAW_DIR/. Place downloaded .glb cars there first."
  exit 1
fi

echo "Found ${#FILES[@]} GLB model(s). Optimizing (target <= ${TARGET_TRIS} tris, ${TEX_SIZE}px WebP) -> $OUT_DIR"

for src in "${FILES[@]}"; do
  name="$(basename "$src")"
  out="$OUT_DIR/$name"
  size_bytes=$(wc -c < "$src" | tr -d '[:space:]')
  size_mb=$(awk -v b="$size_bytes" 'BEGIN { printf "%.2f", b / 1048576 }')

  meta=$(node -e "
    const fs = require('fs');
    const roster = JSON.parse(fs.readFileSync(process.argv[1], 'utf8'));
    const entry = [...roster.cars, ...roster.police].find((x) => x.file === process.argv[2]);
    const b = fs.readFileSync(process.argv[3]);
    const jLen = b.readUInt32LE(12);
    const g = JSON.parse(b.slice(20, 20 + jLen).toString('utf8'));
    const specGloss = Array.isArray(g.extensionsUsed) && g.extensionsUsed.includes('KHR_materials_pbrSpecularGlossiness') ? '1' : '0';
    let tris = 0;
    for (const m of (g.meshes || [])) {
      for (const p of (m.primitives || [])) {
        if (p.indices !== undefined && g.accessors && g.accessors[p.indices]) tris += g.accessors[p.indices].count / 3;
      }
    }
    tris = Math.round(tris);
    const target = Number(process.argv[4]);
    const trigger = Number(process.argv[5]);
    const forcedRatio = entry && typeof entry.simplifyRatio === 'number' ? entry.simplifyRatio : null;
    const autoSimplify = tris > trigger || Boolean(entry && entry.needsSimplify);
    const ratio = forcedRatio ?? Math.max(0.10, Math.min(0.85, target / Math.max(tris, 1)));
    console.log((autoSimplify ? '1' : '0') + ':' + specGloss + ':' + ratio.toFixed(2) + ':' + tris);
  " "$ROSTER_PATH" "$name" "$src" "$TARGET_TRIS" "$SIMPLIFY_TRIGGER_TRIS")

  IFS=':' read -r do_simplify has_spec_gloss ratio tris <<< "$meta"
  input_file="$src"
  tmp_mr=""

  echo ""
  echo "▶ Processing $name (${size_mb} MB, ~${tris} tris)..."

  if [ "$has_spec_gloss" = "1" ]; then
    tmp_mr="$(mktemp "${TMPDIR:-/tmp}/ma-mr-XXXXXX.glb")"
    echo "  ↻ Converting KHR_materials_pbrSpecularGlossiness -> metallicRoughness..."
    npx --yes @gltf-transform/cli metalrough "$src" "$tmp_mr"
    input_file="$tmp_mr"
  fi

  if [ "$do_simplify" = "1" ]; then
    echo "  ⚡ Simplifying (ratio=$ratio) + Draco + WebP ${TEX_SIZE}px..."
    npx --yes @gltf-transform/cli optimize "$input_file" "$out" \
      --palette false \
      --join false \
      --flatten false \
      --instance false \
      --prune-solid-textures false \
      --compress draco \
      --texture-compress webp \
      --texture-size "$TEX_SIZE" \
      --simplify true \
      --simplify-ratio "$ratio" \
      --simplify-error 0.004
  else
    echo "  ✓ Poly range OK — Draco + WebP ${TEX_SIZE}px..."
    npx --yes @gltf-transform/cli optimize "$input_file" "$out" \
      --palette false \
      --join false \
      --flatten false \
      --instance false \
      --prune-solid-textures false \
      --simplify false \
      --compress draco \
      --texture-compress webp \
      --texture-size "$TEX_SIZE"
  fi

  if [ -n "$tmp_mr" ] && [ -f "$tmp_mr" ]; then
    rm -f "$tmp_mr"
  fi

  new_bytes=$(wc -c < "$out" | tr -d '[:space:]')
  new_kb=$(awk -v b="$new_bytes" 'BEGIN { printf "%.0f", b / 1024 }')
  echo "  ✅ Saved $out (${new_kb} KB)"
done

echo ""
echo "🎉 All cars optimized! Run: node scripts/midnight-apex/verify-roster.mjs"
