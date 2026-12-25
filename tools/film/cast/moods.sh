cd "$(dirname "$0")"; B="dress.py,duo.py,face.py,moods.py"
~/.venvs/modal/bin/modal run lab.py::batch --jobs "$B@mm@mummy;;$B@ms@son" >/dev/null 2>&1
grep -hE "Error|line [0-9]" mm.log ms.log | grep -v HIP; python3 lab_sheet.py moods.jpg 8 mm ms
