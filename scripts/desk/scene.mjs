import {studio,lens} from './optics.mjs'
import {assertion,strokes,keys} from './typing.mjs'
import * as T from 'three'
import {RoundedBoxGeometry} from './round.js'
const W=720,H=1280,pi=Math.PI,{sin,cos}=Math
const clamp=x=>Math.min(1,Math.max(0,x)),ease=x=>1-(1-clamp(x))**4,smooth=x=>clamp(x)**2*(3-2*clamp(x))
let seed=33
const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
function ctx(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d')}
function rect(c,x,y,w,h,r,color){c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()}
function text(c,s,x,y,n,color,weight=600,align='left',face='Helvetica Neue'){
 c.fillStyle=color;c.font=weight+' '+n+'px "'+face+'"';c.textAlign=align;c.fillText(s,x,y)
}
function grad(c,x,y,x2,y2,...cols){const g=c.createLinearGradient(x,y,x2,y2);cols.forEach((v,i)=>g.addColorStop(i/(cols.length-1),v));return g}
function glow(c,x,y,r,col,sy=1){
 c.save();c.translate(x,y);c.scale(1,sy)
 const g=c.createRadialGradient(0,0,0,0,0,r);g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00')
 c.fillStyle=g;c.fillRect(-r,-r,r*2,r*2);c.restore()
}
function map(c){const t=new T.CanvasTexture(c.canvas);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t}
const scene=new T.Scene(),camera=new T.PerspectiveCamera(39,W/H,.05,90)
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
renderer.setSize(W,H);scene.background=new T.Color(0x0c0f18)
scene.environment=studio(renderer)
const shoot=lens(renderer,camera,W,H)
const alloy=color=>new T.MeshStandardMaterial({color,metalness:.74,roughness:.34,envMapIntensity:1.7})
const out=ctx(W,H)
const halo=ctx(W/4,H/4)
function diffuseHighlights(){
 halo.filter='brightness(1.24) contrast(240%) brightness(.48)'
 halo.drawImage(renderer.domElement,0,0,W/4,H/4)
 out.save()
 out.globalCompositeOperation='screen'
 out.filter='blur(19px)'
 out.globalAlpha=.38
 out.drawImage(halo.canvas,0,0,W,H)
 out.restore()
}
const group=(p,x=0,y=0,z=0)=>{const g=new T.Group();p.add(g);g.position.set(x,y,z);return g}
function mesh(p,geo,mat,x,y,z){const o=new T.Mesh(geo,mat);p.add(o);o.position.set(x,y,z);return o}
function box(p,w,h,d,x,y,z,col,r=.025,shine=30){
 return mesh(p,new RoundedBoxGeometry(w,h,d,2,r),new T.MeshPhongMaterial({color:col,shininess:shine,specular:0x585158}),x,y,z)
}
function plane(p,w,h,x,y,z,c,lit=false){
 const tex=map(c),params={map:tex,transparent:true}
 const obj=mesh(p,new T.PlaneGeometry(w,h),lit?new T.MeshLambertMaterial(params):new T.MeshBasicMaterial(params),x,y,z)
 obj.rotation.x=-pi/2;return obj
}
const cream='#fff1d9',gold='#ffbc66',teal='#68faca',red='#ff6859'
const wood=ctx(2048,2048)
wood.fillStyle='#723f25';wood.fillRect(0,0,2048,2048)
for(let i=0;i<26000;i++){
 const y=rand()*2050,x=rand()*2500-500
 wood.strokeStyle=rand()>.48?'#ffb06624':'#1c0c0836';wood.lineWidth=.25+rand()*2.1
 wood.beginPath();wood.moveTo(x,y);wood.bezierCurveTo(x+115,y+sin(y*.04)*6,x+234,y-3,x+rand()*600,y+sin(y*.017)*9);wood.stroke()
}
for(let i=0;i<8;i++){rect(wood,0,i*256,2048,3,0,'#201208b0');rect(wood,0,i*256+3,2048,2,0,'#ffba8344')}
const desk=plane(scene,32,32,0,0,0,wood,true)
desk.material=new T.MeshStandardMaterial({map:desk.material.map,roughness:.52,bumpMap:desk.material.map,bumpScale:.027,envMapIntensity:.42})
desk.receiveShadow=true
const wall=ctx(1024,512)
rect(wall,0,0,1024,512,0,'#090e1a')
glow(wall,724,490,360,'#4269b732')
glow(wall,290,488,226,'#ec874829')
for(let x=0;x<1024;x+=22)rect(wall,x,0,7,512,0,'#01030c66')
plane(scene,48,24,0,12,-16,wall).rotation.x=0
function shadow(p,w,h,x,z,opacity=.8){
 const c=ctx(384,384);c.shadowBlur=22;c.shadowColor='black';rect(c,33,34,318,318,28,'black')
 const s=plane(p,w*1.2,h*1.2,x,.009,z,c);s.material.opacity=opacity*.78;s.material.depthWrite=false
}
scene.add(new T.HemisphereLight(0xadbfff,0x795039,1.04))
function lamp(x,y,z,color,strength){const light=new T.PointLight(color,strength,35,2);light.position.set(x,y,z);scene.add(light);return light}
const key=new T.SpotLight(0xffd5ab,375,40,.81,.66,2)
key.position.set(-6,12,1)
key.target.position.set(0,0,-4)
key.castShadow=true
key.shadow.mapSize.set(2048,2048)
key.shadow.normalBias=.016
key.shadow.bias=-.00008
key.shadow.radius=4
key.shadow.camera.near=4
key.shadow.camera.far=27
scene.add(key,key.target)
lamp(5,8,-6,0xa7caff,91)
lamp(-6,4,-10,0xd5eaff,26)
const flash=lamp(-1,2,0,0xff8726,4)
function chassis(w,h,d,y,r,col){
 const path=new T.Shape()
 path.moveTo(-w/2+r,-d/2);path.lineTo(w/2-r,-d/2)
 path.absarc(w/2-r,-d/2+r,r,-pi/2,0,false);path.lineTo(w/2,d/2-r)
 path.absarc(w/2-r,d/2-r,r,0,pi/2,false);path.lineTo(-w/2+r,d/2)
 path.absarc(-w/2+r,d/2-r,r,pi/2,pi,false);path.lineTo(-w/2,-d/2+r)
 path.absarc(-w/2+r,-d/2+r,r,pi,pi*1.5,false)
 const geo=new T.ExtrudeGeometry(path,{depth:h,bevelSegments:4,bevelSize:.025,bevelThickness:.022,curveSegments:14})
 const o=mesh(phone,geo,alloy(col),0,y,0)
 o.rotation.x=-pi/2
}
const phone=group(scene,0,0,.28);phone.rotation.y=-.12
shadow(phone,3.58,7.16,.04,.08,.61)
chassis(3.44,.26,6.98,.05,.405,0xad947a)
chassis(3.4,.048,6.94,.32,.39,0x131414)
for(const z of [-1.64,-.96])box(phone,.062,.103,.53,-1.727,.228,z,0xc5b49f)
const screen=ctx(720,1512),display=plane(phone,3.32,6.87,0,.401,0,screen)
display.material.transparent=false
display.material.alphaTest=.45
const laptop=group(scene,.28,0,-7.82);laptop.rotation.y=.045
shadow(laptop,12.66,7.58,.05,.07,.68)
box(laptop,12.6,.34,7.44,0,.21,0,0x8791a0,.16).material=alloy(0x8791a0)
box(laptop,4.95,.02,2.7,0,.39,2.14,0x444851)
const trackpad=box(laptop,4.89,.02,2.64,0,.405,2.14,0x8a93a3)
trackpad.material=alloy(0x8a93a3)
// The lid rotates around its rear edge. Its inner face points down at rest.
const lid=group(laptop,0,.696,-3.6)
box(lid,12.57,.19,7.27,0,0,-3.635,0x6a7180,.087,55).material=alloy(0x6a7180)
box(lid,12.49,.032,7.17,0,.095,-3.63,0x080911,.015)
const editor=ctx(1440,850),monitor=plane(lid,12.2,6.91,0,.116,-3.68,editor)
for(const x of [-4.55,4.55]){
 const pin=mesh(laptop,new T.CylinderGeometry(.155,.155,2,30),new T.MeshPhongMaterial({color:0x22252e}),x,.49,-3.57)
 pin.rotation.z=pi/2
}
const badge=ctx(256,256)
text(badge,'</>',128,160,106,'#282d3e',800,'center','Menlo')
plane(lid,1.62,1.62,0,-.1,-3.63,badge,true).rotation.x=pi/2
box(laptop,11.94,.04,3.98,0,.395,-1.39,0x0c0e15,.02)
const grille=ctx(80,1000)
for(let y=8;y<998;y+=11)for(let x=8;x<78;x+=11){
 rect(grille,x,y,6,6,3,'#080d18da')
}
for(const sign of [-1,1])plane(laptop,.235,3.71,sign*6.09,.383,-1.39,grille)
const rows=[
 ['esc','F1','F2','F3','F4','F5','F6','F7','F8','F9','F10','F11','F12','◉'],
 ['~',...'1234567890-=', 'delete'],
 ['tab',...'QWERTYUIOP[]','|'],
 ['caps',...'ASDFGHJKL;',"'","return"],
 ['shift',...'ZXCVBNM,./','shift'],
 ['fn','ctrl','opt','cmd','space','cmd','opt','←','↓','↑','→']
]
const caps3D=[]
const keyWidth={delete:1.68,tab:1.44,caps:1.78,return:1.94,shift:2.36,space:6,cmd:1.35}
const shapes=new Map()
for(const [j,row] of rows.entries()){
 const pitch=11.74/row.reduce((a,k)=>a+(keyWidth[k]??1),0)
 let left=-5.87
 for(const k of row){
  const dx=pitch*(keyWidth[k]??1),w=dx-.052
  const base=group(laptop,left+dx/2,.503,-3.015+j*.652)
  left+=dx
  if(!shapes.has(w))shapes.set(w,new RoundedBoxGeometry(w,.15,.598,2,.052))
  const plastic=new T.MeshPhongMaterial({color:0x15171d,shininess:53,specular:0x363943})
  mesh(base,shapes.get(w),plastic,0,0,0)
  const icon=ctx(Math.round(w*180),108)
  const width=icon.canvas.width
  const symbols={'cmd':'⌘','opt':'⌥','shift':'⇧','return':'↵','delete':'⌫','tab':'⇥','caps':'⇪'}
  const digit=/^[0-9]$/.test(k)
  if(symbols[k])text(icon,symbols[k],width-19,40,29,'#ecf2ff',500,'right','Arial')
  if(digit)text(icon,')!@#$%^&*('[Number(k)],width/2,37,27,'#ecf2ff',500,'center')
  text(icon,k==='space'?'':k,width/2,symbols[k]||digit?83:66,k.length>1?25:37,'white',500,'center')
  const sheen=grad(icon,0,0,0,108,'#c5daff24','#839cca02','#09132419')
  rect(icon,5,5,width-10,98,10,sheen)
  icon.lineWidth=3.8;icon.strokeStyle='white'
  const rim=ctx(icon.canvas.width,108)
  rim.strokeStyle='#ecfcff';rim.lineWidth=4
  rim.beginPath();rim.roundRect(4,4,rim.canvas.width-8,100,12);rim.stroke()
  const edge=plane(base,w,.60,0,.078,0,rim)
  edge.material.depthWrite=false
  const glyph=plane(base,w,.60,0,.077,0,icon)
  glyph.material.depthWrite=false
  caps3D.push({base,k,plastic,glyph,edge})
 }
}
const screenLight=lamp(0,2.7,-10.45,0x93ccff,0)
const keyLight=lamp(0,1,-9,0xffad55,0)
const keyHits=keys.flatMap(k=>k.shift?[k,{at:k.at-.042,key:'shift'}]:[k])
// The tracking light sweeps independently of the exact keypresses.
function focusAt(t){
 const u=smooth((t-8.27)/1.36),land=smooth((t-9.41)/.35)
 return [-4.05+8.1*u+.99*land,-1.46+.31*cos(4*pi*u)+.09*land]
}
function keyboardAt(t){
 const [cx,cz]=focusAt(t)
 const scan=windowAt(t,8.16,9.8,.15)

 const opening=smooth((t-7.02)/1.23)
 lid.rotation.x=pi-(pi-1.34)*opening-.032*Math.sin(clamp((t-8.04)/.34)*pi)
 const power=smooth((t-7.49)/.5)
 monitor.material.color.setScalar(.003+.997*power)
 screenLight.intensity=power*3.8
 keyLight.intensity=0
 for(const {base,k,plastic,glyph,edge} of caps3D){
  const x=base.position.x
  const radius=Math.hypot(cx-x,cz-base.position.z)
  const wake=power*Math.exp(-(((t-7.99-x*.045)/.15)**2))
  const wave=scan*Math.exp(-(radius**2)/1.36)
  const hop=(k==='return'?.73*windowAt(t,9.47,9.73,.1):0)+Math.exp(-(((t-8.01-x*.039-base.position.z*.04)/.092)**2))

  let travel=0,lit=0
  for(const hit of keyHits){
   if(hit.key!==k||(k==='cmd'||k==='shift')&&x>0)continue
   const age=t-hit.at
   if(age<-.1||age>.46)continue
   const hold=k==='cmd'?.23:.025
   travel=Math.max(travel,smooth((age+.068)/.068)*(1-smooth((age-hold)/.095)))
   lit=Math.max(lit,smooth((age+.07)/.073)*(1-smooth((age-hold)/.27)))
  }
  base.position.y=.503-.091*travel+.35*hop+.056*wave
  base.rotation.x=.05*travel-.32*hop
  const saveWave=Math.exp(-(((t-13.93-.056*Math.hypot(x+3.3,base.position.z+1.1))/.09)**2))
  const light=wave+.54*wake+.86*lit+.83*saveWave
  const impact=windowAt(t,9.83,9.96,.07)*Math.exp(-(((radius-13*(t-9.83))/1.12)**2))
  const green=t>13
  edge.material.opacity=clamp(.065*power+1.35*light)
  edge.material.color.setHex(green?0x77ffbf:0xc6e4ff)
  plastic.emissive.setRGB(.004+.08*light,.005+light*(green?.48:.17),.009+light*(green?.2:.33))
  if(impact>0){
   plastic.emissive.lerp(new T.Color(0xff4c29),impact)
   edge.material.color.lerp(new T.Color(0xffb090),impact)
  }
  if(keyLight.intensity<lit*.6){
   keyLight.position.copy(laptop.localToWorld(new T.Vector3(x,1.04,base.position.z)))
   keyLight.color.setHex(green?0x70ffc5:0x94cfff);keyLight.intensity=lit*.6
  }
  glyph.material.color.setScalar((.06+power*.78+lit))
 }
}
const mug=group(scene,-3.92,0,-1.16);shadow(mug,2.45,2.42,.13,.2)
mesh(mug,new T.CylinderGeometry(1.25,.88,2.06,64),new T.MeshPhongMaterial({color:0xe8dbbe}),0,1.04,0)
mesh(mug,new T.TorusGeometry(.67,.125,16,40),new T.MeshPhongMaterial({color:0xe8dbbe}),-1.2,1.12,0)
const coffee=ctx(512,512)
glow(coffee,256,256,260,'#50200aff');glow(coffee,256,256,250,'#4e210aff')
for(let j=0;j<1900;j++){const a=rand()*pi*2,r=224+rand()*26;rect(coffee,256+cos(a)*r,256+sin(a)*r,rand()*7,4,2,'#d8904677')}
const top=mesh(mug,new T.CircleGeometry(1.16,80),new T.MeshBasicMaterial({map:map(coffee)}),0,2.078,0);top.rotation.x=-pi/2
const lip=mesh(mug,new T.TorusGeometry(1.2,.054,12,70),new T.MeshStandardMaterial({color:0xf5e7d3,roughness:.16}),0,2.071,0)
lip.rotation.x=pi/2
top.material=new T.MeshStandardMaterial({map:top.material.map,roughness:.13,envMapIntensity:.72})
const pen=group(scene,3.32,0,-1);pen.rotation.y=-.41
shadow(pen,.27,5.3,.05,.05)
for(const [z,r1,r2,len,color] of [[0,.127,.127,4.96,0x263130],[2.71,.128,.012,.51,0xe9ad59],[-1.8,.137,.137,.14,0xe2b266],[-2.52,.13,.13,.1,0xd8b474]]){
 const o=mesh(pen,new T.CylinderGeometry(r1,r2,len,24),new T.MeshPhongMaterial({color}),0,.14,z);o.rotation.x=-pi/2
}
const paper=ctx(520,700),receipt=group(scene)
const slip=plane(receipt,2.76,3.71,0,.02,0,paper,true)
slip.geometry=new T.PlaneGeometry(2.76,3.71,1,48)
slip.material.side=T.DoubleSide

function bill(){
 rect(paper,0,0,520,700,0,'#fff6de')
 const line=(s,y,n=34)=>text(paper,s,260,y,n,'#282421',600,'center','Menlo')
 line('NORTH  /  COFFEE',88,41);line('ORDER  #024',148,25)
 line('-------------------',225)
 line('2   ×   $15.00',310,42);line('-------------------',393)
 line('EXPECTED',478);line('$30.00',570,82)
 for(let k=0;k<85;k++)rect(paper,48+5*k,613,rand()*4,40,0,'#332d2b')
}
bill()
function cup(c,x,y,angle){
 c.save();c.translate(x,y);c.rotate(angle)
 glow(c,0,196,164,'#1b0c06b0',.26)
 c.beginPath();c.moveTo(-128,-128);c.lineTo(128,-128);c.lineTo(95,182);c.quadraticCurveTo(0,220,-95,182);c.closePath()
 c.fillStyle=grad(c,-126,0,126,0,'#ad6534','#fff3d7','#e7bb83','#8a441e');c.fill()
 c.fillStyle=grad(c,-115,0,115,0,'#0e2920','#30604b','#132b20')
 c.beginPath();c.moveTo(-122,-49);c.lineTo(122,-49);c.lineTo(108,102);c.lineTo(-108,102);c.closePath();c.fill()
 text(c,'NORTH',0,44,42,cream,800,'center')
 for(const [w,y,h] of [[263,-185,40],[294,-159,36]])rect(c,-w/2,y,w,h,12,grad(c,-145,0,145,0,'#191717','#66544b','#100e0d'))
 c.restore()
}
function phoneUI(t){
 const c=screen,done=t>=14.96
 c.clearRect(0,0,720,1512);c.save();c.beginPath();c.roundRect(0,0,720,1512,70);c.clip()
 rect(c,0,0,720,1512,0,grad(c,0,0,0,1512,'#203931','#0c1615','#111518'))
 glow(c,266,496,472,done?'#4fffbe71':'#ffab4f93')
 text(c,'9:41',57,57,30,'white');text(c,'5G  ▰',576,57,28,'white');rect(c,250,17,220,57,30,'#030406')
 text(c,'N O R T H    /    C O F F E E',360,176,28,cream,600,'center')
 const qty=t<2.92?2:t<3.56?1:2
 const anim=t>2.92?ease((t-3.56)*3):1
 const raised=liftCups(t)
 c.save();c.globalAlpha=1-clamp(raised*2.2)
 cup(c,360-103*anim,486+11*sin(3*t),-.14*anim)
 if(qty===2)cup(c,360+115*anim,511+8*cos(3*t),.13*anim)
 c.restore()
 text(c,'Cold brew',58,830,62,cream,700)
 text(c,'$15.00 each',62,891,38,'#c0c9bf',400)
 rect(c,432,773,234,102,55,'#ffffff1e')
 text(c,'−',460,843,54,cream);text(c,String(qty),553,841,52,cream,700,'center');text(c,'+',610,841,50,cream)
 for(const at of [3.56]){
  const age=t-at
  if(age>=0&&age<.55){c.strokeStyle='rgba(255,240,210,'+(1-age/.55)+')';c.lineWidth=6;c.beginPath();c.arc(625,821,31+120*age,0,2*pi);c.stroke()}
 }
 rect(c,55,972,610,2,1,'#ffffff44')
 const alert=Math.max(windowAt(t,1.12,2.77,.22),windowAt(t,6.25,8.22,.15))
 if(alert){
  glow(c,530,1080,300,'#ff351957',.68)
  c.save();c.globalAlpha=alert;c.strokeStyle=red;c.lineWidth=6
  c.beginPath();c.ellipse(524,1093,167,72,-.09,0,2*pi*ease((t-(t<4?1.15:6.25))*2.8));c.stroke();c.restore()
 }
 text(c,'Total',58,1116,47,cream)
 c.save();c.translate(alert*9*sin(74*t)*Math.exp(-3*Math.max(0,t-(t<4?1.23:6.24))),0)
 const roll=smooth((t-14.73)/.3)
 c.beginPath();c.rect(280,1034,420,110);c.clip()
 text(c,'$15.00',660,1122-115*roll,88,qty===1?cream:red,700,'right')
 text(c,'$30.00',660,1237-115*roll,88,teal,700,'right')
 c.restore()
 rect(c,53,1232,614,136,75,done?teal:cream)
 text(c,done?'✓   Order confirmed':'Checkout',360,1318,47,'#132921',700,'center')
 rect(c,225,1475,270,8,4,'white')
 if(t>14.97){
  const u=spring((t-14.97)*2.1)
  c.save();c.translate(360,643+225*(1-u));c.scale(u,u)
  c.shadowColor='black';c.shadowBlur=30;rect(c,-216,-52,432,104,56,teal)
  c.shadowBlur=0;text(c,'✓   1 test passed',0,16,43,'#093426',700,'center')
  c.restore()
 }
 if(t>14.3&&t<15.1){
  const y=1850*clamp((t-14.3)/.8)-155
  rect(c,0,y-215,720,225,0,grad(c,0,y-215,0,y+10,'#4affbb00','#4affbb44','#c1ffdb99'))
  rect(c,0,y,720,4,0,'#d9fff9')
 }
 const x=t*.51*1050-110
 if(x>-300&&x<1200){
  const g=grad(c,x-280,0,x+140,0,'#ffa63600','#ffb75a36','#ffca7899','#ffb54800')
  rect(c,x-280,0,420,1512,0,g);glow(c,x,730,124,'#ffd06ed9',13);rect(c,x-2,0,5,1512,0,'#fffce4')
 }
 if(t<2.5){
  for(let j=0;j<64;j++){
   const age=(j*.618+t*1.7)%1
   c.fillStyle='rgba(255,233,166,'+(1-age)+')'
   c.fillRect(x-160*age,((j*179)%1512)-age*92,2+j%4,2+j%3)
  }
 }
 rect(c,0,0,720,1512,0,grad(c,-20,460,640,1020,'#ffffff19','#ffffff01','#ffffff00'))
 c.restore();display.material.map.needsUpdate=true
}
function code(t){
 const c=editor,pass=t>=12.54
 rect(c,0,0,1440,850,0,grad(c,0,0,1440,850,'#182132','#080c13','#131923'))
 ;[red,gold,teal].forEach((v,i)=>rect(c,35+39*i,35,22,22,11,v))
 if(t<8.3)text(c,'cart.test.js',720,60,34,'#e7edff',500,'center','Menlo')
 rect(c,24,91,1392,2,0,'#ffffff22')
 const opened=smooth((t-7.83)/.4)
 glow(c,720,425,610,'#619dff38')
 c.save();c.globalAlpha=opened
 const line=(s,y,color,n=47)=>text(c,s,376,y,n,color,500,'left','Menlo')
 text(c,'Checkout',720,210,74,cream,700,'center')
 text(c,'2 cold brews   ×   $15.00',720,277,42,gold,500,'center')
 const len=strokes.filter(s=>s.at<=t).length
 rect(c,321,334,798,186,26,'#030713')
 line('const total = price'+(pass?' * cups':''),410,pass?teal:'#eee',43)
 line(assertion.slice(0,len),481,'#c1bdff',43)
 if(t>8.4&&t<10.12)rect(c,378+25.9*len,437,4,50,2,cream)
 if(t>=10.05){
  const age=t-(pass?12.54:10.05)
  const scale=.91+.09*spring(age*2.5)
  c.translate(720+(pass?0:18*sin(age*52)*Math.exp(-age*7)),662)
  c.scale(scale,scale);c.translate(-720,-662)
  const color=pass?teal:red
  rect(c,321,562,798,200,26,color+'19')
  text(c,pass?'TEST PASSED':'TEST FAILED',720,624,35,color,700,'center')
  text(c,pass?'$30 = $30':'$15 ≠ $30',720,721,87,cream,700,'center','Menlo')
 }else if(t<8.17||t>9.92)text(c,'Run test  ↵',720,680,54,'#b6d9ff',600,'center')
 c.restore()
 const ring=clamp((t-7.83)/.62)
 if(ring>0&&ring<1){
  c.save();c.globalAlpha=1-ring;c.shadowColor='#a4dfff';c.shadowBlur=38;c.strokeStyle='#c4e4ff';c.lineWidth=8
  c.beginPath();c.arc(720,415,710*ring,0,pi*2);c.stroke();c.restore()
 }
 monitor.material.map.needsUpdate=true
}
const caps=[
 [.19,'The same bug'],[1.35,'came back?'],[2.96,'Save the input'],[4.56,'and the result'],[5.39,'you expected.'],[6.87,'Reproduce the bug,'],[8.55,'then write a test'],[10.25,'that fails.'],[11.83,'Fix the bug.'],[13.68,'Keep the test.']]
function captions(t){
 const i=caps.findLastIndex(([at])=>at<=t)
 if(i<0)return
 const [start,words]=caps[i],list=words.split(' '),key=list.pop(),prefix=list.join(' ')+' '
 const c=out,f=48,y=246+20*(1-ease((t-start)*6))
 c.font='400 '+f+'px "Helvetica Neue"';const a=c.measureText(prefix).width
 c.font='700 '+f+'px "Helvetica Neue"';const b=c.measureText(key).width
 const x=(W-a-b)/2
 c.save()
 if(t>8.13&&t<14.6){
  c.globalAlpha=Math.max(windowAt(t,8.13,8.4,.08),windowAt(t,9.34,9.68,.08),windowAt(t,13.18,14.37,.12))
  rect(c,x-18,y-55,a+b+36,82,16,'#060a14e8')
  c.globalAlpha=1
 }
 c.shadowColor='#000';c.shadowBlur=10;c.shadowOffsetY=2
 text(c,prefix,x,y,f,'#e4e1dc',400)
 const col='#91bfff'
 const draw=ease((t-start)*3.2)
 c.shadowBlur=0
 c.globalAlpha=draw
 rect(c,x+a-5,y-44,b+11,58,5,col+'21')
 c.strokeStyle=col;c.lineWidth=2
 c.strokeRect(x+a-5,y-44,b+11,58)
 for(const [xx,yy] of [[x+a-5,y-44],[x+a+b+6,y+14]])rect(c,xx-4,yy-4,8,8,4,col)
 c.globalAlpha=1
 text(c,key,x+a,y,f,'#ffffff',700)
 c.shadowBlur=0

 c.restore()
}
const vignette=out.createRadialGradient(360,640,270,360,640,790)
vignette.addColorStop(0,'#00000000');vignette.addColorStop(1,'#01061493')
const tint=grad(out,0,0,0,450,'#03040beb','#03061177','#03071100')
const poses=[
 [0, -3.2,8.15,5.7, 0,.25,-.7],
 [1.3, .86,9.92,5.3, 0,.23,-.62],
 [2.8, 2.1,8.4,3.6, 0,.22,.47],
 [3.04,-.85,6.25,3.54, .38,.25,.77],
 [4.29,-.1,6.84,3.2, .32,.28,.57],
 [4.81, 1.6,10.2,3.4, .48,.28,.58],
 [6.33, 2.56,9.4,3.12, .48,.31,.69],
 [6.99,-5.1,9.7,10.6, .14,1.2,-6.43],
 [7.47,-3.5,7.3,11.6, .15,2.38,-8.12],
 [8.13,.25,6.8,11.3, .24,3.65,-8.86],
 [8.39,-4.15,5.98,-4.51,-3.27,.66,-9.62],
 [9.48,4.46,5.14,-4.69,3.42,.65,-9.66],
 [9.76,6.08,3.76,-6.21,5.21,.63,-9.26],
 [9.91,6.12,3.69,-6.31,5.24,.62,-9.22],
 [10.23,-1.7,5.52,3.35, .24,3.86,-12.13],
 [10.56,-1.36,4.71,1.34, .24,3.76,-12.19],
 [11.62,1.37,4.37,1.17, .25,3.69,-12.14],
 [12.22,1.65,4.72,.75, .25,3.85,-12.31],
 [13.21,1.16,5.3,1.56, .25,3.84,-12.26],
 [13.61,-4.85,4.21,-5.75, -3.29,.47,-8.32],
 [14.12,-2.66,3.89,-5.46, -3.21,.52,-8.44],
 [14.76,1.85,9.15,5.28, 0,.36,-.42],
 [16,-.95,9.56,4.86, 0,.28,-.57]
]
// Integrate a short shutter on rapid moves. Titles are drawn once, at frame time.
window.frame=t=>{
 const fast=[[2.77,3.08],[4.27,4.86],[6.31,7.04],[8.12,8.43],[9.91,10.26],[13.2,13.62],[14.12,14.77]]
 const offsets=fast.some(([a,b])=>t>=a&&t<=b)?[-.003,-.0015,.0015,.003,0]:[0]
 offsets.forEach((delta,i)=>{
  expose(t+delta)
  out.globalAlpha=1/(i+1)
  out.drawImage(renderer.domElement,0,0)
 })
 out.globalAlpha=1
 diffuseHighlights()
 rect(out,0,0,W,H,0,vignette);rect(out,0,0,W,450,0,tint)
 accents(t)
 captions(t)
 return out.canvas.toDataURL('image/jpeg',.96)
}
function expose(t){
 const k=poses.findLastIndex(p=>p[0]<=t),a=poses[k],b=poses[k+1]||a
 const u=clamp((t-a[0])/(b[0]-a[0]||1)),v=smooth(u)
 // Use monotone cubic tangents to carry velocity through each dolly move.
 const slope=(a,b,i)=>(b[i]-a[i])/(b[0]-a[0])
 const tangent=(j,i)=>{
  if(j===0||j===poses.length-1)return 0
  const before=slope(poses[j-1],poses[j],i),after=slope(poses[j],poses[j+1],i)
  return before*after>0?2*before*after/(before+after):0
 }
 const [,x,y,z,tx,ty,tz]=a.map((n,i)=>n+(b[i]-n)*v+
  (b[0]-a[0])*u*(1-u)*((1-u)*tangent(k,i)-u*tangent(k+1,i)))
 const monitorView=smooth((t-8.14)/.34)-smooth((t-14.14)/.5)
 const pull=1.31+.08*cos(1.3*t)-.21*monitorView+.13*windowAt(t,8.18,9.62,.25)+.32*windowAt(t,9.91,13.18,.31)+.11*windowAt(t,6.57,8.14,.38)
 camera.position.set(tx+(x-tx)*pull,ty+(y-ty)*pull,tz+(z-tz)*pull)
 camera.lookAt(tx,ty,tz)
 camera.rotateZ(windowAt(t,8.16,9.84,.27)*(.19-.37*smooth((t-8.38)/1.23))+.056*sin(3*t)*windowAt(t,6.24,7.5,.56))
 camera.updateMatrixWorld()
 animateProps(t)
 flash.position.set(t<3?-2+t*1.9:1.7,1.83,1.44)
 flash.color.setHex(t>14.3?0x59ffbe:0xff8726)
 flash.intensity=t>14.3?2+8*Math.exp(-(((t-14.9)/.27)**2)):6+5*sin(t*3)+19*Math.exp(-((t-1)**2)*4)
 phoneUI(t);code(t)
 const focus=new T.Vector3(tx,ty,tz)
 if(receipt.visible)focus.lerp(receipt.position,.85*windowAt(t,4.44,7.6,.37))
 const macro=Math.max(windowAt(t,8.19,9.88,.21),windowAt(t,13.25,14.17,.28))
 shoot(scene,focus,12+macro*10)
 if(multiplier.visible)drawChip()

}

// Desk choreography is evaluated from time, so a scrub and a full render agree.
const spring=x=>x<=0?0:1-Math.exp(-6*x)*(cos(10*x)+.6*sin(10*x))
const windowAt=(t,start,end,rise)=>smooth((t-start)/rise)*(1-smooth((t-end)/rise))
const liftCups=t=>Math.max(windowAt(t,.08,2.52,.32),windowAt(t,3.56,4.27,.28))
const physical=(color,shininess=45)=>new T.MeshPhongMaterial({color,shininess,specular:0x99948a})
function cylinder(p,top,bottom,h,y,material){
 return mesh(p,new T.CylinderGeometry(top,bottom,h,56),material,0,y,0)
}
const cups=[-1,1].map(side=>{
 const g=group(phone)
 cylinder(g,.495,.375,1.29,0,physical('#ffddaa'))
 const sleeve=ctx(1024,192)
 rect(sleeve,0,0,1024,192,0,'#104a3c')
 text(sleeve,'NORTH',512,108,71,cream,800,'center')
 text(sleeve,'C O L D   B R E W',512,151,24,gold,500,'center')
 cylinder(g,.479,.416,.56,.01,new T.MeshLambertMaterial({map:map(sleeve)})).rotation.y=pi
 for(const [r,h,y,color] of [[.54,.09,.65,'#161720'],[.498,.14,.72,'#26262b'],[.42,.03,.802,'#141614'],[.399,.022,.82,'#393438']]){
  cylinder(g,r,r+.012,h,y,physical(color))
 }
 const rim=mesh(g,new T.TorusGeometry(.38,.018,10,56),physical('#c49859'),0,-.63,0)
 rim.rotation.x=pi/2
 const diffuse=ctx(128,128);glow(diffuse,64,64,64,'#040803cc')
 const shade=plane(phone,1.85,2.18,side*.58,.421,-1,diffuse)
 shade.material.depthWrite=false
 return {g,side,shade}
})
const plus=group(phone,1.238,.62,.31)
cylinder(plus,.289,.289,.11,0,physical('#995520'))
cylinder(plus,.285,.285,.07,.08,physical('#ffb03c'))
for(const angle of [0,pi/2])box(plus,.344,.043,.07,0,.124,0,0x132323).rotation.y=angle
const bug=group(phone)
const ball=(p,x,y,z,w,h,d,col)=>{
 const o=mesh(p,new T.SphereGeometry(1,30,20),physical(col,65),x,y,z)
 o.scale.set(w,h,d);return o
}
ball(bug,0,0,0,.322,.145,.397,'#19181a')
ball(bug,0,0,-.34,.199,.12,.17,'#14151b')
const legs=[]
for(const sign of [-1,1]){
 const wing=ball(bug,.147*sign,.08,.035,.17,.176,.33,'#fc311b')
 wing.rotation.y=.09*sign
 for(const [x,z] of [[.13,-.13],[.21,.02],[.115,.16]])ball(bug,x*sign,.247-.24*Math.abs(z),z,.042,.028,.051,'#151518')
 for(let j=-1;j<=1;j++){
  const leg=group(bug,sign*.2,-.03,.19*j)
  box(leg,.245,.045,.043,sign*.119,0,0,0x1d1518)
  box(leg,.047,.054,.16,sign*.226,-.018,.063,0x251a1d)
  legs.push({leg,sign,j})
 }
 const feeler=box(bug,.025,.021,.23,.114*sign,.03,-.512,0x282421)
 feeler.rotation.y=-sign*.45
}
const receiptInk=ctx(520,700)
receiptInk.drawImage(paper.canvas,0,0)
function printBill(t){
 const p=clamp((t-4.46)/.79),end=smooth((t-6.24)/1.84)
 receipt.visible=p>0&&end<1
 if(!receipt.visible)return
 const fly=sin(pi*end),dock=smooth((t-7.63)/.45)
 receipt.position.set(.58-.4*end-1.44*fly,1.13+.35*sin(pi*p)+3.17*end+1.3*fly,-.95+1.91*p-12.73*smooth((t-6.91)/1.17))
 receipt.rotation.set(-.04+.12*sin(t*3)+1.29*end,.19+.08*sin(4*t)-.48*fly,.05*cos(t*5)-.23*fly)
 receipt.scale.setScalar(1-.15*fly-.82*dock)
 const pos=slip.geometry.attributes.position
 for(let j=0;j<pos.count;j++){
  const a=1-(Math.floor(j/2)/48)*p
  slip.geometry.attributes.uv.setY(j,a)
  const bend=(1-p)*.56+.065+fly*.56
  pos.setXYZ(j,pos.getX(j),3.71*(a-.5),bend*(.52+.48*cos(6*a+3*t)))
 }
 pos.needsUpdate=true;slip.geometry.attributes.uv.needsUpdate=true;slip.geometry.computeVertexNormals()
 paper.clearRect(0,0,520,700)
 paper.drawImage(receiptInk.canvas,0,0)
 paper.fillStyle='#ffb00066';paper.fillRect(73,498,378*ease((t-5.36)*2.5),89)

 slip.material.map.needsUpdate=true
}
scene.add(camera)
// Render the floating code chip separately so it can cross the keyboard.
const layer=new T.Scene()
const chipCamera=new T.OrthographicCamera(-360,360,640,-640,1,1600)
chipCamera.position.z=800
layer.add(new T.HemisphereLight(0xffffff,0x73798b,2))
function drawChip(){
 renderer.autoClear=false
 renderer.clearDepth()
 renderer.render(layer,chipCamera)
 renderer.autoClear=true
}
function keycap(w,h,label,color,ink,size){
 const g=group(layer),surface=ctx(2*w,2*h)
 rect(surface,0,0,w*2,h*2,42,grad(surface,0,0,0,h*2,'#ffffff',color,color))
 rect(surface,4,5,2*w-8,2*h-9,39,color)
 text(surface,label,w,h+.7*size,size*2,ink,800,'center','Menlo')
 box(g,w,h,31,0,0,-15,0x343443,13,70)
 const face=plane(g,w,h,0,0,2,surface);face.rotation.x=0
 return g
}
const multiplier=keycap(272,98,'* cups','#6fffbe','#072719',52)
function animateTest(t){
 const snap=smooth((t-12.06)/.48)
 const pop=spring((t-11.57)*1.66)
 multiplier.visible=t>=11.57&&t<12.54
 if(!multiplier.visible)return
 monitor.updateWorldMatrix(true,false)
 const [x,y]=project(monitor,(970/1440-.5)*12.2,(.5-396/850)*6.91)
 multiplier.position.set(-145*(1-pop)+(x-360)*snap,-462+118*pop+(640-y+344)*snap,0)
 multiplier.rotation.set(.15*sin(t*10),.53*(1-snap),.15*(1-snap))
 multiplier.scale.setScalar(Math.max(.001,pop*(1-.51*snap)))
}
function animateProps(t){
 keyboardAt(t)
 const cupsUp=liftCups(t)
 for(const {g,shade,side} of cups){
  const at=t<3?.08:3.56
  const rise=clamp((t-at-(side>0?.13:0))/.45)
  const q=Math.min(cupsUp,1.35*rise)*(t>3?.86:1)
  g.visible=shade.visible=q>0
  g.scale.setScalar(q*(1+.145*sin(pi*rise)))
  g.position.set(side*(.46+.18*rise),.5+q*(.69+.21*sin(6*t+side)+.35*sin(pi*rise)), (t>3?-.7:-1.2)+.13*side)
  g.rotation.set(-1.05+.16*cos(t*4),side*.35*(1-rise)-.18,side*(-.17+.08*sin(4*t)))
  shade.material.opacity=q
 }
 const hit=3.56
 const button=windowAt(t,hit-.52,hit+.09,.18)
 plus.visible=button>0
 plus.scale.setScalar(.83*button)
 plus.position.y=.516+button*.23-.21*Math.exp(-(((t-hit)/.067)**2))
 const age=t<5?t-1.05:t-6.26
 bug.visible=age>=0&&age<1.85
 if(bug.visible){
  const u=ease(age*1.6)
  bug.position.set(-1.98+1.82*u,.64+.075*sin(age*15)**2,1.38+.22*sin(6*age))
  bug.rotation.set(.1,-pi/2+.19*sin(age*12),0)
  bug.scale.setScalar(.9*(1-smooth((age-1.4)*2.7)))
  for(const {leg,sign,j} of legs)leg.rotation.y=sign*(j*.62+.36*sin(42*age+j*3+sign))
 }
 printBill(t)
 animateTest(t)
 animateCoins(t)
}
function project(obj,x=0,y=0,z=0){
 const v=new T.Vector3(x,y,z).applyMatrix4(obj.matrixWorld).project(camera)
 return [(v.x+1)*360,(1-v.y)*640]
}
function burst(c,x,y,age,color,reach=145){
 if(age<0||age>.63)return
 const u=age/.63
 c.save();c.globalCompositeOperation='lighter'
 c.globalAlpha=(1-u)**2;glow(c,x,y,reach,color+'a0')
 c.lineCap='round';c.strokeStyle=color
 for(let i=0;i<27;i++){
  const a=i*2.4,r=reach*(.6+.45*sin(i*71)**2),d=r*ease(u)
  c.lineWidth=1+i%4
  c.beginPath();c.moveTo(x+cos(a)*d,y+sin(a)*d+u*u*75)
  c.lineTo(x+cos(a)*(d+36*(1-u)),y+sin(a)*(d+36*(1-u))+u*u*75);c.stroke()
 }
 c.restore()
}
function accents(t){
 const c=out
 if(t>8.21&&t<9.94){
  const [fx,fz]=focusAt(t)
  const [px,py]=project(laptop,fx,.68,fz)
  c.save();c.globalAlpha=windowAt(t,8.23,9.81,.12)
  c.translate(px,py);glow(c,0,0,245,'#91caff75')
  const pulse=(t*3)%1
  c.strokeStyle='rgba(188,222,255,'+(1-pulse)+')';c.lineWidth=3
  c.beginPath();c.arc(0,0,60+100*pulse,0,pi*2);c.stroke()
  const click=.94+.045*cos(t*30)-.29*Math.exp(-(((t-9.83)/.063)**2))
  c.scale(click,click)
  c.shadowColor='#97caff';c.shadowBlur=17;c.lineJoin='round';c.lineWidth=8;c.strokeStyle='white';c.fillStyle='#0c1626'
  const arrow=new Path2D('M0 0 L11 92 L32 69 L56 110 L75 99 L51 58 L84 52 Z')
  c.stroke(arrow);c.fill(arrow);c.restore()
 }
 if(t>8.45&&t<10.07){
  const typed=assertion.slice(0,strokes.filter(k=>k.at<=t).length)
  c.save();c.globalAlpha=windowAt(t,8.45,9.93,.13)
  rect(c,61,963,598,106,20,'#090d17ea')
  text(c,typed,89,1031,41,'#eeeaff',500,'left','Menlo')
  rect(c,93+c.measureText(typed).width,991,4,46,2,gold)
  c.restore()
 }
 if(t>=13.88&&t<14.45){
  c.save();c.globalAlpha=windowAt(t,13.88,14.3,.14)
  rect(c,129,321,462,80,40,'#091a1df2')
  text(c,'✓  cart.test.js saved',360,372,31,teal,600,'center','Menlo')
  c.restore()
 }
 const [x,y]=project(plus)
 for(const at of [3.56]){
  const a=t-at
  if(a>-.5&&a<.26){
   const p=spring((a+.5)*3),down=Math.exp(-((a/.085)**2))
   c.save();c.translate(x+54*(1-p)+11,y+94*(1-p)+13);c.rotate(-.26)
   c.scale(.96-.3*down,.96-.3*down)
   c.globalAlpha=windowAt(t,at-.5,at+.11,.15)
   c.shadowColor='black';c.shadowBlur=12;c.lineJoin='round';c.lineWidth=7;c.strokeStyle='#151c2b';c.fillStyle='#fff'
   const cursor=new Path2D('M0 0 L11 92 L32 69 L56 110 L75 99 L51 58 L84 52 Z')
   c.stroke(cursor);c.fill(cursor);c.restore()
  }
  burst(c,x,y,a,'#ffd48c')
 }
 if(t>4.42&&t<6.8){
  const [bx,by]=project(receipt,0,.04,1.05)
  burst(c,bx,by,t-5.45,'#ffbe52',105)
 }
 const [mx,my]=project(monitor,0,-1.9)
 if(t>10&&t<13.2){
  burst(c,mx,my,t-10.27,'#ff6542',200)
  burst(c,mx,my,t-12.54,'#67ffbd',224)
 }
 if(t>14.48){
  const [ax,ay]=project(phone,0,.49,-.5)
  burst(c,ax,ay,t-14.98,'#86ffd8',242)
  const [tx,ty]=project(phone,.78,.44,1.53)
  burst(c,tx,ty,t-15.04,'#8effba',120)
 }
}

// Carry the two unit prices from the cups to the receipt.
function coinFace(){
 const c=ctx(256,256)
 const g=grad(c,0,0,216,215,'#ffed98','#ffba37','#fff5c3','#ee9524')
 rect(c,0,0,256,256,128,g)
 c.strokeStyle='#9d5513';c.lineWidth=5;c.beginPath();c.arc(128,128,111,0,pi*2);c.stroke()
 for(let j=0;j<44;j++){
  const a=j*2*pi/44
  rect(c,125+100*cos(a),125+100*sin(a),5,5,2,'#ad6516')
 }
 text(c,'$',128,188,163,'#b47215',800,'center')
 text(c,'$',126,182,163,'#fff6be',800,'center')
 return map(c)
}
const mint=coinFace()
const coinMaterial=new T.MeshPhongMaterial({map:mint,shininess:52,emissive:0x51310b})
const coins=Array.from({length:2},(_,j)=>{
 const g=group(scene)
 cylinder(g,.31,.31,.082,0,physical('#e9a330',64))
 for(const sign of [1,-1]){
  const side=mesh(g,new T.CircleGeometry(.304,36),coinMaterial,0,sign*.043,0)
  side.rotation.x=-sign*pi/2
 }
 return {g,sign:j%2?1:-1}
})
function animateCoins(t){
 coins.forEach(({g,sign},j)=>{
  g.visible=false
  if(t<7){
   const k=clamp((t-4.15-j*.18)/.92)
   if(!k||k===1)return
   g.visible=true
   g.position.set(.62*sign*(1-k)+.35*k+sign*.47*sin(pi*k),1.39+.86*sin(pi*k),-1.11+2.68*k)
   g.rotation.set(-1+pi*2*k,.25*sin(pi*k),k*1.1)
   g.scale.setScalar((.7+.53*sin(pi*k))*windowAt(k,0,.79,.2))
   return
  }
 })
}

// Light the solids and leave luminous screen artwork self-lit.
for(const root of [laptop,mug,phone,pen,receipt]){
 root.traverse(obj=>{
  if(!obj.isMesh||obj.material.isMeshBasicMaterial)return
  obj.castShadow=true
  obj.receiveShadow=true
 })
}

// Shared stage for the longer candle edit.
export {
 mug,pen,trackpad,caps3D,keyLight,desk,key,T,pi,clamp,ease,smooth,spring,windowAt,rand,ctx,rect,text,grad,glow,group,mesh,box,plane,
 scene,camera,renderer,shoot,out,diffuseHighlights,vignette,tint,phone,screen,display,
 keyboardAt,lid,monitor,editor,flash,screenLight,focusAt,laptop,project,burst
}
export function clearCheckout(){
 for(const item of [plus,bug,receipt,...coins.map(c=>c.g),...cups.flatMap(c=>[c.g,c.shade])])item.removeFromParent()
}
