import bpy
from mathutils import Vector
import numpy as np, math
from mathutils import Matrix, Euler
from mathutils.bvhtree import BVHTree
V=lambda *a:np.array(a,float)
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def newmat(n,col,rough=.6,sheen=0,sss=0,metal=0,coat=0):
    m=bpy.data.materials.new(n); m.use_nodes=True; b=[x for x in m.node_tree.nodes if x.type=="BSDF_PRINCIPLED"][0]
    b.inputs["Base Color"].default_value=(*[ (c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4) for c in [int(col[i:i+2],16)/255 for i in(1,3,5)]],1)
    b.inputs["Roughness"].default_value=rough; b.inputs["Metallic"].default_value=metal; b.inputs["Coat Weight"].default_value=coat
    b.inputs["Sheen Weight"].default_value=sheen; b.inputs["Subsurface Weight"].default_value=sss
    return m,m.node_tree,b
def tint(m,sock,hue=.5,sat=1,val=1,bysat=False):
    """Recolour whatever feeds `sock`; with bysat only the coloured parts."""
    t=m.node_tree
    for b in [x for x in t.nodes if x.type=="BSDF_PRINCIPLED"]:
        if not b.inputs[sock].is_linked: continue
        src=b.inputs[sock].links[0].from_socket
        h=t.nodes.new("ShaderNodeHueSaturation"); h.inputs[0].default_value=hue; h.inputs[1].default_value=sat; h.inputs[2].default_value=val
        t.links.new(src,h.inputs["Color"]); out=h.outputs[0]
        if bysat:
            sp=t.nodes.new("ShaderNodeSeparateColor"); sp.mode="HSV"; t.links.new(src,sp.inputs[0])
            r=t.nodes.new("ShaderNodeMapRange"); r.inputs[1].default_value=.18; r.inputs[2].default_value=.4; t.links.new(sp.outputs[1],r.inputs[0])
            mx=t.nodes.new("ShaderNodeMix"); mx.data_type="RGBA"; t.links.new(r.outputs[0],mx.inputs["Factor"]); t.links.new(src,mx.inputs[6]); t.links.new(out,mx.inputs[7]); out=mx.outputs[2]
        t.links.new(out,b.inputs[sock])
def coords(o): a=np.empty(len(o.data.vertices)*3); o.data.vertices.foreach_get("co",a); return a.reshape(-1,3)
def shift(o,d):
    """Moves the rest shape and every face/correction shape by the same amount."""
    P=coords(o); o.data.vertices.foreach_set("co",(P+d).ravel())
    if o.data.shape_keys:
        for k in o.data.shape_keys.key_blocks:
            a=np.empty(len(P)*3); k.data.foreach_get("co",a); k.data.foreach_set("co",a+d.ravel())
    o.data.update()
def rest_attr(o,P,name="rest"):
    a=o.data.attributes.new(name,"FLOAT_VECTOR","POINT"); a.data.foreach_set("vector",P.ravel().astype(np.float32))
def grid(name,P,mat,coll,wrap=False,uv=None):
    n,m=P.shape[:2]; F=[]
    for i in range(n-1):
        for j in range(m if wrap else m-1): F.append((i*m+j,i*m+(j+1)%m,(i+1)*m+(j+1)%m,(i+1)*m+j))
    me=bpy.data.meshes.new(name); me.from_pydata(P.reshape(-1,3).tolist(),[],F); me.materials.append(mat)
    for p in me.polygons: p.use_smooth=True
    o=bpy.data.objects.new(name,me); coll.objects.link(o)
    if uv is not None:
        a=me.attributes.new("cloth","FLOAT_VECTOR","POINT"); a.data.foreach_set("vector",np.concatenate([uv.reshape(-1,2),np.zeros((n*m,1))],1).ravel().astype(np.float32))
    return o
def bone_weight(o,rig,bone):
    g=o.vertex_groups.new(name=bone); g.add(range(len(o.data.vertices)),1,"REPLACE")
    m=o.modifiers.new("a","ARMATURE"); m.object=rig; o.parent=rig
def copy_weights(o,src,rig):
    """Cloth follows the skin beneath it: average of the nearest corners' weights."""
    S=coords(src); from mathutils.kdtree import KDTree
    k=KDTree(len(S)); [k.insert(p,i) for i,p in enumerate(S)]; k.balance()
    names=[g.name for g in src.vertex_groups]; W=[{g.group:g.weight for g in v.groups} for v in src.data.vertices]
    arm={b.name for b in rig.data.bones if b.use_deform}
    acc=[]
    for v in o.data.vertices:
        d={}; tot=0
        for co,i,dist in k.find_n(v.co,10):
            w=1/(dist+.01)**2
            for g,x in W[i].items():
                if names[g] in arm: d[names[g]]=d.get(names[g],0)+x*w; tot+=x*w
        acc.append({a:b/tot for a,b in d.items()} if tot else {})
    # spread along the cloth so folds stay together
    nb=[[] for _ in acc]
    for e in o.data.edges: a,b=e.vertices; nb[a].append(b); nb[b].append(a)
    for _ in range(6):
        new=[]
        for i,d in enumerate(acc):
            r={a:x*.5 for a,x in d.items()}
            for j in nb[i]:
                for a,x in acc[j].items(): r[a]=r.get(a,0)+x*.5/len(nb[i])
            new.append(r)
        acc=new
    G={}
    for i,d in enumerate(acc):
        for a,x in d.items():
            if x>.004:
                if a not in G: G[a]=o.vertex_groups.new(name=a)
                G[a].add([i],x,"REPLACE")
    m=o.modifiers.new("a","ARMATURE"); m.object=rig; o.parent=rig
def hand(rig,bone,pos,d,palm):
    """Puts a hand at pos, fingers along d, palm facing `palm`."""
    pb=rig.pose.bones[bone]; R=pb.bone.matrix_local.to_3x3(); s=1 if bone.endswith(".L") else -1
    def fr(x,z): x=Vector(x).normalized(); z=Vector(z); z=(z-x*z.dot(x)).normalized(); return Matrix((x,z,x.cross(z))).transposed()
    M=fr(d,palm)@fr((s,0,0),(0,0,-1)).inverted()
    pb.matrix=Matrix.Translation(pos)@(M@R).to_4x4(); bpy.context.view_layer.update()
def curl(rig,names,a,axis=0):
    for n in names:
        b=rig.pose.bones.get(n)
        if b: b.rotation_mode="XYZ"; b.rotation_euler[axis]=a
