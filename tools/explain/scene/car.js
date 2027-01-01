import * as THREE from "three";
// A small hatchback, modelled as one smooth solid: its side outline, its plan and its cross-section, blended together.
const smax=(a,b,k)=>{const h=Math.max(k-Math.abs(a-b),0)/k;return Math.max(a,b)+h*h*k*.25};
const OUT=[[1.74,.24],[1.82,.36],[1.845,.52],[1.80,.70],[1.66,.84],[1.36,.94],[1.02,1.01],[.62,1.27],[.26,1.475],[-.10,1.55],[-.62,1.565],[-1.12,1.535],[-1.44,1.46],[-1.58,1.25],[-1.70,1.00],[-1.80,.84],[-1.835,.62],[-1.82,.38],[-1.75,.24]];
const curve=new THREE.CatmullRomCurve3(OUT.map(([x,y])=>new THREE.Vector3(x,y,0)),false,"centripetal").getPoints(72).map(p=>[p.x,p.y]);
function poly(x,y){let d=1e9,s=1;for(let i=0,n=curve.length,j=n-1;i<n;j=i++){const a=curve[i],b=curve[j],ex=b[0]-a[0],ey=b[1]-a[1],wx=x-a[0],wy=y-a[1],t=Math.max(0,Math.min(1,(wx*ex+wy*ey)/(ex*ex+ey*ey))),dx=wx-ex*t,dy=wy-ey*t;d=Math.min(d,dx*dx+dy*dy);const c1=y>=a[1],c2=y<b[1],c3=ex*wy>ey*wx;if((c1&&c2&&c3)||(!c1&&!c2&&!c3))s=-s}return s*Math.sqrt(d)}
const cache=new Map();const P=(x,y)=>{const k=Math.round(x*2000)*100000+Math.round(y*2000);let v=cache.get(k);if(v===undefined){v=poly(x,y);cache.set(k,v)}return v};
export const AX=1.14,WR=.305;
const st=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
function sdf(x,y,z){z=Math.abs(z);const bulge=.035*Math.exp(-(((y-.62)/.16)**2));const crease=.018*st(.80,.86,y);
 let w=.80+bulge-crease-.05*st(.45,.24,y)-Math.max(0,y-.95)*.36; w-=.17*Math.pow(Math.abs(x)/1.85,5);
 for(const ax of[AX,-AX]){const r=Math.hypot(x-ax,y-WR);w+=.035*Math.exp(-(((r-.40)/.06)**2))*(y>.2?1:0)}
 let d=smax(P(x,y),(z-w)*.93,.17);
 for(const ax of[AX,-AX]){const r=Math.hypot(x-ax,y-WR)-.365;d=smax(d,-Math.max(r,.52-z),.035)}
 return d}
export function solid(h=.018){const x0=-2,y0=.12,z0=-1.02,nx=Math.ceil(4/h),ny=Math.ceil(1.56/h),nz=Math.ceil(2.04/h);const id=(i,j,k)=>i+nx*(j+ny*k);const F=new Float32Array(nx*ny*nz);
 for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)F[id(i,j,k)]=sdf(x0+i*h,y0+j*h,z0+k*h);
 const V=new Int32Array(nx*ny*nz).fill(-1),pos=[],nor=[];const g=(x,y,z)=>{const e=.006;const n=[sdf(x+e,y,z)-sdf(x-e,y,z),sdf(x,y+e,z)-sdf(x,y-e,z),sdf(x,y,z+e)-sdf(x,y,z-e)];const l=Math.hypot(...n)||1;return n.map(v=>v/l)};
 for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){let sx=0,sy=0,sz=0,c=0;const at=(a,b,q)=>F[id(i+a,j+b,k+q)];
  const E=(a,b)=>{const u=at(...a),v=at(...b);if((u<0)!==(v<0)){const t=u/(u-v);sx+=a[0]+(b[0]-a[0])*t;sy+=a[1]+(b[1]-a[1])*t;sz+=a[2]+(b[2]-a[2])*t;c++}};
  for(const[a,b]of[[0,0],[1,0],[0,1],[1,1]]){E([0,a,b],[1,a,b]);E([a,0,b],[a,1,b]);E([a,b,0],[a,b,1])}
  if(!c)continue;let x=x0+(i+sx/c)*h,y=y0+(j+sy/c)*h,z=z0+(k+sz/c)*h;for(let r=0;r<2;r++){const n=g(x,y,z),d=sdf(x,y,z);x-=n[0]*d*.8;y-=n[1]*d*.8;z-=n[2]*d*.8}
  V[id(i,j,k)]=pos.length/3;pos.push(x,y,z);nor.push(...g(x,y,z))}
 const parts={side:[],top:[],end:[],arch:[]};const tri=(a,b,c)=>{const nz=Math.abs(nor[a*3+2]+nor[b*3+2]+nor[c*3+2])/3,nx=Math.abs(nor[a*3]+nor[b*3]+nor[c*3])/3,ny=Math.abs(nor[a*3+1]+nor[b*3+1]+nor[c*3+1])/3,y=pos[a*3+1],px=pos[a*3],wx=px>0?AX:-AX,in_=Math.hypot(px-wx,y-WR)<.372&&(nor[a*3]*(wx-px)+nor[a*3+1]*(WR-y))>.05;(in_||nor[a*3+1]<-.75?parts.arch:nz>.66?parts.side:nx>.80||(y<.8&&nx>ny)?parts.end:parts.top).push(a,b,c)};
 for(let k=1;k<nz-1;k++)for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){const f=F[id(i,j,k)]<0;const q=(a,b,c,d,fl)=>{if(fl){tri(a,b,c);tri(a,c,d)}else{tri(a,c,b);tri(a,d,c)}};const v=(a,b,c)=>V[id(i-a,j-b,k-c)];
  if(f!==(F[id(i+1,j,k)]<0))q(v(0,1,1),v(0,0,1),v(0,0,0),v(0,1,0),f);
  if(f!==(F[id(i,j+1,k)]<0))q(v(1,0,1),v(1,0,0),v(0,0,0),v(0,0,1),f);
  if(f!==(F[id(i,j,k+1)]<0))q(v(1,1,0),v(0,1,0),v(0,0,0),v(1,0,0),f)}
 const uv={arch:()=>[0,0],side:(x,y,z)=>[(x+2)/4,(y-0)/2],top:(x,y,z)=>[(x+2)/4,(z+1)/2],end:(x,y,z)=>[x>0?(z+1)/4:.5+(z+1)/4,y/2]};
 return Object.fromEntries(Object.entries(parts).map(([n,ix])=>{const map=new Map(),p=[],m=[],u=[],out=[];for(const i of ix){let q=map.get(i);if(q===undefined){q=p.length/3;map.set(i,q);const a=pos.slice(i*3,i*3+3);p.push(...a);m.push(...nor.slice(i*3,i*3+3));u.push(...uv[n](...a))}out.push(q)}const G=new THREE.BufferGeometry();G.setAttribute("position",new THREE.Float32BufferAttribute(p,3));G.setAttribute("normal",new THREE.Float32BufferAttribute(m,3));G.setAttribute("uv",new THREE.Float32BufferAttribute(u,2));G.setIndex(out);return[n,G]}))}
// Paint: colour, and a second picture for what shines (glass smooth, plastic rough) — same shapes on both.
function paint(which,color){const mk=()=>{const c=document.createElement("canvas");c.width=2048;c.height=1024;return c};const A=mk(),B=mk(),a=A.getContext("2d"),b=B.getContext("2d");a.fillStyle=color;a.fillRect(0,0,2048,1024);b.fillStyle="rgb(0,70,10)";b.fillRect(0,0,2048,1024);
 const S=512;const X=which==="end"?null:x=>(x+2)*S;const Y=which==="top"?z=>1024-(z+1)*S:y=>1024-y*S;
 const T=(pts,fill,rough,r=10)=>{for(const[c,f]of[[a,fill],[b,`rgb(0,${rough},0)`]]){c.fillStyle=f;c.strokeStyle=f;c.lineJoin="round";c.lineWidth=r*2;c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill();c.stroke()}};
 const L=(pts,w=3.5,col="rgba(0,0,0,.55)")=>{a.strokeStyle=col;a.lineWidth=w;a.lineJoin="round";a.lineCap="round";a.beginPath();pts.forEach(([x,y],i)=>i?a.lineTo(x,y):a.moveTo(x,y));a.stroke()};
 const G="#10151b",K="#17191c";
 if(which==="side"){const p=(...q)=>q.map(([x,y])=>[X(x),Y(y)]);
  T(p([.80,1.03],[.27,1.38],[-.25,1.445],[-.92,1.435],[-1.33,1.36],[-1.46,1.06]),K,110,9);
  T(p([.64,1.06],[.24,1.335],[.0,1.375],[0,1.06]),G,12,6);T(p([-.09,1.06],[-.09,1.385],[-.62,1.395],[-.86,1.38],[-.90,1.06]),G,12,6);T(p([-1.0,1.08],[-.96,1.37],[-1.24,1.325],[-1.34,1.09]),G,12,6);
  L(p([.70,1.02],[.66,.70],[.60,.36],[.52,.30],[.0,.30],[-.05,.36],[-.05,1.42]));L(p([-.05,.36],[-.12,.30],[-.62,.30],[-.76,.42],[-.90,.72],[-.96,1.03]));
  T(p([.62,.245],[.62,.30],[-.62,.30],[-.62,.245]),K,170,14);
  for(const x of[.12,-.76]){T(p([x,.865],[x-.15,.865]),"rgba(0,0,0,.35)",90,13);T(p([x,.872],[x-.15,.872]),color,60,8)}
  T(p([1.84,.66],[1.60,.80],[1.45,.80],[1.66,.66]),"#b9c6d1",20,8);T(p([1.80,.69],[1.62,.77],[1.56,.77],[1.70,.69]),"#8d99a5",20,3);
  T(p([-1.84,.80],[-1.60,.80],[-1.60,1.0],[-1.76,1.0]),"#a00d12",20,8);L(p([-1.44,.86],[-1.30,.86],[-1.30,.98],[-1.44,.98],[-1.44,.86]),2.5);
 } else if(which==="top"){const p=(...q)=>q.map(([x,z])=>[X(x),Y(z)]);
  T(p([.93,-.66],[.93,.66],[.36,.54],[.36,-.54]),K,100,10);T(p([.88,-.62],[.88,.62],[.38,.52],[.38,-.52]),G,12,6);
  T(p([-1.50,-.50],[-1.50,.50],[-1.68,.56],[-1.68,-.56]),G,12,10);
  L(p([1.05,-.72],[1.40,-.66],[1.72,-.52],[1.78,0],[1.72,.52],[1.40,.66],[1.05,.72]));L(p([1.3,-.40],[1.0,-.46]),3,"rgba(0,0,0,.18)");L(p([1.3,.40],[1.0,.46]),3,"rgba(0,0,0,.18)");
  for(const z of[-.02,.40])L([[X(.90),Y(z)],[X(.80),Y(z-.42)]],6,"#050607");
  for(const s of[-1,1]){T(p([1.80,s*.44],[1.80,s*.74],[1.52,s*.78],[1.62,s*.56]),"#b9c6d1",20,8)}
 } else {const f=(...q)=>q.map(([z,y])=>[(z+1)*S,Y(y)]),r=(...q)=>q.map(([z,y])=>[1024+(z+1)*S,Y(y)]);
  T(f([-.40,.60],[.40,.60],[.36,.67],[-.36,.67]),K,130,8);for(let y=.61;y<.67;y+=.022)L(f([-.38,y],[.38,y]),2,"#4c535b");
  T(f([-.50,.32],[.50,.32],[.44,.46],[-.44,.46]),K,150,14);for(let y=.33;y<.46;y+=.03)L(f([-.47,y],[.47,y]),2,"#3a4047");
  T(f([-.17,.50],[.17,.50],[.17,.565],[-.17,.565]),"#f1f1ec",120,3);a.fillStyle="#222";a.font="700 23px monospace";a.textAlign="center";a.save();a.translate(S,Y(.532));a.scale(-1,1);a.fillText("KA 00 X 0000",0,10);a.restore();
  for(const s of[-1,1]){T(f([s*.50,.66],[s*.78,.68],[s*.76,.80],[s*.56,.76]),"#b9c6d1",20,8);T(f([s*.60,.69],[s*.70,.695],[s*.69,.75],[s*.61,.74]),"#ffffff",10,6);T(f([s*.60,.40],[s*.68,.40],[s*.68,.44],[s*.60,.44]),"#b9c6d1",20,10)}
  T(r([-.56,1.07],[.56,1.07],[.47,1.42],[-.47,1.42]),G,12,12);T(r([-.62,.26],[.62,.26],[.62,.36],[-.62,.36]),K,170,12);T(r([-.2,.62],[.2,.62],[.2,.70],[-.2,.70]),"#f3d64a",120,3);a.fillStyle="#222";a.save();a.translate(1024+S,Y(.66));a.fillText("KA 00 X 0000",0,10);a.restore();
  for(const s of[-1,1])T(r([s*.54,.80],[s*.80,.80],[s*.76,1.0],[s*.60,1.0]),"#b01016",20,8);L(r([-.66,.52],[.66,.52]),3)}
 const t=c=>{const q=new THREE.CanvasTexture(c);q.anisotropy=8;return q};const m=t(A);m.colorSpace=THREE.SRGBColorSpace;return[m,t(B)]}
let G0;const cyl=(r,w,m,seg=40)=>{const g=new THREE.Mesh(new THREE.CylinderGeometry(r,r,w,seg),m);g.rotation.x=Math.PI/2;return g};
export function makeCar(color){G0??=solid();const car=new THREE.Group();const std=o=>new THREE.MeshStandardMaterial(o);const skins=[];
 for(const n of["side","top","end"]){const[map,rm]=paint(n,color);const m=new THREE.MeshPhysicalMaterial({map,roughnessMap:rm,roughness:1,metalness:.0,clearcoat:.8,clearcoatRoughness:.06,envMapIntensity:1.0});const q=new THREE.Mesh(G0[n],m);q.castShadow=true;q.receiveShadow=false;q.renderOrder=5;skins.push(q);car.add(q)}
 {const q=new THREE.Mesh(G0.arch,std({color:"#0d0e10",roughness:1}));car.add(q)}
 const rim=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{c:{value:new THREE.Color(color).lerp(new THREE.Color("#ffffff"),.45)},a:{value:0}},vertexShader:"varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}",fragmentShader:"uniform vec3 c;uniform float a;varying vec3 n,v;void main(){float f=pow(1.-abs(dot(normalize(n),normalize(v))),2.2);gl_FragColor=vec4(c,f*a);}"});
 const rims=["side","top","end"].map(n=>{const q=new THREE.Mesh(G0[n],rim);q.renderOrder=6;q.visible=false;car.add(q);return q});
 const dark=std({color:"#15171a",roughness:.85}),alloy=std({color:"#c9ced4",metalness:.85,roughness:.28}),paintM=new THREE.MeshPhysicalMaterial({color,roughness:.3,clearcoat:.8});
 const belly=new THREE.Mesh(new THREE.BoxGeometry(3.3,.12,1.0),dark);belly.position.y=.26;car.add(belly);
 for(const s of[-1,1]){const m=new THREE.Mesh(new THREE.SphereGeometry(.1,24,16),paintM);m.scale.set(.75,.72,1.05);m.position.set(.60,1.09,s*.90);m.castShadow=true;car.add(m);skins.push(m)}
 // Inside
 const inner=new THREE.Group();const seat=std({color:"#3b424c",roughness:.9});const box=(w,h,d,m,x,y,z,r=0)=>{const q=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);q.position.set(x,y,z);q.rotation.z=r;inner.add(q);return q};
 for(const z of[-.36,.36]){box(.46,.14,.46,seat,-.12,.52,z,.08);box(.13,.62,.46,seat,-.38,.82,z,.2);box(.1,.16,.26,seat,-.47,1.2,z,.2)}box(.44,.14,1.1,seat,-.95,.52,0,.08);box(.13,.55,1.1,seat,-1.2,.8,0,.25);box(.3,.22,1.3,std({color:"#23282f"}),.62,.86,0);
 const metal=std({color:"#8f9aa6",metalness:.7,roughness:.4});box(.55,.42,.62,metal,1.32,.58,0);
 const steer=new THREE.Mesh(new THREE.TorusGeometry(.17,.02,10,30),dark);steer.position.set(.36,.93,.36);steer.rotation.set(0,Math.PI/2,0);steer.rotation.z=0;inner.add(steer);
 const skin=std({color:"#e9b88c",roughness:.7}),shirt=std({color:"#2f6fd0",roughness:.8}),jean=std({color:"#2c3850",roughness:.9});const cap=(r,a,b,m)=>{const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),q=new THREE.Mesh(new THREE.CapsuleGeometry(r,A.distanceTo(B),6,14),m);q.position.copy(A).lerp(B,.5);q.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),B.sub(A).normalize());inner.add(q);return q};
 cap(.16,[-.18,.68,.36],[-.27,1.0,.36],shirt);const head=new THREE.Mesh(new THREE.SphereGeometry(.105,24,20),skin);head.scale.set(1,1.2,.9);head.position.set(-.23,1.29,.36);inner.add(head);const hair=new THREE.Mesh(new THREE.SphereGeometry(.112,24,16,0,7,0,1.5),std({color:"#1b1512",roughness:1}));hair.scale.set(1,1.15,.95);hair.position.set(-.245,1.31,.36);hair.rotation.z=.25;inner.add(hair);
 for(const s of[-1,1]){cap(.05,[-.24,1.06,.36+s*.17],[.02,.86,.36+s*.2],shirt);cap(.042,[.02,.86,.36+s*.2],[.32,.98,.36+s*.12],skin);cap(.075,[-.1,.64,.36+s*.09],[.32,.66,.36+s*.09],jean);cap(.058,[.32,.66,.36+s*.09],[.66,.40,.36+s*.09],jean)}
 const pedal=new THREE.Group();const pm=std({color:"#ffb020",emissive:"#ff9500",emissiveIntensity:.5});const pd=new THREE.Mesh(new THREE.BoxGeometry(.03,.1,.12),pm);pd.position.y=-.3;const arm=new THREE.Mesh(new THREE.BoxGeometry(.025,.3,.025),pm);arm.position.y=-.15;pedal.add(pd,arm);pedal.position.set(.74,.72,.28);inner.add(pedal);
 const oil=std({color:"#ffb020",emissive:"#ff9a1a",emissiveIntensity:.25});const cyl0=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,.22,20),oil);cyl0.rotation.z=Math.PI/2;cyl0.position.set(.92,.72,.28);inner.add(cyl0);
 const pipes=[];for(const[sx,sz]of[[1,1],[1,-1],[-1,1],[-1,-1]]){const c=new THREE.CatmullRomCurve3([[1.0,.72,.28],[1.0,.40,.26*sz],[sx>0?1.08:.2,.36,.34*sz],[sx*AX,.36,.44*sz],[sx*AX,.42,.66*sz]].map(p=>new THREE.Vector3(...p)));inner.add(new THREE.Mesh(new THREE.TubeGeometry(c,50,.012,8),oil));pipes.push(c)}
 const drops=pipes.flatMap(c=>Array.from({length:4},(_,k)=>{const q=new THREE.Mesh(new THREE.SphereGeometry(.026,12,8),new THREE.MeshBasicMaterial({color:"#fff0c8"}));inner.add(q);return{q,c,k}}));
 inner.visible=true;car.add(inner);
 // Wheels
 const tyre=new THREE.LatheGeometry([[.205,-.09],[.265,-.098],[.293,-.088],[.305,-.06],[.305,.06],[.293,.088],[.265,.098],[.205,.09]].map(p=>new THREE.Vector2(...p)),48);const wheels=[],discs=[];
 const rubber=std({color:"#131416",roughness:.9});
 for(const x of[AX,-AX])for(const s of[-1,1]){const hub=new THREE.Group();hub.position.set(x,WR,s*.72);const spin=new THREE.Group();const t=new THREE.Mesh(tyre,rubber);t.rotation.x=Math.PI/2;t.castShadow=true;spin.add(t);
  const lip=new THREE.Mesh(new THREE.TorusGeometry(.2,.013,10,48),alloy);lip.position.z=s*.088;spin.add(lip);const barrel=new THREE.Mesh(new THREE.CylinderGeometry(.2,.2,.16,40,1,true),std({color:"#6d737a",metalness:.7,roughness:.45,side:THREE.DoubleSide}));barrel.rotation.x=Math.PI/2;spin.add(barrel);
  for(let k=0;k<5;k++)for(const d of[-.13,.13]){const sp=new THREE.Mesh(new THREE.BoxGeometry(.17,.026,.022),alloy);const a=k*Math.PI*2/5+d;sp.position.set(Math.cos(a)*.118,Math.sin(a)*.118,s*.078);sp.rotation.z=a;spin.add(sp)}const cap2=cyl(.045,.03,alloy,24);cap2.position.z=s*.082;spin.add(cap2);
  const dm=std({color:"#8c9197",metalness:.8,roughness:.35,emissive:"#ff4a10",emissiveIntensity:0});const disc=cyl(.155,.02,dm);disc.position.z=s*.02;disc.castShadow=true;spin.add(disc);const cal=box(.09,.14,.07,std({color:"#e8b10e",roughness:.4}),0,0,0);inner.remove(cal);cal.position.set(-.12,.05,s*.02);hub.add(spin,cal);car.add(hub);wheels.push(spin);discs.push(dm)}
 const glow=[];for(const s of[-1,1]){const g=new THREE.Mesh(new THREE.PlaneGeometry(1.1,.8),new THREE.MeshBasicMaterial({map:halo(),color:"#ff1a10",transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));g.position.set(-1.84,.9,s*.60);g.rotation.y=-Math.PI/2;g.renderOrder=9;car.add(g);glow.push(g);const lamp=new THREE.Mesh(new THREE.SphereGeometry(.09,20,14),new THREE.MeshBasicMaterial({color:"#ff2a1c",transparent:true,opacity:0}));lamp.scale.set(.35,1,.8);lamp.position.set(-1.755,.9,s*.62);car.add(lamp);glow.push(lamp)}
 const blob=new THREE.Mesh(new THREE.PlaneGeometry(4.6,2.5),new THREE.MeshBasicMaterial({map:shadow(),color:"#000",transparent:true,opacity:.72,depthWrite:false}));blob.rotation.x=-Math.PI/2;blob.position.y=.012;car.add(blob);
 car.userData={set({roll=0,brake=0,heat=0,xray=0,dive=0,flow=0}){wheels.forEach(w=>w.rotation.z=-roll/WR);glow.forEach(g=>{g.visible=brake>.01;g.material.opacity=brake*.95});discs.forEach(d=>{d.emissiveIntensity=heat*3.2});
  for(const q of skins){if(q.material.transparent!==xray>.01){q.material.transparent=xray>.01;q.material.needsUpdate=true}q.material.opacity=1-.84*xray;q.material.depthWrite=xray<.5;q.material.clearcoat=.8*(1-xray*.7);q.castShadow=true}rims.forEach(r=>r.visible=xray>.01);rim.uniforms.a.value=xray*.9;
  pedal.rotation.z=.38*brake;oil.emissiveIntensity=.25+1.1*flow;drops.forEach(({q,c,k})=>{q.visible=flow>.05&&xray>.3;q.position.copy(c.getPoint((k/4+roll*.0+car.userData.clock*.55)%1))});car.rotation.z=-dive*.014},clock:0};
 return car}
const memo={};function halo(){return memo.h??=radial([[0,"rgba(255,255,255,1)"],[.12,"rgba(255,255,255,.55)"],[.4,"rgba(255,255,255,.13)"],[1,"rgba(255,255,255,0)"]])}
function shadow(){if(memo.s)return memo.s;const c=document.createElement("canvas");c.width=512;c.height=280;const g=c.getContext("2d");g.filter="blur(26px)";g.fillStyle="#fff";g.beginPath();g.roundRect(62,62,388,156,50);g.fill();return memo.s=new THREE.CanvasTexture(c)}
function radial(st){const c=document.createElement("canvas");c.width=c.height=256;const g=c.getContext("2d"),r=g.createRadialGradient(128,128,0,128,128,128);st.forEach(s=>r.addColorStop(...s));g.fillStyle=r;g.fillRect(0,0,256,256);return new THREE.CanvasTexture(c)}
