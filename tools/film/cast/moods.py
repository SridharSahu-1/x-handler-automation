import time
start("aarav","mummy_fair"); s.render.fps=24; WHO=ARGS; r=mr if WHO=="mummy" else sr; o_=sr if WHO=="mummy" else mr
r.location=(0,-1,0); r.rotation_euler=(0,0,0); o_.location=(0,8,0); up()
c=FACE[WHO]
for x in"LR":
    for n in list(r.pose.bones):
        pass
sm=[k for k in bpy.data.shape_keys if any("Smile" in b.name for b in k.key_blocks)]
hb=r.pose.bones[[n for n in("DEF-Head","DEF-Head1","FK-Head") if n in r.pose.bones][0]]; H=r.matrix_world@hb.matrix.translation; print("head",H[:])
d=bpy.data.cameras.new("c"); cam=bpy.data.objects.new("c",d); s.collection.objects.link(cam); s.camera=cam; d.lens=85; d.sensor_fit="VERTICAL"; d.sensor_height=36
C=H+Vector((0,0,.075 if WHO=="mummy" else .085)); cam.location=C+Vector((.28,-1.05,.03)); cam.rotation_euler=(C-cam.location).to_track_quat("-Z","Y").to_euler()
s.cycles.samples=12; s.render.resolution_x=s.render.resolution_y=400; s.render.use_persistent_data=True
both=lambda n,v:[(n+"L",v),(n+"R",(-v[0],v[1],v[2]))]
T=[(n,MOOD[n]) for n in MOOD]+[(f"blink {v}",("B",v)) for v in(.022,.026,.030,.034)]
from mathutils import Quaternion
for i,(n,v) in enumerate(T):
    for b in r.pose.bones: 
        if b.name in U if i else False: b.matrix_basis=Matrix()
    if isinstance(v,dict):
        v=dict(Z0,**v); v["jaw"]=tame(WHO,v,v["jaw"]); U=set(face(WHO,**{k:z for k,z in v.items() if k!="jaw"}))
        if v.get("jaw"): j=r.pose.bones[c["jaw"]]; j.rotation_mode="XYZ"; j.rotation_euler=(v["jaw"],0,0); U.add(j.name)
    elif v[0]=="B":
        U=set()
        for x in"LR": b=r.pose.bones[c["up"]+x]; b.location.y-=v[1]; U.add(b.name); b=r.pose.bones[c["lo"]+x]; b.location.y+=.003; U.add(b.name)
    else:
        U=set()
        for b,q in v: nudge(r,b,q); U.add(b)
    up(); s.render.filepath=f"/tmp/out/{i:02d}.jpg"; bpy.ops.render.render(write_still=True); print("T",i,n)
