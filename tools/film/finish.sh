#!/bin/sh
# Pictures + captions + voices + music -> <folder>/film.mp4.   sh tools/film/finish.sh <folder> [frames folder]
set -e
FF=$(node -e 'console.log(require("ffmpeg-static"))')
cd "$1"; F=${2:-frames}
node -e '
const p = JSON.parse(require("fs").readFileSync("plan.json", "utf8")), n = p.lines.length, end = p.frames / p.fps;
const v = p.lines.map((l, i) => `[${i + 3}:a]aresample=44100,adelay=${Math.round(l.start * 1000)}[v${i}]`).join(";");
console.log(`[0:v]scale=1080:1920:flags=lanczos[p];[p][1:v]overlay=format=auto:eof_action=repeat,format=yuv420p[o];${v};${p.lines.map((_, i) => `[v${i}]`).join("")}amix=inputs=${n}:normalize=0:duration=longest,apad,asplit[va][vb];[2:a]volume=0.55[m];[m][vb]sidechaincompress=threshold=0.04:ratio=5:attack=20:release=300[md];[va][md]amix=inputs=2:normalize=0:duration=shortest,afade=t=out:st=${end - 0.5}:d=0.5,loudnorm=I=-15:TP=-1.5,aresample=44100[a]`);' > graph.txt
set --; for w in $(ls line*.wav | sort -V); do set -- "$@" -i "$w"; done
END=$(node -e 'const p=JSON.parse(require("fs").readFileSync("plan.json","utf8"));console.log(p.frames/p.fps)')
"$FF" -y -loglevel error -framerate 24 -i "$F/%04d.jpg" -safe 0 -i text.txt -i music.wav "$@" -filter_complex_script graph.txt -map "[o]" -map "[a]" -t "$END" -r 24 -c:v libx264 -crf 18 -preset medium -c:a aac -b:a 160k -movflags +faststart film.mp4
