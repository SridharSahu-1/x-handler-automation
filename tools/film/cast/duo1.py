start()
print("HEADS",[b.name for r in(mr,sr) for b in r.data.bones if b.name in("FK-Head","FK-Neck","MSTR-Head","FK-RibCage","FK-Chest","TORSO-Spine","CHST-Spine","MSTR-Torso","MSTR-Pelvis","MSTR-Jaw","Jaw","MSTR-Chest","FK-Shoulder.L")],[b.name for b in mr.data.collections_all["IK Spine"].bones])
mr.location=(-.235,-.95,0); mr.rotation_euler=(0,0,.30); sr.location=(.265,-.88,0); sr.rotation_euler=(0,0,-.38); up()
m,p=mr.pose.bones,sr.pose.bones
# Mummy: holds the phone up between them, other hand open in alarm
ph=Vector((.03,-1.26,1.20))
whand(mr,"IK-Hand_Parent.L",ph+Vector((-.012,.050,-.100)),(.05,.10,1),(.12,-1,.12))
whand(mr,"IK-Hand_Parent.R",(-.44,-1.17,1.16),(-.35,-.25,1),(.55,-.75,.2))
at(mr,"IK-Pole-Forearm.L",(.1,-.3,.7)); at(mr,"IK-Pole-Forearm.R",(-.8,-.4,.75))
for f in("Index","Middle","Ring","Pinky"):
    for k,a in((1,.12),(2,.22),(3,.2)): curl(mr,[f"FK-{f}{k}.L"],a)
    for k,a in((1,.10),(2,.25),(3,.2)): curl(mr,[f"FK-{f}{k}.R"],a)
phone(ph,(1,.05,0),(.05,.10,1))
turn(mr,"FK-Head",(.0,.04,.50)) 
at(mr,"TGT-Eyes",(.34,-1.62,1.60))
for sd,g in(("L",1),("R",-1)):
    m["MSTR-Eyebrow."+sd].location=(0,.006,0); m["ACT-Lips_Corner."+sd].location=(0,-.001,0)
turn(mr,"MSTR-Jaw",(.20,0,0))
# Son: calm, looking at the phone, one hand explaining
whand(sr,"IK-Wrist.R",(.25,-1.27,1.03),(-.62,-.15,.70),(.45,.45,.75)); whand(sr,"IK-Wrist.L",(.53,-.93,.86),(.05,-.12,-1),(-1,0,-.1))
at(sr,"POLE-Arm.R",(.1,-.2,.6)); at(sr,"POLE-Arm.L",(.9,-.2,1.0))
p["FK-Shoulder.L"].rotation_mode="XYZ"; p["FK-Shoulder.R"].rotation_mode="XYZ"; p["FK-Shoulder.L"].rotation_euler[2]=.10; p["FK-Shoulder.R"].rotation_euler[2]=-.10; up()
turn(sr,"FK-Head",(.10,-.05,-.12)); at(sr,"TGT-Eyes",(-.10,-1.6,1.42))
for sd in "LR": p["ACT-Lips_Corner."+sd].location=(0,.014,0); p["MSTR-Eyebrow."+sd].location=(0,.008,0)
up()
for f in("Index","Middle","Ring","Pinky"): print([b.name for b in sr.data.bones if f in b.name and b.name.startswith("FK") and b.name.endswith(".R")])
def cam(name,loc,at_,lens,foc,w=1080,h=1920,f=2.0):
    d=bpy.data.cameras.new("c"); o=bpy.data.objects.new("c",d); s.collection.objects.link(o); d.lens=lens; d.sensor_fit="VERTICAL"; d.sensor_height=36
    o.location=loc; o.rotation_euler=(Vector(at_)-Vector(loc)).to_track_quat("-Z","Y").to_euler(); d.dof.use_dof=True; d.dof.focus_distance=foc; d.dof.aperture_fstop=f
    s.camera=o; s.render.resolution_x=w; s.render.resolution_y=h; s.render.filepath=f"/tmp/out/{name}.jpg"; t=__import__("time").time(); bpy.ops.render.render(write_still=True); print(name,round(__import__("time").time()-t,1),"s")
cam("a_two",(0,-4.3,1.42),(.0,-.95,1.18),62,3.3); cam("b_mum",(.12,-3.2,1.46),(-.20,-.95,1.40),74,2.2); cam("c_son",(-.1,-3.2,1.52),(.24,-.95,1.45),74,2.2)
