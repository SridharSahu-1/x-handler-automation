"""Finds things passing through each other: the two people, and anything through a phone. Depths in millimetres."""
from mathutils.bvhtree import BVHTree
def skins(rig):
    out=[]
    for o in s.objects:
        if o.type=="MESH" and not o.hide_render and not o.name.startswith("WGT") and any(m.type=="ARMATURE" and m.object==rig for m in o.modifiers): out.append(o)
    return out
import re as _re
_LAB={}
def label(o,dg):
    """0 body, 1/2 left/right hand, 3/4 left/right arm, for each vertex of the finished mesh."""
    e=o.evaluated_get(dg); m=e.to_mesh(); n=len(m.vertices)
    if (o.name,n) not in _LAB:
        N=[g.name for g in o.vertex_groups]; kind=[]
        for g in N:
            l=1 if _re.search(r"[._]L(\.|$)",g) else 2 if _re.search(r"[._]R(\.|$)",g) else 0
            kind.append(l if l and _re.search("hand|wrist|finger|thumb|index|middle|ring|pinky|palm",g,_re.I) and "Eye" not in g else l+2 if l and _re.search("arm|elbow",g,_re.I) else 0)
        a=np.zeros(n,np.int8)
        for v in m.vertices:
            w=[0]*5
            for g in v.groups:
                if g.group<len(kind) and N[g.group].startswith(("DEF","def")): w[kind[g.group]]+=g.weight
            a[v.index]=int(np.argmax(w))
        _LAB[(o.name,n)]=a
    e.to_mesh_clear(); return _LAB[(o.name,n)]
def own(G,rigs,dg):
    """A hand going into the person's own body, other arm or clothes."""
    out=[]
    for g,who in zip(G,("mummy","son")):
        for side,arm in((1,3),(2,4)):
            for na,va,ta in g:
                la=label(s.objects[na],dg); H=ta[(la[ta]==side).all(1)]
                if len(H)<50: continue
                lo,hi=va[H].reshape(-1,3).min(0)-.002,va[H].reshape(-1,3).max(0)+.002; T1=BVHTree.FromPolygons(va.tolist(),H.tolist())
                for nb,vb,tb in g:
                    lb=label(s.objects[nb],dg); B=tb[~np.isin(lb[tb],(side,arm)).any(1)]; B=B[((vb[B]>lo)&(vb[B]<hi)).all(2).any(1)] if len(B) else B
                    if len(B)==0: continue
                    h=T1.overlap(BVHTree.FromPolygons(vb.tolist(),B.tolist()))
                    if len(h)>6:
                        P=va[H[[i for i,_ in h]]].reshape(-1,3); out.append(f"{who} hand{'_LR'[side]}>{nb} n={len(h)} {np.ptp(P,axis=0).max()*1000:.0f}mm")
    return out
def world(o,dg):
    e=o.evaluated_get(dg); m=e.to_mesh(); n=len(m.vertices); v=np.empty(n*3,np.float32); m.vertices.foreach_get("co",v); M=np.array(o.matrix_world); v=v.reshape(-1,3)@M[:3,:3].T+M[:3,3]; m.calc_loop_triangles(); t=np.empty(len(m.loop_triangles)*3,np.int32); m.loop_triangles.foreach_get("vertices",t); e.to_mesh_clear(); return v,t.reshape(-1,3)
def box(q):
    """Phone axes from its screen: centre, right, up, toward the viewer, half sizes."""
    P=np.array([(q.matrix_world@v.co)[:] for v in q.data.vertices]); r=P[1]-P[0]; u=P[3]-P[0]; w=np.cross(r,u); w=w/np.linalg.norm(w); return P.mean(0),unit(r),unit(u),w,np.linalg.norm(r)/2/.92,np.linalg.norm(u)/2/.94
def inside(q,V,front):
    c,r,u,w,a,b=box(q); D=V-c; x,y,z=D@r,D@u,(D@w)*front; k=(abs(x)<a-.001)&(abs(y)<b-.001)&(z>-.0095)&(z<.05); return k,z
def touch(f,pairs,phones):
    dg=bpy.context.evaluated_depsgraph_get(); G=[[(o.name,*world(o,dg)) for o in skins(r)] for r in pairs]; msg=[]
    allv=np.concatenate([v for g in G for _,v,_ in g])
    for n,q in phones:
        if q.hide_render: continue
        c,r,u,w,a,b=box(q); front=1 if w@(np.array(CAM(f))-c)>0 or True else -1
        for g,who in zip(G,("mummy","son")):
            for nm,v,_ in g:
                if len(v)==0: continue
                k,z=inside(q,v,SIDE[n]); 
                if k.sum()>2: msg.append(f"phone{n}<{who}:{nm} n={k.sum()} {((z[k]+.0095).max()*1000):.0f}mm")
    for na,va,ta in G[0]:
        for nb,vb,tb in G[1]:
            lo=np.maximum(va.min(0),vb.min(0)); hi=np.minimum(va.max(0),vb.max(0))
            if (lo>hi).any(): continue
            sel=lambda v,t:t[((v[t]>lo-.01)&(v[t]<hi+.01)).all(2).any(1)]
            A,B=sel(va,ta),sel(vb,tb)
            if len(A)<1 or len(B)<1: continue
            h=BVHTree.FromPolygons(va.tolist(),A.tolist()).overlap(BVHTree.FromPolygons(vb.tolist(),B.tolist()))
            if h:
                P=va[A[[i for i,_ in h]]].reshape(-1,3); sz=np.ptp(P,axis=0).max()*1000; msg.append(f"{na}x{nb} n={len(h)} {sz:.0f}mm at {np.round(P.mean(0),2).tolist()}")
    msg+=own(G,pairs,dg)
    print("HIT" if msg else "OK",f,"; ".join(msg))
CAM=lambda f:cam.location
