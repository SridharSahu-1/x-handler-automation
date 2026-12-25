"""Directs any two-person scene: named acts and feelings per line become gestures, looks, reactions and cameras. Goes after dress, duo, face, act, play, touch.
DATA: cast{mummy,son}, frames, fps, seed, lines[{who,start,end,act,feel,react,hit,breaks}], vis, loud, screens{mummy?,son?: png path}, calm[[line, who]] (gestures found to touch something)."""
import time
T0=time.time(); start(DATA["cast"]["son"],DATA["cast"]["mummy"]); n=DATA["frames"]; s.render.fps=24; L_=DATA["lines"]; END=n/24; rnd=np.random.RandomState(DATA.get("seed",1)); SC=DATA.get("screens",{}); CALM={tuple(c) for c in DATA.get("calm",[])}
SHAPES["phone"]=([(-.02,.10,.06),(.0,.10,.06),(.02,.12,.08),(.05,.14,.10)],(-.05,.30),.03); SHAPES["hold"]=([(-.05,.65,.45),(-.02,.70,.45),(.02,.72,.45),(.05,.75,.45)],(-.15,.25),.0); SHAPES["thumb"]=([(1.25,1.5,.8)]*4,(-.45,-.10),.0)
SHAPES["cheek"]=([(.10,.22,.15),(.12,.26,.18),(.16,.30,.2),(.22,.36,.22)],(-.05,.15),.05)
# a pose: where the wrist is, where the fingers point, where the palm faces, elbow, finger shape, how much the move arcs
mir=lambda h:tuple((-v[0],v[1],v[2]) if i<4 else v for i,v in enumerate(h))
A1,A2,A3=(-.42,.22,.85),(-.36,.38,1.0),(.32,.32,.82)
HER=dict(beg=((-.125,-.36,1.13),(.08,-.90,.36),(.30,.20,.92),A1,"open",.7),hang=((-.195,-.215,.965),(.60,-.72,-.02),(.15,.40,.88),A1,"relax",.3),rest=((-.17,-.20,.985),(.72,-.60,.10),(.1,.45,.85),A1,"relax",.6),heart=((-.125,-.23,1.125),(.88,-.12,.42),(.05,1,.05),A1,"relax",.5),
 fling=((-.215,-.315,1.170),(-.30,-.55,.75),(.15,-.55,.80),A1,"open",1),talk=((-.175,-.30,1.085),(.30,-.88,.28),(.15,.15,.97),A1,"open",.8),one=((-.165,-.285,1.165),(.10,-.12,1),(.35,-.95,0),A1,"point",.8),no=((-.135,-.33,1.18),(.05,-.22,1),(.15,-1,0),A1,"flat",.6),
 blade=((-.215,-.285,1.215),(.30,-.62,.72),(.90,.42,.05),A1,"flat",.5),cut=((-.115,-.325,1.09),(.55,-.83,-.02),(.83,.55,.05),A1,"flat",.0),cheek=((-.153,-.180,1.306),(.10,.12,1),(.88,.45,0),(-.36,-.12,.92),"cheek",.8),me=((-.120,-.25,1.150),(.86,.20,.42),(.1,1,.05),A1,"point",.6),
 ask=((-.075,-.385,1.105),(.42,-.88,.18),(.10,.22,1),(-.42,.05,.80),"open",.8),tap=((-.075,-.375,1.170),(.80,.16,.50),(.25,.75,-.45),(-.42,-.05,.90),"point",.5),you=((-.10,-.36,1.135),(.72,-.66,.16),(.25,.45,-.85),A1,"point",.7),up1=((-.13,-.335,1.13),(.35,-.93,.12),(.93,.35,.05),A1,"thumb",1),
 near=((-.13,-.235,1.10),(-.62,-.25,.74),(.25,-.95,.10),mir((A3,)*4)[0],"phone",.3),show=((-.20,-.315,1.185),(-.62,-.15,.77),(.02,-1,.10),(-.32,.32,.82),"phone",.6),low=((-.15,-.30,1.13),(-.62,-.15,.77),(.02,-1,.10),(-.32,.32,.82),"phone",.4),down=((-.195,-.16,.90),(-.15,-.55,-.82),(.75,-.6,.25),(-.32,.32,.82),"phone",.4))
HIM=dict(hang=((-.245,-.05,.905),(.0,-.18,-1),(.95,-.1,0),(-.36,.50,1.1),"relax",.3),rest=((-.185,-.235,1.03),(.45,-.80,.10),(.35,.25,.85),(-.36,.42,1.0),"relax",.5),heart=((-.135,-.275,1.205),(.88,-.15,.40),(.05,1,.05),(-.44,.22,.95),"relax",.6),
 fling=((-.215,-.285,1.125),(-.52,-.74,.34),(.12,-.22,.97),(-.46,.20,1.0),"open",1),talk=((-.165,-.325,1.115),(-.15,-.90,.35),(.12,-.05,.98),A2,"open",.8),one=((-.17,-.32,1.22),(-.02,-.14,1),(.10,-1,0),A2,"point",.8),no=((-.085,-.340,1.215),(-.05,-.22,1),(-.15,-1,0),(-.36,.36,.95),"flat",.6),
 blade=((-.20,-.31,1.29),(-.05,-.72,.68),(.95,.25,.05),(-.46,.22,.95),"flat",.5),cut=((-.15,-.36,1.13),(.05,-1,-.02),(.95,.05,.05),(-.42,.26,.95),"flat",.0),cheek=((-.195,-.275,1.255),(-.08,-.12,1),(.10,-1,0),(-.48,.2,.95),"open",.9),me=((-.135,-.29,1.215),(.86,.22,.42),(.1,1,.05),(-.44,.2,.95),"point",.6),
 ask=((-.125,-.330,1.120),(-.62,-.62,.48),(.12,-.50,.85),(-.36,.38,1.0),"open",.9),tap=((-.10,-.35,1.20),(.80,-.10,.45),(.25,.75,-.45),(-.42,.10,.95),"point",.5),you=((-.12,-.345,1.17),(-.60,-.78,.12),(.25,-.15,-.95),(-.42,.26,.95),"point",.7),up1=((-.070,-.355,1.200),(.35,-.93,.12),(.93,.35,.05),(-.36,.36,.95),"thumb",1),
 near=((-.215,-.285,1.12),(-.76,-.28,.58),(.25,-.95,.10),(-.48,.22,.95),"hold",.5),show=((-.165,-.335,1.255),(-.80,-.12,.58),(.04,-1,.10),(-.48,.20,.95),"hold",.6),low=((-.215,-.285,1.12),(-.76,-.28,.58),(.25,-.95,.10),(-.48,.22,.95),"hold",.5),down=((-.215,-.285,1.12),(-.76,-.28,.58),(.25,-.95,.10),(-.48,.22,.95),"hold",.5),pocket=((-.27,.03,.86),(.0,-.10,-1),(.95,-.1,0),(-.5,.4,1.1),"hold",.3))
# his left hand is the one away from her: pointing at her or asking her for something goes across his own front
OUT=dict(you=((.12,-.385,1.20),(-.72,-.66,.16),(-.25,.45,-.85),(.42,.22,.95),"point",.7),ask=((.10,-.405,1.17),(-.42,-.88,.18),(-.10,.22,1),(.46,.10,.9),"open",.8),talk=((.19,-.325,1.15),(-.30,-.88,.28),(-.15,.15,.97),(.44,.22,.95),"open",.8))
LIB=dict(mummy=HER,son=HIM); BOTH={"shrug":"fling","plead":"beg"}   # acts that take both hands when both are free
ONE={"tell":"talk","accuse":"you","point":"one","refuse":"no","thumbs-up":"up1","me":"me","chop":"cut","ask":"ask","heart":"heart","shrug":"fling","plead":"ask","shock":"cheek","show-phone":"tap"}
SIDE_=dict(mummy=1,son=-1)                      # +1: the other person is to this one's left
class Part:
    """One person's tracks, written in story order; a move never starts before the last one has landed."""
    def __init__(s,who):
        s.who=who; q=SIDE_[who]; s.q=q; s.t=dict(handL=[],handR=[],lean=[],head=[],look=[],feel=[]); s.beatL=[]; s.beatR=[]; s.blink=[]; s.phone=next((l["start"] for l in L_ if l["who"]==who and l["act"]=="show-phone"),None) if who in SC else None
        f=lambda k:LIB[who][k]; s.hold=who=="mummy" and s.phone is not None   # her phone is in her hand all along, his comes out of a pocket
        s.set("handR",f("rest" if who=="mummy" else "hang")); s.set("handL",mir(f("near" if s.hold else "hang"))); s.set("lean",(.05,0,.08*q)); s.set("head",(.31*q,.05,0)); s.set("look",s.other()); s.set("feel",feel("warm",.35))
        s.up={"L":0,"R":0}
    def set(s,k,v): s.t[k]=[(0,0,v)]
    def to(s,k,at_,dur,v):
        a=s.t[k]; last=a[-1][0]; d=min(dur,at_-last)
        if d<.14: d=.14; at_=last+d
        a.append((round(at_,3),round(d,3),v)); return at_
    def other(s): return (.30,-1.35,1.62) if s.who=="mummy" else (-.25,-1.45,1.50)
    def lens(s): return (.10*s.q,-3.2,1.55)
    def hand(s,x,at_,dur,name):
        p=LIB[s.who][name]; a=s.t["hand"+x]; idle=[LIB[s.who][k] for k in("rest","hang","low")]; idle+=[mir(k) for k in idle]
        if len(a)>1 and a[-1][2] in idle and a[-1][0]>at_-dur-.15: a.pop()     # no going back to rest just to come out again
        s.up[x]=at_ if name not in("rest","hang","low","near","down","pocket") else 0; return s.to("hand"+x,at_,dur,p if x=="R" else OUT[name] if s.who=="son" and name in OUT else mir(p))
    def free(s,x,t=1e9): return x=="R" or s.phone is None or (not s.hold and t<s.phone-.1)      # his phone is in a pocket until he shows it
    def home(s,x,at_):
        """Back to rest, unless it already is."""
        if s.up[x]: s.hand(x,at_,.55,("rest" if x=="R" and s.who=="mummy" else "hang") if s.free(x,at_) else "low")
P_={w:Part(w) for w in("mummy","son")}
FWD=dict(joy=.03,laugh=-.04,warm=.03,panic=.07,shock=-.06,confused=.03,angry=.09,sad=.05,plead=.08,sly=.03,smug=-.03,ohno=-.03)
NOD=dict(joy=-.05,laugh=-.10,warm=.03,panic=-.02,shock=-.10,confused=.02,angry=.08,sad=.16,plead=.02,sly=.05,smug=-.08,ohno=-.04)
TILT=dict(confused=.13,plead=.08,sly=.07,warm=.06,joy=.05,smug=-.06,sad=.05)
def say(i,l):
    a,b=l["start"],l["end"]; w=l["who"]; me,you=P_[w],P_["son" if w=="mummy" else "mummy"]; q=me.q; hit=a+min(.92,max(.1,l.get("hit",.4)))*(b-a); act="tell" if ((i,w) in CALM and l["act"]!="show-phone") or (l["act"]=="show-phone" and P_[w].phone is None) else l["act"]; fe=l["feel"]; long=b-a
    # the speaker: face first, then body, then hand; the hand lands on the stressed word
    me.to("feel",a+.10,.24,feel(fe,1)); me.to("lean",a+.30,.38,(.06+FWD[fe],-.02*q,(.13 if act!="refuse" else .08)*q)); me.to("look",a+.02,.09,me.other())
    if act!="show-phone": you.to("look",a+.12+.1*rnd.rand(),.09,you.other())
    ti=TILT.get(fe,.0)*q*(1 if i%2 else -1); me.to("head",a+.16,.26,((.27+.05*rnd.rand())*q,.03+NOD[fe]*.6,ti))
    t=a+.16
    if act=="refuse":
        for k in range(4): t=me.to("head",hit-.1+k*.2,.2,((.20+(.13 if k%2 else -.06))*q,.02,0))
    elif act=="thumbs-up": t=me.to("head",hit,.2,(.26*q,.13,.03*q)); t=me.to("head",hit+.28,.24,(.28*q,-.03,.04*q))
    elif act in("shock","knock"): t=me.to("head",hit,.16,((.30 if act=="shock" else .42*q)*(q if act=="shock" else 1),-.10,0))
    elif act=="show-phone": t=me.to("head",hit,.28,(.12*q,.17,.05*q)); 
    else:
        t=me.to("head",hit,.2,(.29*q,.10+NOD[fe]*.5,ti*1.2))
        if long>1.7: t=me.to("head",min(b-.1,hit+.55),.32,((.18+.06*rnd.rand())*q,NOD[fe]*.6,-ti*.7-.03*q))
    if act not in("show-phone","knock") and i%3==2: me.to("look",hit+.1,.09,me.lens()); me.to("look",min(b-.05,hit+.9),.09,me.other())
    h1="L" if w=="son" and me.free("L",a) else "R"      # the space between them holds one hand at a time, and a phone comes first
    hs="LR" if act in BOTH and w=="mummy" and me.free("L",a) else h1; name=BOTH[act] if hs=="LR" else ONE.get(act,"talk"); beat=getattr(me,"beat"+h1)
    if act=="show-phone":
        if w=="son" and me.phone==a: me.hand("L",a-.42,.4,"pocket"); me.hand("L",max(a+.30,hit-.05),.42,"show")
        else: me.hand("L",max(a+.2,hit-.05),.40,"show")
        see=max(a+.2,hit); me.to("look",see-.1,.09,(.05*q,-1.45,1.20)); you.to("look",see+.1,.09,(-.08*q if w=="son" else .02,-1.45,1.24)); you.to("head",see+.3,.32,(.36*you.q,.15,.03*q)); me.to("look",max(b-.15,see+.9),.09,me.other())
        if w=="mummy" and (i,w) not in CALM: me.hand("R",hit+.45,.36,"tap"); me.beatR.append((hit+.5,min(b,hit+1.5),(.8,.2,.4),.013,2.4)); me.home("R",max(b,hit+1.5)+.4)
        me.hand("L",b+.35,.5,"low")
    elif act=="chop": me.hand(h1,hit-.20,.30,"blade"); me.hand(h1,hit+.04,.17,"cut"); me.home(h1,min(b,hit+1.0)+.5)
    elif act!="knock":
        for x in hs: me.hand(x,max(a+.24,hit),.36+.03*(x=="L"),name)
        if act=="refuse": beat.append((hit,min(b+.1,hit+.95),(1,0,0),.020,2.6))
        elif act in("ask","plead"): [getattr(me,"beat"+x).append((hit+.1,hit+.75,(.1,-.3,1),.018,2.8)) for x in hs]
        elif act in("tell","point","accuse"): beat.append((hit+.05,min(b,hit+1.0),(.1,-.4,1),.013,2.1))
        # a long line gets a second thought: the hand moves again at a pause
        nx=[x for x in l.get("breaks",[]) if hit+.75<x<b-.35]
        if nx and (i,w) not in CALM: me.hand(h1,nx[0]+.12,.38,"talk" if name!="talk" else("one" if i%2 else "heart")); beat.append((nx[0]+.15,min(b,nx[0]+.9),(.1,-.4,1),.012,2.1))
        if act not in("shock",): [me.home(x,max(b+.1,me.up[x]+.6)+.45) for x in hs]
        else: [me.home(x,b+.9) for x in hs]
    # the listener answers every line with the face, and a small nod or lean
    r=l.get("react") or "warm"; ra=a+(.35 if r in("shock","panic","ohno") else .5)*(b-a) if act!="knock" else hit; you.to("feel",ra,.2 if r in("shock","panic","ohno") else .32,feel(r,.95)); you.to("lean",ra+.1,.32,(.04+FWD[r],-.02*you.q,.10*you.q)); 
    if act!="show-phone": you.to("head",ra+.06,.26,((.30 if act!="knock" else .40*you.q*q)*you.q,NOD[r],TILT.get(r,0)*you.q))
    if long>1.5 and act not in("show-phone","knock"): you.to("head",ra+.45,.26,(.32*you.q,NOD[r]+.07,TILT.get(r,0)*you.q)); you.to("head",ra+.75,.28,(.30*you.q,NOD[r],TILT.get(r,0)*you.q*.6))
    if act=="knock":     # someone is at the door, off to the right of the picture
        for p in(me,you): p.to("look",hit+.04*(p is you),.09,(2.6,-2.2,1.6)); p.to("head",hit+.12+.06*(p is you),.2,(.62 if p.who=="mummy" else .55,-.04,0)); p.to("feel",hit+.1,.15,feel("shock",.9))
for i,l in enumerate(L_): say(i,l)
def blinks_of(p,stay):
    """Blinks fall on looks elsewhere, then every couple of seconds; never on a shock."""
    b=[]; bad=[a for a,_,e in p.t["feel"] if e.get("wide",0)>1.2]
    for t in sorted([a for a,_,_ in p.t["look"][1:]]+[x+stay for x in np.arange(1.1,END,2.3)]):
        if (not b or t-b[-1]>1.0) and all(not -.15<t-x<.45 for x in bad) and t<END-.2: b.append(t)
    return [int(t*24) for t in b]
def player(w,loc,yaw,clip,**o): p=P_[w]; return Player(w,loc,yaw,clip,beatR=p.beatR,beatL=p.beatL,blink=blinks_of(p,.0 if w=="mummy" else .9),life=.22,**{k:sorted(v,key=lambda x:x[0]) for k,v in p.t.items()},**o)
enter=dict(place=[(0,0,(-.92,-.94,0)),(.95,1.15,(-.285,-1.04,0))]) if L_[0]["who"]=="mummy" and L_[0]["feel"] in("panic","ohno","joy","angry") else {}
mu=player("mummy",(-.285,-1.04,0),.36,Clip("03_Standing_Conversation_02",425,n),feet="MSTR-Foot_Parent.",**enter)
ROLLS=[]   # play.py sets these as the mouth opens
for o_ in bpy.data.objects:
    ks=o_.data.shape_keys if o_.type=="MESH" else None
    for k_ in(ks.key_blocks if ks else []):
        if k_.name in("RIG-snow-Lip_Upper_RollIn","RIG-snow-Lip_Lower_RollIn"): k_.driver_remove("value"); ROLLS.append(k_)
so=player("son",(.285,-.92,0),-.34,Clip("02_Standing_Conversation_01",470,n))
up()
def give(pl,rig,t,at_,pic,tilt=.10):
    """Puts a phone in a hand that is in its phone grip at time t, lifted off by however far the palm and fingers would poke through."""
    pl.frame(int(t*24)); up(); bn=pl.c["ik"]+at_; wr,T=pl.wr[at_]; X,N=T[:,0],T[:,1]; Rm=rig.matrix_world.to_3x3(); u=np.array([tilt,0,1.]); u=unit(u-N*(u@N)); k_=1.12 if pl.who=="son" else 1; c=rig.matrix_world@Vector(wr+X*.088*k_+N*.030*k_); w=np.cross(N,u)*-1; w=w if w[0]>0 else -w
    o,q=phone(c,Rm@Vector(w),Rm@Vector(u)); up()
    dg=bpy.context.evaluated_depsgraph_get(); V_=np.concatenate([world(m,dg)[0] for m in skins(rig)]); sd=1 if box(q)[3][1]<0 else -1; k_,z_=inside(q,V_,sd); lift=(z_[k_].max()+.0100) if k_.any() else 0; sh_=Vector(box(q)[3]*sd*lift); print("lift",pl.who,round(lift*1000,1),"mm")
    for z in(o,q): z.matrix_world=Matrix.Translation(sh_)@z.matrix_world
    up()
    for nd in q.data.materials[0].node_tree.nodes:
        if nd.type=="TEX_IMAGE": nd.image=bpy.data.images.load(pic)
    for z in(o,q): m_=z.matrix_world.copy(); z.parent=rig; z.parent_type="BONE"; z.parent_bone=bn; up(); z.matrix_world=m_
    return o,q
mid_=lambda sc:sum((sc.matrix_world@v.co for v in sc.data.vertices),Vector())/4
def closeup(pl,sc,t,dist=.66,drop=.030):
    pl.frame(int(t*24)); up(); P=[sc.matrix_world@v.co for v in sc.data.vertices]; c=sum(P,Vector())/4; nn=(P[1]-P[0]).cross(P[3]-P[0]).normalized(); nn=nn if nn.y<0 else -nn; L=c+nn*dist; a=c-Vector((0,0,drop)); return (*(L-Vector((0,0,drop*.6))),*a,dist),c.copy()
PH={}      # who -> phone, screen, first seen
for w,pl,rig in(("mummy",mu,mr),("son",so,sr)):
    if P_[w].phone is None: continue
    l=next(l for l in L_ if l["who"]==w and l["act"]=="show-phone"); sh=next(a for a,_,h in P_[w].t["handL"] if h==mir(LIB[w]["show"])); PH[w]=(*give(pl,rig,sh+.15,"L",SC[w]),-1 if w=="mummy" else l["start"]-.40,sh+.15)
# ---- cameras: the same framings the first film used, chosen by what is happening
TWO=((-.05,-4.72,1.46,-.02,-.98,1.30,3.7),(-.03,-4.50,1.46,-.01,-.98,1.33,3.45)); OPEN=((-.11,-5.05,1.42,-.09,-.98,1.24,4),(-.05,-4.72,1.44,-.04,-.98,1.27,3.7))
MID=dict(mummy=((-.02,-3.25,1.46,-.235,-1,1.27,2.12),(-.05,-3.06,1.46,-.245,-1,1.285,1.95)),son=((-.05,-3.15,1.56,.33,-.98,1.41,2.1),(-.03,-3.00,1.57,.335,-.98,1.42,1.96)))
NEAR=dict(mummy=((-.06,-2.92,1.47,-.285,-1,1.315,1.80),(-.08,-2.76,1.48,-.29,-1,1.33,1.66)),son=((.0,-2.90,1.58,.30,-.98,1.48,1.84),(.01,-2.76,1.58,.29,-.98,1.49,1.70)))
VIEWS=[]
def cut(t,v,ln,fs,name,who=None):
    if VIEWS and t-VIEWS[-1]["t"]<.55: VIEWS.pop(); t=min(t,t)
    VIEWS.append(dict(t=max(0,t),v=v,lens=ln,fs=fs,name=name,who=who))
two=lambda t:cut(t,TWO,72,2.4,"two"); single=lambda t,w,near=False:cut(t,(NEAR if near else MID)[w],70 if w=="mummy" else 77,2.1,"near" if near else "mid",w)
for i,l in enumerate(L_):
    a,b,w=l["start"]-.10,l["end"],l["who"]; ot="son" if w=="mummy" else "mummy"; hit=l["start"]+l.get("hit",.4)*(b-l["start"]); last=i==len(L_)-1; same=[v["name"] for v in VIEWS[-3:]]
    if i==0: cut(0,OPEN,70,2.4,"two")
    elif l["act"]=="knock" or (("two" not in same) and l["act"]!="show-phone" and not last): two(a)
    else: single(a,w,near=l["feel"] in("sad","sly","ohno") and l["act"] in("tell","point","shock"))
    if l["act"]=="show-phone" and w in PH:
        see=next(x for x,_,h in P_[w].t["handL"] if h==mir(LIB[w]["show"]) and x>=l["start"]-.01)+.12; nxt=L_[i+1]["start"]-.10 if not last else END; to=min(nxt,see+1.9); k,c=closeup(mu if w=="mummy" else so,PH[w][1],see+.25); kn=tuple(k[j]+(k[j+3]-k[j])*.09 for j in range(3))+k[3:6]+(k[6]*.91,)
        cut(see,(k,kn),70,5.6,"phone",w); VIEWS[-1]["c"]=c
        if nxt-to>.8: single(to,w)
    elif last:
        if hit-a>.9: single(hit-.12,w,near=True)
        if END-b>.95: single(b+.22,ot,near=True)
    elif b-a>2.6:
        br=[x for x in l.get("breaks",[]) if a+1.1<x<b-.8]; single((br[len(br)//2] if br else (a+b)/2)-.05,ot if VIEWS[-1]["who"]==w and l.get("react") in("shock","ohno","confused","panic","sad") else w,near=True)
VIEWS.sort(key=lambda v:v["t"]); [v.update(end=VIEWS[k+1]["t"] if k+1<len(VIEWS) else END) for k,v in enumerate(VIEWS)]
if DATA.get("test"): VIEWS=[dict(t=0,end=END,v=(TWO[0],TWO[0]),lens=72,fs=2.4,name="two",who=None)]
print("VIEWS",json.dumps([[round(v["t"],2),v["name"],v["who"]] for v in VIEWS]))
d=bpy.data.cameras.new("cam"); cam=bpy.data.objects.new("cam",d); s.collection.objects.link(cam); d.sensor_fit="VERTICAL"; d.sensor_height=36; d.dof.use_dof=True; s.camera=cam; s.render.use_persistent_data=True
def pose(f):
    t=f/24; mu.frame(f); so.frame(f)
    for w,(o,q,since,_) in PH.items():
        for z in(o,q): z.hide_render=t<since
    v_=[v for v in VIEWS if f>=round(v["t"]*24)][-1]; u=min(1,max(0,(t-v_["t"])/max(.1,v_["end"]-v_["t"]))); v=np.array(v_["v"][0])*(1-u)+np.array(v_["v"][1])*u; ph=v_["name"]=="phone"; sh=.15 if ph else 1; g=lambda a,b:a*sh*math.sin(t*b)
    F=(mid_(PH[v_["who"]][1])-v_["c"])*.92 if ph else Vector(); L=Vector(v[:3])+Vector((g(.004,1.1),0,g(.003,.8)))+F; d.lens=v_["lens"]; d.dof.aperture_fstop=v_["fs"]; d.dof.focus_distance=v[6]; cam.location=L; cam.rotation_euler=(Vector(v[3:6])+F-L).to_track_quat("-Z","Y").to_euler(); up()
FR,SM,WD=ARGS.split("|"); FR=[int(v) for v in FR.split(";") if v]
if SM=="0":
    s.render.use_simplify=True; s.render.simplify_subdivision=0; SIDE={}; num=dict(mummy=1,son=2)
    for w,(o,q,since,sh) in PH.items(): pose(int(sh*24)); SIDE[num[w]]=1 if box(q)[3][1]<0 else -1
    tc=time.time()
    for f in FR: pose(f); touch(f,(mr,sr),[(num[w],q) for w,(o,q,_,_) in PH.items()])
    print("check",round(tc-T0,1),round(time.time()-tc,1),"n",len(FR))
    raise SystemExit
s.cycles.samples=int(SM); s.render.resolution_x=int(WD); s.render.resolution_y=int(WD)*16//9; print("setup",round(time.time()-T0,1)); tp=tr=0
for f in FR:
    a=time.time(); pose(f); b_=time.time(); s.render.filepath=f"/tmp/out/{f:04d}.jpg"; bpy.ops.render.render(write_still=True); tp+=b_-a; tr+=time.time()-b_
print("pose",round(tp,1),"render",round(tr,1),"n",len(FR))
