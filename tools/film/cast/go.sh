# go.sh <out> <samples> <width> <machines> <frames;…>  -> pictures and <out>.jpg
cd "$(dirname "$0")"; python3 - <<'P'
import json; d=json.load(open("shot/data.json")); d["vis"]=json.load(open("shot/visemes.json")); json.dump(d,open("shot/data2.json","w"))
P
~/.venvs/modal/bin/modal volume put -f reel-cast shot/data2.json /shot2.json >/dev/null; rm -rf $1
~/.venvs/modal/bin/modal run lab.py::film --script dress.py,duo.py,face.py,act.py,play.py,shot2.py --out $1 --frames 204 --samples $2 --width $3 --machines $4 --only "$5" 2>&1 | grep -E "^setup|pictures|Error|line [0-9]" | grep -v HIP
[ -n "$5" ] && ffmpeg -v error -y -pattern_type glob -i "$1/*.jpg" -frames:v 1 -vf "scale=300:-1,tile=${6:-7x3}" $1.jpg
