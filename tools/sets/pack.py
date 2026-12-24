import sys
from PIL import Image,ImageFilter,ImageChops
im=Image.open(sys.argv[1]).convert('RGB'); W,H=im.width//2,im.height
col,dat=im.crop((0,0,W,H)),im.crop((W,0,2*W,H)); depth,light,_=dat.split()
# Far things a little out of focus, as a real lens would have them; glowing tubes bleed into the air around them.
far=depth.point(lambda v:max(0,min(255,int((138-v)*9)))).filter(ImageFilter.GaussianBlur(4))
col=Image.composite(col.filter(ImageFilter.GaussianBlur(2.6)),col,far)
light=ImageChops.add(light.filter(ImageFilter.GaussianBlur(1.2)),light.point(lambda v:v if v>150 else 0).filter(ImageFilter.GaussianBlur(26)).point(lambda v:min(255,int(v*1.1))))
# Depth spreads a little past every edge, so thin things such as a lamp pole move in one piece.
out=Image.new('RGB',(W*3,H)); out.paste(col,(0,0)); out.paste(depth.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(2)).convert('RGB'),(W,0)); out.paste(light.convert('RGB'),(2*W,0))
out.save(sys.argv[2],'WEBP',quality=90,method=6)
