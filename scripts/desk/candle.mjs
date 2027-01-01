import {popups} from './popups.mjs'
import {keyboardPerformance} from './hardware.mjs'
import {captions} from './candle-script.mjs'
import {
 mug,pen,clearCheckout,desk,key,T,pi,clamp,ease,smooth,spring,windowAt,rand,ctx,rect,text,grad,glow,group,mesh,box,plane,
 scene,camera,renderer,shoot,out,diffuseHighlights,vignette,tint,phone,screen,display,
 keyboardAt,lid,monitor,editor,flash,screenLight,focusAt,laptop,project,burst
} from './scene.mjs'
clearCheckout()
const {sin,cos}=Math
const white='#fff9ed',yellow='#ffdf47',blue='#8acbff'
const center=(c,s,x,y,n,color=white,weight=700)=>text(c,s,x,y,n,color,weight,'center')
const progress=(t,a,b)=>smooth((t-a)/(b-a))
const tag=(c,s,x,y,size)=>{
 c.font='900 '+size+'px "Arial Black",sans-serif';c.textAlign='center'
 c.lineJoin='round';c.lineWidth=size*.144;c.strokeStyle='#180903';c.strokeText(s,x,y)
 c.fillStyle=yellow;c.fillText(s,x,y)
}
// Product photographs live on the moving glass display, in screen coordinates.
async function photo(url){
 const image=new Image()
 image.src=url
 await image.decode()
 return image
}
const [products,walnut]=await Promise.all([photo('/products.png'),photo('/walnut.png')])
desk.material.map.image=walnut
desk.material.map.needsUpdate=true
desk.material.roughness=.43
desk.material.bumpScale=.013
desk.material.envMapIntensity=.27
key.intensity=265
const plates=Array.from({length:4},(_,i)=>{
 const p=ctx(720,1512),w=products.width/4
 p.drawImage(products,w*i+7,0,w-14,products.height,0,0,720,1512)
 return p
})
const raw=plates[1]
function candle(c,t,monday){
 c.drawImage(plates[monday?2:0].canvas,0,0)
 const sway=sin(t*8.6)+.4*sin(t*15.4)+.26*cos(t*27)
 c.save()
 c.globalCompositeOperation='screen'
 glow(c,366+5*sway,505,272+19*sway,'#ff95284e')
 glow(c,367+3*sway,484,41+3*sway,'#ffcb528a',1.72)
 for(let i=0;i<36;i++){
  const a=(i*.618+t*(.29+.08*(i%4)))%1
  const x=365+190*sin(i*47+a*2)*a
  c.globalAlpha=sin(pi*a)*.76
  glow(c,x,529-a*387,2.2+i%3,'#ffe5a5eb',1.47)
 }
 c.restore()
}
function price(c,x,y,amount,scale){
 c.save();c.translate(x,y);c.scale(scale,scale);c.rotate(-.12)
 c.beginPath()
 for(let i=0;i<36;i++){
  const r=i%2?93:108
  c.lineTo(cos(i*pi/18)*r,sin(i*pi/18)*r)
 }
 c.closePath();c.fillStyle='#cc2717';c.fill();c.lineWidth=6;c.strokeStyle=white;c.stroke()
 center(c,'$'+amount,0,21,62);c.restore()
}
function reel(c,t,second=false){
 c.clearRect(0,0,720,1512);c.save();c.beginPath();c.roundRect(0,0,720,1512,73);c.clip()
 c.drawImage(raw.canvas,0,0)
 let reveal=progress(t,.02,1.13)-progress(t,1.86,3.55)+progress(t,4.9,5.78)-progress(t,7.92,8.32)+progress(t,30.1,31.4)
 if(second)reveal=1
 const edge=reveal*1000-140
 c.save();c.beginPath();c.rect(0,0,edge,1512);c.clip()
 candle(c,t,second)
 const gag=progress(t,55.8,56.39)
 if(gag){
  c.globalAlpha=gag
  c.drawImage(plates[3].canvas,0,0)
  c.globalAlpha=1
 }
 c.restore()
 if(reveal>0&&reveal<1){
  glow(c,edge,752,145,'#ffb437ec',13);glow(c,edge,740,30,'#fff4b3fb',55)
  rect(c,edge-4,0,8,1512,0,'#ffffff')
 }
 const title=t<8?reveal:clamp(spring((t-28.14)*1.8))
 if(title>0){
  c.save();if(t<8){c.beginPath();c.rect(0,0,edge,1512);c.clip()}c.translate(360,1100);c.scale(t<8?1:title,t<8?1:title)
  tag(c,gag>.5?'JUST A':'SMELLS LIKE',0,0,74)
  tag(c,gag>.5?'POTATO':second?'MONDAY':'SUNDAY',0,118,107);c.restore()
 }
 if(t>6.05&&t<8.04||t>29.05)price(c,559,252,gag>.5?0:second?22:18,spring((t<9?t-6.05:t-29.05)*2.2))
 if(t>53){
  for(const [i,s] of ['♥','○','➤'].entries())center(c,s,655,716+i*94,54,i?white:'#ff354e')
 }
 text(c,'9:41',53,56,30,white);text(c,'5G  ▰',569,56,28,white);rect(c,249,15,222,57,30,'#020304')
 rect(c,218,1473,284,9,5,'white')
 // Reflections from the overhead strip light move with the viewing angle.
 const highlight=220+camera.position.x*146+phone.rotation.y*410
 const reflection=grad(c,highlight-260,0,highlight+125,84,'#e8f1ff00','#e8f1ff09','#e8f1ff17','#fff6df00')
 rect(c,0,0,720,1512,0,reflection)
 c.strokeStyle='#fff1d860';c.lineWidth=3;c.beginPath();c.roundRect(2,2,716,1508,73);c.stroke()
 c.restore()
}
const prompt='Cut the long pauses, add captions, make the price pop.'
function desktop(t){
 const c=editor
 rect(c,0,0,1440,850,0,grad(c,0,0,1350,830,'#1c2028','#08090d','#11151d'))
 ;['#f45e56','#fcb436','#44d473'].forEach((col,i)=>rect(c,30+i*32,29,20,20,10,col))
 text(c,'Antigravity   /   '+(t<11?'New Project':'worst clip'),160,55,33,white)
 if(t<16.53){
  const y=275+6*sin(t*4)
  c.save();c.translate(720,211)
  const zoom=1+.63*Math.exp(-(((t-11.66)/.34)**2))
  c.scale(zoom,zoom);c.translate(-720,-211)
  c.lineWidth=50;c.lineCap='round';c.strokeStyle=grad(c,600,y,810,y-115,'#308fff','#9e78f6','#ff7849')
  c.beginPath();c.moveTo(634,y);c.bezierCurveTo(711,y,691,y-145,725,y-145);c.bezierCurveTo(754,y-145,756,y,819,y);c.stroke()
  c.restore()
  center(c,'Hey there, what should we build today?',720,416,59,white,500)
 }else{
  rect(c,856,138,492,107,37,'#292d37');center(c,'Set up HyperFrames',1102,207,41)
  text(c,'npx skills add heygen-com/hyperframes'.slice(0,Math.floor((t-16.53)*19)),95,358,38,'#aadaca',500,'left','Menlo')
  if(t>=24.57)text(c,'✓  Ready to edit',96,430,37,'#71efbb')
 }
 rect(c,64,485,1312,303,32,'#22252c')
 text(c,t<10.44?'▸   Select folder':'▸   worst clip',105,555,35,'#b0b5c4')
 const msg=t<15?'Ask anything…':t<16.53?'Set up HyperFrames'.slice(0,Math.floor((t-15)*16)):prompt.slice(0,Math.floor(Math.max(0,t-25.52)*47))
 text(c,msg,107,639,42,white,400)
 text(c,'+      Gemini     ⌄',107,744,32,'#b0b5c4')
 rect(c,1256,685,80,80,40,white);center(c,'↑',1296,741,57,'#111')
 const pulse=clamp((t-10.44)/.93)
 if(pulse>0&&pulse<1){
  c.save();c.globalAlpha=(1-pulse)**2
  c.shadowColor='#b6dfff';c.shadowBlur=36
  c.strokeStyle='#d2eaff';c.lineWidth=9
  c.beginPath();c.arc(720,385,48+1100*pulse,0,2*pi);c.stroke()
  glow(c,720,385,494,'#a7dcffac');c.restore()
 }
 const dim=windowAt(t,16.26,24.68,.38)
 if(dim)rect(c,0,0,1440,850,0,'rgba(0,0,0,'+(.31*dim)+')')
 const x=710+camera.position.x*76
 rect(c,0,0,1440,850,0,grad(c,x-620,0,x+400,282,'#b2c1fa00','#bfd5fe13','#a9c5fc00'))
 monitor.material.map.needsUpdate=true
}
// Physical title cards and props in front of the desk.
const front=new T.Scene(),lens=new T.OrthographicCamera(-360,360,640,-640,1,2400)
lens.position.z=1100
front.add(new T.HemisphereLight(0xffecd5,0x735249,1.7))
const light=new T.DirectionalLight(0xffefdc,3.4);light.position.set(4,6,5);front.add(light)
const board=group(front),panel=ctx(1200,650)
box(board,600,325,26,0,0,-14,0x323641,13)
const shade=ctx(800,520)
shade.shadowColor='#000000dc';shade.shadowBlur=45
rect(shade,100,97,600,325,22,'#000000db')
const cast=plane(board,800,520,9,-21,-32,shade)
cast.rotation.x=0;cast.material.depthWrite=false;cast.renderOrder=-1
const face=plane(board,600,325,0,0,1,panel);face.rotation.x=0
function card(t,start,end,x,y,scale=1,overshoot=1){
 const rise=spring((t-start)*1.58)
 const show=(rise<=1?rise:1+(rise-1)*overshoot)*(1-progress(t,end-.29,end))
 board.visible=show>.01
 board.scale.setScalar(Math.max(.001,show*scale))
 board.position.set(x,640-y-155*(1-show),30)
 board.rotation.set(.04*cos(t*2),.5*(1-show)+.06*sin(t*2),.062*sin(t*1.4))
 const c=panel;c.clearRect(0,0,1200,650)
 rect(c,0,0,1200,650,36,grad(c,0,0,1100,580,'#343842','#181b21','#0b0c11'))
 c.strokeStyle='#ffffff38';c.lineWidth=4
 c.beginPath();c.roundRect(3,3,1194,644,33);c.stroke()
 face.material.map.needsUpdate=true
}
function strip(c,t,top,n){
 for(let i=0;i<n;i++){
  const x=32+i*113
  rect(c,x,top,103,177,5,'#14151b')
  if(t<51||i<5){
   c.drawImage(screen.canvas,x+3,top+4,97,169)
   if(t<19)glow(c,x+51,top+77,66,'#ff9228b0')
  }
 }
 rect(c,34+1100*((t*1.34)%1),top-16,6,211,0,white)
}
const drawPopups=popups(front,plates)
const stars=[]
const path=new T.Shape()
for(let j=0;j<10;j++){
 const a=j*pi/5,r=j%2?12:26
 path.lineTo(sin(a)*r,cos(a)*r)
}
path.closePath()
const starGeo=new T.ExtrudeGeometry(path,{depth:6,bevelSize:3,bevelThickness:3,bevelSegments:2})
front.environment=scene.environment
const brass=new T.MeshStandardMaterial({color:0xffd46b,metalness:.58,roughness:.25,envMapIntensity:2.95,emissive:0x382006})
for(let j=0;j<118;j++){
 const star=mesh(front,starGeo,brass,0,0,0)
 stars.push({star,at:18.99+j*.024,x:(rand()-.5)*656,y:-613+rand()*142,spin:rand()*8,scale:.74+rand()*.81})
}
const dial=group(front)
const clockFace=ctx(800,800)
rect(clockFace,0,0,800,800,400,'#c49954');glow(clockFace,400,394,419,'#fff1bd')
for(let j=0;j<60;j++){
 clockFace.save();clockFace.translate(400,400);clockFace.rotate(j*pi/30)
 rect(clockFace,-2,-352,j%5?3:7,j%5?14:32,2,'#4c331888');clockFace.restore()
}
plane(dial,516,516,0,0,0,clockFace).rotation.x=0
const rim=mesh(dial,new T.TorusGeometry(259,17,18,100),new T.MeshPhongMaterial({color:0xb6a18b,shininess:55}),0,0,4)
rim.rotation.z=.1
box(dial,302,48,94,0,-267,-62,0x786452,20)
const needle=group(dial)
box(needle,9,280,9,0,82,13,0xc42e16,4)
mesh(dial,new T.SphereGeometry(23,32,18),brass,0,0,26)
const receipt=ctx(478,680)
rect(receipt,0,0,478,680,0,'#fff1c8')
for(const [s,y,n] of [['RECEIPT',89,45],['-----------------',145,37],['Video editor',225,43],['-----------------',286,37],['TOTAL',370,36],['$0.00',492,111]])center(receipt,s,239,y,n,'#2b2119')
for(let j=0;j<78;j++)rect(receipt,45+5*j,541,rand()*4,98,0,'#26160e')
const bill=plane(front,380,539,0,0,54,receipt);bill.rotation.x=0
const ticket=group(front)
const label=ctx(920,562)
label.beginPath();label.moveTo(0,99);label.lineTo(96,0);label.lineTo(824,0);label.lineTo(920,99)
label.lineTo(920,562);label.lineTo(0,562);label.closePath()
label.fillStyle=grad(label,0,0,880,560,'#faf4de','#fffefa','#dfd6bb');label.fill()
label.clip()
for(let i=0;i<12000;i++)rect(label,(i*527.734)%920,(i*453.22)%562,1,2,0,'#3227111c')
center(label,'For individuals',460,218,69,'#211d19')
center(label,'$0',304,469,230,'#171310')
text(label,'/ month',469,454,86,'#171310',600)
for(const [r,col] of [[56,'#8d6939'],[48,'#ebcb7c'],[33,'#1b1411']]){
 rect(label,460-r,76-r,r*2,r*2,r,col)
}
const paperTag=plane(ticket,392,240,0,-256,1,label);paperTag.rotation.x=0
const cord=box(ticket,2.5,170,2,0,-75,4,0xb4a280,.6)
cord.material.emissive.setHex(0x796036)
const folder=group(front)
box(folder,383,243,15,0,0,-12,0x378acf,7)
box(folder,161,62,11,-110,124,-12,0x419be6,5)
const file=plane(folder,150,281,0,0,1,raw);file.rotation.x=0
const blueTab=ctx(780,412)
rect(blueTab,0,0,780,412,32,grad(blueTab,0,0,0,412,'#b6eaff','#4ba7fb'))
center(blueTab,'worst clip',390,249,74,'#152f51')
plane(folder,390,206,0,-24,8,blueTab).rotation.x=0
function props(t){
 board.visible=false
 const c=panel
 // Reserve separate vertical space for the dial and the quota card, including its entrance.
 const quota=windowAt(t,45.82,48.94,.54)
 bill.visible=t>6.87&&t<8.22||t>31.68&&t<54
 if(t<9){
  bill.scale.setScalar(1);bill.position.set(96, -820+617*spring((t-6.87)*1.78)-650*progress(t,7.86,8.22),54)
  bill.rotation.z=-.13
 }else{
  bill.position.set(279,-566-282*windowAt(t,45.82,51.68,.54)-274*(1-progress(t,31.68,32.3))-270*progress(t,53.45,54),54)
  bill.scale.setScalar(.63);bill.rotation.z=-.33
 }
 folder.visible=t>=8.59&&t<10.52
 if(folder.visible){
  const k=progress(t,9.87,10.52)
  folder.position.set(251*(1-progress(t,8.59,9.54)),-103-87*progress(t,9.48,9.9)+323*k,2)
  folder.rotation.z=.18*sin(3*t);folder.scale.setScalar(spring((t-8.59)*1.24)*(1-k))
  file.position.set(-310*(1-progress(t,8.67,9.42)),280-245*progress(t,9.16,9.68),1)
 }
 for(const {star,at,x,y,spin,scale} of stars){
  const a=t-at
  star.visible=a>0&&t<25.43
  if(!star.visible)continue
  const k=clamp(a/1.07)
  star.position.set(221+53*sin(spin+5*k)+(x-221-53*sin(spin+5*k))*progress(k,.69,1),114+(y-114)*k*k+62*sin(pi*k)+49*Math.abs(sin(15*Math.max(0,a-1.07)))*Math.exp(-6*Math.max(0,a-1.07))-610*progress(t,24.73,25.43),(115+spin*10)*(1-progress(k,.65,.8))-65*progress(k,.65,.8))
  const rest=progress(a,.73,1.1)
  star.rotation.set(.42*sin(spin+k*8), (spin+9*k)*(1-rest)+.47*sin(spin)*rest, spin+4*k)
  star.scale.setScalar(scale*ease(a*8)*(.64+.43*k))
 }
 dial.visible=t>42.8&&t<51.68
 if(dial.visible){
  const k=progress(t,42.8,44.12),zoom=progress(t,48.94,49.83)
  dial.position.set(664-611*k-53*zoom,14+64*k+49*quota-84*zoom-990*progress(t,51.19,51.68),10)
  dial.rotation.y=-.44+.39*zoom;dial.rotation.z=.12*cos(t*2)
  dial.scale.setScalar(.71+.18*k-.16*quota+.22*zoom)
  needle.rotation.z=-1.36+.32*(t-43)+.95*sin(4*t)*windowAt(t,44,48,.35)
 }
 ticket.visible=t>=11.76&&t<13.32
 if(ticket.visible){
  const age=t-11.76
  ticket.position.set(44,338+601*(1-spring(age*1.54))+704*progress(t,12.95,13.32),20)
  ticket.rotation.set(.042*sin(age*8),.32*cos(age*6),.76*cos(7*age)*Math.exp(-1.56*age)-.1)
 }
 const dragPoint=drawPopups(t)
 if(t>=35.42&&t<43.08){
  const up=progress(t,39.86,40.8)
  card(t,35.42,43.08,0,819-421*up,.94-.24*up)
  text(c,'▤    rules  /  my-style.md',60,99,55,white)
  if(t>36.33)text(c,'Font',60,247,52,'#c3c4ce')
  if(t>36.33)tag(c,'SUNDAY',578,257,98)
  if(t>37.15){
   text(c,'Colors',60,395,52,'#c3c4ce')
   ;[yellow,'#e73128','#be7441','#341607'].forEach((color,i)=>{
    const r=115*ease((t-37.16-i*.083)*5)
    rect(c,319+164*i,309,r,r,23,color)
   })
  }
  if(t>38.01){
   text(c,'Cuts',60,557,52,'#c3c4ce')
   for(let j=0;j<Math.min(10,(t-38)*11);j++)c.drawImage(screen.canvas,310+j*80,463,70,135)
  }
 }else if(t>=46.39&&t<48.93){
  card(t,46.39,48.93,0,941,.85,.18);center(c,'FREE PLAN',600,162,63,blue)
  center(c,'“A meaningful quota”',600,367,95);center(c,'Refreshed weekly',600,511,72,'#ffce90')
 }else if(t>=51.42&&t<53.7){
  card(t,51.42,53.7,0,518,1.32)
  strip(c,t,255,10);center(c,'RENDERING    •    50%',600,164,64)
  rect(c,80,518,1030,22,10,'#485262');rect(c,80,518,515*ease((t-51.42)*2),22,10,yellow)
 }else if(t>=58.04){
  card(t,58.04,61.32,0,778,.89)
  center(c,'THE FREE SETUP',600,144,60,yellow)
  center(c,'Google Antigravity',600,285,97)
  center(c,'+ HyperFrames',600,397,90)
  rect(c,84,469,1032,126,58,yellow);center(c,'Link in bio   ↗',600,558,69,'#1c1412')
 }
 renderer.autoClear=false;renderer.clearDepth();renderer.render(front,lens);renderer.autoClear=true
 return dragPoint
}
function caption(t){
 if(t<.2)return
 const [at,phrase]=captions.findLast(a=>a[0]<=t)
 const words=phrase.split(' '),last=words.pop(),prefix=words.length?words.join(' ')+' ':''
 const size=Math.min(51,1120/phrase.length)
 const c=out,y=248+15*(1-ease((t-at)*7))
 c.save();c.font='400 '+size+'px "Helvetica Neue"'
 const a=c.measureText(prefix).width
 c.font='700 '+size+'px "Helvetica Neue"'
 const b=c.measureText(last).width,x=(720-a-b)/2
 c.shadowColor='black';c.shadowBlur=14
 text(c,prefix,x,y,size,'#e4e6ef',400)
 if(t>at){
  c.globalAlpha=smooth((t-at)/.13)
  c.strokeStyle='#88bfff';c.lineWidth=2;rect(c,x+a-5,y-size+4,b+10,size+10,3,'#366cbf44')
  c.strokeRect(x+a-5,y-size+4,b+10,size+10)
  for(const [u,v] of [[x+a-5,y-size+4],[x+a+b+5,y+14]])rect(c,u-4,v-4,8,8,4,'#a1cfff')
 }
 c.globalAlpha=1
 text(c,last,x+a,y,size,'white',700)
 c.restore()
}
const second=phone.clone(),other=ctx(720,1512)
const otherScreen=second.children[phone.children.indexOf(display)]
otherScreen.material=display.material.clone()
otherScreen.material.map=new T.CanvasTexture(other.canvas)
otherScreen.material.map.colorSpace=T.SRGBColorSpace
scene.add(second)
const home=[0,11.8,6.7,0,.35,-.54],wide=[.2,10.55,21.45,.22,3.48,-8.65]

const poses=[
 [0,-4.8,10.6,8.4,0,1.35,-.66],[1.53,.81,11.24,6.65,0,.5,-.73],[3.37,2,10.4,6,0,.41,-.52],
 [4.65,-.44,8.38,4.28,0,.34,-1.2],[5.84,-1.54,10.5,6.85,0,.35,-.65],[7.84,2,11.84,6.82,0,.36,-.61],
 [8.64,-2.8,11.6,7.41,0,.5,-.62],[9.57,-4.6,10.6,13.81,0,1.53,-6.74],
 [10.45,...wide],[11.51,-1.92,8.41,18.91,.28,3.26,-9.48],[12.82,1.38,8.67,20.9,.28,3.33,-9.52],
 [13.48,-5.13,7.88,-4.16,-3.59,.59,-9.57],[14.88,5.04,7.52,-4.14,4.28,.61,-9.45],
 [15.5,...wide],[16.35,1.2,8.43,18.42,.16,3.67,-9.35],[17.94,-2.04,9.3,19.28,.16,3.33,-9.04],
 [19.41,2.24,9.68,19.85,.12,3.46,-9.42],[21.56,-2.11,9.26,19.35,.12,3.17,-8.53],
 [22.25,3.2,11.91,8.55,0,.44,-6.94],[24.79,-1.49,10.25,8.19,0,.43,-7.3],
 [25.32,...wide],[26.48,-1.48,8.86,15.14,0,3.88,-10.41],
 [27.21,-2.55,12.92,8.19,0,.42,-.8],[28.61,1.73,11.93,6.72,0,.36,-.6],
 [30.17,-1.64,11.41,6.61,0,.43,-.72],[31.65,-4.7,7.6,12.94,0,3.7,-.17],
 [32.55,1.42,14.5,14.65,0,3.01,-1.65],[33.81,1.85,15.45,15.45,0,3.12,-1.75],[35.21,-2.53,7.24,15.4,0,3.39,-.54],
 [37.88,2.7,7.88,14.49,0,3.6,-.48],[39.73,1.26,7.46,14.49,0,3.51,-.37],
 [40.68,-3.22,8.78,20.96,0,4.91,-1.6],[42.73,1.18,7.86,20.77,0,5.4,-.93],
 [43.87,3.4,13.88,8.68,1.72,.44,-3.24],[48.41,-1.87,11.47,6.48,1.7,.46,-3.2],
 [50.96,2,7.14,6.08,2,1.47,-4.8],[51.63,-2,14.5,8.14,0,.54,-2.47],[53.52,2.57,13.58,8.31,0,.5,-1.7],
 [54.62,-1.83,11.87,6.6,0,.4,-.6],[56.71,1.12,11.26,6.48,0,.33,-.53],[58.02,...home],[61,-2.2,12.7,7.6,0,.42,-.62]
]
// Time-weighted Hermite splines carry velocity through waypoints. Limit
// tangents around rapid zooms so the camera cannot cross the desk.
function velocity(i,j){
 if(i<=0||i>=poses.length-1)return 0
 const a=poses[i-1],b=poses[i],c=poses[i+1]
 const left=(b[j]-a[j])/(b[0]-a[0]),right=(c[j]-b[j])/(c[0]-b[0])
 const cap=1.45*Math.min(Math.abs(left),Math.abs(right))
 return Math.max(-cap,Math.min(cap,(c[j]-a[j])/(c[0]-a[0])))
}
function move(t){
 const i=poses.findLastIndex(p=>p[0]<=t),a=poses[i],b=poses[i+1]||a
 const duration=b[0]-a[0],u=duration?(t-a[0])/duration:0
 const [,x,y,z,tx,ty,tz]=a.map((v,j)=>v+(b[j]-v)*smooth(u)+
  duration*u*(1-u)*((1-u)*velocity(i,j)-u*velocity(i+1,j)))
 camera.position.set(x,y,z);camera.lookAt(tx,ty,tz)
 camera.rotateZ(.026*sin(t*1.24)+windowAt(t,13.08,14.86,.34)*(.2-.38*progress(t,13.4,14.86)))
 camera.updateMatrixWorld()
 return new T.Vector3(tx,ty,tz)
}
function cursor(x,y,k){
 out.save();out.translate(x,y);out.scale(k,k)
 out.lineJoin='round';out.lineWidth=8;out.strokeStyle=white;out.fillStyle='#152031'
 const arrow=new Path2D('M0 0 L11 92 L32 69 L56 110 L75 99 L51 58 L84 52 Z')
 out.stroke(arrow);out.fill(arrow);out.restore()
}
window.frame=t=>{
 const focus=move(t)
 const upright=windowAt(t,30.43,42.79,.95),two=windowAt(t,40.62,42.75,.65)
 const settle=1-progress(t,0,1.66)
 phone.rotation.set((1.4-.34*windowAt(t,32.05,34.1,.49))*upright+.17*settle,-.115-.21*settle+.12*upright*sin(t*1.5),.052*upright*sin(t*2)+.1*settle)
 phone.position.set(-2.83*windowAt(t,9,26.44,.63)-1.22*windowAt(t,32,50.92,.65)-.86*two-.57*windowAt(t,32.05,34.1,.49),3.54*sin((1.4-.34*windowAt(t,32.05,34.1,.49))*upright)+1.32*settle+.08*upright,.28)
 second.visible=two>.01
 if(second.visible){
  reel(other,t,true);otherScreen.material.map.needsUpdate=true
  second.position.set(1.91,3.44*two,.18);second.scale.setScalar(two)
  second.rotation.set(1.42,.08,.17*(1-two))
 }
 reel(screen,t);display.material.map.needsUpdate=true
 const keysTime=t<11?7.02+(t-9.36)*1.23:t<13?8.36:8.27+1.36*clamp((t-13.31)/1.54)
 if(t<=15)keyboardAt(keysTime)
 else{
  keyboardAt(t<16.7?8.47+(t-15.1):t>=25.5&&t<26.99?8.49+(t-25.5):11)
 }
 keyboardPerformance(t,keysTime)
 if(t>51.1)lid.rotation.x=1.34+(pi-1.34)*progress(t,51.1,53.28)
 screenLight.intensity*=1-progress(t,51.1,53.24)
 desktop(t)
 flash.position.set(phone.position.x-.85,1.65,.28)
 flash.intensity=2+13*windowAt(t,.32,2.3,.6)+21*upright+16*windowAt(t,5.08,7.66,.53)+17*windowAt(t,53.81,58.2,.42)
 const deck=windowAt(t,9.06,26.38,.79)
 mug.position.x=-3.92-4.4*windowAt(t,7.95,27.3,.56)
 pen.position.x=3.32+3.9*windowAt(t,7.95,27.3,.56)
 flash.intensity*=1-.91*deck
 key.intensity=265-110*deck
 screenLight.intensity+=3*windowAt(t,16.24,18.84,.3)
 screenLight.color.setHex(0x93ccff).lerp(new T.Color(0x53ffc5),windowAt(t,16.24,18.84,.3))
 const scan=windowAt(t,13.22,14.91,.19)
 if(scan){
  const [x,z]=focusAt(keysTime)
  const spot=laptop.localToWorld(new T.Vector3(x,.55,z))
  const delta=spot.clone().sub(focus).multiplyScalar(scan*.79)
  camera.position.add(delta);focus.add(delta);camera.updateMatrixWorld()
 }
 const popup=windowAt(t,16.11,24.82,.32)
 if(popup){
  screenLight.intensity+=1.5*popup
  key.intensity*=1-.22*popup
 }
 if(upright)focus.lerp(phone.position,.74*upright)
 shoot(scene,focus,14)
 const dragPoint=props(t)
 out.drawImage(renderer.domElement,0,0)
 diffuseHighlights()
 rect(out,0,0,720,1280,0,vignette);rect(out,0,0,720,450,0,tint)
 if(t>=13.27&&t<15.13){
  const [fx,fz]=focusAt(keysTime),[x,y]=project(laptop,fx,.67,fz)
  out.save();out.globalAlpha=scan
  glow(out,x,y,242,'#95d3ff6e')
  const pulse=((t-13.2)*2.5)%1
  out.strokeStyle='rgba(201,231,255,'+(.72*(1-pulse))+')'
  out.lineWidth=4;out.beginPath();out.arc(x,y,94+123*pulse,0,2*pi);out.stroke()
  out.restore();cursor(x,y,windowAt(t,13.27,14.9,.19))
 }
 if(t>23.76&&t<24.97)cursor(488+120*(1-ease((t-23.76)*2)),805,windowAt(t,23.76,24.8,.14)*(1-.22*Math.exp(-(((t-24.55)/.06)**2))))
 if(dragPoint&&t>32.98){
  const reach=progress(t,32.98,33.57),[x,y]=dragPoint
  const click=Math.exp(-(((t-33.65)/.07)**2))
  glow(out,x,y,76,'#ffdd8544')
  cursor(x+138*(1-reach),y+115*(1-reach),windowAt(t,32.98,34.24,.16)*(.88-.22*click))
 }
 if(t>27&&t<30.4){
  const gap=1-progress(t,27.43,28.1)
  for(let j=0;j<124;j++){
   const x=j-62,h=5+29*sin(j*1.65-t*8)**2+17*cos(j*.61+t*6)**2
   rect(out,360+4*x+58*gap*Math.sign(x),1144-h/2,2.5,h,1,yellow)
  }
 }
 if(t>31&&t<32)burst(out,360,635,t-31.18,'#ffbe4b',236)
 if(t>53.85)burst(out,354,585,t-54.03,'#ffcb63',298)
 caption(t)
 return out.canvas.toDataURL('image/jpeg',.953)
}
window.candleReady=true
