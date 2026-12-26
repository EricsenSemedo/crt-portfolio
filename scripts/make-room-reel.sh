#!/usr/bin/env bash
# Cuts the small stills the room's middle TV cycles through (src/data/reel.ts), to the exact size
# and crop its 768x576 screen draws.
# Usage: scripts/make-room-reel.sh   (run from the repo root; needs ffmpeg)
set -euo pipefail

out=public/room/reel
mkdir -p "$out"

still() {
  ffmpeg -v error -y -i "$2" \
    -vf "scale=768:576:force_original_aspect_ratio=increase:flags=lanczos,crop=768:576" \
    -c:v libwebp -quality 82 -compression_level 6 -preset picture "$out/$1.webp"
}

still pullworth public/projects/pullworth-preview.webp
still heros-quest public/projects/heros-quest/hero-selection.webp
still toonsync public/projects/toonsync-preview.webp
still derma public/projects/derma-dashboard-home.webp
still dont-get-caught public/projects/dont-get-caught-preview.webp
still shadi public/projects/shadi-dashboard-home.webp
still grow-your-plant public/projects/grow-your-plant-garden.webp
# Already smaller than the screen.
cp public/projects/physics-grab/preview.webp "$out/physics-grab.webp"

du -ch "$out"/* | tail -1
