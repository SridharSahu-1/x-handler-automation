"""Shared looks for the new cast: skin tone, make-up, long hair, fitted clothes."""
import json
def lin(h): return tuple((c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4) for c in [int(h[i:i+2],16)/255 for i in(1,3,5)])
def skin(m,tone,mean,masks,keep=.55,rough=.02):
    """Sets the skin to `tone`, keeping the painted detail; masks are (attribute, colour)."""
    t=m.node_tree; nd,ln=t.nodes,t.links
    for b in [x for x in nd if x.type=="BSDF_PRINCIPLED"]:
        i=b.inputs["Base Color"]
        if i.is_linked:
            src=i.links[0].from_socket; v=nd.new("ShaderNodeRGBToBW"); ln.new(src,v.inputs[0]); w0=nd.new("ShaderNodeMath"); w0.operation="MULTIPLY"; w0.inputs[1].default_value=keep/mean; ln.new(v.outputs[0],w0.inputs[0]); p=nd.new("ShaderNodeCombineXYZ"); [ln.new(w0.outputs[0],p.inputs[k]) for k in range(3)]
            q=nd.new("ShaderNodeVectorMath"); q.operation="ADD"; q.inputs[1].default_value=(1-keep,)*3; ln.new(p.outputs[0],q.inputs[0])
            cl=nd.new("ShaderNodeVectorMath"); cl.operation="MINIMUM"; cl.inputs[1].default_value=(1.18,1.18,1.18); ln.new(q.outputs[0],cl.inputs[0])
            w=nd.new("ShaderNodeVectorMath"); w.operation="MULTIPLY"; w.inputs[1].default_value=lin(tone); ln.new(cl.outputs[0],w.inputs[0]); out=w.outputs[0]
        else: r=nd.new("ShaderNodeRGB"); r.outputs[0].default_value=(*lin(tone),1); out=r.outputs[0]
        for n,c in masks:
            k=1
            if callable(n): f_=n(m); mm=nd.new("ShaderNodeMath"); mm.operation="MULTIPLY"; mm.inputs[1].default_value=.86; ln.new(f_,mm.inputs[0]); fac=mm.outputs[0]
            else: a=nd.new("ShaderNodeAttribute"); a.attribute_name=n; fac=a.outputs["Fac"]
            x=nd.new("ShaderNodeMix"); x.data_type="RGBA"; ln.new(fac,x.inputs["Factor"]); ln.new(out,x.inputs[6]); x.inputs[7].default_value=(*lin(c),1); out=x.outputs[2]
        ln.new(out,i)
def mean_col(m):
    """Average colour feeding the skin, read from its image."""
    for n in m.node_tree.nodes:
        if n.type=="TEX_IMAGE" and n.image and any(w in n.image.name.lower() for w in("diff","col","albedo","base")):
            px=np.array(n.image.pixels[:]).reshape(-1,4)[::41]; px=px[px[:,3]>.5][:,:3]; px=px[px.max(1)>.05]; c=np.median(px,0); print("img",m.name,n.image.name,c.round(3),n.image.colorspace_settings.name)
            return tuple(np.where(c<.04045,c/12.92,((c+.055)/1.055)**2.4)) if n.image.colorspace_settings.name!="Linear" else tuple(c)
    print("no image",m.name,[(n.type,getattr(n,"image",None)) for n in m.node_tree.nodes][:20]); return None
def hairmat(name,dark,light,rough=.36):
    m,t,b=newmat(name,dark,rough+.12); nd,ln=t.nodes,t.links; b.inputs["Specular IOR Level"].default_value=.45; b.inputs["Anisotropic"].default_value=.5
    a=nd.new("ShaderNodeAttribute"); a.attribute_name="cloth"; mp=nd.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value=(3,60,1); ln.new(a.outputs["Vector"],mp.inputs[0]); n=nd.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value=2; n.inputs["Detail"].default_value=4; ln.new(mp.outputs[0],n.inputs[0])
    x=nd.new("ShaderNodeMix"); x.data_type="RGBA"; r=nd.new("ShaderNodeMapRange"); r.inputs[1].default_value=.38; r.inputs[2].default_value=.68; ln.new(n.outputs[0],r.inputs[0]); ln.new(r.outputs[0],x.inputs["Factor"]); x.inputs[6].default_value=(*lin(dark),1); x.inputs[7].default_value=(*lin(light),1); ln.new(x.outputs[2],b.inputs["Base Color"])
    bp=nd.new("ShaderNodeBump"); bp.inputs["Strength"].default_value=.25; bp.inputs["Distance"].default_value=.002; ln.new(n.outputs[0],bp.inputs["Height"]); ln.new(bp.outputs[0],b.inputs["Normal"]); return m
def lock(name,C,W,mat,coll,rig,tree,seed,thick=.42,head="DEF-Head",chest=None,zmix=(1.27,1.40)):
    """One lock of hair along the points C, W wide, pushed clear of the body."""
    n=len(C); T=np.linspace(0,1,n); P=C.copy()
    if tree:
        for _ in range(3):
            for i in range(3,n):
                c,nn,_i,ds=tree.find_nearest(Vector(P[i]),.2)
                if c is None: continue
                dd=(Vector(P[i])-c).dot(nn); off=.012+W[i]*thick
                if dd<off: P[i]+=np.array(nn)*(off-dd)
            P[1:-1]=(P[:-2]+2*P[1:-1]+P[2:])/4
    t=np.gradient(P,axis=0); t/=np.linalg.norm(t,axis=1)[:,None]; ctr=np.array([0,.01,0]); o=P-ctr; o[:,2]=0; o-=t*(o*t).sum(1)[:,None]; o/=np.linalg.norm(o,axis=1)[:,None]+1e-9; sd=np.cross(t,o)
    m=20; a=np.linspace(0,2*np.pi,m,endpoint=False); rr=1+.10*np.sin(5*a+seed)+.05*np.sin(9*a+2*seed)
    G=P[:,None]+(sd[:,None]*(np.cos(a)*rr)[None,:,None]+o[:,None]*(np.sin(a)*rr*thick)[None,:,None])*W[:,None,None]
    uv=np.stack([np.repeat(T[:,None]*.5+seed,m,1),np.repeat((np.abs(np.linspace(-1,1,m))*.05)[None],n,0)+seed*.37],-1)
    ob=grid(name,G,mat,coll,True,uv); z=G.reshape(-1,3)[:,2]; w=ss(*zmix,z)
    gh=ob.vertex_groups.new(name=head); gc=ob.vertex_groups.new(name=chest)
    for i,v in enumerate(w): gh.add([i],float(v),"REPLACE"); gc.add([i],float(1-v),"REPLACE")
    md=ob.modifiers.new("a","ARMATURE"); md.object=rig; ob.parent=rig; return ob
def cut(o,col_,parts,trim=None,rough=.55,sheen=.1,sparkle=0):
    """Cloth cut out of a skin copy. parts: python text using the nodes X,Y,Z,A and F(…); positive = cloth is there."""
    mt,t,bs=newmat(o.name,col_,rough,sheen=sheen); o.data.materials.clear(); o.data.materials.append(mt); nd,ln=t.nodes,t.links
    class N:
        def __init__(s,k): s.k=k
        def op(s,o_,f,r=False):
            n=nd.new("ShaderNodeMath"); n.operation=f; x=(o_,s) if r else (s,o_)
            for i,v in enumerate(x):
                if isinstance(v,N): ln.new(v.k,n.inputs[i])
                elif v is not None: n.inputs[i].default_value=v
            return N(n.outputs[0])
        def __add__(s,o_): return s.op(o_,"ADD")
        __radd__=__add__
        def __sub__(s,o_): return s.op(o_,"SUBTRACT")
        def __rsub__(s,o_): return s.op(o_,"SUBTRACT",True)
        def __mul__(s,o_): return s.op(o_,"MULTIPLY")
        __rmul__=__mul__
        def __pow__(s,o_): return s.op(o_,"POWER")
        def __gt__(s,o_): return s.op(o_,"GREATER_THAN")
        def __lt__(s,o_): return s.op(o_,"LESS_THAN")
        def __abs__(s): return s.op(None,"ABSOLUTE")
    mn=lambda a,b:a.op(b,"MINIMUM"); mxx=lambda a,b:a.op(b,"MAXIMUM")
    at=nd.new("ShaderNodeAttribute"); at.attribute_name="rest"; sp=nd.new("ShaderNodeSeparateXYZ"); ln.new(at.outputs["Vector"],sp.inputs[0]); X,Y,Z=[N(q) for q in sp.outputs]; A=abs(X)
    dist=eval(parts,dict(X=X,Y=Y,Z=Z,A=A,mn=mn,mx=mxx,abs=abs)); vis=dist>0
    tr=nd.new("ShaderNodeBsdfTransparent"); mx=nd.new("ShaderNodeMixShader"); ln.new(vis.k,mx.inputs[0]); ln.new(tr.outputs[0],mx.inputs[1]); ln.new(bs.outputs[0],mx.inputs[2]); ln.new(mx.outputs[0],[q for q in nd if q.type=="OUTPUT_MATERIAL"][0].inputs[0])
    if trim:
        g=dist<trim[1]; cm=nd.new("ShaderNodeMix"); cm.data_type="RGBA"; ln.new(g.k,cm.inputs["Factor"]); cm.inputs[6].default_value=bs.inputs["Base Color"].default_value; cm.inputs[7].default_value=(*lin(trim[0]),1); ln.new(cm.outputs[2],bs.inputs["Base Color"])
        if trim[2]: ln.new((g*.8).k,bs.inputs["Metallic"])
    if sparkle:
        v=nd.new("ShaderNodeTexVoronoi"); v.inputs["Scale"].default_value=420; ln.new(at.outputs["Vector"],v.inputs["Vector"]); bp=nd.new("ShaderNodeBump"); bp.inputs["Strength"].default_value=sparkle; bp.inputs["Distance"].default_value=.002; ln.new(v.outputs["Distance"],bp.inputs["Height"]); ln.new(bp.outputs[0],bs.inputs["Normal"]); bs.inputs["Metallic"].default_value=.55; bs.inputs["Roughness"].default_value=.32
    return mt
def sample(o,img):
    """Colour of an image at every corner point of the mesh."""
    me=o.data; w,hh=img.size; px=np.array(img.pixels[:],np.float32).reshape(hh,w,4); uv=np.empty(len(me.loops)*2); me.uv_layers.active.data.foreach_get("uv",uv); uv=uv.reshape(-1,2)%1; vi=np.empty(len(me.loops),int); me.loops.foreach_get("vertex_index",vi)
    c=px[np.clip((uv[:,1]*hh).astype(int),0,hh-1),np.clip((uv[:,0]*w).astype(int),0,w-1),:3]; out=np.zeros((len(me.vertices),3)); out[vi]=c; return out
def recol(m,dark,light,lo=.02,hi=.16):
    """Repaints a textured hair material between two colours."""
    t=m.node_tree; nd,ln=t.nodes,t.links
    for b in [x for x in nd if x.type=="BSDF_PRINCIPLED"]:
        i=b.inputs["Base Color"]
        if not i.is_linked: i.default_value=(*lin(dark),1); continue
        bw=nd.new("ShaderNodeRGBToBW"); ln.new(i.links[0].from_socket,bw.inputs[0]); r=nd.new("ShaderNodeMapRange"); r.inputs[1].default_value=lo; r.inputs[2].default_value=hi; ln.new(bw.outputs[0],r.inputs[0]); x=nd.new("ShaderNodeMix"); x.data_type="RGBA"; ln.new(r.outputs[0],x.inputs["Factor"]); x.inputs[6].default_value=(*lin(dark),1); x.inputs[7].default_value=(*lin(light),1); ln.new(x.outputs[2],i)
        for k,v in(("Specular IOR Level",.4),("Anisotropic",.2)):
            for l in list(b.inputs[k].links): ln.remove(l)
            b.inputs[k].default_value=v
def lipshape(m,cz,hw,up_h,lo_h,soft=.16):
    """A crisp lip shape drawn from the untouched face position (attribute rest0)."""
    nd,ln=m.node_tree.nodes,m.node_tree.links; a=nd.new("ShaderNodeAttribute"); a.attribute_name="rest0"; sp=nd.new("ShaderNodeSeparateXYZ"); ln.new(a.outputs["Vector"],sp.inputs[0])
    def M(op,x,y=None,c=None):
        n=nd.new("ShaderNodeMath"); n.operation=op
        for i,v in enumerate((x,y,c)):
            if isinstance(v,(int,float)): n.inputs[i].default_value=v
            elif v is not None: ln.new(v,n.inputs[i])
        return n.outputs[0]
    X,Y,Z=sp.outputs; dz=M("SUBTRACT",Z,cz); up_=M("GREATER_THAN",dz,0); hgt=M("ADD",lo_h,M("MULTIPLY",up_,up_h-lo_h)); bow=M("MULTIPLY",up_,M("MULTIPLY",.0022,M("EXPONENT",M("MULTIPLY",-1,M("POWER",M("DIVIDE",X,.0045),2))))); hgt=M("SUBTRACT",hgt,bow)
    r=M("ADD",M("POWER",M("ABSOLUTE",M("DIVIDE",X,hw)),2.0),M("POWER",M("ABSOLUTE",M("DIVIDE",dz,hgt)),1.7)); q=nd.new("ShaderNodeMapRange"); q.interpolation_type="SMOOTHSTEP"; q.inputs[1].default_value=1+soft; q.inputs[2].default_value=1-soft; ln.new(r,q.inputs[0]); return M("MULTIPLY",q.outputs[0],M("LESS_THAN",Y,-.11))
def soften(o,sel,it=10,k=.5):
    P=coords(o); e=np.empty(len(o.data.edges)*2,int); o.data.edges.foreach_get("vertices",e); e=e.reshape(-1,2); Q=P.copy(); c=np.bincount(e.ravel(),minlength=len(P))[:,None]; w=sel(P)[:,None]*k
    for _ in range(it): S=np.zeros_like(Q); np.add.at(S,e[:,0],Q[e[:,1]]); np.add.at(S,e[:,1],Q[e[:,0]]); Q=Q*(1-w)+S/np.maximum(c,1)*w
    shift(o,Q-P)
