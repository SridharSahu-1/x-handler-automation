// The places reels happen in. Units: characters are about 2.6 tall and stand near z=0. uSet: 0 home, 1 office, 2 stage, 3 night, 4 day
uniform vec2 uRes,uJit,uTile; uniform int uSet,uOut; // uOut: 0 colour, 1 depth and accent light
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float box(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
float cyl(vec3 p,float r,float h,float e){vec2 d=vec2(length(p.xz)-r+e,abs(p.y)-h+e);return min(max(d.x,d.y),0.)+length(max(d,0.))-e;}
float cap(vec3 p,vec3 a,vec3 b,float r){vec3 pa=p-a,ba=b-a;return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.))-r;}
float ell(vec3 p,vec3 r){float k0=length(p/r),k1=length(p/(r*r));return k0*(k0-1.)/k1;}
float tor(vec3 p,float R,float r){return length(vec2(length(p.xy)-R,p.z))-r;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
vec2 U(vec2 a,vec2 b){return a.x<b.x?a:b;}
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
float plant(vec3 p,float s){p/=s;float d=1e3;for(int i=0;i<9;i++){float a=float(i)*2.4,t=.35+.5*fract(float(i)*.618);vec3 q=p;q.xz=rot(a)*q.xz;q-=vec3(.28*t+.12,1.05+.75*(1.-t),0.);q.xy=rot(-.9+t*1.1)*q.xy;d=min(d,ell(q,vec3(.15,.46,.05)));}
  d=min(d,cap(p,vec3(0.,.5,0.),vec3(0.,1.2,0.),.035));return d*s*.7;}
float pot(vec3 p,float s){p/=s;float r=.30+.10*(p.y-.3);return (cyl(p-vec3(0.,.32,0.),r,.32,.05))*s*.85;}
vec2 home(vec3 p){
  vec2 r=vec2(p.y,1.); r=U(r,vec2(p.z+4.2,2.)); r=U(r,vec2(box(p-vec3(0.,.16,-4.15),vec3(9.,.17,.08),.03),3.));
  // sofa behind them
  vec3 a=vec3(abs(p.x),p.yz); float so=box(p-vec3(0.,.62,-2.9),vec3(1.95,.34,.75),.16); so=min(so,box(p-vec3(0.,1.25,-3.45),vec3(1.95,.80,.32),.24)); so=min(so,box(a-vec3(2.05,.85,-2.9),vec3(.30,.60,.80),.22)); r=U(r,vec2(so,4.));
  r=U(r,vec2(box(a-vec3(.92,1.02,-2.8),vec3(.90,.17,.68),.14),5.));
  vec3 c=p-vec3(-1.25,1.55,-2.75);c.xy=rot(.25)*c.xy;c.yz=rot(-.25)*c.yz;r=U(r,vec2(box(c,vec3(.42,.42,.13),.13),6.)); c=p-vec3(1.3,1.52,-2.75);c.xy=rot(-.2)*c.xy;c.yz=rot(-.25)*c.yz;r=U(r,vec2(box(c,vec3(.40,.40,.13),.13),7.));
  r=U(r,vec2(cap(a,vec3(1.8,0.,-2.4),vec3(1.8,.3,-2.4),.07),8.));
  // rug
  r=U(r,vec2(cyl(p-vec3(0.,.02,-.3),2.9,.035,.03),9.));
  // lamp and plant
  r=U(r,vec2(min(cyl(p-vec3(2.75,.05,-3.2),.36,.05,.03),cap(p,vec3(2.75,0.,-3.2),vec3(2.75,3.2,-3.2),.035)),8.)); {vec3 q=p-vec3(2.75,3.45,-3.2);float rr=.52-.22*(q.y+.36)/.72;r=U(r,vec2(max(abs(length(q.xz)-rr)-.02,abs(q.y)-.36)*.8,10.));r=U(r,vec2(length(q)-.16,11.));}
  r=U(r,vec2(pot(p-vec3(-2.8,0.,-2.9),1.25),12.)); r=U(r,vec2(plant(p-vec3(-2.8,.15,-2.9),1.6),13.));
  // pictures, shelf
  r=U(r,vec2(box(p-vec3(-.75,3.55,-4.15),vec3(.62,.78,.06),.03),8.)); r=U(r,vec2(box(p-vec3(-.75,3.55,-4.08),vec3(.52,.68,.02),.01),14.));
  r=U(r,vec2(box(p-vec3(.72,3.25,-4.15),vec3(.52,.46,.06),.03),8.)); r=U(r,vec2(box(p-vec3(.72,3.25,-4.08),vec3(.43,.37,.02),.01),15.));
  return r;}
vec2 office(vec3 p){
  vec2 r=vec2(p.y,1.); r=U(r,vec2(p.z+4.4,2.)); r=U(r,vec2(box(p-vec3(0.,.12,-4.35),vec3(9.,.13,.07),.02),3.)); vec3 a=vec3(abs(p.x),p.yz);
  // desk with two screens
  r=U(r,vec2(box(p-vec3(0.,1.5,-2.9),vec3(2.35,.07,.75),.04),8.)); r=U(r,vec2(min(box(a-vec3(2.1,.75,-2.9),vec3(.06,.75,.6),.03),box(p-vec3(1.45,1.05,-2.8),vec3(.6,.38,.55),.04)),3.));
  vec3 m=a-vec3(.86,2.32,-3.1);m.xz=rot(-.16)*m.xz; r=U(r,vec2(box(m,vec3(.78,.47,.05),.05),16.)); r=U(r,vec2(box(m-vec3(0.,0.,.05),vec3(.72,.41,.012),.01),17.)); r=U(r,vec2(min(cap(a,vec3(.86,1.55,-3.2),vec3(.86,2.1,-3.2),.05),box(a-vec3(.86,1.59,-3.15),vec3(.26,.025,.18),.02)),16.));
  r=U(r,vec2(box(p-vec3(-.2,1.6,-2.45),vec3(.62,.03,.2),.025),12.)); r=U(r,vec2(cyl(p-vec3(1.7,1.72,-2.5),.12,.15,.03),7.));
  for(int i=0;i<4;i++){float f=float(i);r=U(r,vec2(box(p-vec3(-1.95+f*.13,1.86,-3.05),vec3(.05,.27+.04*sin(f*4.),.2),.015),mod(f,2.)<.5?6.:7.));}
  // window with blinds
  r=U(r,vec2(max(box(p-vec3(-1.05,4.15,-4.35),vec3(1.35,1.05,.1),.03),-box(p-vec3(-1.05,4.15,-4.3),vec3(1.24,.94,.3),.01)),12.)); r=U(r,vec2(box(p-vec3(-1.05,4.15,-4.38),vec3(1.24,.94,.01),.005),18.));
  {vec3 q=p-vec3(-1.05,4.15,-4.24);float k=clamp(floor(q.y/.17+.5),-5.,5.);q.y-=k*.17;q.yz=rot(.7)*q.yz;r=U(r,vec2(box(q,vec3(1.2,.012,.06),.008),12.));}
  // shelf, plant
  r=U(r,vec2(box(p-vec3(1.75,3.75,-4.15),vec3(.9,.045,.24),.02),8.)); for(int i=0;i<5;i++){float f=float(i);r=U(r,vec2(box(p-vec3(1.15+f*.17,4.12-.03*sin(f*5.),-4.15),vec3(.065,.32-.03*sin(f*5.),.18),.015),4.+mod(f*2.,4.)));}
  r=U(r,vec2(pot(p-vec3(2.35,3.8,-4.12),.45),12.)); r=U(r,vec2(plant(p-vec3(2.35,3.8,-4.12),.55),13.));
  r=U(r,vec2(pot(p-vec3(-2.95,0.,-2.7),1.2),6.)); r=U(r,vec2(plant(p-vec3(-2.95,.15,-2.7),1.75),13.));
  return r;}
vec2 studio(vec3 p){
  vec2 r=vec2(p.y+(uSet==2?.5:0.),1.); float w=p.z+5.; r=U(r,vec2(w,2.));
  if(uSet==2){ r=U(r,vec2(cyl(p-vec3(0.,-.38,0.),2.35,.14,.05),19.)); r=U(r,vec2(cyl(p-vec3(0.,-.13,0.),1.85,.13,.05),19.)); {vec3 q=p-vec3(0.,-.24,0.);r=U(r,vec2(length(vec2(length(q.xz)-2.0,q.y))-.035,20.));}
    r=U(r,vec2(tor(p-vec3(0.,1.75,-3.2),2.,.07),20.)); r=U(r,vec2(tor(p-vec3(0.,1.75,-3.4),2.25,.11),19.)); }
  else { r=U(r,vec2(box(p-vec3(-2.9,3.2,-4.3),vec3(.05,3.2,.05),.04),20.)); r=U(r,vec2(box(p-vec3(2.9,3.2,-4.3),vec3(.05,3.2,.05),.04),20.)); }
  // slatted panels
  {vec3 q=p-vec3(0.,0.,-4.8);float k=floor(q.x/.42+.5);float h=2.6+1.1*sin(k*1.7)+.9*abs(q.x)*.5;q.x-=k*.42;r=U(r,vec2(box(q-vec3(0.,h*.5,0.),vec3(.15,h*.5+.6,.13+.05*sin(k*2.3)),.04)*.8,19.));}
  vec3 a=p; r=U(r,vec2(length(p-vec3(-2.7,.28-(uSet==2?.5:0.),-1.9))-.42,21.)); r=U(r,vec2(box(p-vec3(2.75,.42-(uSet==2?.5:0.),-2.2),vec3(.42),.12),19.)); r=U(r,vec2(length(p-vec3(2.7,1.12-(uSet==2?.5:0.),-2.2))-.28,21.));
  return r;}
vec2 day(vec3 p){
  // a curved white studio
  float w=max(-1.,0.); vec2 q=vec2(p.y,p.z+5.); float R=2.2; float c=q.x<R&&q.y<R?R-length(q-R):min(q.x,q.y); vec2 r=vec2(c,1.);
  r=U(r,vec2(cyl(p-vec3(-2.5,.25,-2.9),.8,.25,.05),12.)); r=U(r,vec2(length(p-vec3(-2.5,.98,-2.9))-.48,21.)); r=U(r,vec2(cyl(p-vec3(2.65,.45,-3.1),.7,.45,.05),12.)); r=U(r,vec2(plant(p-vec3(2.65,1.0,-3.1),1.1),13.)); r=U(r,vec2(pot(p-vec3(2.65,.9,-3.1),.7),19.));
  {vec3 k=p-vec3(1.6,3.2,-4.4);r=U(r,vec2(max(abs(length(k.xy)-2.3)-.14,abs(k.z)-.12)*.9,12.));}
  return r;}
vec2 map(vec3 p){return uSet==0?home(p):uSet==1?office(p):uSet==4?day(p):studio(p);}
vec3 nor(vec3 p){vec2 e=vec2(.0015,0);return normalize(vec3(map(p+e.xyy).x-map(p-e.xyy).x,map(p+e.yxy).x-map(p-e.yxy).x,map(p+e.yyx).x-map(p-e.yyx).x));}
float shadow(vec3 o,vec3 d,float k,float far){float r=1.,t=.04;for(int i=0;i<60;i++){float h=map(o+d*t).x;r=min(r,.5+.5*h/(k*t));if(r<0.)break;t+=clamp(h,.03,.3);if(t>far)break;}r=max(r,0.);return r*r*(3.-2.*r);}
float ao(vec3 p,vec3 n){float a=0.,s=1.;for(int i=1;i<=7;i++){float h=.11*float(i);a+=(h-map(p+n*h).x)*s;s*=.75;}return clamp(1.-.75*a,0.,1.);}
bool glows(float m){return m>10.5&&m<11.5||m>16.5&&m<18.5||m>19.5&&m<20.5;}
vec3 alb(float m,vec3 p,vec3 n,out float ro){ro=.8;int k=int(m+.5);bool dark=uSet==2||uSet==3;
  if(k==1){ if(uSet==0){float b=floor(p.x/.55);float g=fract(sin(b*12.9)*43758.);ro=.45;float e=smoothstep(.0,.03,abs(fract(p.x/.55)-.5)*-1.+.5);return lin(mix(vec3(.72,.50,.34),vec3(.80,.59,.42),g))*(.75+.25*e);} if(uSet==1){ro=.5;return lin(vec3(.62,.66,.74));} if(dark){ro=.18;return lin(vec3(.13,.13,.17));} return lin(vec3(.93,.92,.90));}
  if(k==2){ if(uSet==0)return lin(p.y<1.75?vec3(.62,.76,.74):vec3(.97,.87,.76)); if(uSet==1)return lin(vec3(.80,.85,.93)); return lin(vec3(.12,.12,.16));}
  if(k==3)return lin(vec3(.95,.94,.92)); if(k==4)return lin(vec3(.16,.47,.50)); if(k==5)return lin(vec3(.22,.55,.57)); if(k==6)return lin(vec3(.98,.66,.18)); if(k==7)return lin(vec3(.93,.40,.32)); if(k==8){ro=.4;return lin(vec3(.52,.33,.21));}
  if(k==9){float d=length(p.xz-vec2(0.,-.3));return lin(mix(vec3(.96,.91,.83),vec3(.90,.52,.36),smoothstep(.02,.0,abs(d-2.45)-.09)+smoothstep(.02,.0,abs(d-1.7)-.04)));}
  if(k==10)return lin(vec3(1.,.90,.72)); if(k==12){ro=.4;return lin(vec3(.95,.95,.96));} if(k==13){ro=.45;return lin(vec3(.24,.56,.33));}
  if(k==14){vec2 q=p.xy-vec2(-.75,3.55);vec3 c=mix(vec3(.98,.80,.55),vec3(.95,.55,.42),smoothstep(-.1,-.12,q.y+.12*sin(q.x*5.)));c=mix(c,vec3(.98,.95,.85),smoothstep(.2,.19,length(q-vec2(.12,.2))));return lin(c);} if(k==15){vec2 q=p.xy-vec2(.72,3.25);return lin(mix(vec3(.55,.76,.80),vec3(.18,.42,.48),smoothstep(.01,-.01,q.y+.05-.18*abs(sin(q.x*6.)))));}
  if(k==16){ro=.35;return lin(vec3(.16,.17,.20));} if(k==19){ro=.32;return uSet==4?lin(vec3(.96,.62,.35)):lin(vec3(.20,.20,.26));} if(k==21){ro=.2;return uSet==4?lin(vec3(.97,.76,.40)):lin(vec3(.30,.30,.38));}
  return vec3(.5);}
vec3 emit(float m,vec3 p){int k=int(m+.5);if(k==11)return vec3(3.2,2.4,1.4);if(k==18)return mix(vec3(1.5,1.75,2.1),vec3(1.2,1.6,2.3),clamp(p.y-3.6,0.,1.));if(k==17){vec2 q=vec2(abs(p.x)-.86,p.y-2.32);float l=0.;for(int i=0;i<6;i++){float f=float(i);l+=step(abs(q.y-.28+f*.105),.022)*step(-.6+.1*mod(f,3.),q.x)*step(q.x,-.1+.5*fract(f*.618+.2*sign(p.x)));}return mix(vec3(.05,.09,.18),vec3(.4,1.1,1.3),l);}return vec3(0.);}
vec4 march(vec3 ro,vec3 rd,float far){float t=.02;vec2 h;for(int i=0;i<190;i++){h=map(ro+rd*t);if(h.x<.0006*t)return vec4(t,h.y,1.,0.);t+=h.x*.8;if(t>far)break;}return vec4(far,0.,0.,0.);}
vec4 light(vec3 p,vec3 n,vec3 v,float m){ // rgb colour, a accent light
  float ro;vec3 c=alb(m,p,n,ro);bool dark=uSet==2||uSet==3;float a=ao(p,n);
  if(glows(m))return m>19.5?vec4(c*0.+vec3(.0),2.2):vec4(emit(m,p),0.);
  vec3 L=normalize(dark?vec3(-.35,1.,.75):vec3(-.55,.95,.80));float nl=max(dot(n,L),0.),sh=nl>0.?shadow(p+n*.02,L,.18,7.):0.;
  float g=mix(120.,6.,ro);vec3 h=normalize(L+v);float sp=pow(max(dot(n,h),0.),g)*(g+8.)/60.*(1.-ro)*.5;
  float acc=0.;vec3 o;
  if(dark){float cone=smoothstep(3.6,.6,length(p.xz-vec2(0.,.0)));o=c*nl*sh*vec3(2.1,2.1,2.4)*cone+sp*sh*cone+c*a*vec3(.55,.58,.80);
    // light from the glowing tubes
    if(uSet==2){for(int i=0;i<16;i++){float t=float(i)*.3927;vec3 q=vec3(cos(t)*2.,1.75+sin(t)*2.,-3.2);vec3 d=q-p;float l=dot(d,d);acc+=max(dot(n,d)/sqrt(l),0.)/(1.+l)*.17;q=vec3(cos(t)*2.05,-.24,sin(t)*2.05);d=q-p;l=dot(d,d);acc+=max(dot(n,d)/sqrt(l),0.)/(.25+l)*.05;}}
    else for(int s=-1;s<=1;s+=2)for(int i=0;i<8;i++){vec3 d=vec3(float(s)*2.9,.4+float(i)*.8,-4.3)-p;float l=dot(d,d);acc+=max(dot(n,d)/sqrt(l),0.)/(.6+l)*.30;}
    acc*=a*(.35+dot(c,vec3(1.))*4.);
  } else {o=c*nl*sh*(uSet==1?vec3(1.75,1.75,1.8):vec3(1.95,1.78,1.55))+sp*sh+c*a*mix(uSet==0?vec3(.62,.50,.42):vec3(.60,.60,.64),vec3(.80,.86,.98),n.y*.5+.5)*(uSet==4?1.05:.85);
    if(uSet==0){vec3 d=vec3(2.75,3.35,-3.2)-p;float l=dot(d,d);o+=c*vec3(1.5,.95,.45)*max(dot(n,d)/sqrt(l)*.7+.3,0.)/(.5+l)*.9*a; if(m>9.5&&m<10.5)o+=c*vec3(1.1,.8,.45);} }
  return vec4(o,acc);}
void main(){
  vec2 fc=gl_FragCoord.xy+uTile+uJit; vec2 uv=(fc-.5*uRes)/uRes.y;
  // Framed like the reel (feet of whoever stands at z=0 land where render.ts puts them), plus a fifth all round for camera moves.
  bool room=uSet<2;float lens=room?1.2:uSet==2?1.35:1.45,shift=room?.10:uSet==2?.055:.03; uv=uv*1.2-vec2(0.,shift);
  vec3 ro=vec3(0.,room?2.75:2.4,11.5),ta=vec3(0.,ro.y-(room?.3:.05),0.);
  vec3 f=normalize(ta-ro),rt=normalize(cross(f,vec3(0,1,0))),up=cross(rt,f); vec3 rd=normalize(f*lens+rt*uv.x+up*uv.y);
  vec4 h=march(ro,rd,40.);vec3 p=ro+rd*h.x; 
  if(uOut==1&&uTile.x<-1e5)return;
  vec4 c=vec4(0.); if(h.z>.5){vec3 n=nor(p);c=light(p,n,-rd,h.y);float r;alb(h.y,p,n,r);if(r<.55&&!glows(h.y)){vec3 rr=reflect(rd,n);vec4 k=march(p+n*.02,rr,14.);if(k.z>.5){vec3 q=p+n*.02+rr*k.x;float fr=.05+.75*pow(1.-max(dot(n,-rd),0.),4.);c+=light(q,nor(q),-rr,k.y)*fr*(1.-r)*1.1;}}}
  if(uOut==1){float z=dot(p-ro,f);gl_FragColor=vec4(clamp(11.5/z/1.6,0.,1.),clamp(1.-exp(-c.a*1.1),0.,1.),0.,1.);return;}
  vec3 o=c.rgb*.78;o=(o*(2.51*o+.03))/(o*(2.43*o+.59)+.14);o=pow(clamp(o,0.,1.),vec3(1./2.2));gl_FragColor=vec4(o,1.);
}
