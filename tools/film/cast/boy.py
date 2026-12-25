"""One of the boys. ARGS = name[|save]"""
NAME=ARGS.split("|")[0]
LOOK=dict(
 aarav=dict(tone="#dc9d78",lips="#a04a40",hair=("#130d0b","#33211a"),shirt="#f3efe8",over="#3f6ea3",beard=0,glasses=0,big=.5,flip=1),
 kabir=dict(tone="#d8986f",lips="#98463c",hair=("#0f0a09","#2a1a14"),shirt="#17181c",over=None,beard=.74,glasses=0,big=1.0,flip=-1),
 dev=dict(tone="#e0a481",lips="#a34d44",hair=("#2a170d","#5d351d"),shirt="#f3efe8",over="#6e1c2a",beard=0,glasses=1,big=.35,flip=-1))[NAME]
s=openc("snow"); studio(s); rig=bpy.data.objects["RIG-Snow"]; O=bpy.data.objects; col=bpy.data.collections["snow-geometry"]
import bmesh
def figure(P):   # V-shape: wide shoulders and chest, trim waist, stronger arms
    k=LOOK["big"]; x,y,z=P.T; ax=np.abs(x); d=np.zeros_like(P); arm=ss(.20,.25,ax)*(1-ss(.52,.62,ax))*ss(1.2,1.26,z); t=(1-ss(.20,.27,ax)); ch=np.exp(-((z-1.29)/.085)**2); wa=np.exp(-((z-1.10)/.07)**2)
    d[:,0]=x*t*(.10*k*ch-.07*wa)+np.sign(x)*ss(.14,.22,ax)*ss(1.2,1.3,z)*.012*k; d[:,1]=(y+.0)*t*(.10*k*ch-.05*wa)-t*k*.006*ch*(y<0); up_=np.exp(-((ax-.32)/.07)**2)+.7*np.exp(-((ax-.50)/.07)**2); d[:,1]+=(y-.01)*arm*.24*k*up_; d[:,2]+=(z-1.35)*arm*.24*k*up_; return d
hb=O["GEO-snow-hair_base"]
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
with bpy.data.libraries.load("/cast/rain.blend",link=False) as (a,t): t.meshes=[m for m in a.meshes if "hair_main" in m]
hm=t.meshes[0]
if hm.shape_keys: tmp=bpy.data.objects.new("hh",hm); s.collection.objects.link(tmp); tmp.shape_key_clear(); bpy.data.objects.remove(tmp)
ho=bpy.data.objects.new("hair",hm); col.objects.link(ho); Q=coords(ho); c=V(0,-.015,1.52); fl=LOOK["flip"]
Q=(Q-c)*V(1.0*fl,1.12,1.06)+c+V(0,-.010,.150); lift=.016 if NAME=="aarav" else (.004 if NAME=="kabir" else .010); Q[:,2]+=lift*ss(1.70,1.80,Q[:,2])*ss(.05,-.10,Q[:,1]); ho.data.vertices.foreach_set("co",Q.ravel())
if fl<0: hm.flip_normals()
ho.vertex_groups.clear(); bone_weight(ho,rig,"DEF-Head"); m=ho.modifiers.new("s","SUBSURF"); m.levels=m.render_levels=2
for p in hm.polygons: p.use_smooth=True
recol(hm.materials[0],*LOOK["hair"])
for sl in hb.material_slots:
    if sl.material: recol(sl.material,LOOK["hair"][0],LOOK["hair"][1],.0,.1)
h=O["GEO-snow-head"]; H=coords(h); x,y,z=H.T
n=np.exp(-((z-1.565)/.03)**2)*np.exp(-(x/.036)**2)*ss(-.10,-.135,y); d=np.zeros_like(H); d[:,0]=-x*n*.34; d[:,1]=n*.004; shift(h,d)
squash(h,(0,-.15,1.572),(.64,.82,.88),(.040,.055,.040),move=(0,.004,.003)); squash(h,(0,-.14,1.531),(1.12,.74,.60),(.055,.06,.032),move=(0,.003,0))
H=coords(h); x,y,z=H.T; w=ss(1.60,1.50,z)*ss(.04,-.04,y); d=np.zeros_like(H); d[:,0]=-x*(.09 if NAME!="kabir" else .04)*w; shift(h,d)
for n in("GEO-snow-teeth_upper","GEO-snow-teeth_lower","GEO-snow-gums_upper","GEO-snow-gums_lower","GEO-snow_teeth_upper_helper","GEO-snow_teeth_lower_helper"): o=O[n]; Z=coords(o); shift(o,(Z-V(0,-.09,1.54))*V(-.12,-.16,-.22))
squash(h,(.112,.0,1.60),(.68,.72,.74),(.075,.075,.09),True)
EY=[O[n] for n in("GEO-snow-eyes","GEO-snow_eye_corneas","GEO-snow-eye_dots","GEO-snow-head","GEO-snow_head_helper","GEO-snow-eyebrows")]
eyes_bigger(EY,(.041,-.101,1.623),1.20,.037,.072)
e=O["GEO-snow-eyebrows"]; B=coords(e); ax=np.abs(B[:,0]); u=(ax-ax.min())/np.ptp(ax); mid=np.zeros(len(B))
for q in np.unique(np.round(u*14)): w=np.round(u*14)==q; mid[w]=B[w,2].mean()
d=np.zeros_like(B); d[:,2]=-(B[:,2]-mid)*(.18+.40*u)+.0045*(1-u)-.001*u; shift(e,d)
H=coords(h); x,y,z=H.T; L_=np.maximum(keyd(h,["RIG-snow-Lip_Upper_RollIn"]),keyd(h,["RIG-snow-Lip_Lower_RollIn"])); lip=ss(.22,.42,L_); attr(h,"lips",lip*.75)
R_=np.random.RandomState(2); chin=ss(1.565,1.535,z)*ss(.035,-.02,y)*ss(1.44,1.475,z); mou=np.exp(-((z-1.553)/.007)**2)*(np.abs(x)<.036)*(y<-.10); burn=ss(.080,.098,np.abs(x))*ss(1.60,1.56,z)*ss(.03,-.0,y)*ss(-.075,-.05,y)*(z>1.5)
attr(h,"beard",np.clip(np.maximum(np.maximum(chin,mou),burn),0,1)*(1-ss(.05,.25,L_))*LOOK["beard"]); attr(h,"blush",.16*np.exp(-((np.abs(x)-.07)/.026)**2-((z-1.575)/.02)**2)*ss(.02,-.06,y))
lv=sorted({k for p in h.data.polygons if h.material_slots[p.material_index].material.name.endswith("_lip") for k in p.vertices}); lw=np.zeros(len(H)); lw[lv]=1; h.data.attributes.remove(h.data.attributes["lips"]); attr(h,"lips",lw*.85)
main=bpy.data.materials["snow.skin"]
print("groups",[(m.name,[(n.type,n.node_tree and n.node_tree.name,[i.name for i in n.inputs][:14]) for n in m.node_tree.nodes if n.type=="GROUP"]) for m in bpy.data.materials if m.name.startswith("snow.skin")][:2])
for o in col.objects:
    if o.type=="MESH":
        for sl in o.material_slots:
            if sl.material and sl.material.name.startswith("snow.skin") and sl.material.name!="snow.skin": sl.material=main
skin(main,LOOK["tone"],.125,[("blush","#d9775f"),("beard","#2a1d18"),("lips",LOOK["lips"])],keep=.40)
for n in [o.name for o in col.objects if o.type=="MESH" and any(w in o.name for w in("shirt","body"))]:
    o=O[n]; Z=coords(o); xx=np.abs(Z[:,0]); d=np.zeros_like(Z); w=np.exp(-((xx-.225)/.055)**2)*ss(1.345,1.42,Z[:,2]); d[:,2]=-.030*w; shift(o,d); shift(o,figure(coords(o))); print("figure",n)
def recolour(m,rgb,k):
    t=m.node_tree
    for b in [x for x in t.nodes if x.type=="BSDF_PRINCIPLED"]:
        src=b.inputs["Base Color"].links[0].from_socket; bw=t.nodes.new("ShaderNodeRGBToBW"); t.links.new(src,bw.inputs[0]); r=t.nodes.new("ShaderNodeMapRange"); r.inputs[1].default_value=k[0]; r.inputs[2].default_value=k[1]; r.inputs[3].default_value=.72; r.inputs[4].default_value=1.05; t.links.new(bw.outputs[0],r.inputs[0])
        v=t.nodes.new("ShaderNodeVectorMath"); v.operation="SCALE"; v.inputs[0].default_value=rgb; t.links.new(r.outputs[0],v.inputs["Scale"]); t.links.new(v.outputs[0],b.inputs["Base Color"])
im=bpy.data.images["shirt_diffuse.png"]; px=np.array(im.pixels[:]).reshape(-1,4)[::97,:3]@V(.21,.72,.07); lo,hi=np.percentile(px,[5,95]); f=lambda c:c/12.92 if c<.04045 else ((c+.055)/1.055)**2.4
sh=O["GEO-snow-shirt"]
if LOOK["over"]:
    ov=sh.copy(); ov.data=sh.data.copy(); ov.name="overshirt"; col.objects.link(ov); PP=coords(sh); N=np.empty(len(PP)*3); sh.data.vertices.foreach_get("normal",N); rest_attr(ov,PP); shift(ov,N.reshape(-1,3)*.009)
    cut(ov,LOOK["over"],"mx(A-(0.050+0.10*(1.40-Z)*(Z<1.40)),Y-0.02)",None,.75,.15); so=ov.modifiers.new("t","SOLIDIFY"); so.thickness=.004; so.offset=1
recolour(bpy.data.materials["snow.shirt"],lin(LOOK["shirt"]),(f(lo),f(hi)))
if LOOK["glasses"]:
    bk,_,_=newmat("frame","#16130f",.25,coat=.5)
    def tube(name,Pt,r0):
        Pt=np.array(Pt); T=np.gradient(Pt,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]; up_=np.array([0,.02,1.]); A=np.cross(T,up_); A/=np.linalg.norm(A,axis=1)[:,None]+1e-9; B_=np.cross(T,A); c=np.linspace(0,2*np.pi,9)[:-1]; bone_weight(grid(name,Pt[:,None]+(A[:,None]*np.cos(c)[None,:,None]+B_[:,None]*np.sin(c)[None,:,None])*r0,bk,col,True),rig,"DEF-Head")
    for sg in(1,-1):
        a=np.linspace(0,2*np.pi,61); ex=np.sign(np.cos(a))*np.abs(np.cos(a))**.72; ez=np.sign(np.sin(a))*np.abs(np.sin(a))**.72; X_=sg*(.0435+.0315*ex); tube(f"rim{sg}",np.stack([X_,-.158+.022*(np.abs(X_)/.075)**2,1.619+.0285*ez],1),.0024)
        tube(f"arm{sg}",[(sg*.075,-.136,1.628),(sg*.098,-.115,1.628),(sg*.106,-.06,1.626),(sg*.108,.0,1.622)],.0022)
    tube("bridge",np.stack([np.linspace(-.013,.013,9),np.full(9,-.160),1.626+.003*np.cos(np.linspace(-1.5,1.5,9))],1),.0022)
if "save" in ARGS: bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=f"/cast/{NAME}.blend",copy=True,compress=True)
show("son")
