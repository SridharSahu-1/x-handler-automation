"""Expressions and hand shapes for both characters, in plain words. Offsets are in centimetres in the character's own space (x = to its left, y = back, z = up)."""
FACE={"mummy":dict(rig="RIG-rain",brow="MSTR-Eyebrow.",b=["GRP-Eyebrow_4.","GRP-Eyebrow_3.","GRP-Eyebrow_2.","GRP-Eyebrow_1."],up="ACT-Eyelid_Upper.",lo="ACT-Eyelid_Lower.",cor="ACT-Lips_Corner.",jaw="MSTR-Jaw",utop="MSTR-UpperLip",ulow="MSTR-LowerLip",cheek="ACT-Cheek_Outer.",f="FK-{}{}."),
 "son":dict(rig="RIG-Snow",brow="MSTR-Eyebrow.",b=["Eyebrow1.","Eyebrow2.","Eyebrow3.","Eyebrow4."],up="MSTR-Eyelid_Upper.",lo="MSTR-Eyelid_Lower.",cor="ACT-Lips_Corner.",jaw="Jaw",utop="MSTR-Lip_Top",ulow="MSTR-Lip_Bottom",cheek="CheekRaiser.",f="FK-Finger_{}{}.")}
def nudge(r,n,d):
    b=r.pose.bones[n]; b.location=b.location+b.bone.matrix_local.to_3x3().inverted()@(Vector(d)*.01); return n
Z0=dict(brow=0,browL=0,browR=0,inner=0,outer=0,knit=0,wide=0,squint=0,smile=0,stretch=0,pucker=0,jaw=0,sneer=0,pout=0,cheek=0)
def face(who,**k):
    """Sets the face; returns the controls it used. Call with controls at rest."""
    c=FACE[who]; r=bpy.data.objects[c["rig"]]; e=dict(Z0,**k); used=[]; N=lambda n,d:used.append(nudge(r,n,d))
    for x,q in(("L",1),("R",-1)):
        N(c["brow"]+x,(-q*.45*e["knit"],0,1.5*(e["brow"]+e["brow"+x])-.45*max(0,e["knit"])))
        N(c["b"][0]+x,(-q*.15*e["knit"],0,1.1*e["inner"]-.40*e["knit"])); N(c["b"][1]+x,(0,0,.55*e["inner"])); N(c["b"][3]+x,(0,0,.8*e["outer"])); N(c["b"][2]+x,(0,0,.45*e["outer"]))
        N(c["up"]+x,(0,0,.55*e["wide"]-.6*e["squint"])); N(c["lo"]+x,(0,0,.55*e["squint"]-.22*e["wide"]))
        b=r.pose.bones[c["cor"]+x]; w=e["stretch"]-1.0*e["pucker"]
        if who=="mummy": b.location=b.location+Vector((q*1.1*max(0,-w)*.01,(1.5*e["smile"])*.01,1.6*max(0,w)*.01))
        else: b.location=b.location+Vector((-q*1.4*w*.01,1.4*e["smile"]*.01,0))
        used.append(b.name)
        if e["cheek"]: N(c["cheek"]+x,(0,0,.5*e["cheek"]))
    if e["sneer"]: N(c["utop"],(0,0,.45*e["sneer"]))
    if e["pout"]: N(c["ulow"],(0,-.30*e["pout"],.30*e["pout"]))
    return used
SHAPES={ # finger bends (knuckle, middle, tip) for index..little, then thumb (in, bend) and how far the fingers spread
"relax":([(.22,.35,.2),(.30,.42,.25),(.36,.48,.28),(.40,.50,.3)],(.10,.25),.05),
"open":([(-.05,.08,.05),(.0,.10,.05),(.05,.12,.08),(.08,.15,.1)],(-.15,.05),.16),
"flat":([(.0,.03,.0),(.0,.03,.0),(.0,.03,.0),(.0,.03,.0)],(.15,.05),.0),
"point":([(-.05,.05,.02),(1.25,1.45,.8),(1.3,1.5,.8),(1.3,1.5,.8)],(.45,.6),.0),
"cup":([(.30,.45,.25),(.38,.5,.3),(.42,.52,.3),(.42,.52,.3)],(.0,.2),.05),
"grip":([(.35,.75,.5),(.40,.80,.5),(.45,.82,.5),(.5,.85,.5)],(-.1,.35),.03)}
def fingers(who,x,sh):
    c=FACE[who]; r=bpy.data.objects[c["rig"]]; B,T,sp=sh; used=[]; q=1 if x=="L" else -1
    pre="" if who=="mummy" else ""
    for i,n in enumerate(("Index","Middle","Ring","Pinky")):
        for k in(1,2,3):
            b=r.pose.bones.get(c["f"].format(n,k)+x)
            if b: b.rotation_mode="XYZ"; b.rotation_euler=(B[i][k-1],0,TSPREAD*q*sp*(1.2,.3,-.5,-1.2)[i] if k==1 else 0); used.append(b.name)
    for k,a in((1,T[0]),(2,T[1]),(3,T[1]*.8)):
        b=r.pose.bones.get(c["f"].format("Thumb",k)+x)
        if b: b.rotation_mode="XYZ"; b.rotation_euler=(a,0,0); used.append(b.name)
    return used
TSPREAD=1

CARD=dict(riya=("#8fb8c9",dict(smile=.9,stretch=.6,cheek=.6,brow=.25,jaw=.05),"wave"),naina=("#c9a7a0",dict(smile=.55,stretch=.4,browL=.35,squint=.12),"hip"),simran=("#d9c08a",dict(smile=1,stretch=.7,cheek=.8,brow=.3,jaw=.09),"hip"),
 aarav=("#a9c5b4",dict(smile=1.15,stretch=.7,cheek=.5,brow=.25,jaw=.05),"wave"),kabir=("#9aa3ad",dict(smile=1.0,stretch=.5,browL=.5,squint=.08,cheek=.4),"hip"),dev=("#d2b48f",dict(smile=1.1,stretch=.6,brow=.35,cheek=.5,jaw=.03),"hip"),mummy_fair=("#d8b7a0",dict(smile=.9,stretch=.5,cheek=.7,inner=.2),"wave"))
def show(who):
    """A portrait, a full figure, and two acting tests on a coloured backdrop."""
    son=who=="son"; r=rig; H=1.62 if son else 1.42; top=1.86 if son else 1.68; bg,ex,ps=CARD[NAME]; m,_,b=newmat("bg",bg,.95)
    w=np.linspace(0,1,40); prof=np.stack([np.zeros(40),1.1-3.2*np.clip(1-w*1.7,0,1)-0*w,4.2*ss(.45,1,w)*1.0],1); prof[:,1]=np.where(w<.55,-4+ (w/.55)*8.6,4.6+.9*np.sin((np.clip((w-.55)/.12,0,1))*np.pi/2)); prof[:,2]=np.where(w<.55,0,(np.clip((w-.55)/.45,0,1))**1.5*7)
    X=np.linspace(-9,9,12); g=grid("wall",np.stack([np.broadcast_to(X[None],(40,12)),np.repeat(prof[:,1:2],12,1),np.repeat(prof[:,2:3],12,1)],-1),m,s.collection)
    P_=r.pose.bones; ik="IK-Wrist." if son else "IK-Hand_Parent."; pole="POLE-Arm." if son else "IK-Pole-Forearm."; k=1.09 if son else 1
    if son:
        K=O["GEO-snow-head"].data.shape_keys; [K.driver_remove(f'key_blocks["Smile.{x}"].value') for x in"LR"]
        for sd,sg in(("L",1),("R",-1)): b_=P_["FK-Shoulder."+sd]; b_.rotation_mode="XYZ"; b_.rotation_euler=(0,0,sg*.10)
    def P0(x,sg,p,d,n,el,sh):
        hand(r,ik+x,(sg*p[0]*k,p[1]*k,p[2]*k),(sg*d[0],d[1],d[2]),(sg*n[0],n[1],n[2])); q=P_[pole+x]; mm=q.matrix.copy(); mm.translation=(sg*el[0]*k,el[1],el[2]*k); q.matrix=mm; bpy.context.view_layer.update(); fingers(who,x,SHAPES[sh])
    P0("L",1,(.235 if not son else .275,-.05,.84 if not son else .82),(.05,-.16,-1),(-1,0,-.1),(.6,.4,1.0),"relax")
    if ps=="wave": P0("R",-1,(.30,-.16,1.33 if not son else 1.36),(.12,-.12,1),(0,-1,0),(.55,.25,.85),"open")
    else: P0("R",-1,(.195 if not son else .225,-.075,.945),(-.62,-.55,-.50),(-.35,.85,-.1),(.62,.30,1.02),"relax")
    J=np.array(r.data.bones[FACE[who]["jaw"]].matrix_local)[:3,:3]
    def look(e,yaw=0,tilt=0,eye=None):
        for n in list(USED): P_[n].matrix_basis=Matrix()
        USED.clear(); USED.update(face(who,**{a:b for a,b in e.items() if a!="jaw"})); a=.015+e.get("jaw",0)*1.3; c,s_=math.cos(a),math.sin(a); q=P_[FACE[who]["jaw"]]; q.rotation_mode="QUATERNION"; q.rotation_quaternion=Matrix((J.T@np.array([[1,0,0],[0,c,-s_],[0,s_,c]])@J).tolist()).to_quaternion(); USED.add(q.name)
        for x in"LR":
            if son: P_["MSTR-Eyelid_Upper."+x].location.y-=.0032; K.key_blocks["Smile."+x].value=max(0,e.get("smile",0))*.6
        for n in("FK-Neck","FK-Head"):
            b_=P_[n]; b_.matrix_basis=Matrix(); bpy.context.view_layer.update(); M=b_.matrix.copy(); t=Matrix.Translation(M.translation); b_.matrix=t@Euler((0,tilt*.5,yaw*.5)).to_matrix().to_4x4()@t.inverted()@M; bpy.context.view_layer.update()
    USED=set()
    look(ex,-.10,.05); s.cycles.samples=64
    shot(s,"a_card",(-.55,-3.1,H+.02),(-.02,0,H-.20),84,1080,1350); shot(s,"b_full",(-.7,-4.4,1.15),(0,0,top*.49),76,720,1160)
    look(dict(brow=.9,wide=.8,inner=.3,jaw=.24),.38,-.04); shot(s,"c_talk",(.15,-1.9,H+.04),(0,0,H-.05),80,560,700)
    look(dict(inner=1,knit=.4,smile=-.8,pout=.5),-.42,.10); shot(s,"d_sad",(-.15,-1.9,H+.04),(0,0,H-.05),80,560,700)
