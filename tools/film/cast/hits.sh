# hits.sh <out> "<frames>" : collision check only, no pictures
cd "$(dirname "$0")"; M=~/.venvs/modal/bin/modal; F="$2"; J=""
for k in 0 1 2 3 4 5; do P=$(python3 -c "print(';'.join('$F'.split(';')[$k::6]))"); J="$J;;dress.py,duo.py,face.py,act.py,play.py,touch.py,reel.py@$1_$k@$P|0|270"; done
$M run lab.py::batch --jobs "${J#;;}" >/dev/null 2>&1; cat $1_?.log | grep -E "^(OK|HIT)|Error" | grep -v HIP | sort -k2 -n > $1.txt; grep -c OK $1.txt; grep -v ^OK $1.txt | cut -c1-420
