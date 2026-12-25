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
for sd in "LR": p["ACT-Lips_Corner."+sd].location=(0,.014,0); p["MSTR-Eyebrow."+sd].location=(0,.004,0); p["MSTR-Eyelid_Upper."+sd].location=(0,-.0045,0); p["CheekRaiser."+sd].location=(0,.004,0)
up()
for f in("Index","Middle","Ring","Pinky"): print([b.name for b in sr.data.bones if f in b.name and b.name.startswith("FK") and b.name.endswith(".R")])
def cam(name,loc,at_,lens,foc,w=1080,h=1920,f=2.0):
    d=bpy.data.cameras.new("c"); o=bpy.data.objects.new("c",d); s.collection.objects.link(o); d.lens=lens; d.sensor_fit="VERTICAL"; d.sensor_height=36
    o.location=loc; o.rotation_euler=(Vector(at_)-Vector(loc)).to_track_quat("-Z","Y").to_euler(); d.dof.use_dof=True; d.dof.focus_distance=foc; d.dof.aperture_fstop=f
    s.camera=o; s.render.resolution_x=w; s.render.resolution_y=h; s.render.filepath=f"/tmp/out/{name}.jpg"; t=__import__("time").time(); bpy.ops.render.render(write_still=True); print(name,round(__import__("time").time()-t,1),"s")

KS=bpy.data.objects["GEO-snow-head"].data.shape_keys
for sd in "LR": KS.driver_remove(f'key_blocks["Smile.{sd}"].value')   # its link is broken in the file
def wide(v,up_,sm):
    """The son's smile: corners out and up, plus the sculpted smile shape by amount sm."""
    for sd,sx in(("L",-1),("R",1)): p["ACT-Lips_Corner."+sd].location=(sx*v,up_,0); KS.key_blocks["Smile."+sd].value=sm
    up()
wide(.006,.008,.5)
cam("a_two",(0,-4.3,1.42),(.0,-.95,1.18),62,3.3); 
# together, smiling at the camera: her arm folded in, his hand on her shoulder
for o in list(bpy.data.objects):
    if o.name.startswith(("phone","screen")): bpy.data.objects.remove(o)
for r in(mr,sr):
    for b in r.pose.bones:
        if not b.name.startswith(("Properties","PRP")): b.matrix_basis=Matrix()
mr.location=(-.16,-1.0,0); mr.rotation_euler=(0,0,.12); sr.location=(.17,-.90,0); sr.rotation_euler=(0,0,-.16); up()
whand(mr,"IK-Hand_Parent.L",(.0,-1.20,.98),(-1,-.12,-.05),(0,1,.15)); whand(mr,"IK-Hand_Parent.R",(-.30,-1.21,.955),(1,-.12,.0),(0,1,.15))
at(mr,"IK-Pole-Forearm.L",(.35,-.5,.8)); at(mr,"IK-Pole-Forearm.R",(-.75,-.5,.8))
whand(sr,"IK-Wrist.L",(.46,-.93,.87),(.05,-.12,-1),(-1,0,-.1)); whand(sr,"IK-Wrist.R",(-.14,-.80,.95),(-.2,.1,-1),(1,-.2,-.1)); at(sr,"POLE-Arm.L",(.9,-.2,1.0)); at(sr,"POLE-Arm.R",(-.3,.3,1.0))
p["FK-Shoulder.L"].rotation_euler[2]=.10; p["FK-Shoulder.R"].rotation_euler[2]=-.10; up()
turn(mr,"FK-Head",(.0,.09,.0)); turn(sr,"FK-Head",(.03,-.09,.02)); at(mr,"TGT-Eyes",(0,-3.5,1.46)); at(sr,"TGT-Eyes",(0,-3.5,1.52))
for sd in "LR":
    m["ACT-Lips_Corner."+sd].location=(0,.012,.006); m["MSTR-Eyebrow."+sd].location=(0,.002,0)
    p["ACT-Lips_Corner."+sd].location=(0,.018,0); p["MSTR-Eyebrow."+sd].location=(0,.003,0); p["MSTR-Eyelid_Upper."+sd].location=(0,-.0045,0); p["CheekRaiser."+sd].location=(0,.005,0)
wide(.013,.014,1.0); turn(mr,"MSTR-Jaw",(.07,0,0)); turn(sr,"Jaw",(.06,0,0))
cam("b_together",(0,-3.9,1.50),(.0,-.95,1.36),82,2.9)
cam("c_faces",(0,-3.9,1.55),(.0,-.95,1.48),104,2.9)
