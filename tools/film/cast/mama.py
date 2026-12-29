s=openc("rain"); studio(s); rig=bpy.data.objects["RIG-rain"]; O=bpy.data.objects; col=bpy.data.collections["rain-geometry"]
for sk in [O["GEO-rain-head"].data.shape_keys]:
    for fc in sk.animation_data.drivers: print("DRV",fc.data_path,fc.driver.expression,[(v.type,[(t.bone_target,t.transform_type,t.data_path[:50]) for t in v.targets]) for v in fc.driver.variables][:3])
for n in("GEO-rain-jeans","GEO-rain-top","GEO-rain-scarf","GEO-rain-shoes","GEO-rain-hair_ponytail","GEO-rain-hairband","GEO-rain-body"):
    o=O[n]
    if o.animation_data: [o.driver_remove(f.data_path) for f in list(o.animation_data.drivers) if "hide" in f.data_path]
    o.hide_render=True
body=O["GEO-rain-body_nomask"]
if body.animation_data: [body.driver_remove(f.data_path) for f in list(body.animation_data.drivers) if "hide" in f.data_path]
body.hide_render=False; body.hide_viewport=False
if body.name not in col.objects: col.objects.link(body)
print("colls",[(c.name,c.hide_render,c.hide_viewport) for c in body.users_collection],body.animation_data and [f.data_path for f in body.animation_data.drivers])
for m in body.modifiers: m.show_render=True; m.show_viewport=True
print("body mods",[(m.name,m.type,m.show_render) for m in body.modifiers],"groups",len(body.vertex_groups))
# --- a fuller figure
P=coords(body); x,y,z=P.T; ax=np.abs(x)
tor=(1-ss(.12,.17,ax))*(1-ss(1.13,1.21,z))*ss(.55,.75,z)
wa=np.exp(-((z-1.02)/.09)**2)
d=np.zeros_like(P); f=tor*(.10+.24*wa)
d[:,0]=x*f; d[:,1]=(y+.02)*f*1.05
d[:,1]-=tor*wa*.012
arm=ss(.13,.18,ax)*(1-ss(.36,.52,ax)); d[:,1]+=(y-.008)*arm*.2; d[:,2]+=(z-1.244)*arm*.2
shift(body,d); P=coords(body)
# --- face: rounder, softer
h=O["GEO-rain-head"]; H=coords(h); rest_attr(h,H,'rest0'); x,y,z=H.T
lipw=ss(.72,.92,keyd(h,["LipsPuff_Upper","LipsPuff_Lower"]))*(np.abs(x)<.05)
front=ss(.02,-.06,y); chk=np.exp(-((z-1.405)/.040)**2)*front*np.exp(-((np.abs(x)-.070)/.045)**2)
d=np.zeros_like(H); d[:,0]=np.sign(x)*chk*.002; d[:,1]=-chk*.003; shift(h,d)
squash(h,(0,-.15,1.43),(.64,.94,.88),(.038,.05,.034),move=(0,.0,.0025))                 # small nose
squash(h,(0,-.14,1.388),(1.02,1.03,1.0),(.050,.06,.030),move=(0,-.001,.002))
H=coords(h); x,y,z=H.T; w=ss(1.455,1.365,z)*ss(.035,-.045,y)*ss(1.318,1.345,z); d=np.zeros_like(H); d[:,0]=-x*.10*w; shift(h,d)      # soft, a little rounder than the girls
squash(h,(0,-.12,1.335),(.90,1,.90),(.07,.09,.05),move=(0,0,.004))                       # small chin
squash(h,(.103,.0,1.452),(.72,.72,.72),(.075,.075,.085),True)                             # small ears
EY=[O[n] for n in("GEO-rain-eyes","GEO-rain-eye_cornea","GEO-rain-eye_dots","GEO-rain-eyelashes","GEO-rain-head","GEO-rain-eyebrows")]
eyes_bigger(EY,(.047,-.089,1.474),1.17,.043,.080)
l=O["GEO-rain-eyelashes"]; E=coords(l); ax=np.abs(E[:,0]); u=ss(.045,.085,ax); up_=ss(1.470,1.490,E[:,2]); d=np.zeros_like(E); d[:,0]=np.sign(E[:,0])*.0035*u*up_; d[:,2]=.0035*u*up_; d[:,1]=-.0015*up_; shift(l,d)
b=O["GEO-rain-eyebrows"]; B=coords(b); ax=np.abs(B[:,0]); order=np.argsort(B[:,0]); mid=np.interp(B[:,0],B[order][::12,0],np.convolve(np.pad(B[order,2],12,mode="edge"),np.ones(25)/25,"valid")[::12])
u=(ax-ax.min())/(np.ptp(ax)); d=np.zeros_like(B); d[:,2]=-(B[:,2]-mid)*(.60+.05*u)+.0095*(1-u)-.0035*u+.006*np.sin(np.pi*u)*.5+.003; d[:,0]=np.sign(B[:,0])*.003*(1-u); shift(b,d)
H=coords(h); x,y,z=H.T
attr(h,"blush",.42*np.exp(-((np.abs(x)-.070)/.024)**2-((z-1.415)/.019)**2)*front); attr(h,"lips",lipw*.40)
# --- colours
tint(bpy.data.materials["MAT-rain.eyes"],"Base Color",.995,1.15,.60,True)
tint(bpy.data.materials["MAT-rain.hair"],"Base Color",.5,.55,.34)
for n in("MAT-rain.body","MAT-rain.hands"): skin(bpy.data.materials[n],"#db9d78",.15,[("blush","#dc7460"),(lambda m:lipshape(m,1.3885,.0285,.0148,.0148),"#b23446")],keep=.42)
hr=O["GEO-rain-hair_main"]; hm,_,_=newmat("bun","#1a100c",.42,coat=.1); dark_hair(bpy.data.materials["MAT-rain.hair"],.40)
for n in("MAT-rain.eyebrows",): tint(bpy.data.materials[n],"Base Color",.5,.6,.5)
# --- bun, twisted like a coil
n,m=60,140; T=np.linspace(.001,np.pi-.001,n)[:,None]; F=np.linspace(0,2*np.pi,m,endpoint=False)[None]
r=1+.075*(np.abs(np.sin(2.5*(F+1.9*T)))-.5)+.012*np.sin(26*(F+1.9*T)); r=r*(1-.16*np.exp(-(T/.33)**2))
B=np.stack([np.sin(T)*np.cos(F)*r*.062,np.cos(T)*np.ones_like(F)*r*.044,np.sin(T)*np.sin(F)*r*.058],-1); B=B@np.array(Euler((-.12,0,0)).to_matrix()).T+V(0,.135,1.555)
bone_weight(grid("bun",B,hm,col,True),rig,"DEF-Head")
# --- a long plait over her right shoulder, with jasmine where it starts
import json
hp=hairmat("plait","#120b09","#3a2219"); tr0=BVHTree.FromPolygons([tuple(p) for p in P],[tuple(p.vertices) for p in body.data.polygons])
K=np.array([(-.030,.120,1.46),(-.085,.095,1.385),(-.118,.020,1.325),(-.122,-.070,1.255),(-.118,-.125,1.16),(-.116,-.140,1.05),(-.112,-.135,.955)]); q=np.r_[0,np.cumsum(np.linalg.norm(np.diff(K,axis=0),axis=1))]; q/=q[-1]; T=np.linspace(0,1,150); C=np.stack([np.interp(T,q,K[:,i]) for i in range(3)],1)
for _ in range(120): C[1:-1]=(C[:-2]+2*C[1:-1]+C[2:])/4
for _ in range(4):
    for i in range(12,150):
        c,nn,_i,ds=tr0.find_nearest(Vector(C[i]),.25)
        if c is not None:
            dd=(Vector(C[i])-c).dot(nn); C[i]+=np.array(nn)*max(0,.040-dd)
    for _k in range(6): C[1:-1]=(C[:-2]+2*C[1:-1]+C[2:])/4
Tn=np.gradient(C,axis=0); Tn/=np.linalg.norm(Tn,axis=1)[:,None]; o_=C-V(0,.01,0); o_[:,2]=0; o_-=Tn*(o_*Tn).sum(1)[:,None]; o_/=np.linalg.norm(o_,axis=1)[:,None]; sd_=np.cross(Tn,o_); r_=(.017*(1-.45*T**2))*(1-.6*ss(.93,1,T)); ph=2*np.pi*7.5*T
for j in range(3): a=ph+j*2*np.pi/3; lock(f"lock{j}",C+sd_*(np.sin(a)*r_*1.0)[:,None]+o_*(np.sin(2*a)*r_*.42)[:,None],r_*.86,hp,col,rig,None,j*1.3,thick=.78,chest="DEF-Spine3")
g=[]  # a string of jasmine round the bun
gm,_,_=newmat("gajra","#f7f0dc",.6,sss=.2)
for i in range(30):
    a=i/30*2*np.pi; c=V(.058*np.cos(a),.103+.004*(i%2),1.553+.055*np.sin(a))
    u,w=np.meshgrid(np.linspace(0,np.pi,7),np.linspace(0,2*np.pi,9)); g.append(grid(f"g{i}",np.stack([np.sin(u)*np.cos(w)*.0088,np.cos(u)*.007,np.sin(u)*np.sin(w)*.0088],-1)+c,gm,col))
for o in g: bone_weight(o,rig,"DEF-Head")
dg=bpy.context.evaluated_depsgraph_get()
hb=BVHTree.FromObject(h,dg)
bm,_,_=newmat("bindi","#8e1020",.45); c,nn,_,_=hb.ray_cast(Vector((0,-1,1.533)),Vector((0,1,0)))
u,w=np.meshgrid(np.linspace(0,np.pi/2,6),np.linspace(0,2*np.pi,24)); D=np.stack([np.sin(u)*np.cos(w)*.0058,-np.cos(u)*.0016,np.sin(u)*np.sin(w)*.0058],-1); q=np.array(Vector((0,-1,0)).rotation_difference(nn).to_matrix())
bone_weight(grid("bindi",D@q.T+np.array(c),bm,col),rig,"DEF-Forehead_2.M")
# --- blouse: the skin's own shape, a little out, cut in the shader
bl=body.copy(); bl.data=body.data.copy(); bl.name="blouse"; col.objects.link(bl)
N=np.empty(len(P)*3); body.data.vertices.foreach_get("normal",N); N=N.reshape(-1,3)
x,y,z=P.T; ax=np.abs(x); keep=(z>.95)&(ax<.30)
rest_attr(bl,P); shift(bl,N*(.0055+.004*ss(.15,.2,ax))[:,None])
import bmesh; bmm=bmesh.new(); bmm.from_mesh(bl.data); bmm.verts.ensure_lookup_table()
bmesh.ops.delete(bmm,geom=[v for v in bmm.verts if not keep[v.index]],context="VERTS"); bmm.to_mesh(bl.data); bmm.free()
bl.data.materials.clear(); mt,t,bs=newmat("blouse","#c07a10",.55,sheen=.05); bl.data.materials.append(mt)
for p in bl.data.polygons: p.material_index=0
def shader_cut(t,bs,expr_nodes): pass
nd,ln=t.nodes,t.links
def M(op,a,b=None,c=None,cl=False):
    n=nd.new("ShaderNodeMath"); n.operation=op; n.use_clamp=cl
    for i,v in enumerate((a,b,c)):
        if v is None: continue
        if isinstance(v,(int,float)): n.inputs[i].default_value=v
        else: ln.new(v,n.inputs[i])
    return n.outputs[0]
at=nd.new("ShaderNodeAttribute"); at.attribute_name="rest"; sp=nd.new("ShaderNodeSeparateXYZ"); ln.new(at.outputs["Vector"],sp.inputs[0]); X,Y,Z=sp.outputs
A=M("ABSOLUTE",X)
neck=M("SUBTRACT",M("ADD",1.185,M("MULTIPLY",M("POWER",M("DIVIDE",A,.088),2.6),.10)),Z)          # front scoop
neckb=M("SUBTRACT",M("ADD",1.215,M("MULTIPLY",M("POWER",M("DIVIDE",A,.085),2.6),.08)),Z)
fr=M("LESS_THAN",Y,-.012); nk=M("ADD",M("MULTIPLY",neck,fr),M("MULTIPLY",neckb,M("SUBTRACT",1,fr)))
nk=M("MAXIMUM",nk,M("SUBTRACT",A,.093))
slv=M("SUBTRACT",.262,A); dist=M("MINIMUM",M("MINIMUM",nk,slv),M("SUBTRACT",Z,1.02))
vis=M("GREATER_THAN",dist,0); gold=M("LESS_THAN",M("MINIMUM",M("MULTIPLY",nk,1.4),slv),.012)
tr=nd.new("ShaderNodeBsdfTransparent"); mx=nd.new("ShaderNodeMixShader"); ln.new(vis,mx.inputs[0]); ln.new(tr.outputs[0],mx.inputs[1]); ln.new(bs.outputs[0],mx.inputs[2])
ln.new(mx.outputs[0],[q for q in nd if q.type=="OUTPUT_MATERIAL"][0].inputs[0])
cm=nd.new("ShaderNodeMix"); cm.data_type="RGBA"; ln.new(gold,cm.inputs["Factor"]); cm.inputs[6].default_value=bs.inputs["Base Color"].default_value; cm.inputs[7].default_value=(.75,.42,.08,1); ln.new(cm.outputs[2],bs.inputs["Base Color"]); ln.new(M("MULTIPLY",gold,.75),bs.inputs["Metallic"])
# --- saree cloth, with a gold border
def saree(name,edge):
    mt,t,bs=newmat(name,"#93093a",.5,sheen=.08)
    nd,ln=t.nodes,t.links; at=nd.new("ShaderNodeAttribute"); at.attribute_name="cloth"; sp=nd.new("ShaderNodeSeparateXYZ"); ln.new(at.outputs["Vector"],sp.inputs[0])
    def M(op,a,b=None):
        n=nd.new("ShaderNodeMath"); n.operation=op
        for i,v in enumerate((a,b)):
            if v is None: continue
            if isinstance(v,(int,float)): n.inputs[i].default_value=v
            else: ln.new(v,n.inputs[i])
        return n.outputs[0]
    u,v=sp.outputs[0],sp.outputs[1]        # metres along and across the cloth; v is distance from the bordered edge
    band=M("LESS_THAN",v,edge); line=M("MULTIPLY",M("GREATER_THAN",v,edge+.006),M("LESS_THAN",v,edge+.010))
    if name=="pallu": band=M("MAXIMUM",band,M("LESS_THAN",sp.outputs[0],.05))
    # small woven dots
    du=M("SUBTRACT",M("FRACT",M("MULTIPLY",u,22)),.5); dv=M("SUBTRACT",M("FRACT",M("MULTIPLY",v,22)),.5)
    dot=M("LESS_THAN",M("ADD",M("MULTIPLY",du,du),M("MULTIPLY",dv,dv)),.009)
    dot=M("MULTIPLY",dot,M("GREATER_THAN",v,edge+.022))
    g=M("MAXIMUM",M("MAXIMUM",band,line),dot)
    cm=nd.new("ShaderNodeMix"); cm.data_type="RGBA"; ln.new(g,cm.inputs["Factor"]); cm.inputs[6].default_value=bs.inputs["Base Color"].default_value; cm.inputs[7].default_value=(.72,.38,.07,1)
    ln.new(cm.outputs[2],bs.inputs["Base Color"]); ln.new(M("MULTIPLY",g,.7),bs.inputs["Metallic"])
    return mt
tree=BVHTree.FromPolygons([tuple(p) for p in P],[tuple(p.vertices) for p in body.data.polygons])
def outline(z,th):
    """How far the figure reaches at height z towards angle th (0 = her left, -90° = front). Legs count as one shape."""
    o=Vector((0,-.012,z)); dr=Vector((math.cos(th),math.sin(th),0)); best=0; st=Vector(o)
    pt=Vector(o)+dr*.6; hit=tree.ray_cast(pt,-dr,.6)
    return .6-hit[3] if hit[0] else .05
nz,nt=90,360; th=np.linspace(0,2*np.pi,nt,endpoint=False); zs=np.linspace(.985,.018,nz); R=np.zeros((nz,nt))
hip=np.array([max(outline(z,a) for z in np.linspace(.76,.90,8)) for a in th[::6]]); 
def smooth(a,k): 
    for _ in range(k): a=(np.roll(a,1)+a*2+np.roll(a,-1))/4
    return a
hip=np.interp(np.arange(nt),np.arange(0,nt+1,6),np.r_[smooth(hip,6),smooth(hip,6)[0]])
fd=np.angle(np.exp(1j*(th+np.pi/2-.12)))            # around the front pleats, a touch to her left
for i,zz in enumerate(zs):
    o=np.array([outline(zz,a) for a in th[::6]]) if zz>.80 else None
    base=hip.copy()
    if o is not None: 
        o=smooth(o,5); base=np.minimum(hip,np.interp(np.arange(nt),np.arange(0,nt+1,6),np.r_[o,o[0]])) if zz>.86 else hip
        base=base if zz>.86 else hip
    dn=ss(.9,.02,zz); fl=1+.10*dn
    pl=np.exp(-(fd/.42)**4)*ss(.99,.80,zz); w=np.abs(((fd/.105)%1)*2-1)
    fold=pl*(w**.8-.3)*(.010+.016*dn)+(1-pl)*dn*(.009*np.sin(5*th+1+.8*zz*3)+.006*np.sin(9*th+2.2*zz))
    drape=(1-pl)*ss(.95,.5,zz)*(1-ss(.5,.1,zz))*.004*np.sin(26*(zz+.22*np.sin(th+.6)))
    R[i]=base*fl+.0025+.0095*ss(.985,.945,zz)+fold+drape
for _ in range(3): R[1:-1]=(R[:-2]+2*R[1:-1]+R[2:])/4
S=np.stack([R*np.cos(th),-.012+R*np.sin(th),np.repeat(zs[:,None],nt,1)],-1)
arc=np.broadcast_to(th*.2,(nz,nt)); sk=grid("skirt",S,saree("saree",.035),col,True,np.stack([arc,np.repeat((zs-zs[-1])[:,None],nt,1)],-1))
copy_weights(sk,body,rig)
# --- pallu: across the front, over her left shoulder, hanging behind
key=np.array([[-.165,.02,.955],[-.115,-.13,.985],[-.03,-.17,1.06],[.045,-.16,1.15],[.078,-.09,1.245],[.082,-.005,1.30],[.085,.075,1.24],[.09,.105,1.08],[.095,.115,.90],[.10,.12,.70]])
wid=np.array([.10,.115,.125,.105,.075,.066,.08,.10,.12,.13])
nu,nv=200,72; tt=np.linspace(0,1,nu); seg=np.r_[0,np.cumsum(np.linalg.norm(np.diff(key,axis=0),axis=1))]; L=seg[-1]; seg/=L
def cr(k,t):
    out=np.zeros((len(t),)+k.shape[1:]); 
    for q,a in enumerate(t):
        i=min(np.searchsorted(seg,a,side="right")-1,len(k)-2); i=max(i,0); f=(a-seg[i])/(seg[i+1]-seg[i]); p=[k[max(i-1,0)],k[i],k[i+1],k[min(i+2,len(k)-1)]]
        out[q]=.5*(2*p[1]+(p[2]-p[0])*f+(2*p[0]-5*p[1]+4*p[2]-p[3])*f*f+(3*p[1]-p[0]-3*p[2]+p[3])*f**3)
    return out
C=cr(key,tt); Wd=cr(wid[:,None],tt)[:,0]; Tn=np.gradient(C,axis=0); Tn/=np.linalg.norm(Tn,axis=1)[:,None]
ctr=np.stack([C[:,0]*.35,np.full(nu,-.01),np.minimum(C[:,2],1.2)],1); Nn=C-ctr; Nn-=Tn*(Nn*Tn).sum(1)[:,None]; Nn/=np.linalg.norm(Nn,axis=1)[:,None]
Sd=np.cross(Tn,Nn); vv=np.linspace(-1,1,nv)
Q=C[:,None]+Sd[:,None]*(Wd[:,None]*vv[None])[...,None]
free=ss(.68,.80,tt)
for _ in range(40):          # settle: smooth, then push off the body
    Q[1:-1,1:-1]=(Q[:-2,1:-1]+Q[2:,1:-1]+Q[1:-1,:-2]+Q[1:-1,2:])/4
    Q[1:-1,[0,-1]]=(Q[:-2,[0,-1]]+2*Q[1:-1,[0,-1]]+Q[2:,[0,-1]])/4
    for i in range(nu):
        for j in range(0,nv,1):
            if (i+j+_)%2 and _<38: continue
            c,nn,_i,ds=tree.find_nearest(Vector(Q[i,j]),.2)
            if c is None: continue
            dd=(Vector(Q[i,j])-c).dot(nn); off=.017
            if free[i]<.5 or dd<off: Q[i,j]+=np.array(nn)*((off-dd)*(1 if dd<off else .6))
for k in range(7):
    Q[1:-1,1:-1]=(Q[:-2,1:-1]+Q[2:,1:-1]+Q[1:-1,:-2]+Q[1:-1,2:]+2*Q[1:-1,1:-1])/6
    Q[1:-1,[0,-1]]=(Q[:-2,[0,-1]]+2*Q[1:-1,[0,-1]]+Q[2:,[0,-1]])/4
print("skirt under pallu ok",Q.min((0,1)),Q.max((0,1)))
nrm=np.cross(np.gradient(Q,axis=0),np.gradient(Q,axis=1)); nrm/=np.linalg.norm(nrm,axis=2)[...,None]+1e-9
if (nrm[60,36]*V(0,-1,0)).sum()<0: nrm=-nrm
amp=(.0035+.0045*np.exp(-((tt-.52)/.16)**2)+.006*free)[:,None]; ph=(vv[None]*(5.2*np.pi)+.7*np.sin(tt*5)[:,None])
Q+=nrm*(amp*np.sin(ph)+.004*np.sin(vv*3+tt[:,None]*9)*free[:,None])[...,None]
uv=np.stack([np.repeat(((1-tt)*L)[:,None],nv,1),(1-np.abs(vv[None]))*Wd[:,None]*1.0],-1)
pa=grid("pallu",Q,saree("pallu",.014),col,False,uv); so=pa.modifiers.new("s","SOLIDIFY"); so.thickness=.0025; copy_weights(pa,body,rig)
# --- gold
gd,_,_=newmat("gold","#e0a83c",.25,metal=1); rd,_,_=newmat("glass","#b01338",.15,coat=.6)
def ring(name,c,axis,R0,r0,mt,bone,sq=1):
    a=np.linspace(0,2*np.pi,48,endpoint=False)[:,None]; b=np.linspace(0,2*np.pi,10,endpoint=False)[None]
    P0=np.stack([(R0+r0*np.cos(b))*np.cos(a),(R0+r0*np.cos(b))*np.sin(a)*sq,r0*np.sin(b)*np.ones_like(a)],-1); q=np.array(Vector((0,0,1)).rotation_difference(Vector(axis)).to_matrix())
    G=P0@q.T+np.array(c); G=np.concatenate([G,G[:1]],0); bone_weight(grid(name,G,mt,col,True),rig,bone)
print("wrist bones",[b.name for b in rig.data.bones if b.use_deform and "orearm" in b.name])
for sd,sg in(("L",1),("R",-1)):
    wr=np.array(rig.data.bones["FK-Hand."+sd].head_local); fa=np.array(rig.data.bones["FK-Forearm."+sd].head_local); dv=(fa-wr)/np.linalg.norm(fa-wr)
    bn=[b.name for b in rig.data.bones if b.use_deform and "orearm" in b.name and b.name.endswith("."+sd)][-1]
    sel=P[(np.abs(P[:,0]-(wr+dv*.03)[0])<.012)]; c0=sel.mean(0); r=np.sqrt(((sel-c0)[:,1:]**2).sum(1)).max()
    for i in range(6): ring(f"bangle{sd}{i}",wr*0+[wr[0]+dv[0]*(.018+i*.0072),c0[1],c0[2]-.001*(i%2)],dv,r+.0045,.0024 if i in(0,5) else .0019,gd if i in(0,5,3) else rd,bn)
hx=coords(h); 
for sd,sg in(("L",1),("R",-1)):
    e=hx[(hx[:,0]*sg>.10)&(hx[:,2]<1.46)&(hx[:,2]>1.39)]; lo=e[np.argmin(e[:,2])]; print("lobe",lo)
    u,w=np.meshgrid(np.linspace(0,np.pi,12),np.linspace(0,2*np.pi,20)); q=np.stack([np.sin(u)*np.cos(w)*.0075,np.sin(u)*np.sin(w)*.0075,np.cos(u)*.0075],-1)
    bone_weight(grid("ear"+sd,q+lo+V(sg*.004,-.004,-.002),gd,col),rig,"DEF-Head")
    prof=np.array([[.002,0],[.006,-.004],[.0115,-.013],[.0125,-.016],[.010,-.0165]]); a=np.linspace(0,2*np.pi,25); J=np.stack([prof[:,0][:,None]*np.cos(a),prof[:,0][:,None]*np.sin(a),np.repeat(prof[:,1][:,None],25,1)],-1)
    bone_weight(grid("jh"+sd,J+lo+V(sg*.004,-.004,-.010),gd,col),rig,"DEF-Head")
# necklace: a fine gold chain with black beads and a pendant, following the skin
nm,_,_=newmat("bead","#120c0a",.3); T2=tree
tree=BVHTree.FromPolygons([tuple(p) for p in coords(body)],[tuple(p.vertices) for p in body.data.polygons])
bone="FK-Chest"; dbs=[b.name for b in rig.data.bones if b.use_deform and ("hest" in b.name or "ib" in b.name)]; print("chest bones",dbs); 
def chain(name,drop,r0,mts,n=110):
    out=[]
    for i in range(n):
        a=2*math.pi*i/n; f=(1-math.cos(a))/2   # 0 behind, 1 in front
        p=Vector((.062*math.sin(a),.02-.09*f*1.2+.02*(1-f),1.292-drop*f**1.6)); c,nn,_,_=tree.find_nearest(p); p=c+nn*(r0*.8)
        u,w=np.meshgrid(np.linspace(0,np.pi,6),np.linspace(0,2*np.pi,9)); out.append((np.stack([np.sin(u)*np.cos(w),np.sin(u)*np.sin(w),np.cos(u)],-1)*r0+np.array(p),mts[i%len(mts)]))
    for q,m in out: o=grid(name,q,m,col); copy_weights(o,body,rig)
    return out[n//2][0].reshape(-1,3).mean(0)
chain("choker",-.002,.0034,[gd]); e=chain("mangal",.085,.0030,[nm,nm,gd])
u,w=np.meshgrid(np.linspace(0,np.pi,10),np.linspace(0,2*np.pi,18))
for sg in(-1,1): o=grid("pend",np.stack([np.sin(u)*np.cos(w)*.0085,np.sin(u)*np.sin(w)*.004,np.cos(u)*.0085],-1)+e+V(sg*.0085,-.003,-.009),gd,col); copy_weights(o,body,rig)
NAME="mummy_fair"
if "save" in ARGS: bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath="/cast/mummy_fair.blend",copy=True,compress=True)
show("mummy")
