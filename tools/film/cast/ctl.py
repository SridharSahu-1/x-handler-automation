import re
for f,R,H in(("/cast/mummy.blend","RIG-rain","GEO-rain-head"),("/cast/son.blend","RIG-Snow","GEO-snow-head")):
    openc_file(f); r=bpy.data.objects[R]; print("##",R)
    for lab,rx in(("BROW","brow"),("LID","[Ll]id"),("LIP","Lip|Mouth|Corner"),("CHK","heek|Nose|Nostril|Squint")):
        L=[b.name+("*" if not b.hide else "") for b in r.data.bones if re.search(rx,b.name) and not b.name.endswith(".R") and re.match(r"(MSTR|ACT|CTR|FK|LOC|Cheek|GRP|Brow|Eyebrow|NoseW|Nostril)",b.name)]
        for i in range(0,len(L),14): print(lab,L[i:i+14])
    K=bpy.data.objects[H].data.shape_keys.key_blocks; dr=[d.data_path for d in (bpy.data.objects[H].data.shape_keys.animation_data.drivers if bpy.data.objects[H].data.shape_keys.animation_data else [])]
    n=[k.name+("(d)" if any('"'+k.name+'"' in d for d in dr) else "") for k in K]
    for i in range(0,len(n),14): print("SK",n[i:i+14])
    for n_ in("MSTR-Eyebrow.L","MSTR-Eyebrow_1.L","MSTR-Eyebrow1.L","ACT-Lips_Corner.L","MSTR-Mouth","MSTR-Lips"):
        b=r.data.bones.get(n_)
        if b: print(n_,"x",[round(v,2) for v in b.matrix_local.col[0][:3]],"y",[round(v,2) for v in b.matrix_local.col[1][:3]],[(c.type,round(getattr(c,'min_x',0),3),round(getattr(c,'max_x',0),3),round(getattr(c,'min_y',0),3),round(getattr(c,'max_y',0),3)) for c in r.pose.bones[n_].constraints if c.type=='LIMIT_LOCATION'])
