#!/bin/zsh
# shot.sh out.png kinds states w h aa bg
cd ${0:a:h}; { echo -n 'const GLSL=`'; cat toy.glsl; echo '`;'; } > src.js.$$; mv src.js.$$ src.js
n=$(echo $2 | tr ',' '\n' | wc -l); s=$(echo "$3" | tr ';' '\n' | wc -l)
perl -e 'alarm 150; exec @ARGV' "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --enable-logging=stderr --use-angle=metal --hide-scrollbars --allow-file-access-from-files --user-data-dir=$PWD/prof-$1 --default-background-color=${7:-ecebe5ff} --window-size=$(( ${8:-0} > 0 ? $4*${8:-0} : $4*n )),$(( ${8:-0} > 0 ? $5*((s+${8:-1}-1)/${8:-1}) : $5*s )) --virtual-time-budget=60000 --timeout=140000 --screenshot=$PWD/$1 "file://$PWD/page.html?cols=${8:-0}&k=$2&s=$(echo $3 | sed 's/;/%3B/g')&w=$4&h=$5&aa=$6" > shot-$1.log 2>&1 < /dev/null; grep -E "CONSOLE|written" shot-$1.log | head -4
