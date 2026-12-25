cd "$(dirname "$0")"; rm -rf $2; ~/.venvs/modal/bin/modal run lab.py::main --script $1 --out $2 --on ${3:-gpu} --args "$4" 2>&1 | grep -vE "^[✓│├└]|Fra:|Saved|^$|WARN|scripts dis|Read blend|^DRV|Stopping"| cut -c1-3000 > $2.log
(cd $2 && ffmpeg -v error -y -pattern_type glob -i '[a-z]*.jpg' -frames:v 1 -vf "scale=600:-1,tile=4x1" sheet_.jpeg); tail -8 $2.log
