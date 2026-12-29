"""One of the girls. ARGS = name[|save]"""
NAME=ARGS.split("|")[0]
LOOK=dict(
 riya=dict(tone="#dd9f7c",lips="#c4505a",blush="#e07a63",hair=("#331a0e","#8a4a22"),style="half",eye=(.995,1.15,.70),outfit="kurti"),
 naina=dict(tone="#e0a583",lips="#a80f22",blush="#dd6f60",hair=("#17100e","#4a2a20"),style="sweep",eye=(.995,1.15,.50),outfit="gown"),
 simran=dict(tone="#da9a74",lips="#b83a4c",blush="#db7460",hair=("#2a140b","#6b3617"),style="pony",eye=(.995,1.15,.62),outfit="lehenga"))[NAME]
s=openc("rain"); studio(s); rig=bpy.data.objects["RIG-rain"]; O=bpy.data.objects; col=bpy.data.collections["rain-geometry"]
def hide(*N):
    for n in N:
        o=O[n]
        if o.animation_data: [o.driver_remove(f.data_path) for f in list(o.animation_data.drivers) if "hide" in f.data_path]
        o.hide_render=True
casual=LOOK["outfit"]=="kurti"      # jeans and shoes stay on under the kurti
if casual: hide("GEO-rain-top")
hide("GEO-rain-scarf","GEO-rain-hair_ponytail","GEO-rain-hairband")
body=O["GEO-rain-body" if casual else "GEO-rain-body_nomask"]; bn=O["GEO-rain-body_nomask"]
if not casual:
    hide("GEO-rain-jeans","GEO-rain-top","GEO-rain-shoes","GEO-rain-body")
    if body.animation_data: [body.driver_remove(f.data_path) for f in list(body.animation_data.drivers) if "hide" in f.data_path]
    body.hide_render=False; body.hide_viewport=False
    if body.name not in col.objects: col.objects.link(body)
    for m in body.modifiers: m.show_render=True; m.show_viewport=True
# --- figure: neat waist, soft hips; the same change to skin and clothes so nothing pokes through
def figure(P):
    x,y,z=P.T; ax=np.abs(x); t=1-ss(.13,.19,ax)*ss(1.12,1.2,z); wa=np.exp(-((z-1.045)/.062)**2); hp=np.exp(-((z-.845)/.085)**2)*(ax<.2); d=np.zeros_like(P)
    d[:,0]=x*t*(-.10*wa+.055*hp); d[:,1]=(y+.01)*t*(-.07*wa+.035*hp); return d
for n in("GEO-rain-body","GEO-rain-body_nomask","GEO-rain-jeans","GEO-rain-top"): shift(O[n],figure(coords(O[n])))
P=coords(bn)
# --- face
h=O["GEO-rain-head"]; H=coords(h); x,y,z=H.T; front=ss(.02,-.06,y)
lipw=ss(.72,.92,keyd(h,["LipsPuff_Upper","LipsPuff_Lower"]))*(np.abs(x)<.05)
rest_attr(h,H,"rest0")
squash(h,(0,-.15,1.43),(.62,.94,.90),(.038,.05,.034),move=(0,.0,.0025))                 # small, neat nose
squash(h,(0,-.14,1.388),(1.06,1.05,1.04),(.050,.06,.030),move=(0,-.001,.002))             # fuller lips
H=coords(h); x,y,z=H.T; w=ss(1.455,1.365,z)*ss(.035,-.045,y)*ss(1.318,1.345,z); d=np.zeros_like(H); d[:,0]=-x*.17*w; d[:,2]=.004*w*ss(1.37,1.335,z); shift(h,d)   # cheeks taper to a soft chin
squash(h,(.103,.0,1.452),(.68,.68,.68),(.075,.075,.085),True)
EY=[O[n] for n in("GEO-rain-eyes","GEO-rain-eye_cornea","GEO-rain-eye_dots","GEO-rain-eyelashes","GEO-rain-head","GEO-rain-eyebrows")]
eyes_bigger(EY,(.047,-.089,1.474),1.17,.043,.080)
l=O["GEO-rain-eyelashes"]; E=coords(l); ax=np.abs(E[:,0]); u=ss(.045,.085,ax); up_=ss(1.470,1.490,E[:,2]); d=np.zeros_like(E); d[:,0]=np.sign(E[:,0])*.0035*u*up_; d[:,2]=.0035*u*up_; d[:,1]=-.0015*up_; shift(l,d)
b=O["GEO-rain-eyebrows"]; B=coords(b); ax=np.abs(B[:,0]); order=np.argsort(B[:,0]); mid=np.interp(B[:,0],B[order][::12,0],np.convolve(np.pad(B[order,2],12,mode="edge"),np.ones(25)/25,"valid")[::12])
u=(ax-ax.min())/np.ptp(ax); d=np.zeros_like(B); d[:,2]=-(B[:,2]-mid)*(.48+.15*u)+.004*np.sin(np.pi*np.clip(u*1.15,0,1))-.004*u+.0085*(1-u)+.003; shift(b,d)
H=coords(h); x,y,z=H.T; front=ss(.02,-.06,y)
attr(h,"blush",.38*np.exp(-((np.abs(x)-.072)/.026)**2-((z-1.418)/.020)**2)*front)
r_=np.sqrt(((np.abs(x)-.047)/.036)**2+((z-1.492)/.017)**2); attr(h,"shadow",.45*(1-ss(.55,1.15,r_))*front*(z>1.478))
for n in("MAT-rain.body","MAT-rain.hands"): skin(bpy.data.materials[n],LOOK["tone"],.15,[("blush",LOOK["blush"]),("shadow","#8a4a3c"),(lambda m:lipshape(m,1.3885,.0285,.0150,.0150),LOOK["lips"])],keep=.45)
tint(bpy.data.materials["MAT-rain.eyes"],"Base Color",*LOOK["eye"],True); tint(bpy.data.materials["MAT-rain.eyebrows"],"Base Color",.5,.7,.42)
# --- hair
dk,lt=LOOK["hair"]; hm=hairmat("hair",dk,lt); mh=bpy.data.materials["MAT-rain.hair"]; recol(mh,dk,lt)
arm=[g.name for g in bn.vertex_groups if g.name in {b.name for b in rig.data.bones if b.use_deform} and not any(w in g.name for w in("arm","and","ndex","iddle","ing","inky","humb","high","hin","oot","oe","nee"))]; print("trunk",arm)
W={g:0 for g in arm}
for v in bn.data.vertices:
    if v.co.z>1.13 and v.co.z<1.24 and abs(v.co.x)<.07:
        for g in v.groups:
            nme=bn.vertex_groups[g.group].name
            if nme in W: W[nme]+=g.weight
chest=max(W,key=W.get); print("chest bone",chest)
cap=O["GEO-rain-hair_main"]; pts=[];pol=[]
for o in(bn,h,cap): k=len(pts); pts+=[tuple(p) for p in coords(o)]; pol+=[tuple(k+i for i in p.vertices) for p in o.data.polygons]
tree=BVHTree.FromPolygons(pts,pol); R=np.random.RandomState(4)
def smoothpath(K,n=46):
    K=np.array(K,float); t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(K,axis=0),axis=1))]; t/=t[-1]; q=np.linspace(0,1,n); C=np.stack([np.interp(q,t,K[:,i]) for i in range(3)],1)
    for _ in range(14): C[1:-1]=(C[:-2]+C[1:-1]*2+C[2:])/4
    return C
def tress(i,K,w0,wave=.010,fr=2.6,ph=0):
    C=smoothpath(K); T=np.linspace(0,1,len(C)); g=wave*ss(.25,.7,T); a=2*np.pi*fr*T+ph; C[:,0]+=g*np.sin(a); C[:,1]+=g*.6*np.cos(a); w=w0*(.60+.40*ss(0,.25,T))*(1-.90*ss(.72,1.0,T)**1.4); lock(f"lock{i}",C,w,hm,col,rig,tree,i*1.7,chest=chest)
st=LOOK["style"]; k=0
def unitv(v): return v/np.linalg.norm(v)
def crown(p0,p1,n=7):
    a,b=unitv(np.array(p0,float)),unitv(np.array(p1,float)); w=math.acos(np.clip(a@b,-1,1)); return [(math.sin((1-t)*w)*a+math.sin(t*w)*b)/math.sin(w) for t in np.linspace(0,1,n)]
def head_lock(k,part,sg,f,lay,L,wid,wave,ph,over=0):
    """f: 0 = frames the face, 1 = middle of the back. Runs from the parting round the head, then falls."""
    az=math.radians(64+112*f); pol=math.radians(46-64*f); a=np.array([part,-math.sin(pol),math.cos(pol)]); b=np.array([sg*math.sin(az),-math.cos(az),-.10]); rad=np.array([.108,.128,.133])*(1.03+.035*lay); c0=np.array([0,.004,1.515]); K=[c0+rad*v for v in crown(a,b)]
    X=sg*math.sin(az)*.108; Y=.004-.128*math.cos(az)
    if f<.36: g=f/.36; K+=[(sg*(.110+.004*lay),Y-.004,1.42),(sg*(.104+.010*g),-.050+.03*g,1.33),(sg*(.085+.045*g),-.115+.02*g,1.22),(sg*(.080+.050*g),-.135,1.12),(sg*(.082+.045*g),-.130,L)]
    else: g=(f-.36)/.64; q=(1-g)**.8; K+=[(sg*.112*q,.05+.075*g,1.42),(sg*.105*q,.085+.03*g,1.31),(sg*.118*q,.115,1.20),(sg*.122*q,.125,1.10),(sg*.115*q,.120,L)]
    tress(k,K,wid,wave,2.6,ph)
def gather(n,ring0,path,r,wid,wave,fr,end):
    """A thick bundle of locks along `path`: glossy waves that move together, rounded at the ends."""
    global k
    for j in range(n):
        a=j/n*2*np.pi; q=r*(1 if j%2 else .45); ox,oz=q*math.cos(a),q*math.sin(a); K=[(x+ox*g,y+oz*g*.8,z+oz*g*.35) for (x,y,z),g in path]; K[-1]=(K[-1][0],K[-1][1],end+R.uniform(-.02,.02)); tress(k,K,wid,wave,fr,.35*math.sin(a)); k+=1
def frame_face():
    global k
    for sg in(1,-1):
        for j in range(2): tress(k,[(sg*.070,-.098,1.560),(sg*(.098+.004*j),-.082+.012*j,1.50),(sg*.106,-.066+.012*j,1.43),(sg*.100,-.066+.01*j,1.37),(sg*.094,-.070,1.315-.02*j)],.0085,.009,1.5,j); k+=1
if st=="half":      # half up: swept off the face like Simran's, long soft waves behind and over the shoulders
    for lay in range(2):
        for sg in(1,-1):
            for j in range(7):
                f=.42+.58*(j+.5*lay)/6.5; az=math.radians(64+112*f); X,Y=sg*math.sin(az),-math.cos(az); o=.100+.010*(1-lay); q=max(0,1-(f-.42)/.58)**.7
                tress(k,[(X*.090,.012+Y*.105,1.545),(X*o,.012+Y*(o+.022),1.48),(X*(o+.004),.02+Y*(o+.020),1.41),(sg*(.040+.085*q),.075+.05*(1-q),1.31),(sg*(.040+.100*q),.115,1.20),(sg*(.035+.100*q),.120,1.06+.03*lay+R.uniform(-.015,.015))],.027,.016,2.1,.5*sg+.4*lay); k+=1
    for sg in(1,-1):
        for j in range(4): tress(k,[(sg*.080,.060+.012*j,1.50),(sg*.098,.056+.010*j,1.42),(sg*.104,.000+.010*j,1.33),(sg*(.098+.008*j),-.095+.008*j,1.225),(sg*(.090+.012*j),-.125,1.13),(sg*(.082+.010*j),-.125,1.055+.018*j)],.021,.015,2.1,.5*sg+.25*j); k+=1
elif st=="sweep":    # everything over one shoulder, in big glamorous waves
    cap.data.transform(Matrix.Scale(-1,4,(1,0,0))); cap.data.flip_normals()
    for j in range(6): a=j/5; tress(k,[(-.085+.03*a,.05+.03*a,1.50-.03*a),(-.075+.04*a,.105,1.43-.02*a),(.0+.02*a,.128,1.385-.012*a),(.070,.095,1.365),(.105,.040,1.33)],.022,.004,1,0); k+=1
    gather(16,0,[((.060,.085,1.42),.7),((.105,.050,1.35),1.0),((.118,-.035,1.285),1.25),((.108,-.110,1.20),1.5),((.098,-.140,1.10),1.6),((.085,-.140,.99),1.1)],.030,.024,.020,2.2,.985)
    for j in range(3): tress(k,[(-.070,-.098,1.560),(-.100-.003*j,-.080+.012*j,1.50),(-.108,-.060+.012*j,1.44),(-.104,-.050+.01*j,1.385),(-.098,-.055,1.34-.015*j)],.0095,.010,1.5,j); k+=1
elif st in("long","side"):
    cap.scale=(1,1,1); C_=coords(cap); cc=np.array([0,.004,1.515]); shift(cap,(C_-cc)*(-.075-.20*ss(.02,-.07,C_[:,1]))[:,None])
    import bmesh; q=bmesh.new(); q.from_mesh(cap.data); bmesh.ops.delete(q,geom=[v for v in q.verts if v.co.y<-.035],context='VERTS'); q.to_mesh(cap.data); q.free()      # the short hair becomes the under-layer
    pts=[];pol=[]
    for o in(bn,h,cap): kk=len(pts); pts+=[tuple(p) for p in coords(o)]; pol+=[tuple(kk+i for i in p.vertices) for p in o.data.polygons]
    extra=[o.name for o in O if o.type=="MESH" and "hair" in o.name and o.name.startswith("GEO") and o.name!=cap.name]; print("OTHER HAIR",extra); hide(*extra)
    tree=BVHTree.FromPolygons(pts,pol); side=st=="side"; part=.03 if not side else .34
    for lay in range(3):
        for sg in(1,-1):
            n=(12,11,9)[lay]
            for j in range(n):
                f=(j+.5*(lay%2))/(n-1+.5*(lay%2)); head_lock(k,part+.004*sg,sg,f,2-lay,(1.02 if side else 1.05)+.03*lay+R.uniform(-.012,.012),.0225,.019 if side else .015,2.2*f+.5*lay+(0 if sg>0 else .6)); k+=1
else:
    for j in range(20):
        a=j/20*2*np.pi; r=.020 if j%2 else .010; ox,oz=r*math.cos(a),r*math.sin(a); sp=2.0
        tress(k,[(ox*.5,.080,1.575+oz*.5),(ox,.135,1.610+oz*.8),(ox*sp,.185,1.575+oz),(ox*sp*1.5,.190+oz*.6,1.45),(ox*sp*1.7,.170+oz*.8,1.28),(ox*sp*1.2,.150+oz*.5,1.10+R.uniform(-.03,.03))],.021,.010,1.8,.6*math.sin(a)); k+=1
    for sg in(1,-1):
        for j in range(2): tress(k,[(sg*.070,-.098,1.560),(sg*(.098+.004*j),-.082+.012*j,1.50),(sg*.106,-.066+.012*j,1.43),(sg*.100,-.066+.01*j,1.37),(sg*.094,-.070,1.315-.02*j)],.0075,.006,1.4,j); k+=1
    bd,_,_=newmat("band","#c9973a",.3,metal=1); a=np.linspace(0,2*np.pi,40,endpoint=False)[:,None]; c=np.linspace(0,2*np.pi,10,endpoint=False)[None]; G=np.stack([(.027+.006*np.cos(c))*np.cos(a),.010*np.sin(c)*np.ones_like(a),(.027+.006*np.cos(c))*np.sin(a)],-1)@np.array(Euler((.5,0,0)).to_matrix()).T+V(0,.112,1.597); G=np.concatenate([G,G[:1]]); bone_weight(grid("band",G,bd,col,True),rig,"DEF-Head")
gd,_,_=newmat("gold","#e6b450",.22,metal=1)
def ring(name,c,axis,R0,r0,mt,bone):
    a=np.linspace(0,2*np.pi,48,endpoint=False)[:,None]; b=np.linspace(0,2*np.pi,10,endpoint=False)[None]; P0=np.stack([(R0+r0*np.cos(b))*np.cos(a),(R0+r0*np.cos(b))*np.sin(a),r0*np.sin(b)*np.ones_like(a)],-1); G=P0@np.array(Vector((0,0,1)).rotation_difference(Vector(axis)).to_matrix()).T+np.array(c); bone_weight(grid(name,np.concatenate([G,G[:1]],0),mt,col,True),rig,bone)
hx=coords(h)
for sd,sg in(("L",1),("R",-1)):
    e=hx[(hx[:,0]*sg>.095)&(hx[:,2]<1.46)&(hx[:,2]>1.39)]; lo=e[np.argmin(e[:,2])]; q=.012; ring("hoop"+sd,lo+V(sg*.004,-.002,-q),(1,.25*sg,0),q,.0016,gd,"DEF-Head")
# --- clothes
def shell(name,off,keep):
    b=bn.copy(); b.data=bn.data.copy(); b.name=name; b.hide_render=False; b.hide_viewport=False; col.objects.link(b); N=np.empty(len(P)*3); bn.data.vertices.foreach_get("normal",N); rest_attr(b,P); shift(b,N.reshape(-1,3)*off)
    if b.animation_data: [b.driver_remove(f.data_path) for f in list(b.animation_data.drivers) if "hide" in f.data_path]
    for m in b.modifiers: m.show_render=True
    import bmesh; q=bmesh.new(); q.from_mesh(b.data); q.verts.ensure_lookup_table(); bmesh.ops.delete(q,geom=[v for v in q.verts if not keep(P[v.index])],context="VERTS"); q.to_mesh(b.data); q.free()
    for p in b.data.polygons: p.material_index=0
    return b
btree=BVHTree.FromPolygons([tuple(p) for p in P],[tuple(p.vertices) for p in bn.data.polygons])
def chain(name,drop,r0,mt,n=120):
    G=[]
    for i in range(n):
        a=2*math.pi*i/n; f=(1-math.cos(a))/2; p=Vector((.062*math.sin(a),.02-.108*f+.02*(1-f),1.292-drop*f**1.6)); c,nn,_,_=btree.find_nearest(p); p=c+nn*(r0*.8); u,w=np.meshgrid(np.linspace(0,np.pi,6),np.linspace(0,2*np.pi,9)); o=grid(name,np.stack([np.sin(u)*np.cos(w),np.sin(u)*np.sin(w),np.cos(u)],-1)*r0+np.array(p),mt,col); copy_weights(o,bn,rig)
def skirt(top,bottom,flare,folds,colr,trim,sheen=.2,rough=.45,sparkle=0,hug=.80,pad=0):
    nz,nt=80,360; th=np.linspace(0,2*np.pi,nt,endpoint=False); zs=np.linspace(top,bottom,nz); S=np.zeros((nz,nt,3))
    def out(zz,a): dr=Vector((math.cos(a),math.sin(a),0)); hit=btree.ray_cast(Vector((0,-.012,zz))+dr*.6,-dr,.6); return .6-hit[3] if hit[0] else .05
    sm=lambda a:np.convolve(np.r_[a[-4:],a,a[:4]],np.ones(9)/9,"valid"); prev=None
    for i,zz in enumerate(zs):
        o=sm(np.array([out(max(zz,hug-.02),a) for a in th[::6]])); o=np.interp(np.arange(nt),np.arange(0,nt+1,6),np.r_[o,o[0]]); prev=o if prev is None or zz>.86 else np.maximum(prev,o); dn=ss(hug+.06,bottom,zz)
        R_=prev*(1+flare*dn)+.011+pad*ss(top,top-.05,zz)+dn*.030*(.5+.5*np.sin(folds*th+.6*np.sin(3*th)))*min(1,flare*2+.3); S[i]=np.stack([R_*np.cos(th),-.012+R_*np.sin(th),np.full(nt,zz)],-1)
    uv=np.stack([np.broadcast_to(th*.2,(nz,nt)),np.repeat((zs-bottom)[:,None],nt,1)],-1); m,t,b=newmat("skirt",colr,rough,sheen=sheen); nd,ln=t.nodes,t.links
    if trim:
        at=nd.new("ShaderNodeAttribute"); at.attribute_name="cloth"; sp=nd.new("ShaderNodeSeparateXYZ"); ln.new(at.outputs["Vector"],sp.inputs[0])
        def M(op,a,b=None):
            n=nd.new("ShaderNodeMath"); n.operation=op
            for i,v in enumerate((a,b)):
                if isinstance(v,(int,float)): n.inputs[i].default_value=v
                elif v is not None: ln.new(v,n.inputs[i])
            return n.outputs[0]
        U,Vv=sp.outputs[0],sp.outputs[1]; du=M("SUBTRACT",M("FRACT",M("MULTIPLY",U,18)),.5); dv=M("SUBTRACT",M("FRACT",M("MULTIPLY",Vv,16)),.5); rad=M("ADD",M("MULTIPLY",du,du),M("MULTIPLY",dv,dv))
        dot=M("MAXIMUM",M("LESS_THAN",rad,.010),M("MULTIPLY",M("GREATER_THAN",rad,.040),M("LESS_THAN",rad,.055))); g=M("MAXIMUM",M("MAXIMUM",dot,M("LESS_THAN",Vv,.05)),M("MULTIPLY",M("GREATER_THAN",Vv,.06),M("LESS_THAN",Vv,.068)))
        c=nd.new("ShaderNodeMix"); c.data_type="RGBA"; ln.new(g,c.inputs["Factor"]); c.inputs[6].default_value=b.inputs["Base Color"].default_value; c.inputs[7].default_value=(*lin(trim),1); ln.new(c.outputs[2],b.inputs["Base Color"]); ln.new(M("MULTIPLY",g,.75),b.inputs["Metallic"])
    k=grid("skirt",S,m,col,True,uv); copy_weights(k,bn,rig); return m,t,b
def paint(name,c,rough=.6,sheen=.1):
    o=O[name]; m,_,_=newmat(name+"_new",c,rough,sheen=sheen)
    for sl in o.material_slots: sl.link="OBJECT"; sl.material=m
if casual:
    tint(bpy.data.materials["MAT-rain.jeans"] if "MAT-rain.jeans" in bpy.data.materials else [m for m in bpy.data.materials if "jean" in m.name.lower()][0],"Base Color",.5,1.0,.62)
    paint("GEO-rain-shoes","#f2efe9",.5)
    a=shell("kurti",.0085,lambda p:p[2]>.86 and abs(p[0])<.46); soften(a,lambda p:ss(1.24,1.20,p[:,2]),8); cut(a,"#e8a013","mn(mn(mx(1.232-Z,A-0.062),0.400-A),Z-0.965)",("#c2264e",.010,0),.6,.2)
    skirt(.985,.50,.42,16,"#e8a013","#c2264e",.2,.5,hug=.84,pad=.016); chain("neck",.020,.0022,gd)
elif LOOK["outfit"]=="gown":
    a=shell("gown",.0085,lambda p:p[2]>.80 and abs(p[0])<.20); soften(a,lambda p:ss(1.24,1.20,p[:,2]),14); cut(a,"#7d0a2b","mn(mx(mn(1.205-Z-1.4*(0.055-A)*(0.055-A)*(A<0.055)*8,0.118-A),mn(0.012-abs(A-0.070),1.31-Z)),Z-0.885)",("#e0ae4c",.007,1),.42,.3)
    skirt(.945,.02,.80,13,"#7d0a2b","#e0ae4c",.3,.42,hug=.66)
else:
    a=shell("choli",.0055,lambda p:p[2]>1.0 and abs(p[0])<.30); cut(a,"#0f6b6a","mn(mn(mx(1.225-Z,A-0.068),0.215-A),Z-1.075)",("#d9a441",.011,1),.6,.2)
    skirt(.955,.03,1.15,22,"#d8437a","#e0ae4c",.25,.42,hug=.80)
if not casual:
    chain("choker",-.002,.0032,gd); chain("choker2",.012,.0026,gd)
    import bmesh; q=bmesh.new(); q.from_mesh(bn.data); q.verts.ensure_lookup_table(); lim=1.105 if LOOK["outfit"]=="gown" else .912   # nothing under the skirt to poke through
    bmesh.ops.delete(q,geom=[v for v in q.verts if v.co.z<lim],context="VERTS"); q.to_mesh(bn.data); q.free()
if "save" in ARGS: bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=f"/cast/{NAME}.blend",copy=True,compress=True)
show("mummy")
