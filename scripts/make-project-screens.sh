#!/usr/bin/env bash
# Cuts the sharp 1280x800 clip each project shows on Projects, and the frame it starts on as its poster.
# Usage: scripts/make-project-screens.sh   (repo root; needs ffmpeg)
set -euo pipefail
src=public/projects
out=$src/screens
mkdir -p "$out"
fit="scale=1280:800:force_original_aspect_ratio=increase:flags=lanczos,crop=1280:800"
x264=(-an -c:v libx264 -preset medium -crf 25 -maxrate 1150k -bufsize 2300k -pix_fmt yuv420p -movflags +faststart -threads 1)

# Where a clip starts playing when that is not its first frame: the same times as CUTS in src/data/browse.ts.
declare -A starts=([stitch]=1.4 [derma]=6.8 [grow-your-plant]=2 [maze-generator]=3.6)

# id, source, start, seconds, extra filter before fitting (or "-")
clip() {
  local vf=$fit; [ "$5" != "-" ] && vf="$5,$fit"
  ffmpeg -v error -y -ss "$3" -t "$4" -i "$2" -vf "$vf,fps=30" "${x264[@]}" "$out/$1.mp4"
  poster "$1"
}
poster() { ffmpeg -v error -y -ss "${starts[$1]:-0}" -i "$out/$1.mp4" -frames:v 1 -q:v 4 "$out/$1.jpg"; }
job() { while [ "$(jobs -rp | wc -l)" -ge 2 ]; do wait -n; done; "$@" & }

dgc="crop=1000:625:372:300,eq=gamma=1.25:contrast=1.04"
hq="crop=1040:650:120:112"
pg="crop=632:395:646:150"
gyp="crop=1382:864:367:116"

job clip edgewood-remodeling $src/edgewood-tour-v3.webm 1.6 8 -
job clip pullworth $src/pullworth-dashboard-v2.webm 0 4 -
job clip stitch $src/stitch-docs-v1.webm 1.2 2.8 -
job clip btb-creative-vision $src/btb-tour-v2.webm 2.4 8 -
job clip luis-rosa $src/luis-rosa-tour.webm 2.2 8 -
job clip physics-grab $src/physics-grab/demo.webm 71 9 "$pg"
job clip dont-get-caught $src/dont_get_caught_demo.mp4 4.2 9 "$dgc"
job clip grow-your-plant $src/grow-your-plant-demo.mp4 0.5 8 "$gyp"
job clip maze-generator public/videos/maze-generator-demo.mp4 25 7 "crop=640:400:320:200"
job clip zombies-game public/videos/zombies-game-demo.mp4 2 8 "crop=896:560:206:60"
job clip project-manager-pro public/videos/project-manager-pro-demo.mp4 186 7 "crop=1088:680:0:40"

# Hero's Quest opens on its leader select, then cuts to the best seconds of a fight.
hero() {
  ffmpeg -v error -y -loop 1 -framerate 30 -t 2.6 -i $src/heros-quest/hero-selection.webp -ss 10.4 -t 5.6 -i $src/heros-quest/gameplay.mp4 -filter_complex \
    "[0]scale=2560:-2:flags=lanczos,zoompan=z='1.12+on*0.0011':x='iw/2-iw/zoom/2':y='ih*0.36-ih/zoom*0.36':d=1:s=1280x800:fps=30,setsar=1[a];[1]$hq,$fit,fps=30,setsar=1[b];[a][b]concat=n=2:v=1" \
    "${x264[@]}" "$out/heros-quest.mp4"
  poster heros-quest
}
job hero

# Derma has phone screens only: they slide past on one strip.
derma() {
  local pad="scale=-2:640:flags=lanczos,pad=iw+56:800:28:80:color=0x0d1512,setsar=1"
  ffmpeg -v error -y $(for n in 01 02 03 04 08 07; do echo "-loop 1 -framerate 30 -t 9 -i $src/derma-$n.webp"; done) -filter_complex \
    "[0]$pad[a];[1]$pad[b];[2]$pad[c];[3]$pad[d];[4]$pad[e];[5]$pad[f];[a][b][c][d][e][f]hstack=6,crop=1280:800:'10+t*92':0,format=yuv420p" "${x264[@]}" "$out/derma.mp4"
  poster derma
}
job derma
# One still each: ToonSync's landing page, and Shadi.
job ffmpeg -v error -y -ss 0.6 -i $src/toonsync-demo-v2.webm -frames:v 1 -vf "$fit" -q:v 4 $out/toonsync.jpg
job ffmpeg -v error -y -i $src/shadi-dashboard-home.webp -vf "$fit" -q:v 4 $out/shadi.jpg

wait
ls -la "$out" | awk '{print $5, $9}'
du -ch "$out"/* | tail -1
