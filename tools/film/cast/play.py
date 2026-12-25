"""Acts a planned performance: every gesture, look and expression is keyed to a word; recorded motion only adds the small living sway underneath."""
def ease(u,over=0):
    u=min(1,max(0,u)); a=u*u*u*(u*(u*6-15)+10); return a+over*math.sin(math.pi*min(1,u))*u*.35
def track(t,ks,over=.12):
    """ks: (arrives, takes, value). Holds each value until the next one starts moving."""
    v=ks[0][2]
    for arr,dur,to in ks[1:]:
        if t<=arr-dur: break
        v=mix(v,to,ease((t-arr+dur)/dur,over) if t<arr+dur else 1)
    return v
def mix(a,b,u):
    if isinstance(a,dict): return {k:a.get(k,0)*(1-u)+b.get(k,0)*u for k in set(a)|set(b)}
    return np.array(a,float)*(1-u)+np.array(b,float)*u
def frame3(d,n): X=unit(np.array(d,float)); Z=np.array(n,float); Z=unit(Z-X*(X@Z)); return np.stack([X,Z,np.cross(X,Z)],1)
def quat(d,n): return Matrix(frame3(d,n).tolist()).to_quaternion()
def speech(D,who):
    n=D["frames"]*4; r=np.zeros((n,5))
    for l,vs,ld in zip(D["lines"],D["vis"],D["loud"]):
        if l["who"]!=who: continue
        for a,b,op,st,pu,pr in vs:
            i,j=int((a+l["start"]-.03)*96),int((b+l["start"]-.03)*96)
            for f in range(i,max(j,i+1)):
                if f<n: v=ld[min(len(ld)-1,max(0,int((f/96-l["start"]+.03)*100)))]; r[f]=(op*(.55+.55*v),st,pu,pr,v)
    def sm(x,s): k=np.arange(-int(3*s),int(3*s)+1); g=np.exp(-(k/s)**2/2); return np.convolve(np.pad(x,len(k)//2,"edge"),g/g.sum(),"valid")
    o=np.stack([sm(r[:,0],2.6),sm(r[:,1],5),sm(r[:,2],5),sm((r[:,3]>.9)*1.,1.6),sm(r[:,4],12)],1)
    talk=sm((r[:,4]>.05)*1.,10); o[:,0]*=1-np.clip(o[:,3]*1.3,0,1); q=o[::4].copy()
    # a lip closure must land on a picture, or it is never seen
    for f in range(len(q)): w=o[max(0,f*4-2):f*4+2,3].max(); 
    return np.c_[q,talk[::4]]
class Player(Actor):
    def __init__(s,who,loc,yaw,clip,**o):
        super().__init__(who,loc,yaw,clip,**dict(dict(eyes=[(0,(0,0,0))],mood=[(0,(0,0,0))]),**o)); s.S=speech(DATA,who); s.K=getattr(s,"K",None); s.base=-.0035 if who=="son" else 0
        for x in"LR": s.pb[s.c["ik"]+x].rotation_mode="QUATERNION"
    def frame(s,f):
        c,o=s.c,s.o; t=f/FPS; up_=lambda:bpy.context.view_layer.update(); f0,C=[w for w in s.clip if f>=w[0]][-1]; g=f-f0
        for n in s.key: s.pb[n].matrix_basis=Matrix()
        soft=lambda Q,k:np.array(Matrix.Identity(3).to_quaternion().slerp(Matrix(Q.tolist()).to_quaternion(),k).to_matrix())
        k=o.get("life",.30); d=(C.p("Hips",g)-C.rest[0]*[0,0,1])*s.scale*.45; d[2]=np.clip(d[2],-.02,0); sh_=track(t,o.get("shift",[(0,0,(0,0,0))])); d=d+sh_
        ln=track(t,o["lean"]); br=math.sin(t*2*math.pi/3.4+(1 if s.who=="son" else 0))*.008   # forward, side, turn
        ry=lambda a:np.array([[math.cos(a),0,math.sin(a)],[0,1,0],[-math.sin(a),0,math.cos(a)]])
        Qh=rz(ln[2]*.35)@soft(C.q("Hips",g),k); Qc=rz(ln[2])@ry(ln[1])@rx(ln[0]+br)@soft(C.q("Spine4",g),k); hp=s.hp+d
        s.put(c["hips"],Qh@s.r(c["hips"]),hp); cp=hp+(Qh*.5+Qc*.5)@(s.cp-s.hp); up_(); s.put(c["chest"],Qc@s.r(c["chest"]),cp); up_()
        if o.get("place"):       # walking in: the body travels, bobs and sways, and the feet take turns
            a=np.array(track(t,o["place"],0)); b_=np.array(track(t-.02,o["place"],0)); sp=min(1,np.linalg.norm(a-b_)/.02/.9); ph=2*math.pi*2.1*t; s.rig.location=(a[0],a[1],.012*sp*abs(math.sin(ph))+a[2]); up_()
            for x,q in(("L",1),("R",-1)):
                n=o["feet"]+x; b=s.pb[n]; b.matrix_basis=Matrix(); r_=np.array(b.bone.matrix_local)[:3,:3].T; b.location=r_@np.array([0,-.13*sp*math.sin(ph)*q,.05*sp*max(0,math.cos(ph)*q)]); s.key.add(n)
            up_()
        # hands: gestures are planned relative to the chest, so they travel with the body
        for x,q in(("L",1),("R",-1)):
            ks=o["hand"+x]; get=lambda j,ov=.12,lag=0:track(t-lag,[(a,b,h[j]) for a,b,h in ks],ov)
            p=np.array(get(0,.16)); fr=quat(*ks[0][2][1:3])
            for arr,dur,h in ks[1:]:
                if t<=arr-dur: break
                u=ease((t-arr+dur)/dur,.10); prev=fr; fr=prev.slerp(quat(*h[1:3]),min(1,max(0,u))); 
                if 0<(t-arr+dur)/dur<1: p=p+np.array([q*.02,-.045,0])*math.sin(math.pi*ease((t-arr+dur)/dur))*(h[5] if len(h)>5 else 1)
            for a,b,ax,amp,hz_ in o.get("beat"+x,[]):   # small repeated strokes: tapping, wagging, chopping
                if a<t<b: p=p+np.array(ax)*amp*math.sin(2*math.pi*hz_*(t-a))*math.sin(math.pi*(t-a)/(b-a))**.5
            j=np.random.RandomState(5).uniform(0,6,3); p=p+np.array([math.sin(t*1.7+j[0]),math.sin(t*1.3+j[1]),math.sin(t*2.1+j[2])])*.0025
            wr=cp+(Qc*.75+np.eye(3)*.25)@(p-s.cp); T=np.array(fr.to_matrix()); T=(np.array(Matrix.Identity(3).to_quaternion().slerp(Matrix(Qc.tolist()).to_quaternion(),.75).to_matrix()))@T
            T0=frame3((q,0,0),(0,0,-1)); lift=np.clip((p[2]-1.12)*.35,0,.05); s.put(c["ik"]+x,T@T0.T@s.r(c["ik"]+x),wr)
            sh=cp+Qc@(s.h["arm"+x]-s.cp); el=np.array(get(3)); mid=(sh+wr)/2; v=el-mid; ax=unit(wr-sh); v=v-ax*(v@ax); s.put(c["pole"]+x,None,mid+unit(v)*.55)
            A=track(t-.05,[(a,b,flat_(h[4])) for a,b,h in ks],.15); s.key|=set(fingers(s.who,x,unflat(A)))
            s.wr=getattr(s,"wr",{}); s.wr[x]=(wr,T)
        # head, a little behind the eyes, with small nods on stressed words
        op,st,pu,pr,en,tk=s.S[f]; hd=track(t,o["head"],.10); H=rz(hd[0])@ry(hd[2] if len(hd)>2 else 0)@rx(hd[1]+.05*(en-.4)*tk)@soft(C.q("Head",g),k*.8)
        Hn=np.array(Matrix(Qc.tolist()).to_quaternion().slerp(Matrix(H.tolist()).to_quaternion(),.5).to_matrix()); s.put(c["neck"],Hn@s.r(c["neck"])); up_(); s.put(c["head"],H@s.r(c["head"])); up_()
        r=np.random.RandomState(500+int(t*1.6)); e=track(t,o["look"],0)+r.uniform(-1,1,3)*[.025,0,.018]
        ec=np.array(s.pb[c["head"]].matrix)[:3,3]+H@np.array([0,-.09,.10]); v=H.T@(np.array(s.rig.matrix_world.inverted()@Vector(e))-ec); ya=np.clip(math.atan2(v[0],-v[1]),-.36,.36); pi=np.clip(math.atan2(v[2],math.hypot(v[0],v[1])),-.30,.14)
        s.put(c["tgt"],None,ec+H@np.array([math.sin(ya)*math.cos(pi),-math.cos(ya)*math.cos(pi),math.sin(pi)])*1.1)
        E=track(t,o["feel"],.16); E=dict(Z0,**E); shut=min(1,pr*1.2)   # the emotion stays on the face while the mouth talks through it
        jaw=(E["jaw"]*(1-.70*tk)+tk*(.03+.33*op))*(1-shut); E["brow"]+=.45*max(0,en-.45)*tk; E["stretch"]=E["stretch"]*(1-.25*tk)*(1-.7*pu)+tk*st*.4; E["pucker"]=E["pucker"]*(1-tk)+tk*pu*.9
        for a_ in("smile","smL","smR"): E[a_]*=1-tk*(.12+.35*pu)
        E["pout"]*=1-.7*tk; E["teeth"]*=(1-.45*tk)*(1-shut); E["skew"]*=1-.4*tk; E["inner"]*=.78 if s.who=="mummy" else 1; jaw=tame(s.who,E,jaw)
        if s.who=="son":
            for k_ in globals().get("ROLLS",[]): k_.value=.06+min(.38,max(0,jaw)*1.5)
        E.pop("_",0)
        for n in(c["tgt"],): pass
        s.pb[c["jaw"]].rotation_quaternion=s.jq(jaw); s.key.add(c["jaw"]); s.key|=set(face(s.who,**{a:b for a,b in E.items() if a!="jaw"}))
        if s.K:
            for x in"LR": s.K.key_blocks["Smile."+x].value=0
        bl=s.blink[f]; dn=max(0,-pi-.08)
        for x in"LR": U,L=s.pb[c["lidU"]+x],s.pb[c["lidL"]+x]; U.location.y+=s.base*(1-max(0,min(1,E["wide"])))-dn*.030; U.location.y=U.location.y*(1-bl)+c["blink"]*bl; L.location.y+=bl*.004
        up_()
def flat_(n): B,T,sp=SHAPES[n] if isinstance(n,str) else n; return [v for b in B for v in b]+list(T)+[sp]
def unflat(a): return ([tuple(a[i*3:i*3+3]) for i in range(4)],(a[12],a[13]),a[14])
