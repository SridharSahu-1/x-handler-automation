import {trackpad,T,ctx,plane,box,group,mesh,laptop,lid,caps3D,screenLight,keyLight,clamp,smooth,windowAt,focusAt} from './scene.mjs'

const {sin,cos,exp,hypot,PI}=Math
const bell=x=>exp(-x*x)
const strokes=[]
for(const [start,duration,sentence] of [[15,1.53,'Set up HyperFrames'],[25.52,1.33,'Cut the long pauses, add captions, make the price pop.']]){
 Array.from(sentence,(char,i)=>strokes.push({at:start+i*duration/sentence.length,key:char===' '?'space':char.toUpperCase()}))
}
const body=group(laptop)
box(body,8.44,.19,.22,0,.48,-3.56,0x101219,.084)
box(body,1.89,.07,.043,0,.327,3.708,0x2a2c34,.022)
for(const sign of [-1,1]){
 box(body,11.99,.009,.018,0,.36,sign*3.648,0xcdd3d8,.004)
 for(const z of [-2.56,-1.91])box(body,.024,.098,.381,sign*6.299,.21,z,0x090b10,.012)
}
const lens=group(lid,0,.119,-7.183)
for(const [r,h,col] of [[.057,.007,0x020307],[.032,.012,0x192743],[.013,.015,0x436688]]){
 mesh(lens,new T.CylinderGeometry(r,r,h,24),new T.MeshPhongMaterial({color:col}),0,h,0)
}
// A dimpled surface catches the screen light around each key's rim.
const grain=ctx(256,256)
const data=grain.createImageData(256,256)
for(let j=0;j<65536;j++){
 const x=(j%256)/128-1,y=Math.floor(j/256)/128-1
 const h=94+82*(x*x+y*y)+6*sin(234.9*j)*sin(j*.89)
 data.data.set([h,h,h,255],4*j)
}
grain.putImageData(data,0,0)
const relief=new T.CanvasTexture(grain.canvas)
const socket=ctx(160,128)
socket.shadowColor='#86bcff';socket.shadowBlur=13
socket.fillStyle='#c5e7ff';socket.beginPath();socket.roundRect(9,10,142,108,14);socket.fill()
for(const cap of caps3D){
 const {base,plastic}=cap
 plastic.bumpMap=relief
 plastic.bumpScale=.017
 plastic.shininess=26
 plastic.specular.setHex(0x181c23)
 const width=base.children[0].geometry.parameters.width
 const pad=plane(laptop,width+.096,.691,base.position.x,.419,base.position.z,socket)
 pad.visible=false
 pad.material.depthWrite=false
 cap.pad=pad
 cap.hits=strokes.filter(s=>s.key===cap.k)
}
export function keyboardPerformance(t,keysTime){
 const active=t>9.1&&t<27.2
 body.visible=lens.visible=active
 for(const {pad} of caps3D)pad.visible=active
 trackpad.material.roughness=.34+.28*windowAt(t,9.1,26.8,.4)
 if(!active)return
 const power=smooth((t-9.67)/.57)
 const sweep=windowAt(t,13.17,14.88,.24)
 const [cx,cz]=focusAt(keysTime)
 const intro=t-10.84
 const typing=windowAt(t,14.98,16.62,.12)+windowAt(t,25.35,26.92,.16)
 screenLight.position.set(.25,2.9,-10.7)
 screenLight.intensity=power*(3.8+3*bell((intro-.55)/.42)+sweep*1.6)
 keyLight.position.copy(laptop.localToWorld(new T.Vector3(cx,1.31,cz)))
 keyLight.intensity=sweep*.71
 keyLight.color.setHex(0xbddfff)
 for(const {base,plastic,glyph,edge,pad,hits} of caps3D){
  const {x,z}=base.position
  const distance=hypot(x-cx,z-cz)
  const wave=sweep*bell(distance/1.12)
  const phase=clamp((intro-.048*hypot(x,z+3)-.034*(z+3))/.81)
  const lift=sin(PI*phase)**2
  const bounce=bell((phase-.905)/.07)*.04
  let strike=0
  for(const hit of hits)strike=Math.max(strike,bell((t-hit.at)/.061))
  const down=Math.max(strike,wave**3)
  base.position.y=.503+lift*(.93+.32*cos(2*x+4*z))-.062*down-bounce
  base.rotation.x=-.41*lift*cos(x+z)+.04*down
  base.rotation.z=.28*lift*sin(2*x-z)
  const settle=bell((intro-.048*hypot(x,z+3)-.034*(z+3)-.77)/.085)
  const wake=power*bell((t-10.03-.041*x)/.11)+.54*settle
  const energy=Math.min(1,wave+wake+.25*lift+strike)
  pad.material.opacity=power*(.018+.41*energy)
  edge.material.opacity=power*(.018+.95*energy)
  plastic.emissive.setRGB(.001+.047*energy,.002+.089*energy,.004+.16*energy)
  glyph.material.color.setScalar(.025+power*(.67+.52*energy+.16*typing))
 }
}
