def sgn(P): return np.where(P[:,0]>=0,1.,-1.)
def eyes_bigger(objs,c,k,r0,r1):
    for o in objs:
        P=coords(o); C=np.stack([sgn(P)*c[0],np.full(len(P),c[1]),np.full(len(P),c[2])],1); q=P-C; w=1-ss(r0,r1,np.linalg.norm(q,axis=1))
        shift(o,q*((k-1)*w)[:,None])
def squash(o,c,s,rad,mirror=False,move=(0,0,0)):
    """Scales a soft region of the face about c by s, and moves it."""
    P=coords(o); sg=sgn(P) if mirror else np.ones(len(P)); C=np.stack([sg*c[0],np.full(len(P),c[1]),np.full(len(P),c[2])],1); q=P-C
    w=1-ss(.45,1,np.sqrt(((q/np.array(rad))**2).sum(1))); mv=np.array(move)*np.stack([sg if mirror else np.ones(len(P)),np.ones(len(P)),np.ones(len(P))],1)
    shift(o,(q*(np.array(s)-1)+mv)*w[:,None])
def attr(o,name,v): a=o.data.attributes.new(name,"FLOAT","POINT"); a.data.foreach_set("value",v.astype(np.float32))
def warm(m,mul,blush=None,lips=None):
    t=m.node_tree
    for b in [x for x in t.nodes if x.type=="BSDF_PRINCIPLED"]:
        if not b.inputs["Base Color"].is_linked: continue
        out=b.inputs["Base Color"].links[0].from_socket
        v=t.nodes.new("ShaderNodeVectorMath"); v.operation="MULTIPLY"; v.inputs[1].default_value=mul; t.links.new(out,v.inputs[0]); out=v.outputs[0]
        for n,c in(("blush",blush),("lips",lips)):
            if c is None: continue
            a=t.nodes.new("ShaderNodeAttribute"); a.attribute_name=n; x=t.nodes.new("ShaderNodeMix"); x.data_type="RGBA"; x.blend_type="MIX"
            t.links.new(a.outputs["Fac"],x.inputs["Factor"]); t.links.new(out,x.inputs[6]); x.inputs[7].default_value=(*c,1); out=x.outputs[2]
        t.links.new(out,b.inputs["Base Color"])
def hair_look(o,name,hexc):
    m,t,b=newmat(name,hexc,.40); b.inputs["Specular IOR Level"].default_value=.42; b.inputs["Coat Weight"].default_value=.0
    o.data.materials.clear(); o.data.materials.append(m)
    for s_ in o.material_slots: s_.link="DATA"
    return m,t,b
def keyd(o,names):
    B=coords(o); w=np.zeros(len(B))
    for n in names:
        k=o.data.shape_keys.key_blocks[n]; a=np.empty(len(B)*3); k.data.foreach_get("co",a); w=np.maximum(w,np.linalg.norm(a.reshape(-1,3)-B,axis=1))
    return w/w.max()
def dark_hair(m,val):
    tint(m,"Base Color",.5,.62,val)
    for q in m.node_tree.nodes:
        if q.type=="BSDF_PRINCIPLED":
            i=q.inputs["Anisotropic"]
            for l in list(i.links): m.node_tree.links.remove(l)
            i.default_value=.15; i=q.inputs["Specular IOR Level"]
            for l in list(i.links): m.node_tree.links.remove(l)
            i.default_value=.35
