// Every character = a FACE, eyeZ (surface depth at the eyes), body(p), and shade().
const person=(o)=>`
Face FACE=Face(vec3(0.,1.95,0.),.24,.03,.18,-.30,.17);
#define LID 14.
float headD(vec3 p){vec3 q=p-vec3(0.,1.95,0.);float d=ell(q,vec3(.70,.72,.64));d=smin(d,ell(q-vec3(0.,-.26,.08),vec3(.54,.44,.50)),.25);return d;}
float eyeZ(vec2 e){return .545;}
vec2 body(vec3 p){
  vec2 r=vec2(1e3,0.); vec3 P=p;
  if(ON(1)){vec3 p=HS(P); vec3 a=vec3(abs(p.x),p.yz); float sx=sign(p.x);
  float head=headD(p); head=smin(head,ell(p-vec3(0.,1.80,.66),vec3(.07,.06,.07)),.05);
  head=smin(head,ell(a-vec3(.70,1.88,-.02),vec3(.10,.16,.09)),.04);
  float ms=mouthSd2(p.xy-FACE.c.xy-vec2(0.,FACE.mY)); if(p.z>.2)head+=.028*smoothstep(.0,-.07,ms);
  r=U(r,vec2(head,1.));
  // brows
  vec3 b=a-vec3(.235,2.235+.07*max(uBrow,0.)+.02*min(uBrow,0.),.60); b.xy=rot(-.10+.35*min(uBrow,0.))*b.xy; b.z+=b.x*b.x*.9+.0; r=U(r,vec2(cap(b,vec3(-.10,0.,0.),vec3(.10,-.01,0.),.028),2.));
  ${o.head??''}
  }
  if(ON(2)){vec3 a=vec3(abs(p.x),p.yz); float sx=sign(p.x);
  // torso
  float to=cone(p,vec3(0.,.52,0.),vec3(0.,1.02,0.),${o.belly??'.44'},.33); to=smax(to,-(p.y-.24),.08);
  r=U(r,vec2(to,3.)); r=U(r,vec2(cap(p,vec3(0.,1.1,0.),vec3(0.,1.45,0.),.17),1.));
  // legs
  float leg=cap(a,vec3(.2,.34,0.),vec3(.2,.12,0.),.17); r=U(r,vec2(leg,4.));
  float shoe=ell(a-vec3(.21,.07,.09),vec3(.19,.13,.28)); shoe=smax(shoe,-p.y,.03); r=U(r,vec2(shoe,8.));
  ${o.sdf??''}
  }
  for(int s=-1;s<=1;s+=2){ if(!ON(s<0?3:4))continue; vec3 a=vec3(float(s)*p.x,p.yz); float u=s<0?uArm.x:uArm.y;
  vec3 sh=vec3(.36,1.06,0.),el=way(vec3(.62,.74,.06),vec3(.70,.80,.16),vec3(.78,.98,.12),u),ha=way(vec3(.60,.46,.24),vec3(.72,1.10,.46),vec3(.90,1.50,.24),u);
  float arm=smin(cone(a,sh,el,.155,.135),cone(a,el,ha,.135,.12),.06); r=U(r,vec2(arm,3.));
  vec3 hd=ha+normalize(ha-el)*.12; float hand=length(a-hd)-.135; hand=smin(hand,cap(a,hd,hd+vec3(-.10,.09,.05),.05),.05); r=U(r,vec2(hand,1.));
  ${o.arm??''} }
  return r;}
void shade(int m,vec3 p,vec3 n,inout vec3 c,inout float ro,inout float sp,inout float ss,inout float em){
  c=lin(${o.skin??'vec3(.78,.50,.34)'});ro=.48;sp=.28;ss=1.;
  if(m==2){c=lin(${o.hair??'vec3(.12,.085,.08)'});ro=.36;sp=.55;ss=0.;}
  if(m==3){c=lin(${o.cloth});ro=.75;sp=.15;ss=0.;}
  if(m==4){c=lin(${o.cloth2??'vec3(.20,.25,.42)'});ro=.75;sp=.15;ss=0.;}
  if(m==8){c=lin(${o.shoe??'vec3(.95,.95,.97)'});ro=.4;sp=.4;ss=0.;}
  if(m==11){c=vec3(.012);ro=.25;sp=.6;ss=0.;} if(m==12){c=vec3(.9);ro=.4;ss=0.;} if(m==13){c=lin(${o.accent??'vec3(1.,.72,.18)'});ro=.28;sp=.8;ss=0.;}
  ${o.shade??''}
}`;
const obj=(o)=>`
Face FACE=Face(${o.face});
#define LID ${o.lid??'6.'}
float eyeZ(vec2 e){return ${o.eyeZ};}
vec2 arms(vec3 p,vec2 r,float w,float y){
  for(int s=-1;s<=1;s+=2){ if(!ON(s<0?3:4))continue; vec3 a=vec3(float(s)*p.x,p.yz); float u=s<0?uArm.x:uArm.y;
  vec3 sh=vec3(w-.06,y,0.),el=way(vec3(w+.24,y-.26,.08),vec3(w+.27,y-.14,.14),vec3(w+.26,y+.08,.1),u),ha=way(vec3(w+.20,y-.52,.26),vec3(w+.30,y+.22,.38),vec3(w+.34,y+.46,.2),u);
  r=U(r,vec2(smin(cap(a,sh,el,.075),cap(a,el,ha,.075),.05),7.));
  float hand=length(a-ha)-.15; hand=smin(hand,cap(a,ha,ha+vec3(-.12,.12,.04),.055),.05); r=U(r,vec2(hand,12.));} return r;}
vec2 legs(vec3 p,vec2 r,float bot){if(!ON(2))return r; vec3 a=vec3(abs(p.x),p.yz);
  r=U(r,vec2(cap(a,vec3(.27,bot+.1,0.),vec3(.27,.12,0.),.085),7.));
  float shoe=smax(ell(a-vec3(.28,.09,.1),vec3(.22,.16,.31)),-p.y,.03); return U(r,vec2(shoe,8.));}
vec2 limbs(vec3 p,vec2 r,float w,float y,float bot){return legs(p,arms(p,r,w,y),bot);}
vec2 body(vec3 P){vec2 r=vec2(1e3,0.);
  if(ON(1)){vec3 p=HS(P),a=vec3(abs(p.x),p.yz);
  ${o.sdf.split(/r=limbs/)[0]}
  }
  ${o.trunk?`if(ON(2)){vec3 p=P;${o.trunk}}`:''}
  ${/r=limbs/.test(o.sdf)?'r=limbs(P,r'+o.sdf.split(/r=limbs\(p,r/)[1]:''}
  return r;}
void shade(int m,vec3 p,vec3 n,inout vec3 c,inout float ro,inout float sp,inout float ss,inout float em){
  c=lin(${o.main});ro=.32;sp=.5;ss=0.;
  if(m==7){c=lin(${o.limb??'vec3(.16,.17,.24)'});ro=.5;} if(m==12){c=vec3(.9);ro=.45;sp=.3;} if(m==8){c=lin(${o.shoe??'vec3(1.,.42,.12)'});ro=.35;}
  if(m==9){c=lin(vec3(.05,.06,.11));ro=.1;sp=.7;} if(m==10){c=lin(vec3(.62,.66,.75));ro=.25;sp=1.;} if(m==11){c=vec3(.015);ro=.3;} if(m==13){c=lin(${o.accent??'vec3(1.,.42,.12)'});ro=.25;sp=.6;}
  ${o.shade??''}
}`;
const PRE=`vec3 lin(vec3 c){return pow(c,vec3(2.2));} float mouthSd(vec2 q); float mouthSd2(vec2 q){return mouthSd(q);} vec3 rotz(vec3 p,float a){p.xy=rot(a)*p.xy;return p;} vec3 rotx(vec3 p,float a){p.yz=rot(a)*p.yz;return p;} float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));}\n`;

const shortHair=`
  {vec3 q=p-vec3(0.,2.02,-.05); float h=ell(q,vec3(.76,.76,.70)); float line=.22+.16*cos(q.x*2.4)+.04*sin(q.x*9.+.6); h=smax(h,-(q.y-line+max(0.,-q.z)*1.4),.05);
  h=smin(h,ell(rotz(p-vec3(.16,2.66,.20),-.35),vec3(.46,.17,.30)),.14); h=smin(h,ell(rotz(p-vec3(-.28,2.60,.2),.45),vec3(.30,.15,.26)),.12); r=U(r,vec2(h,2.));}`;
const neat=`{vec3 q=p-vec3(0.,2.0,-.05); float h=ell(q,vec3(.755,.77,.71)); float line=.30+.13*cos(q.x*2.6)-.10*smoothstep(-.1,.3,q.x); h=smax(h,-(q.y-line+max(0.,-q.z)*1.4),.05); h=smin(h,ell(rotz(p-vec3(.10,2.62,.12),-.18),vec3(.52,.15,.42)),.12); r=U(r,vec2(h,2.));}`;
const bald=`{vec3 q=p-vec3(0.,1.98,-.05); float h=ell(q,vec3(.77,.60,.70)); h=smax(h,-(q.y+.02+max(0.,-q.z)*.9),.05); h=smax(h,q.z-.22,.06); r=U(r,vec2(h,2.));}`;
const parted=`{vec3 q=p-vec3(0.,2.0,-.06); float h=ell(q,vec3(.755,.755,.71)); float part=.44-abs(q.x)*.70-.30*q.x*q.x; h=smax(h,-(q.y-part+max(0.,-q.z)*1.8),.04); h=smax(h,-cap(q,vec3(0.,.80,.62),vec3(0.,.86,-.4),.02),.06); r=U(r,vec2(h,2.));}`;
const bun=`r=U(r,vec2(ell(p-vec3(0.,2.62,-.34),vec3(.34,.27,.30)),2.));`;
const longHair=`{vec3 q=p-vec3(0.,1.55,-.30); float h=rbox(q,vec3(.70+.05*sin(p.y*5.),.72,.30),.28); h=smin(h,ell(p-vec3(0.,2.1,-.2),vec3(.76,.68,.62)),.1); h=smax(h,p.z-.02,.08); r=U(r,vec2(h,2.));
  float lk=cone(a,vec3(.64,2.0,.18),vec3(.60,1.20,.20),.13,.09); r=U(r,vec2(lk,2.));}`;
const glasses=`{vec3 g=a-vec3(.24,1.985,.80); r=U(r,vec2(tor(g,.225,.024),11.)); r=U(r,vec2(cap(p,vec3(-.03,2.0,.82),vec3(.03,2.0,.82),.022),11.)); r=U(r,vec2(cap(a,vec3(.46,2.02,.78),vec3(.68,2.0,.1),.02),11.));}`;
const tache=`{vec3 q=a-vec3(.075,1.735,.66); q.xy=rot(.32)*q.xy; r=U(r,vec2(ell(q,vec3(.125,.05,.06)),2.));}`;
const saree=`{float sk=cone(p,vec3(0.,.20,0.),vec3(0.,.75,0.),.50,.36); sk=smax(sk,-(p.y-.05),.04); r=U(r,vec2(sk,3.));}
  {vec3 q=rotz(p-vec3(0.,.92,0.),.75); float t2=cone(p,vec3(0.,.50,0.),vec3(0.,1.04,0.),.475,.375); float band=smax(t2,abs(q.y)-.17,.03); r=U(r,vec2(band,4.)); r=U(r,vec2(smax(t2-.012,abs(abs(q.y)-.16)-.022,.01),13.));}
  r=U(r,vec2(tor(rotx(p-vec3(0.,1.22,.03),1.2),.24,.022),13.));`;
const jewels=`r=U(r,vec2(length(p-vec3(0.,2.26,.605))-.040,15.)); r=U(r,vec2(length(a-vec3(.74,1.70,.03))-.055,13.));`;
const bangles=`r=U(r,vec2(max(length(a-ha)-.16,abs(dot(a-ha,normalize(ha-el)))-.028),13.));`;
const collar=`{vec3 q=a-vec3(.11,1.17,.27); q.xy=rot(.7)*q.xy; r=U(r,vec2(rbox(q,vec3(.13,.05,.035),.02),12.));}`;
const sareeShade=(c)=>`if(m==4){c=lin(${c});ro=.6;} if(m==15){c=lin(vec3(.80,.05,.10));ro=.3;ss=0.;}`;
const G='vec3(1.,.72,.24)';
const KINDS={
 man:person({cloth:'vec3(.96,.40,.14)',cloth2:'vec3(.18,.24,.44)',head:shortHair,sdf:`r=U(r,vec2(tor(rotx(p-vec3(0.,1.24,.0),1.45),.24,.075),3.)); r=U(r,vec2(cap(a,vec3(.09,1.12,.36),vec3(.10,.90,.42),.018),12.));`}),
 woman:person({cloth:'vec3(.96,.66,.12)',cloth2:'vec3(.93,.93,.96)',shoe:'vec3(.78,.44,.20)',hair:'vec3(.17,.10,.08)',head:longHair+parted+`r=U(r,vec2(length(a-vec3(.72,1.66,.12))-.05,13.));`,sdf:`{float sk=cone(p,vec3(0.,.34,0.),vec3(0.,.75,0.),.50,.38); sk=smax(sk,-(p.y-.26),.04); r=U(r,vec2(sk,3.));}`,accent:G}),
 mummy:person({cloth:'vec3(.74,.10,.32)',cloth2:'vec3(.74,.10,.32)',accent:G,shoe:'vec3(.72,.42,.16)',head:parted+bun+jewels,arm:bangles,sdf:saree,shade:sareeShade('vec3(.95,.55,.12)')}),
 'elder-woman':person({cloth:'vec3(.36,.46,.72)',cloth2:'vec3(.36,.46,.72)',hair:'vec3(.80,.80,.82)',accent:G,shoe:'vec3(.5,.36,.24)',head:parted+bun+jewels+glasses,arm:bangles,sdf:saree,shade:sareeShade('vec3(.93,.92,.90)')}),
 papa:person({cloth:'vec3(.30,.52,.76)',cloth2:'vec3(.30,.27,.27)',belly:'.50',shoe:'vec3(.24,.14,.10)',head:neat+tache,sdf:collar+`r=U(r,vec2(length(p-vec3(0.,.92,.42))-.025,12.)); r=U(r,vec2(length(p-vec3(0.,.72,.48))-.025,12.));`}),
 'elder-man':person({cloth:'vec3(.93,.88,.76)',cloth2:'vec3(.95,.94,.92)',hair:'vec3(.86,.86,.88)',belly:'.47',shoe:'vec3(.45,.27,.14)',accent:'vec3(.72,.55,.30)',head:bald+tache+glasses,sdf:`{float sk=cone(p,vec3(0.,.34,0.),vec3(0.,.75,0.),.50,.40); sk=smax(sk,-(p.y-.26),.04); r=U(r,vec2(sk,3.));} r=U(r,vec2(length(p-vec3(0.,1.0,.39))-.024,13.)); r=U(r,vec2(length(p-vec3(0.,.82,.45))-.024,13.));`}),
 boss:person({cloth:'vec3(.13,.16,.28)',cloth2:'vec3(.13,.16,.28)',shoe:'vec3(.08,.06,.06)',belly:'.47',head:neat,sdf:collar+`{float t2=cone(p,vec3(0.,.52,0.),vec3(0.,1.02,0.),.475,.336); r=U(r,vec2(smax(t2-.004,abs(p.x)-max(.0,(p.y-.62)*.36),.01)+step(p.z,0.),12.)); r=U(r,vec2(smax(t2-.03,abs(p.x)-.035-max(.0,(1.0-p.y))*.09+max(0.,.66-p.y)*.6,.02)+step(p.z,0.)+step(1.16,p.y),13.));}`,accent:'vec3(.84,.12,.18)'}),
 hr:person({cloth:'vec3(.06,.52,.47)',cloth2:'vec3(.15,.18,.26)',shoe:'vec3(.12,.12,.16)',hair:'vec3(.24,.12,.08)',head:longHair+parted,sdf:collar+`{r=U(r,vec2(cap(a,vec3(.18,1.16,.28),vec3(.0,.80,.46),.018),13.)); r=U(r,vec2(rbox(p-vec3(0.,.70,.47),vec3(.12,.15,.02),.02),12.)); r=U(r,vec2(rbox(p-vec3(0.,.73,.49),vec3(.05,.05,.015),.01),13.));}`,accent:'vec3(1.,.74,.16)'}),
 client:person({cloth:'vec3(.45,.30,.86)',cloth2:'vec3(.88,.84,.76)',skin:'vec3(.66,.40,.26)',shoe:'vec3(.35,.20,.12)',sdf:collar,head:shortHair+`{vec3 g=a-vec3(.25,1.985,.76); g.xy=rot(.10)*g.xy; g.z+=g.x*.25; float ln=smax(ell(g-vec3(0.,-.01,0.),vec3(.255,.225,.11)),g.y-.13,.05); r=U(r,vec2(ln,11.)); r=U(r,vec2(cap(p,vec3(-.10,2.06,.80),vec3(.10,2.06,.80),.026),11.)); r=U(r,vec2(cap(a,vec3(.46,2.06,.74),vec3(.69,2.0,.1),.022),11.));}`,shade:'if(m==11){ro=.06;sp=1.1;c=vec3(.015,.014,.02);}'}),
 robot:obj({trunk:`r=U(r,vec2(cone(p,vec3(0.,.58,0.),vec3(0.,.86,0.),.40,.36),6.)); r=U(r,vec2(cyl(p-vec3(0.,.74,.36),.12,.06,.03),13.)); r=U(r,vec2(tor(rotx(p-vec3(0.,1.08,0.),1.5708),.22,.07),7.));`,face:'vec3(0.,1.72,0.),.25,.05,.17,-.24,.15',eyeZ:'.60',main:'vec3(.86,.89,.97)',lid:'9.',sdf:`
  r=U(r,vec2(rbox(p-vec3(0.,1.76,0.),vec3(.82,.64,.56),.30),6.)); r=U(r,vec2(rbox(p-vec3(0.,1.75,.40),vec3(.64,.47,.235),.20),9.));
  r=U(r,vec2(cyl((a-vec3(.86,1.76,0.)).zyx,.20,.10,.05),13.)); r=U(r,vec2(cap(p,vec3(0.,2.38,0.),vec3(0.,2.58,0.),.04),10.)); r=U(r,vec2(length(p-vec3(0.,2.66,0.))-.12,13.));
  r=limbs(p,r,.40,.86,.2);`}),
 coin:obj({face:'vec3(0.,1.36,0.),.25,.02,.18,-.29,.18',eyeZ:'.205',main:'vec3(1.,.66,.12)',limb:'vec3(.55,.29,.05)',shoe:'vec3(.80,.16,.20)',accent:'vec3(1.,.76,.28)',sdf:`
  vec3 q=p-vec3(0.,1.44,0.); float cy=cyl(q,.92,.23,.09); cy=smax(cy,-cyl(q-vec3(0.,0.,.24),.72,.07,.03),.04); r=U(r,vec2(cy,6.)); r=U(r,vec2(tor(q-vec3(0.,0.,.22),.81,.035),13.)); r=limbs(p,r,.80,1.24,.45);`,
  shade:`if(m==6){ro=.26;sp=1.;vec2 q=(p.xy-vec2(0.,1.905))/.62; float d=min(min(seg(q,vec2(-.22,.24),vec2(.22,.24)),seg(q,vec2(-.22,.09),vec2(.22,.09))),seg(q,vec2(-.10,-.06),vec2(.12,-.32))); vec2 k=q-vec2(-.05,.09); d=min(d,max(abs(length(k)-.15),-k.x-.02)); d=min(d,seg(q,vec2(-.22,-.06),vec2(-.05,-.06))); if(p.z>.1)c=mix(c,lin(vec3(.60,.30,.03)),smoothstep(.05,.03,d));} if(m==13){ro=.2;sp=1.1;}`}),
 phone:obj({face:'vec3(0.,1.52,0.),.225,.08,.17,-.24,.15',eyeZ:'.185',main:'vec3(.16,.17,.25)',lid:'16.',limb:'vec3(.16,.17,.25)',sdf:`
  r=U(r,vec2(rbox(p-vec3(0.,1.50,0.),vec3(.66,1.06,.17),.16),6.)); r=U(r,vec2(rbox(p-vec3(0.,1.50,.10),vec3(.585,.985,.085),.06),16.)); r=U(r,vec2(rbox(p-vec3(0.,2.36,.19),vec3(.15,.045,.012),.012),11.)); r=limbs(p,r,.62,1.22,.45);`,
  shade:`if(m==16){c=mix(lin(vec3(.30,.50,1.)),lin(vec3(.62,.84,1.)),smoothstep(.7,2.3,p.y));ro=.16;sp=.6; vec2 q=vec2(abs(p.x)-.36,p.y-.74); vec2 b=abs(vec2(p.x-.36*floor(p.x/.36+.5),p.y-.76))-.075; float d=length(max(b,0.))-.045; if(abs(p.x)<.52)c=mix(c,p.x<-.18?lin(vec3(1.,.45,.15)):p.x>.18?lin(vec3(.45,.30,1.)):lin(vec3(.10,.72,.42)),smoothstep(.01,-.01,d));}`}),
 laptop:obj({face:'vec3(0.,1.66,0.),.26,.02,.18,-.27,.16',eyeZ:'.13',main:'vec3(.72,.76,.84)',lid:'9.',limb:'vec3(.38,.42,.52)',sdf:`
  r=U(r,vec2(rbox(p-vec3(0.,1.68,0.),vec3(.90,.68,.09),.085),6.)); r=U(r,vec2(rbox(p-vec3(0.,1.70,.07),vec3(.80,.57,.05),.04),9.));
  {vec3 q=rotx(p-vec3(0.,.93,.34),.42); float b=rbox(q,vec3(.93,.075,.44),.07); r=U(r,vec2(b,6.)); r=U(r,vec2(max(rbox(q-vec3(0.,.07,-.08),vec3(.74,.03,.22),.02),-(max(abs(fract(q.x*5.5)-.5)-.40,0.)<=0.?-1.:-.0)*0.),11.));} r=limbs(p,r,.86,1.24,.75);`,
  shade:`if(m==9&&p.y>1.98){float row=floor((p.y-1.98)/.085); float y=fract((p.y-1.98)/.085); float len=row<1.?.34:row<2.?.52:.22; if(y>.3&&y<.75&&p.x>-.70&&p.x<-.70+len&&row<3.){c=row<1.?lin(vec3(.3,.9,.6)):row<2.?lin(vec3(1.,.6,.25)):lin(vec3(.5,.65,1.));em=1.;}}`}),
 bag:obj({face:'vec3(0.,1.24,0.),.23,.06,.17,-.25,.17',eyeZ:'.44-.02*e.y',main:'vec3(.93,.50,.18)',limb:'vec3(.45,.23,.08)',accent:'vec3(.60,.28,.08)',shoe:'vec3(.95,.95,.97)',sdf:`
  {vec3 q=p-vec3(0.,1.24,0.); float w=1.+.10*(-q.y); float b=rbox(vec3(q.x/w,q.y,q.z/w),vec3(.74,.76,.44),.10)*.9; b=smax(b,-rbox(q-vec3(0.,.80,0.),vec3(.60,.20,.32),.06),.04); r=U(r,vec2(b,6.));
  vec3 h=p-vec3(0.,1.98,.30); float t1=max(tor(h*vec3(1.,.85,1.),.30,.05),-h.y-.08); r=U(r,vec2(t1,13.)); h.z+=.6; r=U(r,vec2(max(tor(h*vec3(1.,.85,1.),.30,.05),-h.y-.08),13.));} r=limbs(p,r,.76,1.14,.45);`,shade:`if(m==6){ro=.7;sp=.2;if(p.y>1.76)c*=.86;}`}),
 document:obj({face:'vec3(0.,1.50,0.),.24,.05,.17,-.25,.16',eyeZ:'.135',main:'vec3(.95,.95,.97)',limb:'vec3(.32,.36,.48)',accent:'vec3(.66,.72,.86)',shoe:'vec3(.24,.42,.86)',sdf:`
  {vec3 q=p-vec3(0.,1.48,0.); float b=rbox(q,vec3(.72,.98,.12),.07); b=smax(b,dot(q.xy-vec2(.50,.98),normalize(vec2(1.,.72)))-.0,.02); r=U(r,vec2(b,6.)); vec3 k=rotz(q-vec3(.44,.70,.11),.62); r=U(r,vec2(rbox(k,vec3(.20,.13,.03),.02),13.));} r=limbs(p,r,.68,1.22,.5);`,
  shade:`if(m==6&&p.z>.05){float y=p.y; if(y>1.98&&y<2.32&&p.x>-.54&&p.x<(y>2.15?.02:.20)&&fract((y-1.98)/.17)<.42)c=lin(vec3(.60,.65,.76)); if(y>.66&&y<.98&&p.x>-.54&&p.x<(y>.82?.10:-.10)&&fract((y-.66)/.16)<.42)c=lin(vec3(.60,.65,.76)); vec2 s=p.xy-vec2(.40,.80); float d=length(s); if(abs(d-.15)<.022||d<.07)c=lin(vec3(.86,.16,.22));}`}),
 globe:obj({face:'vec3(0.,1.42,0.),.26,.06,.18,-.27,.17',eyeZ:'sqrt(max(0.,.76-e.x*e.x-e.y*e.y))-.03',main:'vec3(.16,.50,.92)',limb:'vec3(.10,.28,.56)',sdf:`r=U(r,vec2(length(p-vec3(0.,1.44,0.))-.88,6.)); r=limbs(p,r,.80,1.20,.5);`,
  shade:`if(m==6){vec3 q=normalize(p-vec3(0.,1.44,0.)); float g=sin(q.x*4.1+1.2)*sin(q.y*3.6+q.z*2.+.6)+.55*sin(q.x*7.3-q.y*5.+2.)*cos(q.z*5.+q.y*3.)+.22*sin(q.x*15.+q.y*13.); g-=1.0*exp(-dot(p.xy-vec2(0.,1.38),p.xy-vec2(0.,1.38))*5.)*step(0.,p.z); c=mix(c,lin(vec3(.24,.72,.34)),smoothstep(.20,.25,g));}`}),
 lock:obj({face:'vec3(0.,1.20,0.),.25,.10,.18,-.22,.17',eyeZ:'.375',main:'vec3(1.,.64,.12)',limb:'vec3(.42,.26,.06)',shoe:'vec3(.24,.27,.38)',sdf:`
  r=U(r,vec2(rbox(p-vec3(0.,1.16,0.),vec3(.80,.70,.38),.20),6.)); {vec3 q=p-vec3(0.,2.02,0.); float t1=q.y>0.?tor(q,.42,.115):length(vec2(abs(q.x)-.42,q.z))-.115; t1=max(t1,-q.y-.4); r=U(r,vec2(t1,10.));} r=limbs(p,r,.78,1.06,.4);`,
  shade:`if(m==6&&p.z>.1){vec2 q=p.xy-vec2(0.,.68); float d=min(length(q)-.07,max(abs(q.x)-.03+q.y*.12,abs(q.y+.09)-.09)); c=mix(c,vec3(.02),smoothstep(.01,-.01,d));}`}),
 car:obj({face:'vec3(0.,1.62,0.),.30,.04,.19,-.60,.22',eyeZ:'.50-.55*e.y',main:'vec3(.90,.16,.22)',limb:'vec3(.40,.08,.12)',lid:'6.',sdf:`
  r=U(r,vec2(rbox(p-vec3(0.,.98,0.),vec3(1.0,.42,.66),.24),6.)); {vec3 q=p-vec3(0.,1.62,-.10); float w=1.-.22*q.y; float b=rbox(vec3(q.x/w,q.y,q.z/w),vec3(.76,.46,.52),.20)*.85; r=U(r,vec2(b,6.)); vec3 g=rotx(p-vec3(0.,1.62,.36),-.36); r=U(r,vec2(rbox(g,vec3(.62,.33,.10),.09),17.));}
  r=U(r,vec2(ell(a-vec3(.72,1.06,.60),vec3(.16,.13,.10)),18.)); r=U(r,vec2(rbox(p-vec3(0.,.66,.62),vec3(.86,.07,.10),.06),10.)); r=U(r,vec2(cyl((a-vec3(.74,.36,.10)).zyx,.36,.17,.08),11.)); `,
  shade:`if(m==17){c=lin(vec3(.70,.86,1.));ro=.1;sp=.8;} if(m==18){c=lin(vec3(1.,.95,.75));ro=.15;em=.5;} if(m==11){ro=.8;sp=.1;}`}),
 chip:obj({face:'vec3(0.,1.48,0.),.24,.05,.17,-.25,.16',eyeZ:'.25',main:'vec3(.10,.42,.32)',lid:'9.',limb:'vec3(.10,.24,.20)',accent:'vec3(1.,.74,.26)',shoe:'vec3(1.,.66,.16)',sdf:`
  {vec3 q=p-vec3(0.,1.48,0.); r=U(r,vec2(rbox(q,vec3(.76,.76,.15),.10),6.)); r=U(r,vec2(rbox(q-vec3(0.,0.,.12),vec3(.58,.58,.12),.07),9.)); vec3 b=q; b.y=abs(b.y)-.0; float k=.30; vec3 h=vec3(abs(q.x)-.80,abs(abs(q.y)-.30)-.15,q.z); r=U(r,vec2(rbox(h,vec3(.13,.055,.05),.03),13.)); h=vec3(abs(abs(q.x)-.30)-.15,abs(q.y)-.80,q.z); r=U(r,vec2(rbox(h,vec3(.055,.13,.05),.03),13.));} r=limbs(p,r,.80,1.30,.5);`,
  shade:`if(m==13){ro=.2;sp=1.1;} if(m==9&&p.y>1.94&&p.x<-.38&&length(p.xy-vec2(-.45,1.98))<.05){c=lin(vec3(.3,1.,.6));em=1.;}`}),
 rocket:obj({face:'vec3(0.,1.46,0.),.21,.06,.165,-.24,.14',eyeZ:'.545-.9*e.x*e.x-.1*e.y',main:'vec3(.93,.94,.97)',limb:'vec3(.30,.34,.44)',accent:'vec3(.92,.20,.24)',shoe:'vec3(.92,.20,.24)',sdf:`
  {vec3 q=p-vec3(0.,1.50,0.); float b=ell(q,vec3(.60,1.26,.56)); b=smax(b,-(q.y+.86),.06); r=U(r,vec2(b,q.y>.62?13.:6.)); vec3 k=a-vec3(.56,.92,-.05); k.xy=rot(-.42)*k.xy; r=U(r,vec2(rbox(k,vec3(.15,.32,.06),.06),13.)); r=U(r,vec2(tor(rotx(p-vec3(0.,.66,0.),1.5708),.40,.06),10.));} r=limbs(p,r,.50,1.24,.5);`,
  shade:'if(m==6&&abs(p.y-2.08)<.025)c=lin(vec3(.6,.64,.72));'}),
 ball:obj({face:'vec3(0.,1.40,0.),.26,.03,.18,-.29,.18',eyeZ:'sqrt(max(0.,.76-e.x*e.x-e.y*e.y))-.03',main:'vec3(.78,.10,.14)',limb:'vec3(.36,.05,.08)',shoe:'vec3(.95,.95,.97)',sdf:`r=U(r,vec2(length(p-vec3(0.,1.44,0.))-.88,6.)); r=limbs(p,r,.80,1.20,.5);`,
  shade:`if(m==6){float y=p.y-1.98-.10*cos(p.x*2.2)+.06; ro=.3; if(p.z>-.2){if(abs(y)<.018)c*=.45; float st=step(.5,fract(p.x*11.)); if((abs(abs(y)-.055)<.02)&&st>.5)c=vec3(.88);}}`}),
 cloud:obj({face:'vec3(0.,1.36,0.),.25,.05,.18,-.26,.17',eyeZ:'.60-.5*e.x*e.x',main:'vec3(.80,.89,1.)',limb:'vec3(.32,.46,.68)',shoe:'vec3(.24,.52,.96)',sdf:`
  {float b=ell(p-vec3(0.,1.36,0.),vec3(.74,.66,.62)); b=smin(b,length(p-vec3(-.62,1.14,-.02))-.40,.16); b=smin(b,length(p-vec3(.64,1.16,-.02))-.42,.16); b=smin(b,length(p-vec3(-.30,1.86,-.08))-.42,.16); b=smin(b,length(p-vec3(.34,1.74,-.08))-.38,.16); r=U(r,vec2(b,6.));} r=limbs(p,r,.88,1.06,.5);`,shade:'if(m==6){ro=.7;sp=.2;ss=.25;}'}),
 gamepad:obj({face:'vec3(0.,1.46,0.),.21,.06,.165,-.23,.15',eyeZ:'.30',main:'vec3(.40,.27,.90)',limb:'vec3(.20,.14,.42)',shoe:'vec3(1.,.66,.16)',accent:'vec3(1.,.66,.16)',sdf:`
  {float b=rbox(p-vec3(0.,1.46,0.),vec3(.88,.50,.28),.26); b=smin(b,cone(a,vec3(.66,1.30,.02),vec3(.84,.82,.10),.34,.24),.14); r=U(r,vec2(b,6.)); vec3 q=p-vec3(-.66,1.52,.29); r=U(r,vec2(min(rbox(q,vec3(.15,.05,.05),.025),rbox(q,vec3(.05,.15,.05),.025)),12.)); r=U(r,vec2(length(p-vec3(.66,1.64,.27))-.07,13.)); r=U(r,vec2(length(p-vec3(.66,1.40,.27))-.07,12.)); r=U(r,vec2(length(p-vec3(.54,1.52,.27))-.07,13.)); r=U(r,vec2(length(p-vec3(.78,1.52,.27))-.07,12.));} r=limbs(p,r,.86,1.60,1.0);`}),
 chai:obj({face:'vec3(0.,1.26,0.),.22,.06,.17,-.24,.16',eyeZ:'.53+.12*e.y-.9*e.x*e.x',main:'vec3(.70,.36,.15)',limb:'vec3(.40,.19,.08)',accent:'vec3(.86,.93,.98)',shoe:'vec3(.95,.95,.97)',sdf:`
  {vec3 q=p-vec3(0.,1.32,0.); float R=.56+.12*q.y; float b=smax(length(q.xz)-R,abs(q.y)-.82,.08)*.95-.02; b=smax(b,-max(length(q.xz)-R+.07,-(q.y-.50)),.03); float fl=.006*cos(atan(q.x,q.z)*16.)*smoothstep(-.25,-.5,q.y)*smoothstep(-.80,-.6,q.y); r=U(r,vec2(b+fl,q.y>.52?13.:6.));} r=limbs(p,r,.54,1.16,.5);`,
  shade:`if(m==6){ro=.14;sp=.8;c=mix(c,lin(vec3(.88,.60,.34)),smoothstep(1.72,1.80,p.y));} if(m==13){ro=.08;sp=.9;}`}),
};
if(typeof module!=='undefined')module.exports={KINDS};
