import bpy,sys
from mathutils import Vector
def openc(n):
    f={"rain":"/cast/rain.blend","snow":"/cast/snow/snow_v4.3.blend"}[n]
    bpy.ops.wm.open_mainfile(filepath=f,load_ui=False,use_scripts=False)
    s=bpy.context.scene
    s.render.engine="CYCLES"; c=s.cycles
    p=bpy.context.preferences.addons["cycles"].preferences
    c.device="CPU"
    try:
        p.compute_device_type="CUDA"; p.refresh_devices()
        for d in p.devices: d.use=d.type=="CUDA"
        if any(d.use for d in p.devices): c.device="GPU"
    except Exception as e: print(e)
    c.samples=48; c.use_adaptive_sampling=True; c.use_denoising=True; c.denoiser="OPENIMAGEDENOISE"; c.max_bounces=6
    s.render.image_settings.media_type="IMAGE" if hasattr(s.render.image_settings,"media_type") else None
    s.render.image_settings.file_format="JPEG"; s.render.image_settings.quality=93; s.render.resolution_percentage=100
    s.use_nodes=False if hasattr(s,"use_nodes") else None
    s.render.use_compositing=False
    return s
def studio(s):
    for o in list(bpy.data.objects):
        if o.type in("LIGHT","CAMERA"): bpy.data.objects.remove(o)
    w=bpy.data.worlds.new("w"); s.world=w; w.use_nodes=True
    b=w.node_tree.nodes.get("Background")
    b.inputs[0].default_value=(.80,.62,.46,1); b.inputs[1].default_value=.55
    def L(loc,at,e,size,col):
        d=bpy.data.lights.new("l","AREA"); d.energy=e; d.size=size; d.color=col
        o=bpy.data.objects.new("l",d); s.collection.objects.link(o); o.location=loc
        o.rotation_euler=(Vector(at)-Vector(loc)).to_track_quat("-Z","Y").to_euler()
    L((-1.6,-2.4,2.6),(0,0,1.4),95,1.3,(1,.93,.84)); L((2.2,-1.6,1.7),(0,0,1.3),28,1.6,(.8,.88,1)); L((1.3,1.8,2.5),(0,0,1.5),110,.8,(1,.8,.6))
    s.view_settings.view_transform="AgX"; s.view_settings.look="AgX - Medium High Contrast"; s.view_settings.exposure=.3
def shot(s,name,loc,at,lens=60,w=640,h=800):
    d=bpy.data.cameras.new("c"); o=bpy.data.objects.new("c",d); s.collection.objects.link(o); d.lens=lens; d.sensor_fit="VERTICAL"; d.sensor_height=36
    o.location=loc; o.rotation_euler=(Vector(at)-Vector(loc)).to_track_quat("-Z","Y").to_euler()
    s.camera=o; s.render.resolution_x=w; s.render.resolution_y=h; s.render.filepath="/tmp/out/"+name+".jpg"; bpy.ops.render.render(write_still=True)
