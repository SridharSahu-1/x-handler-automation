s=openc("snow"); studio(s); rig=bpy.data.objects["RIG-Snow"]; O=bpy.data.objects; col=bpy.data.collections["snow-geometry"]
import bmesh
for sk in [O["GEO-snow-head"].data.shape_keys]:
    for fc in sk.animation_data.drivers:
        if ".L" in fc.data_path or "Jaw" in fc.data_path: print("DRV",fc.data_path,fc.driver.expression,[(v.type,[(t.bone_target,t.transform_type) for t in v.targets]) for v in fc.driver.variables][:3])
hb=O["GEO-snow-hair_base"]; Pn=coords(hb)
for k in ("GEO-snow-head",): print("slots",[(x.link,x.material and x.material.name) for x in O[k].material_slots])
# keep only the close-cropped layer, and put Rain's sculpted hair on top
b=bmesh.new(); b.from_mesh(hb.data); b.verts.ensure_lookup_table(); seen=set(); isl=[]
for v in b.verts:
    if v.index in seen: continue
    st=[v]; seen.add(v.index); g=[]
    while st:
        q=st.pop(); g.append(q)
        for e in q.link_edges:
            w=e.other_vert(q)
            if w.index not in seen: seen.add(w.index); st.append(w)
    isl.append(g)
isl.sort(key=len,reverse=True); bmesh.ops.delete(b,geom=[v for g in isl[1:] for v in g],context="VERTS"); b.to_mesh(hb.data); b.free()
with bpy.data.libraries.load("/cast/rain.blend",link=False) as (a,t): t.meshes=[m for m in a.meshes if "hair_main" in m]; print("hair",t.meshes)
hm=t.meshes[0]; 
if hm.shape_keys: 
    tmp=bpy.data.objects.new("hh",hm); s.collection.objects.link(tmp); tmp.shape_key_clear(); bpy.data.objects.remove(tmp)
ho=bpy.data.objects.new("hair",hm); col.objects.link(ho); Q=coords(ho); c=V(0,-.015,1.52)
Q=(Q-c)*V(1.0,1.12,1.06)+c+V(0,-.010,.150); Q[:,2]+=.016*ss(1.70,1.80,Q[:,2])*ss(.05,-.10,Q[:,1]); ho.data.vertices.foreach_set("co",Q.ravel())
[ho.vertex_groups.clear()]; bone_weight(ho,rig,"DEF-Head"); m=ho.modifiers.new("s","SUBSURF"); m.levels=m.render_levels=2
for p in hm.polygons: p.use_smooth=True
dark_hair(hm.materials[0],.42)
def lipcol(m,c):
    t=m.node_tree
    for b in [x for x in t.nodes if x.type=="BSDF_PRINCIPLED"]:
        i=b.inputs["Base Color"]; x=t.nodes.new("ShaderNodeMix"); x.data_type="RGBA"; x.inputs["Factor"].default_value=.8; x.inputs[7].default_value=(*c,1)
        if i.is_linked: t.links.new(i.links[0].from_socket,x.inputs[6])
        t.links.new(x.outputs[2],i)
# --- face: a narrower nose, lighter brown skin
h=O["GEO-snow-head"]; H=coords(h); x,y,z=H.T
n=np.exp(-((z-1.565)/.03)**2)*np.exp(-(x/.036)**2)*ss(-.10,-.135,y); d=np.zeros_like(H); d[:,0]=-x*n*.30; d[:,1]=n*.004; shift(h,d)
squash(h,(0,-.15,1.572),(.70,.80,.90),(.040,.055,.040),move=(0,.004,.002))
squash(h,(0,-.14,1.531),(.93,.93,.74),(.055,.06,.032))
for n in("GEO-snow-teeth_upper","GEO-snow-teeth_lower","GEO-snow-gums_upper","GEO-snow-gums_lower","GEO-snow_teeth_upper_helper","GEO-snow_teeth_lower_helper"): o=O[n]; Z=coords(o); shift(o,(Z-V(0,-.09,1.54))*V(-.10,-.16,-.22))
squash(h,(.112,.0,1.60),(.72,.76,.78),(.075,.075,.09),True)
EY=[O[n] for n in("GEO-snow-eyes","GEO-snow_eye_corneas","GEO-snow-eye_dots","GEO-snow-head","GEO-snow_head_helper","GEO-snow-eyebrows")]
eyes_bigger(EY,(.041,-.101,1.623),1.17,.037,.072)
e=O["GEO-snow-eyebrows"]; B=coords(e); ax=np.abs(B[:,0]); u=(ax-ax.min())/np.ptp(ax); mid=np.zeros(len(B))
for q in np.unique(np.round(u*14)): w=np.round(u*14)==q; mid[w]=B[w,2].mean()
d=np.zeros_like(B); d[:,2]=-(B[:,2]-mid)*(.22+.40*u)+.002*(1-u)-.001*u; shift(e,d)
H=coords(h); L_=np.maximum(keyd(h,["RIG-snow-Lip_Upper_RollIn"]),keyd(h,["RIG-snow-Lip_Lower_RollIn"])); print("lip verts",[int((L_>q).sum()) for q in(.1,.2,.3,.45,.6)])
attr(h,"lips",ss(.22,.42,L_)*.72)
for m in bpy.data.materials:
    if m.name.startswith("snow.skin"): warm(m,(1.62,1.32,1.12),None,(.46,.155,.10))
# --- clothes
for n in("GEO-snow-shirt","GEO-snow-body"):   # less padding on top of the shoulder
    o=O[n]; Z=coords(o); xx=np.abs(Z[:,0]); d=np.zeros_like(Z); w=np.exp(-((xx-.225)/.055)**2)*ss(1.345,1.42,Z[:,2]); d[:,2]=-.026*w; shift(o,d)
    print(n,"moved",int((w>.2).sum()))
def recolour(m,rgb,k):
    t=m.node_tree
    for b in [x for x in t.nodes if x.type=="BSDF_PRINCIPLED"]:
        src=b.inputs["Base Color"].links[0].from_socket; bw=t.nodes.new("ShaderNodeRGBToBW"); t.links.new(src,bw.inputs[0]); r=t.nodes.new("ShaderNodeMapRange"); r.inputs[1].default_value=k[0]; r.inputs[2].default_value=k[1]; r.inputs[3].default_value=.62; r.inputs[4].default_value=1.08; t.links.new(bw.outputs[0],r.inputs[0])
        v=t.nodes.new("ShaderNodeVectorMath"); v.operation="SCALE"; v.inputs[0].default_value=rgb; t.links.new(r.outputs[0],v.inputs["Scale"]); t.links.new(v.outputs[0],b.inputs["Base Color"])
im=bpy.data.images["shirt_diffuse.png"]; px=np.array(im.pixels[:]).reshape(-1,4)[::97,:3]@V(.21,.72,.07); print("shirt lum",np.percentile(px,[2,20,50,80,98])); lo,hi=np.percentile(px,[5,95])
f=lambda c:c/12.92 if c<.04045 else ((c+.055)/1.055)**2.4
recolour(bpy.data.materials["snow.shirt"],(.020,.060,.17),(f(lo),f(hi)))
if "save" in ARGS: bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath="/cast/son.blend",copy=True,compress=True)
pb=rig.pose.bones
print("CLAV",[b.name for b in rig.data.bones if "lav" in b.name or "houlder" in b.name][:20], [(k.name,) for k in O["GEO-snow-shirt"].data.shape_keys.key_blocks])
for fc in O["GEO-snow-shirt"].data.shape_keys.animation_data.drivers: print("SD",fc.data_path,fc.driver.expression[:90],[[(t.bone_target,t.transform_type) for t in v.targets] for v in fc.driver.variables][:3])
hand(rig,"IK-Wrist.L",(.27,-.03,.86),(.08,-.16,-1),(-1,0,-.1)); hand(rig,"IK-Wrist.R",(-.27,-.03,.86),(-.08,-.16,-1),(1,0,-.1))
for sd,sg in(("L",1),("R",-1)):
    p=pb["POLE-Arm."+sd]; mm=p.matrix.copy(); mm.translation=(sg*.45,.6,1.1); p.matrix=mm
bpy.context.view_layer.update()
for sd in "LR": c=pb["ACT-Lips_Corner."+sd]; print("lim",[(k.type,getattr(k,"min_y",0),getattr(k,"max_y",0)) for k in c.constraints]); c.location=(0,.016,0); pb["MSTR-Eyebrow."+sd].location=(0,.003,0); pb["MSTR-Eyelid_Upper."+sd].location=(0,-.0045,0); pb["MSTR-Eyelid_Lower."+sd].location=(0,.0005,0); pb["CheekRaiser."+sd].location=(0,.004,0)
shot(s,"face",(-.6,-1.8,1.66),(0,0,1.60),80); shot(s,"full",(-.9,-4.2,1.1),(0,0,.92),65); shot(s,"front",(0,-2.0,1.4),(0,0,1.36),62); shot(s,"back",(1.2,2.8,1.4),(0,0,1.1),60)
