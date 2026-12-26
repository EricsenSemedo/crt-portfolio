#!/usr/bin/env bash
# Cuts a 16:10 poster and a short muted clip for each client site on the Websites channel, and the
# stills of three learning projects.
# Usage: scripts/make-browse-media.sh   (run from the repo root; needs ffmpeg)
set -euo pipefail

out=public/projects/browse
mkdir -p "$out"
fit="scale=960:600:force_original_aspect_ratio=increase,crop=960:600"
small="scale=640:400:force_original_aspect_ratio=increase,crop=640:400"

# id, source, poster time, clip start, extra crop before fitting (or "-")
clip() {
  local id=$1 src=$2 poster=$3 start=$4 pre=$5
  local vf=$fit vfc=$small
  if [ "$pre" != "-" ]; then vf="$pre,$fit"; vfc="$pre,$small"; fi
  ffmpeg -v error -y -ss "$poster" -i "$src" -frames:v 1 -vf "$vf" -q:v 4 "$out/$id.jpg"
  ffmpeg -v error -y -ss "$start" -t 6 -i "$src" -an -vf "$vfc,fps=30" \
    -c:v libvpx-vp9 -b:v 0 -crf 40 -row-mt 1 -deadline good "$out/$id.webm"
}

clip edgewood-remodeling public/projects/edgewood-tour-v3.webm 1 0.5 -
clip btb-creative-vision public/projects/btb-logo-v2.webm 0.5 1.5 -
clip luis-rosa public/projects/luis-rosa-tour.webm 4.4 4 -

still() { ffmpeg -v error -y -ss "$3" -i "$2" -frames:v 1 -vf "$4$fit" -q:v 4 "$out/$1.jpg"; }

still zombies-game public/videos/zombies-game-demo.mp4 8 crop=896:720:206:0,
still maze-generator public/videos/maze-generator-demo.mp4 30 crop=640:400:320:200,
still project-manager-pro public/videos/project-manager-pro-demo.mp4 200 ""

du -ch "$out"/* | tail -1
