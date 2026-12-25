# all.sh "<names>" [save]: builds the named characters in one cloud job
cd "$(dirname "$0")"; F=""; J=""
for n in $(echo $1); do case $n in riya|naina|simran|mummy2) k=girl;; *) k=boy;; esac; [ $n = mummy_fair ] && k=mama; J="$J;;base.py,dress.py,beauty.py,fair.py,show.py,$k.py@g_$n@$n|$2"; F="$F g_$n"; done
~/.venvs/modal/bin/modal run lab.py::batch --jobs "${J#;;}" > all.log 2>&1 || tail -5 all.log
for n in $(echo $1); do grep -E "Error|line [0-9]+, in <module>" g_$n.log | grep -vE "HIP|OPTIX" | sed "s/^/$n: /" | cut -c1-300; done; python3 sheet.py gb.jpg 560 $F
