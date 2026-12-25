import sys
from PIL import Image,ImageDraw,ImageFont
C=[("riya","Riya","The fun best friend"),("naina","Naina","The glamorous one"),("simran","Simran","The festive cousin"),("mummy_fair","Mummy","Heart of every story"),("aarav","Aarav","The son, our hero"),("kabir","Kabir","The gym-loving friend"),("dev","Dev","The smart techie")]
W,H=720,900; F=lambda n:ImageFont.truetype("/System/Library/Fonts/Avenir Next.ttc",n,index=0)
S=Image.new("RGB",(W*4,H*2),"#f3e9dc")
for i,(f,n,t) in enumerate(C):
    x=(i%4)*W+(0 if i<4 else W//2); y=(i//4)*H; im=Image.open(f"g_{f}/a_card.jpg").resize((W,H),Image.LANCZOS); S.paste(im,(x,y)); g=Image.new("L",(1,220)); [g.putpixel((0,k),int(k/220*170)) for k in range(220)]; S.paste(Image.new("RGB",(W,220),"#1a1210"),(x,y+H-220),g.resize((W,220))); d=ImageDraw.Draw(S); d.text((x+36,y+H-132),n,font=F(62),fill="white"); d.text((x+38,y+H-58),t,font=F(28),fill="#f3e3d2")
S.save("cast_poster.jpg",quality=92); S.resize((1920,1200)).save("cast_small.jpg")
