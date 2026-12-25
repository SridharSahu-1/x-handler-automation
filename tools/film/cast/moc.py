import bpy, numpy as np, os, time
D="/cast/mocap/"; fs=sorted(f for f in os.listdir(D) if f.endswith(".fbx") and any(w in f for w in ARGS.split("|"))); first=True
for f in fs:
    t=time.time(); bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=D+f,ignore_leaf_bones=True)
    a=[o for o in bpy.data.objects if o.type=="ARMATURE"][0]; act=a.animation_data.action; s=bpy.context.scene; r0,r1=act.frame_range
    W=a.matrix_world; B=a.data.bones; names=[b.name for b in B]
    if first: print(names,"scale",[round(x,3) for x in W.to_scale()],"fps",s.render.fps); [print(b.name,b.parent and b.parent.name,[round(x,2) for x in W@b.head_local]) for b in B if not any(k in b.name for k in("humb","ndex","iddle","ing","inky"))]; first=False
    n=int((r1-r0)/60*24); M=np.zeros((n,len(B),4,4),np.float32)
    for i in range(n):
        q=r0+i*60/24; s.frame_set(int(q),subframe=q%1)
        for j,b in enumerate(names): M[i,j]=np.array(W@a.pose.bones[b].matrix)
    R=np.array([np.array(W@b.matrix_local) for b in B],np.float32)
    np.savez_compressed("/tmp/out/"+f[:-4]+".npz",M=M,R=R,names=np.array(names),par=np.array([names.index(b.parent.name) if b.parent else -1 for b in B])); print(f,n,"frames",round(time.time()-t,1),"s")
