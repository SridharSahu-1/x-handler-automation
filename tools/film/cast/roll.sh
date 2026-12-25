# roll.sh <out> <samples> <width> <machines> <frames;…> [columns x rows]
cd "$(dirname "$0")"; M=~/.venvs/modal/bin/modal; $M volume put -f reel-cast reel/data.json /reel.json >/dev/null; $M volume put -f reel-cast reel/news.png /news.png >/dev/null; rm -rf $1
$M run lab.py::film --script dress.py,duo.py,face.py,act.py,play.py,touch.py,${TUNE}reel.py --out $1 --frames 512 --samples $2 --width $3 --machines $4 --only "$5" 2>&1 | grep -E "^setup|pictures|Error|line [0-9]" | grep -vE "HIP|OPTIX"
[ -n "$5" ] && ffmpeg -v error -y -pattern_type glob -i "$1/*.jpg" -frames:v 1 -vf "scale=270:-1,tile=${6:-8x4}" $1.jpg
