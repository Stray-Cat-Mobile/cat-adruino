#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST_DIR="$ROOT_DIR/dist"
WEBBUNDLE_DIR="$ROOT_DIR/ios/App/WebBundle"
ICON_SRC="$ROOT_DIR/src/assets/images/engineer_cat_mascot.jpg"
ICON_DST="$ROOT_DIR/ios/App/Assets.xcassets/AppIcon.appiconset/AppIcon.png"

if [ ! -f "$DIST_DIR/index.html" ]; then
  echo "Error: $DIST_DIR/index.html not found. Run 'npm run build' first." >&2
  exit 1
fi

if [ ! -d "$DIST_DIR/src/assets/images" ]; then
  echo "Error: $DIST_DIR/src/assets/images not found. Check Vite copy-unbundled-src-assets plugin." >&2
  exit 1
fi

if [ ! -f "$ICON_SRC" ]; then
  echo "Error: Mascot icon source missing at $ICON_SRC" >&2
  exit 1
fi

echo "==> Syncing dist/ -> ios/App/WebBundle/"
rm -rf "$WEBBUNDLE_DIR"
mkdir -p "$WEBBUNDLE_DIR"
cp -R "$DIST_DIR/." "$WEBBUNDLE_DIR/"

echo "==> Refreshing 1024x1024 RGB AppIcon.png (no alpha channel)"
mkdir -p "$(dirname "$ICON_DST")"
if command -v sips >/dev/null 2>&1; then
  sips -s format png -z 1024 1024 "$ICON_SRC" --out "$ICON_DST" >/dev/null
elif command -v python3 >/dev/null 2>&1; then
  python3 - "$ICON_SRC" "$ICON_DST" <<'PY'
import sys
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
with Image.open(src) as img:
    rgb = img.convert("RGB")
    if rgb.size != (1024, 1024):
        rgb = rgb.resize((1024, 1024), Image.Resampling.LANCZOS)
    rgb.save(dst, format="PNG", optimize=True)
PY
else
  echo "Error: Neither 'sips' nor 'python3' available to generate AppIcon.png." >&2
  exit 1
fi

echo "==> Verified WebBundle contents:"
echo "    - $WEBBUNDLE_DIR/index.html"
echo "    - $(find "$WEBBUNDLE_DIR" -type f | wc -l | tr -d ' ') files synced"
echo "    - AppIcon: $ICON_DST"
