import {keyboardPerformance} from './hardware.mjs'
import {camera,scene,renderer,shoot,editor,monitor,keyboardAt,clearCheckout,clamp,smooth,key,flash,
  phone,mug,pen,laptop,out,T,rect,grad,vignette,screenLight,diffuseHighlights,caps3D} from './scene.mjs'

clearCheckout()
phone.visible=false
mug.position.x=-8
pen.position.x=8
key.intensity=176
flash.intensity=.3

const print=(g,s,x,y,size,color,width,align='left',face='Arial')=>{
  g.font='bold '+size+'px '+face
  g.fillStyle=color
  g.textAlign=align
  g.fillText(s,x,y,width)
}

function panel(g,x,y,w,h,label,words,u,colour,repo,editing){
  g.save()
  g.translate(x,y)
  g.shadowColor='#02030e99';g.shadowBlur=42;g.shadowOffsetY=18
  rect(g,0,0,w,h,30,'#192135')
  g.shadowColor='transparent'
  for(let i=0;i<3;i++) rect(g,26+i*26,23,15,15,8,['#ff797a','#ffd566','#61db93'][i])
  print(g,label, w-26,42,24,'#cdd6e9',w-160,'right')
  print(g,words.slice(0,Math.ceil(words.length*clamp(u*2.4))),28,113,42,colour,w-56)
  if(editing){
    for(let row=0;row<2;row++) for(let i=0;i<5;i++){
      const b=(w-56)/5
      rect(g,28+i*b,145+row*38,b-5,32,5,row?'#73c5bb':i%2?'#8460e5':'#a895fb')
    }
    rect(g,28+(w-56)*u,135,4,92,2,'white')
  }else if(repo){
    rect(g,28,146,w-56,66,14,'#101525')
    print(g,'⑂  main',48,190,28,'#c5d0e9',w/3)
    rect(g,w-206,156,162,46,9,'#2f9563')
    print(g,'<> Code',w-126,189,26,'white',136,'center')
  }else{
    for(let i=0;i<3;i++) rect(g,30,147+i*24,(w-74)*[.83,.6,.94][i]*smooth((u-i*.06)*4),11,6,i===1?colour:'#4e6086')
  }
  g.restore()
}

export function drawDesk(plan,t,caption){
  const i=Math.max(0,plan.stations.findLastIndex(s=>t>=s.start))
  const s=plan.stations[i], age=t-s.start, u=clamp(age/(s.end-s.start))
  const beat=plan.spec.scenes[i-1]
  const title=s.kind==='end' && plan.handle?'@'+plan.handle:
    (beat?.title || beat?.label || s.text.split(/\s+/).slice(0,5).join(' '))
  const repo=/github|repo\b|git |commit|pull request/i.test(s.text+' '+title)
  const edit=/edit|video|timeline|captions?|clip/i.test(s.text+' '+title)
  const colour=repo?'#6de8a6':edit?'#cab5ff':'#70dbff'
  const label=repo?'Repository':edit?'Video editor':s.kind==='end'?'Summary':'Workspace'
  const open=smooth(t/1.45), scan=smooth((t-1.65)/.72)*(1-smooth((t-3.05)/.71))
  const sweep=smooth((t-2.18)/1.08)
  const kt=t<1.55?7.02+t*.84:8.27+1.36*sweep
  keyboardAt(kt)
  keyboardPerformance(t<2.2?9.38+t*1.04:t<3.3?13.23+(t-2.2)*1.44:17,kt)
  if(t>3.3){
    const letter=s.text[Math.floor(age*11)]?.toUpperCase()
    for(const {base,k,glyph} of caps3D){
      if(k!==(letter===' '?'space':letter))continue
      const press=Math.sin(Math.PI*((age*11)%1))**2
      base.position.y-=.086*press
      glyph.material.color.setRGB(.7,1,1)
    }
  }
  editor.fillStyle=grad(editor,0,0,1440,850,'#124277','#7354b3','#ed8062')
  editor.fillRect(0,0,1440,850)
  rect(editor,0,0,1440,52,0,'#0a112bcc')
  print(editor,plan.handle?'@'+plan.handle:'Studio',38,36,26,'white',850)
  print(editor,String(i+1).padStart(2,'0')+' / '+plan.stations.length,1390,36,26,'white',240,'right')
  // The display is the working canvas. The foreground window shows the current action.
  rect(editor,106,129,1228,614,38,'#10192bee')
  for(let row=0;row<6;row++){
    const y=210+row*84
    const length=[630,843,712,468,904,641][row]
    const w=smooth((u*1.8-row*.12)+.28)
    print(editor,String(row+1).padStart(2,'0'),168,y+22,30,'#7f91ba',80)
    rect(editor,264,y,100,22,9,row%2?'#a689ff':colour)
    rect(editor,390,y,length*w*.8,22,9,'#405275')
  }
  rect(editor,264,662,923,9,5,'#394563')
  rect(editor,264,662,923*u,9,5,colour)
  monitor.material.map.needsUpdate=true
  screenLight.intensity+=1.4*open
  const x=-4.2+8.4*sweep
  const target=new T.Vector3(.25,1+2.62*open,-7.9-1.1*open)
  target.lerp(new T.Vector3(x,.55,-9.35),scan)
  camera.position.set(-4.4+4.6*open+1.6*Math.sin(t*.75),12-2.75*open,16+7.7*open+Math.sin(t))
  camera.position.lerp(new T.Vector3(x-.52,7,-3.25),scan)
  camera.lookAt(target)
  camera.updateMatrixWorld()
  laptop.updateMatrixWorld()
  shoot(scene,target,9)
  out.drawImage(renderer.domElement,0,0)
  diffuseHighlights()
  rect(out,0,0,720,1280,0,vignette)
  rect(out,0,0,720,370,0,grad(out,0,0,0,370,'#070b1fee','#070b1f00'))
  print(out,plan.handle?'@'+plan.handle:'STUDIO',48,116,24,'#e1e3f4',480)
  for(let j=0;j<plan.stations.length;j++){
    const w=624/plan.stations.length
    rect(out,48+j*w,145,w-6,5,3,'#ffffff4a')
    if(j<=i)rect(out,48+j*w,145,(w-6)*(j===i?u:1),5,3,colour)
  }
  const pop=smooth(age/.38)*(1-smooth((t-s.end+.26)/.26))
  if(s.kind==='beat' && pop>0){
    out.save();out.globalAlpha=pop;out.translate(360,267+36*(1-pop))
    const k=.71+.16*pop+.03*Math.sin(Math.PI*pop)
    out.scale(k,k)
    panel(out,-284,-125,568,250,label,title,u,colour,repo,edit)
    out.restore()
  }else if(s.kind!=='beat'){
    print(out,title,360,293,57,colour,624,'center')
  }
  rect(out,0,810,720,470,0,grad(out,0,810,0,1250,'#06091400','#060914f9'))
  out.save()
  out.shadowColor='#000';out.shadowBlur=18;out.shadowOffsetY=4
  const lines=caption.length>17?caption.split(' '):[caption]
  const mid=Math.ceil(lines.length/2)
  const rows=lines.length>1?[lines.slice(0,mid).join(' '),lines.slice(mid).join(' ')]:lines
  rows.forEach((line,n)=>print(out,line,360,972+n*69+15*(1-smooth(age/.28)),60,n?'#ffdc75':'white',624,'center'))
  out.restore()
  return out.canvas
}
