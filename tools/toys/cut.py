# Packs one character's sheet into a single picture plus where each part goes: a head per turn, a small patch per
# expression on it, both arms in every position, and the body.  parts[name] = [x, y, w, h, x in the pack, y in the pack]
import sys,json
from PIL import Image,ImageChops
sheet,name,out=Image.open(sys.argv[1]).convert('RGBA'),sys.argv[2],sys.argv[3]
W,H=360,430; F=['calm','small','mid','wide','oo','blink','sad','sob','wow']; items=[]
cell=lambda c,r:sheet.crop((c*W,r*H,c*W+W,r*H+H))
def add(k,im,b=None):
    b=b or im.getchannel('A').getbbox()
    if b: items.append((k,im.crop(b),b))
for y in range(7):
    base=cell(0,y); add(f'h{y}',base)
    for i,f in enumerate(F[1:],1):
        im=cell(i,y); d=ImageChops.difference(base.convert('RGB'),im.convert('RGB')).convert('L').point(lambda v:255 if v>5 else 0); b=d.getbbox()
        if b: add(f'h{y}-{f}',im,(max(0,b[0]-1),max(0,b[1]-1),min(W,b[2]+1),min(H,b[3]+1)))
for r,s in((7,'l'),(8,'r')):
    for i in range(9): add(f'{s}{i}',cell(i,r))
add('body',cell(0,9))
items.sort(key=lambda t:-t[1].height); PW=1440; x=y=row=0; parts={}; place=[]
for k,c,b in items:
    if x+c.width>PW: x=0; y+=row+2; row=0
    place.append((c,x,y)); parts[k]=[b[0],b[1],c.width,c.height,x,y]; x+=c.width+2; row=max(row,c.height)
pack=Image.new('RGBA',(PW,(y+row+1)//2*2))
for c,x,y in place: pack.paste(c,(x,y))
pack.save(f'{out}/{name}.webp','WEBP',quality=90,alpha_quality=95,method=5)
json.dump({'w':pack.width,'h':pack.height,'parts':parts},open(f'{out}/{name}.json','w'),separators=(',',':'))
print(name,len(parts),'parts',pack.size)
