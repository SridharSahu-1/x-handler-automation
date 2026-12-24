#!/bin/zsh
# export.sh out-folder: draws every set and packs it as one picture: colour, depth, accent light side by side
cd ${0:a:h}; out=${1:a}; i=0
for n in home office stage night day; do ./shot.sh $n.png $i 864 1536 2; python3 pack.py $n.png $out/$n.webp; i=$((i+1)); done
