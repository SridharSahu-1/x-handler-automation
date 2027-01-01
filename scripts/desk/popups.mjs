import {T,ctx,text,rect,grad,glow,group,plane,box,smooth,spring,clamp} from './scene.mjs'

const {sin,PI}=Math
const ramp=(t,a,b)=>smooth((t-a)/(b-a))
const ink='#f4f8ff',muted='#a9b6c4'
function tile(parent,w,h,color=0x33404b){
 const g=group(parent),c=ctx(w*2,h*2)
 const shade=ctx(w+168,h+168)
 shade.shadowBlur=36;shade.shadowColor='#000000f2'
 rect(shade,84,84,w,h,16,'#040911ed')
 const shadow=plane(g,w+168,h+168,4,-23,-27,shade)
 shadow.rotation.x=0;shadow.material.depthWrite=false;shadow.renderOrder=-1
 const shell=box(g,w,h,19,0,0,-10,color,9,75)
 shell.material.emissive.setHex(0x0a0d11)
 const face=plane(g,w,h,0,0,1,c);face.rotation.x=0
 return {g,c,refresh:()=>{
  // The edge highlight tracks the tilt of the glass.
  c.save();c.globalCompositeOperation='screen'
  const x=w*(1+2*sin(g.rotation.y)+sin(g.rotation.z))
  rect(c,4,4,2*w-8,2*h-8,22,grad(c,x-w,0,x+w,h,'#a6dfff00','#cde6ff12','#90c1f400'))
  c.restore()
  face.material.map.needsUpdate=true
 }}
}
function badge(c,x,y,s){
 c.save();c.translate(x,y);c.scale(s,s)
 for(const side of [-1,1]){
  c.save();c.scale(side,1);c.fillStyle=side<0?'#38f0a7':'#19dbca'
  c.beginPath();c.moveTo(6,-36);c.lineTo(65,0);c.lineTo(6,36);c.closePath();c.fill();c.restore()
 }
 c.restore()
}
function plate(c,w,h,colors){
 c.clearRect(0,0,w,h)
 rect(c,0,0,w,h,29,grad(c,0,0,w/2,h,...colors))
 c.lineWidth=3;c.strokeStyle='#d2e6ff62';c.beginPath();c.roundRect(3,3,w-6,h-6,26);c.stroke()
}
function film(c,t,photos){
 plate(c,1200,456,['#314a44','#0d2322','#1c3831'])
 const x=1090-1032*ramp(t,17.23,18.84)
 rect(c,32,50,1136,357,10,'#080f10')
 c.save();c.beginPath();c.rect(38,55,1124,347);c.clip()
 for(let j=-1;j<11;j++){
  const start=40+150*j-130*(t-17.3)
  c.drawImage(photos[0].canvas,start,89,143,275)
  if(start<x){
   c.save();c.beginPath();c.rect(start,89,Math.min(x-start,143),275);c.clip()
   c.drawImage(photos[1].canvas,start,89,143,275);c.restore()
  }
  if(start>x){
   text(c,'SUNDAY',start+71,319,28,'#ffe44f',900,'center')
   rect(c,start+92,104,44,44,22,'#c41f13');text(c,'$18',start+114,133,19,ink,700,'center')
  }
  for(let i=0;i<5;i++)for(const y of [62,375])rect(c,start+i*30,y,18,14,3,'#81928e')
 }
 c.restore()
 glow(c,x,218,121,'#e9ffb985',2)
 rect(c,x-11,34,22,364,5,'#fffdea')
 c.beginPath();c.moveTo(x-29,389);c.lineTo(x+29,389);c.lineTo(x,425);c.fill()
}
function repo(c,t){
 plate(c,1200,456,['#161e28','#0c1118','#090c12'])
 badge(c,90,91,.62)
 text(c,'heygen-com /',165,113,56,muted,500)
 text(c,'hyperframes',531,113,54,ink,700)
 text(c,'Free, Apache-2.0',60,214,46,muted,400)
 rect(c,50,256,712,171,31,'#596270')
 rect(c,53,259,706,165,29,grad(c,0,259,0,424,'#293341','#161d26'))
 text(c,'★',89,377,111,'#ffd248')
 text(c,'Star',214,376,92,ink,700)
 rect(c,429,283,299,114,58,'#394453')
 const n=114*(1-(1-clamp((t-19.02)/2.23))**1.52)
 const count=Math.floor(n),delta=n-count
 const rise=n>109?ramp(delta,.22,.94):0
 c.save();c.beginPath();c.roundRect(429,283,299,114,58);c.clip()
 text(c,count+'k',578,371-rise*119,83,ink,700,'center')
 text(c,(count+1)+'k',578,490-rise*119,83,ink,700,'center')
 c.restore()
 glow(c,143,344,140+24*sin(t*15),'#ffbe4328')
 // A separate repository mark stays clear of the rolling count.
 c.save();c.translate(1027,305);c.rotate(.08)
 rect(c,-92,-92,184,184,92,'#252f3c')
 c.strokeStyle=ink;c.lineWidth=10;c.beginPath();c.moveTo(-33,-43);c.lineTo(-33,40)
 c.moveTo(-33,20);c.bezierCurveTo(-33,-10,33,24,33,-33);c.stroke()
 for(const [x,y] of [[-33,-46],[-33,44],[33,-40]])rect(c,x-15,y-15,30,30,15,ink)
 c.restore()
}
function workstation(photos){
 const c=ctx(1120,708)
 plate(c,1120,708,['#45464a','#1e2026','#22252a'])
 for(const [i,s] of ['Media','Source','Program','Levels'].entries()){
  const x=[17,275,587,912][i],w=[248,302,315,186][i]
  rect(c,x,40,w,223,3,'#111216')
  text(c,s,x+9,65,15,muted)
 }
 for(let i=0;i<12;i++){
  const x=26+(i%4)*58,y=79+Math.floor(i/4)*60
  c.drawImage(photos[i%4===0?0:1].canvas,0,370,720,720,x,y,51,41)
  rect(c,x,y+44,38,4,2,'#7d8187')
 }
 for(const [j,x] of [386,701].entries())c.drawImage(photos[1-j].canvas,x,72,81,163)
 for(let k=0;k<5;k++)rect(c,20+14*k,18,9,9,5,['#ee725f','#eac554','#7ccc83','#989a9c','#989a9c'][k])
 text(c,'Sunday   /   Sequence 01',560,29,17,ink,500,'center')
 rect(c,17,277,1081,344,4,'#101319')
 for(let i=0;i<82;i++)rect(c,122+11.8*i,285,1,i%5?6:16,0,'#8a919e')
 const colors=['#729bda','#86679c','#b97679','#649194','#c5a761','#71975b','#657ca9']
 for(let j=0;j<14;j++){
  const y=309+j*22
  text(c,(j<8?'V':'A')+(j%8+1),29,y+15,13,muted)
  rect(c,64,y+2,18,15,2,'#464d55');rect(c,88,y+2,18,15,2,'#687785')
  let x=121
  for(let i=0;x<1090;i++){
   const w=Math.min(1090-x,23+112*(.5+.5*sin(i*412+j*53)))
   rect(c,x,y,w-1,20,1,colors[(i+j*5)%7])
   if(j<8)rect(c,x+3,y+4,w*.54,3,1,'#ffffff64')
   else for(let a=2;a<w-2;a+=3){
    const h=2+14*Math.abs(sin(a*17+i+j))
    rect(c,x+a,y+10-h*.5,2,h,0,'#141c2980')
   }
   x+=w+2
  }
 }
 for(let i=0;i<28;i++)rect(c,28+i*23,648,18,21,3,colors[i%7])
 for(let i=0;i<11;i++){
  rect(c,710+i*27,637,4,49,1,'#111')
  rect(c,704+i*27,653+11*sin(i*3.7),16,8,1,'#c9d3d8')
 }
 rect(c,1013,628,64,64,32,'#999c9f');rect(c,1020,635,50,50,25,'#424751')
 return c.canvas
}
export function popups(front,photos){
 const hero=tile(front,600,228,0x30473f)
 const editor=tile(front,560,354,0x52545c)
 const timeline=workstation(photos)
 const confirm=tile(front,554,209)
 const allow=tile(confirm.g,175,79,0x1d4fa8)
 return t=>{
  hero.g.visible=t>=16.08&&t<21.98
  if(hero.g.visible){
   const {g,c}=hero
   const enter=spring((t-16.08)*1.45),exit=ramp(t,21.59,21.98)
   const a=ramp(t,16.97,17.46),b=ramp(t,18.62,19.14)
   const angle=PI*(a+b)
   g.rotation.set(angle-Math.round(angle/PI)*PI,.37*(1-enter)+.09*sin(t*3),.19-.26*a+.15*b-.065*sin(t*3))
   g.position.set(45*(1-enter)-20*b,111-297*enter-78*b-500*exit+24*sin(t*4),30)
   g.scale.setScalar(Math.max(.001,(.13+.87*enter)*(1-.24*exit)))
   if(a<.5){
    plate(c,1200,456,['#174e40','#0b2927','#091715'])
    badge(c,202,231,1.06);text(c,'HyperFrames',305,272,122,ink,800)
    for(const x of [33,1167])for(const y of [33,423])rect(c,x-6,y-6,12,12,6,'#bdecd3')
   }else if(b<.5)film(c,t,photos)
   else repo(c,t)
   hero.refresh()
  }
  confirm.g.visible=t>=22.14&&t<25.09
  if(confirm.g.visible){
   const {g,c}=confirm
   const u=spring((t-22.14)*1.67)*(1-ramp(t,24.84,25.09))
   g.position.set(0,-110-231*(1-u),40)
   g.scale.setScalar(Math.max(.001,u));g.rotation.z=.09*sin(2*t)
   plate(c,1108,418,['#222b39','#151923','#0b1018'])
   text(c,'Antigravity',56,82,49,ink,700)
   rect(c,42,116,1018,93,15,'#080e15')
   text(c,'$ npx skills add heygen-com/hyperframes',66,174,38,'#bfdbed',500,'left','Menlo')
   text(c,'Deny',446,333,51,muted)
   const press=Math.exp(-(((t-24.56)/.073)**2))
   allow.g.position.set(141,-53,45-32*press)
   allow.g.rotation.x=.16*(1-press)
   allow.g.scale.setScalar(Math.max(.001,spring((t-22.63)*1.46)*(1-.13*press)))
   plate(allow.c,350,158,t<24.58?['#6bb7ff','#1863ee','#113aab']:['#2bc798','#088565','#064431'])
   text(allow.c,t<24.58?'Allow':'Allowed',175,107,76,ink,700,'center')
   confirm.refresh();allow.refresh()
  }
  editor.g.visible=t>=32.55&&t<34.47
  if(editor.g.visible){
   const {g,c}=editor,enter=spring((t-32.55)*1.65),drag=ramp(t,33.69,34.4)
   g.position.set(62+749*drag,-218-470*(1-enter)+128*sin(PI*drag),95)
   g.rotation.set(.14,.12,-.063+.08*enter-.86*drag)
   g.scale.setScalar(.89+.07*enter)
   c.drawImage(timeline,0,0)
   for(let j=0;j<10;j++){
    const h=46+109*Math.abs(sin(j*3.8+t*11))
    rect(c,930+j*15,240-h,9,h,1,'#5fca81')
   }
   const seek=ramp(t,32.79,33.61)
   const x=162+370*seek
   // The preview monitor follows the edit point from the source into the graded clip.
   c.save();c.beginPath();c.rect(701,72,81,163);c.clip()
   c.drawImage(photos[1].canvas,701,72,81,163)
   c.beginPath();c.rect(701,72,81*seek,163);c.clip()
   c.drawImage(photos[0].canvas,701,72,81,163)
   c.restore()
   c.strokeStyle='#ffe099';c.lineWidth=4
   c.strokeRect(372,396,170,23)
   rect(c,373,397,168,21,2,'#ffe76855')
   text(c,'00:00:0'+Math.floor(6*seek)+':'+String(Math.floor(180*seek)%30).padStart(2,'0'),834,226,16,'#ccede8',500,'left','Menlo')
   rect(c,x,281,4,338,0,'#ff8155')
   rect(c,x-5,277,14,14,2,'#ff8958')
   c.fillStyle=grad(c,0,140,760,320,'#ffe3a840','#ffe3a800')
   c.fillRect(7,8,1104,690)
   editor.refresh()
   const point=g.localToWorld(new T.Vector3(-30,-26,12))
   return [360+point.x,640-point.y]
  }
 }
}
