import types
src=open("/cast/kit.py").read()
env={"DATA":{"fps":24},"__name__":"kit"}
a=src.index("class Head"); b0=src.index("def bx("); b1=src.index("\nroom()\nlight(")
def start(son="son",mum="mummy"):
    global s,mr,sr
    s=openc_file(f"/cast/{son}.blend")
    for o in list(bpy.data.objects):
        if o.type in("LIGHT","CAMERA"): bpy.data.objects.remove(o)
    with bpy.data.libraries.load(f"/cast/{mum}.blend",link=False) as (A,B): B.collections=["CH-rain"]
    s.collection.children.link(B.collections[0])
    sr=bpy.data.objects["RIG-Snow"]; mr=bpy.data.objects["RIG-rain"]
    def off(lc):
        if any(w in lc.name.lower() for w in("widget","helper","viewport")) : lc.exclude=True
        for c in lc.children: off(c)
    off(bpy.context.view_layer.layer_collection)
    bpy.context.view_layer.active_layer_collection=bpy.context.view_layer.layer_collection
    exec(compile(src[:a]+src[b0:b1],"kit","exec"),env)
    before=set(bpy.data.objects); env["room"](); e=bpy.data.objects.new("room",None); s.collection.objects.link(e); K=1.42
    for o in set(bpy.data.objects)-before:
        if o is not e: o.parent=e
    e.scale=(K,K,K)
    L=env["light"]
    L("AREA",(-3.2,-4.4,4.0),(0,-.9,1.1),330,1.9,(1,.972,.945)); L("AREA",(3.8,-4.6,2.3),(0,-.9,1.2),85,3.2,(.90,.94,1)); L("AREA",(2.3,.35,3.2),(0,-.9,1.3),75,.9,(1,.90,.80)); L("AREA",(-2.2,.35,3.2),(-.3,-.9,1.3),60,.9,(1,.94,.88))
    w=bpy.data.worlds.new("w"); s.world=w; w.use_nodes=True; n=w.node_tree.nodes["Background"]; n.inputs[0].default_value=(.9,.86,.88,1); n.inputs[1].default_value=.34
    for hmat in bpy.data.materials:
        if "hair" in hmat.name:
            for q in hmat.node_tree.nodes:
                if q.type=="BSDF_PRINCIPLED" and not q.inputs["Specular IOR Level"].is_linked: q.inputs["Specular IOR Level"].default_value=.28
    s.view_settings.view_transform="AgX"; s.view_settings.look="AgX - Medium High Contrast"; s.view_settings.exposure=.42
def openc_file(f):
    g=globals(); old=bpy.ops.wm.open_mainfile
    bpy.ops.wm.open_mainfile(filepath=f,load_ui=False,use_scripts=False); return setup()
def setup():
    s=bpy.context.scene; s.render.engine="CYCLES"; c=s.cycles
    p=bpy.context.preferences.addons["cycles"].preferences; c.device="CPU"
    try:
        p.compute_device_type="CUDA"; p.refresh_devices()
        for d in p.devices: d.use=d.type=="CUDA"
        if any(d.use for d in p.devices): c.device="GPU"
    except Exception as e: print(e)
    c.samples=64; c.use_adaptive_sampling=True; c.use_denoising=True; c.denoiser="OPENIMAGEDENOISE"; c.max_bounces=7; c.transparent_max_bounces=12
    s.render.image_settings.file_format="JPEG"; s.render.image_settings.quality=94; s.render.resolution_percentage=100; s.render.use_compositing=False
    return s
def up(): bpy.context.view_layer.update()
def turn(rig,bone,e):
    pb=rig.pose.bones[bone]; M=pb.matrix.copy(); t=Matrix.Translation(M.translation); pb.matrix=t@Euler(e).to_matrix().to_4x4()@t.inverted()@M; up()
def at(rig,bone,p):
    pb=rig.pose.bones[bone]; M=pb.matrix.copy(); M.translation=rig.matrix_world.inverted()@Vector(p); pb.matrix=M; up()
def whand(rig,bone,p,d,n):
    q=rig.matrix_world.inverted(); r=q.to_3x3(); hand(rig,bone,q@Vector(p),r@Vector(d),r@Vector(n))
def phone(c,x,y,sz=(.036,.0045,.074)):
    """Centre, right and up directions."""
    x=Vector(x).normalized(); y=Vector(y); y=(y-x*y.dot(x)).normalized(); R=np.array(Matrix((x,x.cross(y)*-1,y)).transposed())
    o=env["soft"]("phone",c,sz,env["mat"]("ph","#15171c",.25,coat=.8),.16,R)
    m=bpy.data.materials.new("scr"); m.use_nodes=True; t=m.node_tree; im=t.nodes.new("ShaderNodeTexImage"); im.image=bpy.data.images.load("/cast/chat.png"); b=t.nodes["Principled BSDF"]
    t.links.new(im.outputs[0],b.inputs["Emission Color"]); b.inputs["Emission Strength"].default_value=.9; b.inputs["Base Color"].default_value=(0,0,0,1); b.inputs["Roughness"].default_value=.2
    f=np.array([[-1,-1.0,-1],[1,-1.0,-1],[1,-1.0,1],[-1,-1.0,1]])*np.array([sz[0]*.92,sz[1]*1.12,sz[2]*.94]); q=env["mesh"]("screen",f@R.T+np.array(c),[(0,1,2,3)],m); q.data.polygons[0].use_smooth=False
    u=q.data.uv_layers.new(name="u"); [setattr(u.data[i],"uv",v) for i,v in enumerate([(0,0),(1,0),(1,1),(0,1)])]
    return o,q
