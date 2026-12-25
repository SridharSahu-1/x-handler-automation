start(); W="son" if ARGS.startswith("son") else "mummy"; r=mr if W=="mummy" else sr
print("GEO",W,{n:[round(v,3) for v in r.data.bones[n].head_local] for n in (("MSTR-Chest","FK-Upperarm_Parent.L","FK-Forearm.L","FK-Hand.L","FK-Head","MSTR-Jaw","MSTR-Eyebrow.L","GRP-Eyebrow_1.L","GRP-Eyebrow_4.L","ACT-Lips_Corner.L","MSTR-Pelvis") if W=="mummy" else ("CHST-Spine","FK-UpperArm.L","FK-Forearm.L","FK-Wrist.L","FK-Head","Jaw","MSTR-Eyebrow.L","Eyebrow1.L","Eyebrow4.L","ACT-Lips_Corner.L","HIP-Spine"))})
(sr if W=="mummy" else mr).location=(9,0,0); r.location=(0,-1,0); r.rotation_euler=(0,0,0)
if W=="son":
    K=bpy.data.objects["GEO-snow-head"].data.shape_keys
    for x in"LR": K.driver_remove(f'key_blocks["Smile.{x}"].value'); K.key_blocks["Smile."+x].value=0
d=bpy.data.cameras.new("c"); cam=bpy.data.objects.new("c",d); s.collection.objects.link(cam); s.camera=cam; d.sensor_fit="VERTICAL"; d.sensor_height=36; s.cycles.samples=10; s.render.use_persistent_data=True
ik="IK-Hand_Parent." if W=="mummy" else "IK-Wrist."; pole="IK-Pole-Forearm." if W=="mummy" else "POLE-Arm."
def reset():
    for b in r.pose.bones: b.matrix_basis=Matrix()
def J(a):
    n=FACE[W]["jaw"]; b=r.pose.bones[n]; b.rotation_mode="QUATERNION"; Q=np.array(b.bone.matrix_local)[:3,:3]; c_,s_=math.cos(a),math.sin(a); b.rotation_quaternion=Matrix((Q.T@np.array([[1,0,0],[0,c_,-s_],[0,s_,c_]])@Q).tolist()).to_quaternion()
def shot(n,L,A,lens,w,h): cam.location=L; cam.rotation_euler=(Vector(A)-Vector(L)).to_track_quat("-Z","Y").to_euler(); d.lens=lens; s.render.resolution_x,s.render.resolution_y=w,h; s.render.filepath=f"/tmp/out/{n}.jpg"; bpy.ops.render.render(write_still=True)
hz=r.data.bones["FK-Head"].head_local[2]+.10
E1=dict(neutral={},brow=dict(brow=1),inner=dict(inner=1),outer=dict(outer=1),knit=dict(knit=1),wide=dict(wide=1),squint=dict(squint=1),smile=dict(smile=1),frown=dict(smile=-1),stretch=dict(stretch=1),pucker=dict(pucker=1),sneer=dict(sneer=1),pout=dict(pout=1),cheek=dict(cheek=1),
 shock=dict(brow=1,inner=.4,wide=1,jaw=.22,_=0),alarm=dict(brow=.6,inner=1,knit=.5,wide=.8,smile=-.7,stretch=.5,jaw=.12),confused=dict(browL=.9,browR=-.3,knit=.6,squint=.25,smile=-.3,jaw=.03),scold=dict(knit=1,outer=.6,squint=.2,smile=-.6,jaw=.10),plead=dict(inner=1,brow=.2,smile=-.9,pout=.7),happy=dict(smile=1,stretch=.5,cheek=1,squint=.4,brow=.4,jaw=.10))
part=ARGS.split("|")[1]
if part=="face":
    for i,(n,k) in enumerate(E1.items()):
        reset(); k=dict(k); k.pop("_",0); J(k.get("jaw",0)); face(W,**k); up(); shot(f"{i:02d}_{n}",(.12,-2.6,hz+.03),(0,-1,hz),105,300,330)
else:
    i=0
    for n,sh in SHAPES.items():
        for x,q in(("L",1),("R",-1)):
            reset(); up(); hand(r,ik+x,(q*.24,-.34,1.12),(0,-.1,1),(0,-1,0)); r.pose.bones[pole+x].matrix=Matrix.Translation((q*.6,.3,.6)); up(); fingers(W,x,sh); up(); shot(f"{i:02d}_{n}{x}",(q*.24,-2.7,1.20),(q*.24,-1.34,1.20),120,300,330); i+=1
