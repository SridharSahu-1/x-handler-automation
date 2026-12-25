"""The film studio, as a private cloud function the app calls: a script with voices in, a finished silent film out. Costs nothing while idle.
modal deploy service.py"""
import json, pathlib, modal
HERE=pathlib.Path(__file__).parent
FILES=["dress.py","duo.py","face.py","act.py","play.py","touch.py","direct.py"]
stage=modal.Image.debian_slim(python_version="3.13").apt_install("xorg","libxkbcommon0","libgl1","libegl1","libsm6","libxi6","libxxf86vm1","libxfixes3","libgomp1").pip_install("bpy==5.2.6")
desk=modal.Image.debian_slim(python_version="3.13").apt_install("ffmpeg","libgomp1").pip_install("kokoro-onnx","soundfile","numpy")
for f in FILES: stage=stage.add_local_file(HERE/f,"/film/"+f)
desk=desk.add_local_file(HERE/"visemes.py","/root/visemes.py")
vol=modal.Volume.from_name("reel-cast"); app=modal.App("reel-film")
FPS=24; MACHINES=8; RATE=.000306+2*.0000131+8*.00000222    # dollars a second for one rendering machine
CAST=dict(mummy=("mummy_fair","riya","naina","simran"),son=("aarav","kabir","dev"))
def play(job,args):
    import os,io,contextlib,traceback,time,shutil
    shutil.rmtree("/tmp/out",ignore_errors=True); os.makedirs("/tmp/out"); job=dict(job); job["screens"]={}
    for w,png in job.pop("pictures",{}).items(): job["screens"][w]=f"/tmp/{w}.png"; open(f"/tmp/{w}.png","wb").write(png)
    b=io.StringIO(); t=time.time(); ok=True
    with contextlib.redirect_stdout(b):
        try: exec(compile("\n".join(open("/film/"+f).read() for f in FILES),"film","exec"),{"__name__":"film","ARGS":args,"DATA":job})
        except SystemExit: pass
        except BaseException: traceback.print_exc(file=b); ok=False
    return ok,b.getvalue(),{f:open("/tmp/out/"+f,"rb").read() for f in os.listdir("/tmp/out")},time.time()-t
@app.function(image=stage,cpu=4,memory=8192,timeout=400,max_containers=6,scaledown_window=5,volumes={"/cast":vol.read_only()},retries=1)
def check(job,args): return play(job,args)
@app.function(image=stage,gpu="A10G",cpu=2,memory=8192,timeout=1200,max_containers=MACHINES,scaledown_window=5,volumes={"/cast":vol.read_only()},retries=1)
def draw(job,args): return play(job,args)

def ears(lines):
    """Voices to a timeline: when each line is said, its mouth shapes, its loudness, its pauses."""
    import io,numpy as np,soundfile as sf,visemes
    speak=None; at=.30; out=[]; vis=[]; loud=[]; clips=[]; rate=24000
    for i,l in enumerate(lines):
        if l.get("wav"): x,r=sf.read(io.BytesIO(l["wav"]),dtype="float32")
        else:                      # no recorded voice: the free one reads it
            if speak is None: from kokoro_onnx import Kokoro; speak=Kokoro("/cast/voice/kokoro-v1.0.int8.onnx","/cast/voice/voices-v1.0.bin")
            x,r=speak.create(l["say"],voice="hf_alpha" if l["who"]=="mummy" else "hm_omega",speed=1.0,lang="hi")
        if x.ndim>1: x=x.mean(1)
        if r!=rate: x=np.interp(np.arange(0,len(x),r/rate),np.arange(len(x)),x)
        h=rate//100; e=np.sqrt((x[:len(x)//h*h].reshape(-1,h)**2).mean(1)); top=np.quantile(e,.93)+1e-6; on=np.where(e>.05*top)[0]; a,b=max(0,on[0]-2),min(len(e),on[-1]+4); x=x[a*h:b*h]; e=np.clip(e[a:b]/top,0,1)
        v,_=visemes.find(l["say"],x.astype(float),rate)
        if i: at+=.45 if i==len(lines)-1 else .26
        q=e<.12; br=[k for k in range(12,len(e)-12) if not q[k] and q[k-7:k].all()]
        out.append(dict(who=l["who"],act=l["act"],feel=l["feel"],react=l.get("react"),hit=l.get("hit",.4),start=round(at,3),end=round(at+len(x)/rate,3),breaks=[round(at+k/100,2) for k in br])); vis.append(v); loud.append([round(float(z),3) for z in e]); clips.append((at,x)); at+=len(x)/rate
    frames=int((at+1.45)*FPS); lv=[float(np.sqrt((x[abs(x)>.02]**2).mean())) if (abs(x)>.02).any() else .1 for _,x in clips]; mid=sorted(lv)[len(lv)//2]; mix=np.zeros(int(frames/FPS*rate)+rate,np.float32)
    for (t,x),v in zip(clips,lv): k=int(t*rate); f=np.minimum(1,np.minimum(np.arange(len(x)),np.arange(len(x))[::-1])/200); mix[k:k+len(x)]+=(x*f*min(2,max(.5,mid/v)))
    b=io.BytesIO(); sf.write(b,np.clip(mix[:int(frames/FPS*rate)],-1,1),rate,format="WAV",subtype="PCM_16"); return out,vis,loud,frames,b.getvalue()
def blame(logs,lines):
    """Which gestures touched something they should not. Thin contact on the body is a hand resting, not a mistake."""
    import re
    bad=set(); left=[]
    for l in "\n".join(logs).splitlines():
        if not l.startswith("HIT"): continue
        f=int(l.split()[1]); t=f/FPS; i=max([k for k,x in enumerate(lines) if x["start"]-.45<=t] or [0]); hard=[]
        for m in l.split(None,2)[2].split("; "):
            mm=int((re.search(r"(\d+)mm",m) or [0,0])[1]); own=re.match(r"(mummy|son) hand",m)
            if own and mm<18: continue
            hard.append(m); bad.add((i,own[1] if own else lines[i]["who"]))
            if not own and "phone" not in m: bad|={(i,"mummy"),(i,"son")}
        if hard: left.append(f"{f}: "+"; ".join(hard))
    return bad,left
@app.function(image=desk,cpu=1,memory=2048,timeout=3000,max_containers=2,volumes={"/cast":vol.read_only()})
def film(job):
    """job: cast{mummy,son}, seed, lines[{who,say,act,feel,react,hit,wav?}], pictures{who: png}, width, samples, only?: frames for a look, no video"""
    import subprocess,os,time
    t0=time.time(); assert all(job["cast"][w] in CAST[w] for w in CAST),"unknown character"
    lines,vis,loud,frames,voice=ears(job["lines"]); J=dict(cast=job["cast"],seed=job.get("seed",1),fps=FPS,frames=frames,lines=lines,vis=vis,loud=loud,lips=[],pictures=job.get("pictures",{}),calm=[],test=job.get("test",False))
    split=lambda F,k:[";".join(map(str,F[i::k])) for i in range(k) if F[i::k]]; note=[]; spent=0
    def run(F): 
        nonlocal spent
        logs=[]
        for ok,log,_,sec in check.starmap([(J,p+"|0|270") for p in split(F,6)]):
            spent+=sec*(4*.0000131+8*.00000222); logs.append(log)
            print(*[l for l in log.splitlines() if l.startswith("check")])
            if not ok: raise RuntimeError("the scene does not play: "+log[-600:])
        return logs
    logs=run(list(range(0,frames,9 if job.get("test") else 5))); bad,left=blame(logs,lines); note.append(f"{len(left)} checked pictures touch"); print("\n".join(left))
    if bad and not job.get("test"):
        J["calm"]=sorted(bad); again=[f for f in range(2,frames,5) if any(lines[i]["start"]-.5<=f/FPS<=lines[i]["end"]+.7 for i,_ in bad)]; logs=run(again); _,left=blame(logs,lines); note.append(f"calmed {sorted(bad)}; then {len(left)} of {len(again)}"); print(note[-1]); print("\n".join(left))
    views=next((l for l in logs[0].splitlines() if l.startswith("VIEWS")),"VIEWS []")[6:]
    want=job.get("only") or list(range(0,frames,job.get("every",1))); want=[f for f in want if f<frames]; if_=job.get("samples",28); w=job.get("width",1080); k=-(-len(want)//(job.get("machines") or MACHINES)); pics={}
    for ok,log,files,sec in draw.starmap([(J,";".join(map(str,want[i:i+k]))+f"|{if_}|{w}") for i in range(0,len(want),k)],order_outputs=False):
        spent+=(sec+20)*RATE; pics|=files
        if not ok: raise RuntimeError("drawing failed: "+log[-600:])
        note.append(" ".join(l for l in log.splitlines() if l.startswith(("setup","pose"))))
    if len(pics)<len(want): raise RuntimeError(f"only {len(pics)} of {len(want)} pictures were drawn")
    out=dict(lines=[[l["start"],l["end"]] for l in lines],frames=frames,views=json.loads(views),voice=voice,cost=round(spent,3),seconds=round(time.time()-t0),notes=note+left[:12])
    if job.get("only") or job.get("every"): return out|dict(pictures=pics)
    os.makedirs("/tmp/f",exist_ok=True); [open("/tmp/f/"+a,"wb").write(b) for a,b in pics.items()]
    subprocess.run(["ffmpeg","-v","error","-y","-framerate",str(FPS),"-i","/tmp/f/%04d.jpg","-c:v","libx264","-crf","17","-preset","medium","-pix_fmt","yuv420p","/tmp/f.mp4"],check=True)
    return out|dict(video=open("/tmp/f.mp4","rb").read())
@app.local_entrypoint()
def look(job:str,out:str,only:str="",width:int=270,samples:int=6,machines:int=3):
    """Try a job from a file: modal run service.py --job j.json --out dir --only "10;40;80" (nothing after --only = the whole film)"""
    p=pathlib.Path(job); J=json.loads(p.read_text()); J["pictures"]={w:(p.parent/f).read_bytes() for w,f in J.get("pictures",{}).items()}
    for l in J["lines"]:
        if isinstance(l.get("wav"),str): l["wav"]=(p.parent/l["wav"]).read_bytes()
    J|=dict(width=width,samples=samples,machines=machines)
    if only.startswith("every"): J["every"]=int(only[5:])
    elif only: J["only"]=[int(x) for x in only.split(";")]
    r=film.remote(J); o=pathlib.Path(out); o.mkdir(parents=True,exist_ok=True); [q.unlink() for q in o.glob("*.jpg")]
    for a,b in r.pop("pictures",{}).items(): (o/a).write_bytes(b)
    if "video" in r: (o/"film.mp4").write_bytes(r.pop("video"))
    (o/"voice.wav").write_bytes(r.pop("voice")); (o/"result.json").write_text(json.dumps(r)); print(json.dumps(r,indent=0)[:3000])
