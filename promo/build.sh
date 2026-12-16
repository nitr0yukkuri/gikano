#!/bin/sh
set -eu

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
PYTHON_BIN=${PYTHON_BIN:-python3}
FFMPEG_BIN=${FFMPEG_BIN:-ffmpeg}
FRAMES=$(mktemp -d "${TMPDIR:-/tmp}/gikano-frames.XXXXXX")
SOUND=$(mktemp "${TMPDIR:-/tmp}/gikano-sound.XXXXXX")
trap 'rm -rf "$FRAMES" "$SOUND"' EXIT

"$PYTHON_BIN" "$ROOT/promo/render.py" "$FRAMES"
"$PYTHON_BIN" "$ROOT/promo/soundtrack.py" "$SOUND"
"$FFMPEG_BIN" -hide_banner -loglevel error -y \
  -framerate 20 -i "$FRAMES/%04d.png" -i "$SOUND" \
  -c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p \
  -af volume=7dB -c:a aac -b:a 192k -shortest -movflags +faststart \
  "$ROOT/promo/gikano-intro.mp4"
echo "$ROOT/promo/gikano-intro.mp4"
