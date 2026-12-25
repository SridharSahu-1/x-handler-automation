"""Expressions and hand shapes for both characters, in plain words. Offsets are in centimetres in the character's own space (x = to its left, y = back, z = up)."""
FACE={"mummy":dict(rig="RIG-rain",brow="MSTR-Eyebrow.",b=["GRP-Eyebrow_4.","GRP-Eyebrow_3.","GRP-Eyebrow_2.","GRP-Eyebrow_1."],up="ACT-Eyelid_Upper.",lo="ACT-Eyelid_Lower.",cor="ACT-Lips_Corner.",jaw="MSTR-Jaw",utop="MSTR-UpperLip",ulow="MSTR-LowerLip",cheek="ACT-Cheek_Outer.",f="FK-{}{}."),
 "son":dict(rig="RIG-Snow",brow="MSTR-Eyebrow.",b=["Eyebrow1.","Eyebrow2.","Eyebrow3.","Eyebrow4."],up="MSTR-Eyelid_Upper.",lo="MSTR-Eyelid_Lower.",cor="ACT-Lips_Corner.",jaw="Jaw",utop="MSTR-Lip_Top",ulow="MSTR-Lip_Bottom",cheek="CheekRaiser.",f="FK-Finger_{}{}.")}
def nudge(r,n,d):
    b=r.pose.bones[n]; b.location=b.location+b.bone.matrix_local.to_3x3().inverted()@(Vector(d)*.01); return n
Z0=dict(brow=0,browL=0,browR=0,inner=0,outer=0,knit=0,wide=0,squint=0,smile=0,stretch=0,pucker=0,jaw=0,sneer=0,pout=0,cheek=0,lid=0,droop=0,teeth=0,skew=0,smL=0,smR=0,up=0)
def face(who,**k):
    """Sets the face; returns the controls it used. Call with controls at rest."""
    c=FACE[who]; r=bpy.data.objects[c["rig"]]; e=dict(Z0,**k); used=[]; N=lambda n,d:used.append(nudge(r,n,d))
    for x,q in(("L",1),("R",-1)):
        N(c["brow"]+x,(-q*.45*e["knit"],0,1.5*(e["brow"]+e["brow"+x])-.45*max(0,e["knit"])))
        N(c["b"][0]+x,(-q*.15*e["knit"],0,1.1*e["inner"]-.40*e["knit"])); N(c["b"][1]+x,(0,0,.55*e["inner"])); N(c["b"][3]+x,(0,0,.8*e["outer"])); N(c["b"][2]+x,(0,0,.45*e["outer"]))
        N(c["up"]+x,(0,0,.55*e["wide"]-.6*e["squint"]-.9*e["droop"])); N(c["lo"]+x,(0,0,.55*e["squint"]-.22*e["wide"]+.8*e["lid"]))
        b=r.pose.bones[c["cor"]+x]; w=e["stretch"]-1.0*e["pucker"]; sm_=e["smile"]+e["sm"+x]
        if who=="mummy": b.location=b.location+Vector((q*1.1*max(0,-w)*.01,(1.5*sm_)*.01,1.6*max(0,w)*.01))
        else: b.location=b.location+Vector((-q*1.4*w*.01,1.4*sm_*.01,0))
        used.append(b.name)
        if e["cheek"]: N(c["cheek"]+x,(0,0,.5*e["cheek"]))
    if e["cheek"] and who=="son": [N("CenterCheekRaiser."+x,(0,0,.6*e["cheek"])) for x in"LR"]
    if e["skew"] or e["up"]: N("MSTR-Mouth",(.8*e["skew"],0,.6*e["up"]))
    if e["teeth"]: N(c["utop"],(0,0,.42*e["teeth"])); N(c["ulow"],(0,0,-.34*e["teeth"]))
    if e["sneer"]: N(c["utop"],(0,0,.45*e["sneer"]))
    if e["pout"]: N(c["ulow"],(0,-.30*e["pout"],.30*e["pout"]))
    return used
# the emotions a story needs, strong enough to read on a phone with the sound off
MOOD=dict(
 joy=dict(smile=1.9,stretch=1.0,jaw=.20,lid=.55,brow=.55,cheek=1),
 laugh=dict(smile=2.1,stretch=1.1,jaw=.36,lid=.95,droop=.45,brow=.7,cheek=1.2),
 warm=dict(smile=1.5,stretch=.75,lid=.35,brow=.35,inner=.35,cheek=.7),
 panic=dict(brow=1.1,inner=1.1,wide=1.4,smile=-.9,stretch=.8,jaw=.24,teeth=.5),
 shock=dict(brow=1.7,wide=1.6,inner=.2,jaw=.40,pucker=.15,smile=-.15),
 confused=dict(browL=1.5,browR=-.35,knit=.6,wide=.3,squint=.1,smile=-.5,skew=.6,smL=.4),
 angry=dict(knit=1.6,brow=-.45,outer=1.0,squint=.35,smile=-.7,stretch=.1,teeth=.3,sneer=.3,jaw=.05),
 sad=dict(inner=1.9,brow=.15,outer=-.7,knit=.4,droop=.30,smile=-1.8,pout=1.1),
 plead=dict(inner=1.9,brow=.6,outer=-.4,wide=.8,smile=-1.0,pout=.8),
 sly=dict(browL=1.2,browR=-.2,droop=.42,lid=.45,smile=.9,smL=1.1,stretch=.6,skew=.6,cheek=.6),
 smug=dict(brow=.45,droop=.35,lid=.3,smile=1.3,stretch=.8,smL=.5,cheek=.5),
 ohno=dict(brow=1.2,inner=1.5,wide=1.5,smile=-1.0,stretch=1.2,teeth=1.1,jaw=.05))
TAME=1.0
def tame(who,e,jaw):
    """Keeps the mouth in the range where the lips still follow their corners; eyes and brows are left alone. Returns the jaw."""
    lim=lambda v,m:m*math.tanh(v/m); q=TAME*(.88 if who=="son" else 1); jaw=lim(jaw,.34*q); o=min(1,max(0,jaw)/.30)
    e["skew"]=lim(e["skew"],.18*q); e["teeth"]=lim(e["teeth"],.30*q); e["pucker"]=lim(e["pucker"],.75*q); e["pout"]=lim(e["pout"],.55*q); e["sneer"]=lim(e["sneer"],.2)
    for k in("smL","smR"): e[k]=lim(e[k],.28*q)
    e["smile"]=lim(e["smile"],1.15*q)*(1-.22*o) if e["smile"]>0 else lim(e["smile"],.72*q)*(1-.40*o)   # an open mouth cannot also have corners pulled all the way
    e["stretch"]=lim(e["stretch"],.55*q)*(1-.45*o); return jaw
def feel(n,k=1,**more): return dict({a:b*k for a,b in MOOD[n].items()},**more)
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
