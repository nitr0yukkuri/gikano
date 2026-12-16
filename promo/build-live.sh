#!/bin/sh
set -eu

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
APP_URL=${1:-http://127.0.0.1:5173/}
PYTHON_BIN=${PYTHON_BIN:-python3}
NODE_BIN=${NODE_BIN:-node}
FFMPEG_BIN=${FFMPEG_BIN:-ffmpeg}
WORK=$(mktemp -d "${TMPDIR:-/tmp}/gikano-live.XXXXXX")
trap 'rm -rf "$WORK"' EXIT

"$NODE_BIN" "$ROOT/promo/record-live.cjs" "$APP_URL" "$WORK/recording.webm"
"$PYTHON_BIN" "$ROOT/promo/soundtrack.py" "$WORK/music.wav" 43
"$FFMPEG_BIN" -hide_banner -loglevel error -y \
  -ss 3 -i "$WORK/recording.webm" -i "$WORK/music.wav" \
  -map 0:v:0 -map 1:a:0 -c:v libx264 -crf 19 -preset medium -pix_fmt yuv420p \
  -af volume=7dB -c:a aac -b:a 192k -shortest -movflags +faststart \
  "$ROOT/promo/gikano-live-demo.mp4"

"$FFMPEG_BIN" -hide_banner -loglevel error -y \
  -i "$ROOT/promo/gikano-intro.mp4" -i "$ROOT/promo/gikano-live-demo.mp4" \
  -filter_complex '[0:v]trim=start=0:end=4,setpts=PTS-STARTPTS,fps=25,format=yuv420p[v0];[1:v]trim=start=9:end=12,setpts=PTS-STARTPTS,fps=25,format=yuv420p[v1];[1:v]trim=start=12:end=14,setpts=PTS-STARTPTS,fps=25,format=yuv420p[v2];[1:v]trim=start=20:end=23,setpts=PTS-STARTPTS,fps=25,format=yuv420p[v3];[1:v]trim=start=23:end=27,setpts=PTS-STARTPTS,fps=25,format=yuv420p[v4];[1:v]trim=start=32:end=36,setpts=PTS-STARTPTS,fps=25,format=yuv420p[v5];[0:v]trim=start=28:end=32,setpts=PTS-STARTPTS,fps=25,format=yuv420p[v6];[v0][v1][v2][v3][v4][v5][v6]concat=n=7:v=1:a=0[v];[0:a]atrim=0:24,asetpts=PTS-STARTPTS,afade=t=out:st=22:d=2[a]' \
  -map '[v]' -map '[a]' -c:v libx264 -crf 19 -preset medium -pix_fmt yuv420p \
  -c:a aac -b:a 192k -movflags +faststart "$ROOT/promo/gikano-intro-live.mp4"

"$FFMPEG_BIN" -hide_banner -loglevel error -y -ss 24 \
  -i "$ROOT/promo/gikano-live-demo.mp4" -frames:v 1 "$ROOT/promo/gikano-live-demo-poster.png"
echo "$ROOT/promo/gikano-intro-live.mp4"
