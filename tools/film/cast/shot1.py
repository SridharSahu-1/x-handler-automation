import time
DATA=json.load(open("/cast/shot.json")); start(); n=DATA["frames"]; s.frame_start,s.frame_end=0,n-1; s.render.fps=24; T0=time.time()
cut=int((DATA["lines"][2]["start"]-.10)*24)
mu=Actor("mummy",(-.25,-1.0,0),.42,[(0,Clip("03_Standing_Conversation_02",700,cut)),(cut,Clip("03_Standing_Conversation_02",765+cut,n-cut))],
  hold=dict(side="L",pos=[(0,(.20,-.30,1.02)),(.35,(.20,-.33,1.10)),(3.9,(.20,-.33,1.10)),(4.3,(.13,-.36,1.13)),(9,(.12,-.36,1.13))],dir=[(0,(.05,-.2,1)),(9,(.05,-.1,1))],palm=[(0,(.1,-1,0)),(9,(.1,-1,.05))]),
  head=[(0,(.25,0)),(3.9,(.25,0)),(4.2,(.02,.10)),(5.4,(.05,.05)),(5.8,(.25,-.02)),(9,(.25,0))],
  eyes=[(0,(.36,-1.6,1.60)),(4.0,(.36,-1.6,1.60)),(4.15,(.02,-1.7,1.25)),(5.3,(.02,-1.7,1.25)),(5.45,(.40,-1.7,1.60)),(9,(.40,-1.7,1.60))],
  mood=[(0,(0,.7,0)),(2.6,(-.15,.5,0)),(4.2,(0,.5,0)),(6.0,(-.1,.9,0)),(9,(-.1,.7,0))],blink=[7,62,103,150],body=(.23,.20),open=1.0)
so=Actor("son",(.28,-.93,0),-.45,Clip("02_Standing_Conversation_01",262,n),
  head=[(0,(-.20,.06)),(2.5,(-.22,.02)),(9,(-.25,.06))],eyes=[(0,(-.35,-1.7,1.42)),(9,(-.35,-1.7,1.42))],
  mood=[(0,(.2,.1,0)),(1.6,(.1,.2,0)),(2.6,(-.1,.9,0)),(3.9,(0,.7,.3)),(9,(0,.4,.5))],blink=[30,70,118],body=(.21,.17))
up()
mu.frame(30); so.frame(30)
# the phone rides on her hand
up(); b=mr.pose.bones["IK-Hand_Parent.L"]; W=mr.matrix_world@b.matrix; w=W.translation; fd=(mr.matrix_world@mr.pose.bones["IK-Hand_Parent.L"].matrix).to_3x3()@mr.data.bones["IK-Hand_Parent.L"].matrix_local.to_3x3().inverted()
X=fd@Vector((1,0,0)); N=fd@Vector((0,0,-1)); c=w+X*.100+N*.053
o,q=phone(c,N.cross(X)*(-1 if N.cross(X).x<0 else 1),X)
for z in(o,q):
    k=z.matrix_world.copy(); z.parent=mr; z.parent_type="BONE"; z.parent_bone="IK-Hand_Parent.L"; up(); z.matrix_world=k
d=bpy.data.cameras.new("cam"); cam=bpy.data.objects.new("cam",d); s.collection.objects.link(cam); d.sensor_fit="VERTICAL"; d.sensor_height=36; d.dof.use_dof=True; s.camera=cam; s.render.use_persistent_data=True
VIEWS=[(0,[(0,(0,-4.5,1.42,.0,-.95,1.20,3.45)),(4.1,(0,-4.15,1.44,.02,-.95,1.25,3.12))],64,2.2),(cut,[(4.0,(.12,-3.0,1.47,-.11,-1.0,1.27,1.95)),(8,(.08,-2.80,1.47,-.11,-1.0,1.29,1.75))],69,2.0)]
def pose(f):
    mu.frame(f); so.frame(f); _,ks,lens,fs=[w for w in VIEWS if f>=w[0]][-1]; v=keys(f/24,ks); g=lambda a,b:a*math.sin(f/24*b); L=Vector(v[:3])+Vector((g(.006,1.1),0,g(.005,.8))); d.lens=lens; d.dof.aperture_fstop=fs; d.dof.focus_distance=v[6]; cam.location=L; cam.rotation_euler=(Vector(v[3:6])-L).to_track_quat("-Z","Y").to_euler(); up()
FR,SM,WD=ARGS.split("|"); s.cycles.samples=int(SM); s.render.resolution_x=int(WD); s.render.resolution_y=int(WD)*16//9; print("setup",round(time.time()-T0,1)); tp=tr=0
for f in [int(v) for v in FR.split(";")]:
    a=time.time(); pose(f); b_=time.time(); s.render.filepath=f"/tmp/out/{f:04d}.jpg"; bpy.ops.render.render(write_still=True); tp+=b_-a; tr+=time.time()-b_
print("pose",round(tp,1),"render",round(tr,1),"n",len(FR.split(";")))
