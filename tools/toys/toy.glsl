uniform vec2 uRes; uniform vec2 uJit; uniform float uMouth,uBlink,uSmile,uBrow,uYaw,uWide; uniform vec2 uArm; uniform int uLayer; // 0 everything, 1 head, 2 body, 3 left arm, 4 right arm
int gL=0;
#define ON(k) (gL==0||gL==(k)||(gL==5&&(k)<3))
vec3 HS(vec3 p){float c=cos(uYaw),s=sin(uYaw);return vec3(c*p.x-s*p.z,p.y,s*p.x+c*p.z);}
vec3 way(vec3 a,vec3 b,vec3 c,float u){return u<.5?mix(a,b,smoothstep(0.,1.,u*2.)):mix(b,c,smoothstep(0.,1.,u*2.-1.));}
#define PI 3.14159265
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float smax(float a,float b,float k){return -smin(-a,-b,k);}
float ell(vec3 p,vec3 r){float k0=length(p/r),k1=length(p/(r*r));return k0*(k0-1.)/k1;}
float cap(vec3 p,vec3 a,vec3 b,float r){vec3 pa=p-a,ba=b-a;return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.))-r;}
float cone(vec3 p,vec3 a,vec3 b,float r1,float r2){vec3 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h)-mix(r1,r2,h);}
float rbox(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
float cyl(vec3 p,float r,float h,float e){vec2 d=vec2(length(p.xy)-r+e,abs(p.z)-h+e);return min(max(d.x,d.y),0.)+length(max(d,0.))-e;}
float tor(vec3 p,float R,float r){return length(vec2(length(p.xy)-R,p.z))-r;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
vec2 U(vec2 a,vec2 b){return a.x<b.x?a:b;}
// materials: 1 skin 2 hair 3 cloth 4 cloth2 5 eye 6 body 7 body2 8 shoe 9 screen 10 metal 11 dark 12 white 13 accent 14 lid(skin/body)
struct Face{vec3 c;float eyeX,eyeY,eyeR,mY,mW;};
#include KIND
float mouthSd(vec2 q){ // q relative to mouth centre
  float open=uMouth; float w=FACE.mW*(1.-.18*open)*uWide; float h=.02+.15*open*FACE.mW/.2;
  q.y-=uSmile*(q.x*q.x)/(FACE.mW)*.42*(1.-.3*open); 
  return (length(q/vec2(w,h))-1.)*min(w,h);
}
vec2 eyes(vec3 p,vec2 r){
  for(int s=-1;s<=1;s+=2){
    vec3 e=p-FACE.c-vec3(float(s)*FACE.eyeX,FACE.eyeY,0.); e.z-=eyeZ(vec2(float(s)*FACE.eyeX,FACE.eyeY));
    vec3 rr=vec3(.92,1.1,.55)*FACE.eyeR;
    r=U(r,vec2(ell(e,rr),5.));
    float lid=ell(e,rr*1.09); float cut=mix(.80+.3*max(uBrow,0.)-.28*max(-uBrow,0.),-1.2,uBlink)*rr.y; 
    lid=smax(lid,cut-e.y-e.x*float(s)*(.10+.30*max(-uBrow,0.)),.015); r=U(r,vec2(lid,LID));
  }
  return r;
}
vec2 map(vec3 p){vec2 r=body(p);if(ON(1))r=eyes(HS(p),r);return r;}
vec3 nor(vec3 p){vec2 e=vec2(.0012,0);return normalize(vec3(map(p+e.xyy).x-map(p-e.xyy).x,map(p+e.yxy).x-map(p-e.yxy).x,map(p+e.yyx).x-map(p-e.yyx).x));}
float shadow(vec3 o,vec3 d){float r=1.,t=.03;for(int i=0;i<40;i++){float h=map(o+d*t).x;r=min(r,.5+.5*h/(.13*t));if(r<0.)break;t+=clamp(h,.02,.15);if(t>4.)break;}r=max(r,0.);return r*r*(3.-2.*r);}
float ao(vec3 p,vec3 n){float a=0.,s=1.;for(int i=1;i<=6;i++){float h=.06*float(i);a+=(h-map(p+n*h).x)*s;s*=.72;}return clamp(1.-1.5*a,0.,1.);}
vec3 env(vec3 d){float s=smoothstep(.72,.95,dot(d,normalize(vec3(-.6,.75,.6))));float s2=smoothstep(.8,.93,dot(d,normalize(vec3(.95,.25,.35))));return mix(vec3(.16,.15,.19),vec3(.62,.68,.8),d.y*.5+.5)+s*vec3(2.4,2.25,2.05)+s2*vec3(.35,.4,.55);}
void main(){
  vec2 uv=(gl_FragCoord.xy+uJit-.5*uRes)/uRes.y; 
  vec3 ro=vec3(0.,1.75,9.),ta=vec3(0.,1.42,0.); vec3 f=normalize(ta-ro),rt=normalize(cross(f,vec3(0,1,0))),up=cross(rt,f);
  vec3 rd=normalize(f*2.75+rt*uv.x+up*uv.y); 
  float t=6.; gL=uLayer; vec2 h=vec2(1.,0.); bool hit=false;
  for(int i=0;i<150;i++){h=map(ro+rd*t);if(h.x<.0007*t*.3){hit=true;break;}t+=h.x*.75;if(t>12.)break;}
  if(!hit){gl_FragColor=vec4(0.);return;}
  vec3 P=ro+rd*t,N=nor(P),v=-rd; int m=int(h.y+.5); bool hd=uLayer==1; if(uLayer==0){gL=1;hd=map(P).x<.004;} gL=uLayer==0?0:uLayer>2?uLayer:5; vec3 p=hd?HS(P):P,n=hd?HS(N):N;
  vec3 alb; float rough=.5,spec=.35,sss=0.,emi=0.;
  shade(m,p,n,alb,rough,spec,sss,emi);
  // face paint
  if(hd&&(m==1||m==6||m==9||m==16)){vec2 q=p.xy-FACE.c.xy-vec2(0.,FACE.mY);float d=mouthSd(q);
    if(n.z>.2&&p.z>FACE.c.z){float a=smoothstep(.006,-.006,d);
      vec3 mc=lin(vec3(.36,.07,.09)); float open=uMouth;
      float ty=q.y-uSmile*q.x*q.x/FACE.mW*.42*(1.-.3*open); float hh=.02+.15*open*FACE.mW/.2;
      if(open>.25){float te=smoothstep(-.008,.008,ty-hh*.42);mc=mix(mc,vec3(1.),te);emi=max(emi,.55*te*a);mc=mix(mc,lin(vec3(.93,.42,.44)),smoothstep(.008,-.008,length((q-vec2(0.,-hh*1.0))/vec2(1.4,1.))-hh*.62));}
      if(m==9){mc=lin(vec3(.45,.97,1.));emi=mix(emi,1.,a);}
      alb=mix(alb,mc,a);rough=mix(rough,.35,a);sss*=1.-a;
      if(m!=9)alb*=1.-.25*smoothstep(.03,.0,abs(d))*(1.-a);}
    if(m!=9){for(int s=-1;s<=1;s+=2){vec2 c=p.xy-FACE.c.xy-vec2(float(s)*(FACE.eyeX+.13),FACE.mY+.09);if(p.z>FACE.c.z)alb=mix(alb,alb*vec3(1.12,.62,.6),.55*exp(-dot(c,c)*70.));}}
  }
  if(m==5){float s=p.x>FACE.c.x?1.:-1.;vec2 e=(p.xy-FACE.c.xy-vec2(s*FACE.eyeX,FACE.eyeY))/FACE.eyeR; e-=vec2(-s*.1,-.02);
    alb=vec3(.93,.94,.96); float d=length(e/vec2(1.,1.08)); vec3 iris=mix(lin(vec3(.62,.36,.16)),lin(vec3(.2,.09,.04)),smoothstep(-.4,.5,e.y));
    alb=mix(alb,iris,smoothstep(.62,.59,d));alb=mix(alb,vec3(.006),smoothstep(.40,.37,d));
    emi=smoothstep(.17,.14,length(e-vec2(-.2,.27)))+.6*smoothstep(.09,.06,length(e-vec2(.2,-.2))); alb=mix(alb,vec3(1.),clamp(emi,0.,1.)); rough=.08;spec=.5;}
  if(hd&&uBlink>.5&&m!=11){float sd=p.x>FACE.c.x?1.:-1.;vec2 e=(p.xy-FACE.c.xy-vec2(sd*FACE.eyeX,FACE.eyeY))/FACE.eyeR; if(length(e/vec2(.95,1.15))<1.05&&n.z>.0){float y=e.y+.30-.32*e.x*e.x; float d=abs(y)-.075*(1.-.5*abs(e.x)); float k=smoothstep(.04,-.02,d)*step(abs(e.x),.86); alb=mix(alb,m==9?lin(vec3(.45,.97,1.)):vec3(.015),k); if(m==9)emi=max(emi,k); sss*=1.-k;}}
  if(!hd&&false)emi=0.; p=P;n=N;
  vec3 L=normalize(vec3(-.55,.8,.75)); float nl=dot(n,L); float sh=shadow(p+n*.012,L); float a=ao(p,n);
  float wrap=mix(0.,.35,sss); float dif=clamp((nl+wrap)/(1.+wrap),0.,1.);
  vec3 col=alb*dif*mix(vec3(sh),vec3(sh,sh*.92+.0,sh*.9),sss)*vec3(2.35,2.2,2.0);
  col+=alb*sss*vec3(.35,.09,.05)*smoothstep(-.3,.4,nl)*(1.-smoothstep(.1,.7,nl))*1.6;
  col+=alb*mix(vec3(.42,.36,.40),vec3(.62,.70,.88),n.y*.5+.5)*a*.95;
  float rim=pow(1.-max(dot(n,v),0.),3.); col+=rim*max(dot(n,normalize(vec3(.8,.35,-.45))),0.)*vec3(1.5,1.7,2.3)*(.25+.75*a)*(.35+alb);
  vec3 hv=normalize(L+v); float g=mix(260.,10.,rough); col+=spec*pow(max(dot(n,hv),0.),g)*(g+8.)/60.*sh*vec3(1.,.96,.9)*max(nl,0.);
  float fr=.04+.96*pow(1.-max(dot(n,v),0.),5.); col+=env(reflect(-v,n))*fr*(1.-rough)*spec*1.6*a+env(reflect(-v,n))*(1.-rough)*(1.-rough)*spec*.09*a;
  if(emi>0.)col=mix(col,alb*1.7,clamp(emi,0.,1.));
  col*=.74; col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14); col=pow(clamp(col,0.,1.),vec3(1./2.2)); col=mix(vec3(dot(col,vec3(.3,.59,.11))),col,1.12);
  gl_FragColor=vec4(clamp(col,0.,1.),1.);
}
