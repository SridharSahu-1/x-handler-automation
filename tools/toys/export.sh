#!/bin/zsh
# export.sh out-folder [names...]: every head turn × expression, every arm position, and the body, for each character
cd ${0:a:h}; out=${1:a}; shift; mkdir -p $out
faces=("0,0,.8,0,1" ".26,0,.75,0,.9" ".55,0,.7,0,1" "1,0,.65,0,1" ".5,0,.3,0,.52" "0,1,.8,0,1" "0,0,-.7,-1,1" ".5,0,-.5,-1,1" ".85,0,.35,1,.85")
st=(); for y in -.54 -.36 -.18 0 .18 .36 .54; do for f in $faces; do st+=("$f,$y,0,.3,1"); done; done
for l in 3 4; do for u in 0 .125 .25 .375 .5 .625 .75 .875 1; do st+=("0,0,.8,0,1,0,$u,$u,$l"); done; done
st+=("0,0,.8,0,1,0,0,.3,2")
for n in ${@:-robot phone laptop coin bag document globe lock car chip rocket ball cloud gamepad chai mummy papa elder-woman elder-man boss hr client woman man}; do
  ./shot.sh sheet-$n.png $n "${(j:;:)st}" 360 430 3 00000000 9; python3 cut.py sheet-$n.png $n $out
done
