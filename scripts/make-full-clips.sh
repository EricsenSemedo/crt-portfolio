#!/usr/bin/env bash
# Cuts a sharp 1280x800 clip, the frame it starts on as the poster, and the still or short clip each
# project page uses for its beats. Usage: scripts/make-full-clips.sh   (repo root; needs ffmpeg)
set -euo pipefail
src=public/projects
out=$src/full
mkdir -p "$out"
fit="scale=1280:800:force_original_aspect_ratio=increase:flags=lanczos,crop=1280:800"
still="scale=960:600:force_original_aspect_ratio=increase:flags=lanczos,crop=960:600"
x264=(-an -c:v libx264 -preset medium -crf 25 -maxrate 1150k -bufsize 2300k -pix_fmt yuv420p -movflags +faststart -threads 1)

# Where a clip starts playing when that is not its first frame: the same times as CUTS in src/proto/pitches.ts.
declare -A starts=([stitch]=1.4 [derma]=6.8 [grow-your-plant]=2 [maze-generator]=3.6)

# id, source, start, seconds, extra filter before fitting (or "-")
clip() {
  local vf=$fit; [ "$5" != "-" ] && vf="$5,$fit"
  ffmpeg -v error -y -ss "$3" -t "$4" -i "$2" -vf "$vf,fps=30" "${x264[@]}" "$out/$1.mp4"
  poster "$1"
}
poster() { ffmpeg -v error -y -ss "${starts[$1]:-0}" -i "$out/$1.mp4" -frames:v 1 -q:v 4 "$out/$1.jpg"; }
# name, source, time, extra filter
shot() {
  local vf=$still; [ "$4" != "-" ] && vf="$4,$still"
  ffmpeg -v error -y -ss "$3" -i "$2" -frames:v 1 -vf "$vf" -q:v 5 "$out/$1.jpg"
}
# A short moment for a beat: name, source, start, seconds, extra filter
beat() {
  local vf="scale=960:600:force_original_aspect_ratio=increase:flags=lanczos,crop=960:600"; [ "$5" != "-" ] && vf="$5,$vf"
  ffmpeg -v error -y -ss "$3" -t "$4" -i "$2" -vf "$vf,fps=30" "${x264[@]}" -crf 27 -maxrate 700k "$out/$1.mp4"
  poster "$1"
}
job() { while [ "$(jobs -rp | wc -l)" -ge 2 ]; do wait -n; done; "$@" & }

dgc="crop=1000:625:372:300,eq=gamma=1.25:contrast=1.04"
hq="crop=1040:650:120:112"
pg="crop=632:395:646:150"
gyp="crop=1382:864:367:116"

job clip edgewood-remodeling $src/edgewood-tour-v3.webm 1.6 8 -
job clip pullworth $src/pullworth-dashboard-v2.webm 0 4 -
job clip toonsync $src/toonsync-demo-v2.webm 0.6 4.9 -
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
job ffmpeg -v error -y -i $src/shadi-dashboard-home.png -vf "$fit" -q:v 4 $out/shadi.jpg

job shot edgewood-services $src/edgewood-tour-v3.webm 5 -
job shot edgewood-project $src/edgewood-tour-v3.webm 18.6 -
job shot edgewood-form $src/edgewood-tour-v3.webm 22.5 -
job shot heros-select $src/heros-quest/hero-selection.webp 0 "crop=iw*0.72:ih*0.72:iw*0.14:ih*0.06"
job shot heros-hud $src/heros-quest/gameplay.webp 0 -
job beat heros-fight $src/heros-quest/gameplay.mp4 10.8 4 "crop=620:388:330:180"
job shot pullworth-scans $src/pullworth-dashboard-v2.webm 2.2 "crop=1070:669:210:131"
job shot pullworth-home $src/pullworth-dashboard-v2.webm 0.5 "crop=1070:669:210:20"
job shot derma-result $src/derma-03.webp 0 "scale=-2:600,pad=960:600:-1:-1:color=0x0d1512"
job shot derma-pipeline $src/derma-11.webp 0 "scale=920:-2,pad=960:600:-1:-1:color=0x06080f"
job shot derma-matrix $src/derma-12.webp 0 "scale=-2:580,pad=960:600:-1:-1:color=white"
job beat dgc-paper $src/dont_get_caught_demo.mp4 16.4 4 "$dgc"
job shot dgc-looker $src/dont_get_caught_demo.mp4 40.8 "crop=1000:625:372:240,eq=gamma=1.2"
job shot dgc-cleared $src/dont_get_caught_demo.mp4 24 "$dgc"
job beat physics-prop $src/physics-grab/demo.webm 12 4 "$pg"
job shot physics-jitter $src/physics-grab/04-rotation-jitter-fix.png 0 -
job shot physics-server $src/physics-grab/03-server-validation.png 0 -
job shot plant-garden $src/grow-your-plant-garden.webp 0 "crop=iw*0.62:ih*0.72:iw*0.18:0"
job shot plant-upgrades $src/grow-your-plant-upgrades.webp 0 "crop=iw*0.62:ih*0.72:iw*0.18:0"
job beat btb-logo $src/btb-logo-v2.webm 1.5 4.5 -
job shot btb-gallery $src/btb-tour-v2.webm 17.4 -
job beat luis-spin $src/luis-rosa-tour.webm 13 4.5 -
job shot luis-mural $src/luis-rosa-tour.webm 22.6 -
job shot stitch-home $src/stitch-docs-v1.webm 1.6 -
job shot stitch-table $src/stitch-docs-v1.webm 3.8 "crop=880:550:200:250"
job shot toonsync-feed $src/toonsync-demo-v2.webm 4.6 -
job shot toonsync-home $src/toonsync-demo-v2.webm 0.6 -
job shot shadi-nurse $src/shadi-dashboard-home.png 0 "crop=iw*0.4:iw*0.25:iw*0.22:ih*0.4"
job shot shadi-doctor $src/shadi-dashboard-home.png 0 "crop=iw*0.4:iw*0.25:iw*0.42:ih*0.4"
job shot maze-done public/videos/maze-generator-demo.mp4 32 "crop=480:300:400:225"
job shot maze-input public/videos/maze-generator-demo.mp4 26 "crop=600:375:340:200"
job shot zombies-play public/videos/zombies-game-demo.mp4 12 "crop=896:560:206:60"
job shot pm-home public/videos/project-manager-pro-demo.mp4 190 "crop=1088:680:0:40"
job shot pm-user public/videos/project-manager-pro-demo.mp4 20 "crop=960:600:160:80"
wait
ls -la "$out" | awk '{print $5, $9}'
du -ch "$out"/* | tail -1
