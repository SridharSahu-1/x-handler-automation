import numpy as np,sys
from PIL import Image,ImageDraw
out=[]
for f in sys.argv[2:]:
    z=np.load(f); P=z["M"][:,:,:3,3]; par=z["par"]; n=len(P); st=18; k=list(range(0,n,st)); W,H=92,170; im=Image.new("RGB",(W*20,H*((len(k)+19)//20)),"white"); d=ImageDraw.Draw(im); names=list(z["names"])
    for q,i in enumerate(k):
        ox,oy=(q%20)*W+W/2,(q//20)*H+H-8; h=P[i,0]
        f_=lambda p:(ox+(p[0]-h[0])*85,oy-p[2]*85)
        for j,a in enumerate(par):
            if a>=0: d.line([f_(P[i,a]),f_(P[i,j])],fill=(200,30,30) if "Left" in names[j] else (30,30,200) if "Right" in names[j] else 0,width=2)
        d.text((ox-44,oy-160),str(i),fill=0)
    d.text((5,H-12),f.split("/")[-1],fill=(0,120,0)); out.append(im)
S=Image.new("RGB",(1840,sum(i.height for i in out)),"white"); y=0
for i in out: S.paste(i,(0,y)); y+=i.height
S.save(sys.argv[1])
