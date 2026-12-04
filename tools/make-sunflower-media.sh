#!/usr/bin/env bash
# Prepares the sunflower website media from the generated loop video.
# Usage: tools/make-sunflower-media.sh <source.mp4> <hero-still.png>
# Writes sunflower/assets/: bouquet.mp4 (H.264), bouquet.webm (VP9),
# poster.jpg (first frame), icon-192.png, icon-512.png, apple-touch-icon.png
set -euo pipefail
SRC="$1"; STILL="$2"
OUT="$(cd "$(dirname "$0")/.." && pwd)/sunflower/assets"
mkdir -p "$OUT"
# Video: no audio, 24 fps, even size, streaming-friendly.
ffmpeg -v error -y -i "$SRC" -an -vf "scale=1076:1928:flags=lanczos,format=yuv420p" \
  -c:v libx264 -profile:v high -level 4.2 -preset slow -crf 21 -g 48 -movflags +faststart "$OUT/bouquet.mp4"
ffmpeg -v error -y -i "$SRC" -an -vf "scale=1076:1928:flags=lanczos,format=yuv420p" \
  -c:v libvpx-vp9 -b:v 0 -crf 33 -row-mt 1 -deadline good -cpu-used 2 -g 48 "$OUT/bouquet.webm"
# Poster = first frame, so the switch from image to video is invisible.
ffmpeg -v error -y -i "$SRC" -frames:v 1 -vf "scale=1076:1928:flags=lanczos" -q:v 3 "$OUT/poster.jpg"
# App icons: the centre sunflower of the hero still.
python3 -I - "$STILL" "$OUT" <<'PY'
import sys
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGB')
w, h = im.size
cx, cy, r = int(w * 0.505), int(h * 0.445), int(w * 0.25)
crop = im.crop((cx - r, cy - r, cx + r, cy + r))
for name, size in [('apple-touch-icon.png', 180), ('icon-192.png', 192), ('icon-512.png', 512)]:
    crop.resize((size, size), Image.LANCZOS).save(f'{out}/{name}', optimize=True)
PY
ls -la "$OUT"
