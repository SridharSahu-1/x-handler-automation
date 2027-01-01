"""Render five treatments from the timed narration, music and footage masters."""
from PIL import Image, ImageDraw, ImageFont, ImageChops, ImageFilter
import math as m, numpy as np, subprocess as sp, sys
from pathlib import Path
from functools import lru_cache
root=Path('/private/tmp/fivecuts')
out=Path('samples/directions')
W,H=720,1280
mode=int(sys.argv[1])
name=['','01-form','02-evidence','03-pulse','04-night-shift','05-folio'][mode]
pi=m.pi
S=m.sin
C=m.cos
@lru_cache(None)
def font(s,face=1):
 file,i={20:('Supplemental/Didot',0),21:('Supplemental/Didot',1),22:('Supplemental/Baskerville',2),23:('Menlo',0),24:('Avenir Next Condensed',8),25:('Avenir Next',2)}.get(face,('HelveticaNeue',face))
 return ImageFont.truetype('/System/Library/Fonts/'+file+'.ttc',s,index=i)
def label(draw,x,y,msg,size,face=1,color='white',align='mm',limit=630):
 f=font(size,face)
 if f.getlength(msg)>limit:f=font(int(size*limit/f.getlength(msg)),face)
 draw.text((x,y),msg,font=f,anchor=align,fill=color)
def ease(p):return 1-(1-min(1,max(0,p)))**4
def flat(c):return Image.new('RGB',(W,H),c)
def radial(color,x,y,r):
 a,b=np.mgrid[:320,:180]
 return Image.fromarray((np.exp(-((a-y/4)**2+(b-x/4)**2)/(r/4)**2)[:,:,None]*np.array(color)).astype('uint8')).resize((W,H))
def reader(file,h=H):
 proc=sp.Popen(['ffmpeg','-loglevel','error','-i',str(root/(file+'.mp4')),'-f','rawvideo','-pix_fmt','rgb24','-'],stdout=sp.PIPE)
 for i in range(480):yield Image.frombytes('RGB',(720,h),proc.stdout.read(720*h*3))
 proc.wait()
def grain():
 a=np.random.default_rng(21).normal(127,2,(H+80,W+80)).clip(0,255).astype('uint8')
 return Image.fromarray(a).convert('RGB')
noise=grain()
def texture(im,t):
 x=int(39+39*S(t*76));y=int(39+39*C(t*83))
 return ImageChops.add(im,noise.crop((x,y,x+W,y+H)),offset=-127)
def part(t,starts):
 i=max(k for k,a in enumerate(starts) if t>=a)
 return i,t-starts[i]
chrome=reader('chrome',720)
report=reader('report')
film=reader('film')
def form(t):
 i,a=part(t,[0,2.97,4.65,6.86,8.57,10.02,11.86,13.68])
 phrases=['The same bug','Save the input.','And the result','Reproduce it.','Write a test','Watch it fail.','Fix the bug.','Keep the test.']
 im=flat('black')
 obj=next(chrome)
 zoom=1+.055*S(t*1.5)+(.4 if i in [2,4] else .08)*(1-ease(a*1.5))
 size=int(720*zoom)
 im.paste(obj.resize((size,size)),((W-size)//2,int(497+15*C(t)) -size//2))
 im=ImageChops.add(im,radial([10,26,60],360+280*S(t*.65),670,460))
 if i==7:im=ImageChops.add(im,radial([12,42,85],360,500,200))
 d=ImageDraw.Draw(im)
 label(d,360,918+int(42*(1-ease(a*2.5))),phrases[i],85,1)
 sub={0:'came back?',2:'you expected.',4:'for that input.'}.get(i)
 if sub and a>.4:label(d,360,1014+int(24*(1-ease((a-.4)*3))),sub,74,7,'#a6c9ff')
 return im
def evidence(t):
 i,a=part(t,[0,2.96,4.6,6.82,8.55,10.13,11.84,13.67])
 yellow='#ffe332'
 im=next(report).point(lambda v:v*.68)
 d=ImageDraw.Draw(im)
 d.rectangle((45,142,277,187),fill=yellow)
 label(d,60,165,'BUG REPORT  /  07',20,23,'black','lm')
 if i==0:
  for j,word in enumerate(['THE SAME','BUG CAME','BACK?']):
   u=ease((a-j*.23)*3)
   x=53-730*(1-u)
   label(d,x,530+143*j,word,156,24,yellow if j==2 else 'white','lm')
  d.line((54,910,54+int(400*ease((a-1)*2)),900),fill=yellow,width=10)
 else:
  sheet=Image.new('RGB',(640,480),'#f5f1e6')
  q=ImageDraw.Draw(sheet)
  label(q,36,51,'07  /  CART TOTAL',24,23,'#2d302d','lm')
  q.line((34,94,600,94),fill='black',width=3)
  rows=[('INPUT','2 × $15'),('EXPECTED','$30'),('ACTUAL','$15' if i<6 else '$30')]
  for k,(key,val) in enumerate(rows):
   y=160+91*k
   if k==min(2,i-1):
    q.rectangle((28,y-31,29+int(574*ease(a*2.8)),y+30),fill=yellow)
   label(q,40,y,key,28,23,'#171818','lm')
   label(q,586,y,val,41,1,'#191919','rm')
  if i>=4:
   label(q,36,427,'assert total(2, 15) == 30',28,23,'#146443' if i>=6 else '#ba2a14','lm')
  sheet=sheet.convert('RGBA').rotate(3.4*S(t*.65)+1.5,Image.Resampling.BICUBIC,expand=True)
  im.paste(sheet,((720-sheet.width)//2,int(295+900*(1-ease((t-2.96)*2.8)))),sheet)
  if i>=5:
   stamp=Image.new('RGBA',(248,90))
   z=ImageDraw.Draw(stamp)
   ink='#94fb94' if i>=6 else '#ff5b33'
   z.rectangle((4,4,243,84),outline=ink,width=6,fill='#121212')
   label(z,124,44,'PASS' if i>=6 else 'FAIL',58,9,ink)
   stamp=stamp.rotate(9,expand=True)
   im.paste(stamp,(400,718),stamp)
  cap=['','Save the input','and the expected result.','Reproduce the bug.','Write a test','that fails.','Fix the bug.','Keep the test.'][i]
  d.rectangle((26,910,694,1026),fill='#151515')
  label(d,359,965+20*(1-ease(4*a)),cap,60,1,'white',limit=610)
 return texture(im,t)
def pulse(t):
 starts=[0,.94,1.65,2.99,3.84,4.64,5.49,6.84,7.65,8.62,9.4,10.27,11.82,12.66,13.65,14.51]
 words=['SAME','BUG','AGAIN?','SAVE','INPUT','EXPECTED','RESULT','REPRODUCE','THE BUG','WRITE','A TEST','FAIL','FIX','THE BUG','KEEP','THE TEST']
 i,a=part(t,starts)
 ink,lime,blue='#11111b','#dbff33','#594bff'
 bg,fg,spot=[(blue,'white',lime),(lime,ink,blue),(ink,lime,blue),(ink,'white',lime)][(i//2)%4]
 im=flat(bg)
 d=ImageDraw.Draw(im)
 # Two interlocking spatial spirals. Sort by camera depth, then project.
 dots=[]
 for j in range(160):
  h=j/159
  ang=h*4*pi+t*3.4
  x,y,z=295*C(ang),1120*(h-.5),295*S(ang)
  r=.72*S(t*.82)+.16
  x,y=x*C(r)+y*S(r),y*C(r)-x*S(r)
  scale=970/(1050-z)
  dots.append((z,360+scale*x,640+y*scale,scale*(12+21*S(h*pi)**2),j))
 def sweep(front):
  for z,x,y,r,j in sorted(dots):
   if (z>210)!=front:continue
   if 458<y<822: continue
   col=spot if j%16<11 else fg
   d.ellipse((x-r,y-r,x+r,y+r),fill=col,outline=bg,width=2)
   if j%16<11:d.ellipse((x-r*.55,y-r*.56,x-r*.23,y-r*.24),fill='white')
 sweep(False)
 word=words[i]
 overlay=Image.new('RGBA',(720,370))
 label(ImageDraw.Draw(overlay),360,180,word,286,24,fg,limit=665)
 k=ease(a*5.4)
 overlay=overlay.resize((720,int(370*(.35+.65*k)))).rotate((1-k)*(-18 if i%2 else 18)-4,Image.Resampling.BICUBIC,expand=True)
 im.paste(overlay,((720-overlay.width)//2,int(640-overlay.height/2+235*(1-k))),overlay)
 sweep(True)
 return im
def night(t):
 im=next(film).point(lambda v:255*(v/255)**.74)
 im=ImageChops.subtract(im,radial([50,46,40],360,875,260))
 d=ImageDraw.Draw(im)
 starts=[0,1.48,2.95,4.56,5.37,6.82,8.55,9.22,10.34,11.82,13.72]
 i,a=part(t,starts)
 words=['The same bug','came back?','Save the input','and the result','you expected.','Reproduce the bug,','then','write a test','that fails.','Fix the bug.','Keep the test.'][i]
 color='#ffbf76' if i in [1,4,8,10] else '#f6f4ed'
 y=841+int(20*(1-ease(a*4)))
 for dx,dy,col in [(1,3,'#101014'),(0,0,color)]:
  label(d,360+dx,y+dy,words, 69,22 if i in [1,4,8,10] else 25,col)
 return im
angles=np.linspace(0,2*pi,380)
def folio(t):
 i,a=part(t,[0,2.97,4.56,6.81,8.62,10.31,11.82,13.69])
 dark=i in [0,3,4,5,7]
 bg,fg,gold=('#38101c','#fff3d4','#c6965e') if dark else ('#ede6d3','#31131b','#9d6a3a')
 im=flat(bg)
 d=ImageDraw.Draw(im)
 for j in range(32):
  u=j/32
  theta=angles+t*.2+u*1.4
  rr=215+70*np.cos(angles*(3+i%3)+t*.74+u*2)+34*S(t*.7)
  x=360+rr*np.cos(theta)
  y=458+rr*np.sin(theta)*.85
  d.line(list(zip(x,y)),fill=gold,width=1)
 label(d,360,129,'T H E   E N G I N E E R I N G   R E V I E W',18,10,fg)
 d.line((54,167,666,167),fill=gold)
 lines=[('The same bug','came back?'),('Save the','input.'),('And the result','you expected.'),('Reproduce','the bug.'),('Write','a test'),('Watch it','fail.'),('Fix','the bug.'),('Keep','the test.')][i]
 for j,l in enumerate(lines):
  label(d,360,826+106*j+int(38*(1-ease((a-j*.09)*3))),l,98 if j==0 else 106,20+j,fg)
 d.line((55,1090,665,1090),fill=gold)
 label(d,360,1137,'F O L I O    /    0'+str(i+1),18,10,fg)
 return texture(im,t)
fn=[None,form,evidence,pulse,night,folio][mode]
mix='[1:a]highpass=f=80,volume=19dB,acompressor=threshold=0.16:ratio=2:attack=10:release=90:makeup=1.4[vo];[2:a]volume=-7dB,afade=t=out:st=15:d=1[bed];[vo][bed]amix=inputs=2:normalize=0,alimiter=limit=0.89:latency=1[a]'
p=sp.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','720x1280','-r','30','-i','-','-i',str(root/'audio/vo.wav'),'-i',str(root/f'audio/{mode}.wav'),'-filter_complex',mix,'-map','0:v','-map','[a]','-c:v','libx264','-pix_fmt','yuv420p','-preset','veryfast','-crf','21','-threads','3','-c:a','aac','-b:a','192k','-movflags','+faststart',str(out/(name+'.mp4'))],stdin=sp.PIPE)
for j in range(480):
 im=fn(j/30)
 if j==(113 if mode==4 else 40):im.save(out/(name+'.jpg'),quality=92)
 if j>469:im=Image.blend(im,flat('black'),(j-469)/10)
 p.stdin.write(im.tobytes())
p.stdin.close()
assert p.wait()==0
