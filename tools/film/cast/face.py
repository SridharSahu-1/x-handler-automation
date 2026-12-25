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
