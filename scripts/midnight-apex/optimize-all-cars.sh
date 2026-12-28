#!/usr/bin/env bash
# Midnight Apex 3D — Batch 3D Car Optimizer (macOS / Linux)
# Compresses raw Sketchfab .glb cars (even 1M+ poly models) into web-ready Draco + 1024px WebP .glb files.
#
# Usage:
#   1. Place downloaded .glb files inside ./raw-downloads/ (named per download-checklist.html)
#   2. Run: ./scripts/midnight-apex/optimize-all-cars.sh [raw-dir] [out-dir]
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
ROSTER_PATH="$SCRIPT_DIR/cars-43-roster.json"

RAW_DIR="${1:-$REPO_ROOT/raw-downloads}"
OUT_DIR="${2:-$REPO_ROOT/static/models/cars}"
DEFAULT_SIMPLIFY_RATIO="0.18"
SIZE_THRESHOLD_BYTES=12582912

mkdir -p "$OUT_DIR"

shopt -s nullglob
FILES=("$RAW_DIR"/*.glb)
if [ ${#FILES[@]} -eq 0 ]; then
  echo "No .glb files found in $RAW_DIR/. Place downloaded .glb cars there first."
  exit 1
fi

echo "Found ${#FILES[@]} GLB model(s). Starting optimization pipeline -> $OUT_DIR"

for src in "${FILES[@]}"; do
  name="$(basename "$src")"
  out="$OUT_DIR/$name"
  size_bytes=$(wc -c < "$src" | tr -d '[:space:]')
  size_mb=$(awk -v b="$size_bytes" 'BEGIN { printf "%.2f", b / 1048576 }')

  meta=$(node -e "
    const fs = require('fs');
    const roster = JSON.parse(fs.readFileSync(process.argv[1], 'utf8'));
    const entry = [...roster.cars, ...roster.police].find((x) => x.file === process.argv[2]);
    const needs = entry && entry.needsSimplify ? '1' : '0';
    const ratio = entry && typeof entry.simplifyRatio === 'number' ? String(entry.simplifyRatio) : '';
    console.log(needs + ':' + ratio);
  " "$ROSTER_PATH" "$name")

  roster_simplify="${meta%%:*}"
  roster_ratio="${meta#*:}"
  ratio="${roster_ratio:-$DEFAULT_SIMPLIFY_RATIO}"

  echo ""
  echo "▶ Processing $name (${size_mb} MB)..."

  if [ "$roster_simplify" = "1" ] || [ "$size_bytes" -gt "$SIZE_THRESHOLD_BYTES" ]; then
    echo "  ⚡ High-poly model detected — simplifying (ratio=$ratio) + Draco + WebP 1024px..."
    npx --yes @gltf-transform/cli optimize "$src" "$out" \
      --compress draco \
      --texture-compress webp \
      --texture-size 1024 \
      --simplify true \
      --simplify-ratio "$ratio" \
      --simplify-error 0.002
  else
    echo "  ✓ Game-ready poly range — applying Draco + WebP 1024px..."
    npx --yes @gltf-transform/cli optimize "$src" "$out" \
      --compress draco \
      --texture-compress webp \
      --texture-size 1024
  fi

  new_bytes=$(wc -c < "$out" | tr -d '[:space:]')
  new_kb=$(awk -v b="$new_bytes" 'BEGIN { printf "%.0f", b / 1024 }')
  echo "  ✅ Saved $out (${new_kb} KB)"
done

echo ""
echo "🎉 All cars optimized! Run: node scripts/midnight-apex/verify-roster.mjs"
