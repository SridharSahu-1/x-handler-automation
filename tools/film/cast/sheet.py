# sheet.py <out.jpg> <row height> <folder>… : one row of pictures per folder
import sys,glob
from PIL import Image
H=int(sys.argv[2]); rows=[]
for d in sys.argv[3:]:
    im=[Image.open(p) for p in sorted(glob.glob(d+"/[a-z]_*.jpg"))]; im=[i.resize((round(i.width*H/i.height),H)) for i in im]; r=Image.new("RGB",(sum(i.width for i in im),H)); x=0
    for i in im: r.paste(i,(x,0)); x+=i.width
    rows.append(r)
S=Image.new("RGB",(max(r.width for r in rows),H*len(rows)))
for k,r in enumerate(rows): S.paste(r,(0,k*H))
S.save(sys.argv[1],quality=90)
