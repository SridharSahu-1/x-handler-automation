"""Moves recorded human motion onto the two characters, and adds speech, eyes and the phone. Saves /cast/<ARGS name>.blend."""
import json
FPS=24
def load(f):
    z=np.load("/cast/moc/"+f+".npz"); return z["M"].astype(float),z["R"].astype(float),list(z["names"])
def rz(a): c,s_=math.cos(a),math.sin(a); return np.array([[c,-s_,0],[s_,c,0],[0,0,1.]])
def rx(a): c,s_=math.cos(a),math.sin(a); return np.array([[1,0,0],[0,c,-s_],[0,s_,c]])
def unit(v): return v/(np.linalg.norm(v)+1e-9)
def arc(a,b): return np.array(Vector(a).rotation_difference(Vector(b)).to_matrix())
class Clip:
    """A stretch of a recording, turned so the performer faces -Y on average."""
    def __init__(s,f,i0,n,amp=1.0):
        M,R,N=load(f); s.N=N; idx=np.clip(np.arange(i0,i0+n),1,len(M)-1); W=M[idx]; s.R=R
        rot=lambda A: A[...,:3,:3]/np.linalg.norm(A[...,:3,:3],axis=-2,keepdims=True)
        s.P=W[...,:3,3]; Q=rot(W)@np.swapaxes(rot(R),-1,-2)[None]
        f_=Q[:,N.index("Spine4")]@np.array([0,-1.,0]); y=math.atan2(f_[:,0].mean(),-f_[:,1].mean()); Z=rz(-y)
        s.Q=Z@Q; c=s.P[:,0].mean(0)*[1,1,0]; s.P=(s.P-c)@Z.T; s.rest=R[:,:3,3]
        ker=np.array([1,2,3,2,1.])/9; pad=np.pad(s.P,((2,2),(0,0),(0,0)),"edge"); s.P=sum(k*pad[i:len(pad)-4+i] for i,k in enumerate(ker))
    def q(s,b,t): return s.Q[t,s.N.index(b)]
    def p(s,b,t): return s.P[t,s.N.index(b)]
    def dir(s,a,b,t): return unit(s.p(b,t)-s.p(a,t))
RIGS={"mummy":dict(rig="RIG-rain",hips="MSTR-Pelvis",chest="MSTR-Chest",clav="MSTR-Clavicle.",arm="FK-Upperarm_Parent.",fore="FK-Forearm.",hand="FK-Hand.",ik="IK-Hand_Parent.",pole="IK-Pole-Forearm.",neck="FK-Neck",head="FK-Head",jaw="MSTR-Jaw",tgt="TGT-Eyes",brow="MSTR-Eyebrow.",corner="ACT-Lips_Corner.",lidU="ACT-Eyelid_Upper.",lidL="ACT-Eyelid_Lower.",finger="FK-{f}{k}.",blink=-.022),
 "son":dict(rig="RIG-Snow",hips="HIP-Spine",chest="CHST-Spine",clav="FK-Shoulder.",arm="FK-UpperArm.",fore="FK-Forearm.",hand="FK-Wrist.",ik="IK-Wrist.",pole="POLE-Arm.",neck="FK-Neck",head="FK-Head",jaw="Jaw",tgt="TGT-Eyes",brow="MSTR-Eyebrow.",corner="ACT-Lips_Corner.",lidU="MSTR-Eyelid_Upper.",lidL="MSTR-Eyelid_Lower.",finger="FK-Finger_{f}{k}.",blink=-.0275)}
VIS={"X":(0,1),"A":(0,.95),"B":(.20,1.05),"C":(.50,1.0),"D":(1,1.0),"E":(.55,.60),"F":(.25,.30),"G":(.15,.95),"H":(.4,.95)}
def mouth(D,who):
    n=D["frames"]*4; raw=np.tile([0.,1.],(n,1)); e=np.zeros(n)
    for l,cues,ld in zip(D["lines"],D["lips"],D["loud"]):
        if l["who"]!=who: continue
        for a,b,k in cues:
            i,j=int((a+l["start"]-.04)*96),int((b+l["start"]-.04)*96); raw[i:max(j,i+1)]=VIS[k]
            for f in range(i,min(n,max(j,i+1))):
                v=ld[min(len(ld)-1,max(0,int((f/96-l["start"]+.04)*100)))]; e[f]=v
                if k not in"XA": raw[f,0]=.40*raw[f,0]+.65*v*raw[f,0]**.3
    g=np.exp(-np.linspace(-2,2,11)**2/2); g/=g.sum(); sm=lambda x,g:np.convolve(np.pad(x,len(g)//2,"edge"),g,"valid")
    G=np.exp(-np.linspace(-2,2,49)**2/2); G/=G.sum()
    return np.stack([sm(raw[:,0],g),sm(raw[:,1],g),sm(e,G)],1)[::4]
def keys(t,ks):
    ks=sorted(ks); 
    if t<=ks[0][0]: return np.array(ks[0][1],float)
    for (a,x),(b,y) in zip(ks,ks[1:]):
        if t<b: u=(t-a)/(b-a); u=u*u*(3-2*u); return np.array(x,float)*(1-u)+np.array(y,float)*u
    return np.array(ks[-1][1],float)
def blinks(n,at,seed):
    r=np.random.RandomState(seed); w=np.zeros(n); t=max(at) if at else 20; L=list(at)
    while t<n: t+=r.randint(50,95); L.append(t)
    for b in L:
        for d,v in((-2,.35),(-1,.9),(0,1),(1,.75),(2,.35),(3,.1)):
            if 0<=b+d<n: w[b+d]=max(w[b+d],v)
    return w
class Actor:
    def __init__(s,who,loc,yaw,clip,**o):
        clip=clip if isinstance(clip,list) else [(0,clip)]
        s.c=RIGS[who]; s.who=who; s.rig=bpy.data.objects[s.c["rig"]]; s.pb=s.rig.pose.bones; s.clip=clip; s.o=o; s.rig.location=loc; s.rig.rotation_euler=(0,0,yaw); s.key=set(); s.last={}
        s.h={b:np.array(s.rig.data.bones[s.c[k]+x].head_local) for k in("clav","arm","fore","hand") for x in"LR" for b in[k+x]}
        s.r=lambda n:np.array(s.rig.data.bones[n].matrix_local)[:3,:3]
        s.hp=np.array(s.rig.data.bones[s.c["hips"]].head_local); s.cp=np.array(s.rig.data.bones[s.c["chest"]].head_local); s.scale=s.hp[2]/.94
        if who=="son":
            K=bpy.data.objects["GEO-snow-head"].data.shape_keys; [K.driver_remove(f'key_blocks["Smile.{x}"].value') for x in"LR"]; s.K=K
        J=s.r(s.c["jaw"]); s.jq=lambda a:Matrix((J.T@rx(a)@J).tolist()).to_quaternion()
        s.M=mouth(DATA,who); s.blink=blinks(DATA["frames"],o.get("blink",[]),3 if who=="son" else 8)
        for x in"LR": 
            for n in(s.c["ik"]+x,s.c["pole"]+x,s.c["clav"]+x): s.pb[n].rotation_mode="QUATERNION"
        for n in("hips","chest","neck","head","jaw","tgt"): s.pb[s.c[n]].rotation_mode="QUATERNION"
    def put(s,name,R=None,p=None):
        """Armature-space rotation and/or place for a control."""
        b=s.pb[name]; m=b.matrix.copy(); M=np.array(m)
        if R is not None: M[:3,:3]=R
        if p is not None: M[:3,3]=p
        b.matrix=Matrix(M.tolist()); s.key.add(name)
    def frame(s,f):
        c=s.c; f0,C=[w for w in s.clip if f>=w[0]][-1]; F,f=f,f-f0; t=F/FPS; o=s.o; up_=lambda:bpy.context.view_layer.update()
        for n in s.key: s.pb[n].matrix_basis=Matrix()
        # hips and chest carry the recorded weight shifts
        d=C.p("Hips",f)-C.rest[0]*[0,0,1]; d=d*s.scale*o.get("sway",.8); d[2]=np.clip(d[2],-.05,.0); lean=keys(t,o.get("lean",[(0,(0,0,0))]))
        Qh,Qc=C.q("Hips",f),C.q("Spine4",f); soft=lambda Q,k:np.array(Matrix.Identity(3).to_quaternion().slerp(Matrix(Q.tolist()).to_quaternion(),k).to_matrix())
        Qh=soft(Qh,.6); Qc=rz(lean[2])@rx(lean[0])@soft(Qc,.85); hp=s.hp+d
        s.put(c["hips"],Qh@s.r(c["hips"]),hp)
        ch=s.cp-s.hp; cp=hp+(Qh*.5+Qc*.5)@ch
        up_(); s.put(c["chest"],Qc@s.r(c["chest"]),cp); up_()
        # shoulders, arms
        for x,S in(("L","Left"),("R","Right")):
            s.pb[c["clav"]+x].matrix_basis=Matrix()
            sh=cp+Qc@(s.h["arm"+x]-s.cp); 
            rel=C.dir(S+"Shoulder",S+"Arm",f); up1=(Qc.T@rel)[2]; sh=sh+Qc@np.array([0,0,np.clip(up1*.10,-.02,.03)])
            Lu=np.linalg.norm(s.h["fore"+x]-s.h["arm"+x]); Lf=np.linalg.norm(s.h["hand"+x]-s.h["fore"+x])
            a,b=C.dir(S+"Arm",S+"ForeArm",f),C.dir(S+"ForeArm",S+"Hand",f); el=sh+a*Lu; wr=el+b*Lf*.985
            out=1 if x=="L" else -1; el=el+np.array([out*o.get("wide",.02),0,0])
            q=wr-hp; rad=np.array(o.get("body",(.20,.17))); k=math.hypot(q[0]/rad[0],(q[1]+.02)/rad[1])
            if k<1 and wr[2]<sh[2]-.05: wr[0]=hp[0]+q[0]/max(k,.2); wr[1]=hp[1]-.02+(q[1]+.02)/max(k,.2)
            Rh=C.q(S+"Hand",f)@s.r(c["ik"]+x)
            hold=o.get("hold")
            if hold and hold["side"]==x:
                pos,dr,pn=keys(t,hold["pos"]),keys(t,hold["dir"]),keys(t,hold["palm"]); bob=(cp-s.cp)*.7+ (C.p("Head",f)-C.P[:,C.N.index("Head")].mean(0))*.25
                wr=pos+bob; X,Zz=unit(dr),pn-unit(dr)*(pn@unit(dr)); Zz=unit(Zz); T=np.stack([X,Zz,np.cross(X,Zz)],1); X0,Z0=np.array([out,0,0.]),np.array([0,0,-1.]); T0=np.stack([X0,Z0,np.cross(X0,Z0)],1); Rh=T@T0.T@s.r(c["ik"]+x); el=np.array([out*.42,.25,.70])
            s.put(c["ik"]+x,Rh,wr); mid=(sh+wr)/2; v=el-mid; v=v-unit(wr-sh)*(v@unit(wr-sh)); s.put(c["pole"]+x,None,mid+unit(v)*.55)
            for fg,nm in((2,"Index"),(3,"Middle"),(4,"Ring"),(5,"Pinky")):
                seg=[S+"Hand",f"{S}Finger{fg}Proximal",f"{S}Finger{fg}Medial",f"{S}Finger{fg}Distal"]
                base=C.q(S+"Hand",f)@unit(C.rest[C.N.index(seg[2])]-C.rest[C.N.index(seg[1])]); d1=C.dir(seg[1],seg[2],f); d2=C.dir(seg[2],seg[3],f)
                a1,a2=[math.acos(np.clip(u@w,-1,1)) for u,w in((base,d1),(d1,d2))]
                if hold and hold["side"]==x: a1,a2=.0,.06
                for k,a_ in((1,a1*.8+.05),(2,a2*.9+.08),(3,a2*.6+.05)):
                    n=c["finger"].format(f=nm,k=k)+x; bb=s.pb.get(n)
                    if bb: bb.rotation_mode="XYZ"; bb.rotation_euler=(min(a_,1.2)*o.get("curl",1),0,0); s.key.add(n)
        # head
        ty,tp=keys(t,o.get("head",[(0,(0,0))])); H=rz(ty)@rx(tp)@soft(C.q("Head",f),.75)
        Hn=np.array(Matrix(Qc.tolist()).to_quaternion().slerp(Matrix(H.tolist()).to_quaternion(),.5).to_matrix()); s.put(c["neck"],Hn@s.r(c["neck"])); up_(); s.put(c["head"],H@s.r(c["head"])); up_()
        # eyes: a look, with the small jumps real eyes make
        r=np.random.RandomState(1000+int(t*2.3)+(7 if s.who=="son" else 0)); e=keys(t,o["eyes"])+r.uniform(-1,1,3)*[.05,.0,.03]; 
        ec=np.array(s.pb[c["head"]].matrix)[:3,3]+H@np.array([0,-.09,.085 if s.who=="mummy" else .095]); v=H.T@(np.array(s.rig.matrix_world.inverted()@Vector(e))-ec)
        ya=np.clip(math.atan2(v[0],-v[1]),-.34,.34); pi=np.clip(math.atan2(v[2],math.hypot(v[0],v[1])),-.26,.13); s.put(c["tgt"],None,ec+H@np.array([math.sin(ya)*math.cos(pi),-math.cos(ya)*math.cos(pi),math.sin(pi)])*1.1)
        # face
        op,wd,en=s.M[F]; sm,bu,bw=keys(t,o["mood"]); bl=s.blink[F]; op=op*o.get("open",1)
        s.pb[c["jaw"]].rotation_quaternion=s.jq(.015+.36*op); s.key.add(c["jaw"])
        for x,q in(("L",1),("R",-1)):
            nr=max(0,1-wd); w_=max(0,wd-1)+.35*max(0,sm)
            if s.who=="mummy": s.pb[c["corner"]+x].location=(q*nr*.013,sm*.013-.003*max(0,-sm)+op*.0015,.006*w_*3)
            else: s.pb[c["corner"]+x].location=(q*(nr*.012-w_*.014),sm*.013+op*.001,0); s.K.key_blocks["Smile."+x].value=max(0,sm)*.7
            s.pb[c["brow"]+x].location=(-q*bw*.004 if s.who=="son" else 0,bu*.010+en*.004,0)
            base=-.0045 if s.who=="son" else -.001; s.pb[c["lidU"]+x].location=(0,base+max(0,bu)*.003+bl*(c["blink"]-base),0); s.pb[c["lidL"]+x].location=(0,bl*.004+max(0,sm)*.002,0)
            s.key|={c["corner"]+x,c["brow"]+x,c["lidU"]+x,c["lidL"]+x}
        up_()
