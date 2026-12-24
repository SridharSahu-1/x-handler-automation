#!/bin/zsh
# shot.sh out.png set(0-4) width height samples: colour on the left, depth and accent light on the right
cd ${0:a:h}; { echo -n 'const GLSL=`'; cat set.glsl; echo '`;'; } > src.js.$$; mv src.js.$$ src.js
perl -e 'alarm 150; exec @ARGV' "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --enable-logging=stderr --use-angle=metal --hide-scrollbars --allow-file-access-from-files --user-data-dir=$PWD/prof-$1 --window-size=$(($3*2)),$4 --virtual-time-budget=60000 --timeout=140000 --screenshot=$PWD/$1 "file://$PWD/page.html?set=$2&w=$3&h=$4&aa=$5" > shot-$1.log 2>&1 < /dev/null; grep -E "CONSOLE|written" shot-$1.log | head -4 | cut -c1-500
