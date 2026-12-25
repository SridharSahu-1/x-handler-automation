import sys,re,glob
from PIL import Image,ImageDraw
out,cols=sys.argv[1],int(sys.argv[2]); T=[]
for d in sys.argv[3:]:
    names=dict(re.findall(r"^T (\d+) (.*)$",open(d+'.log').read(),re.M))
    for f in sorted(glob.glob(d+'/*.jpg')):
        im=Image.open(f); ImageDraw.Draw(im).text((6,6),names.get(str(int(f[-6:-4])),''),fill="black",font_size=max(16,im.width//17)); T.append(im)
    while len(T)%cols: T.append(Image.new('RGB',T[0].size))
w,h=T[0].size; S=Image.new('RGB',(w*cols,h*(len(T)//cols))); [S.paste(t,(i%cols*w,i//cols*h)) for i,t in enumerate(T)]; S.save(out,quality=90)
