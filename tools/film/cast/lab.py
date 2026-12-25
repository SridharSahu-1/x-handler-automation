"""Scratch: run a Blender script on Modal against the character files. modal run lab.py --script x.py --out dir [--gpu]"""
import modal, pathlib
image = (modal.Image.debian_slim(python_version="3.13")
  .apt_install("xorg","libxkbcommon0","libgl1","libegl1","libsm6","libxi6","libxxf86vm1","libxfixes3","libgomp1")
  .pip_install("bpy==5.2.6"))
vol = modal.Volume.from_name("reel-cast", create_if_missing=True)
app = modal.App("reel-cast-lab", image=image)
def go(src, args):
    import os, io, contextlib, traceback, time
    os.makedirs("/tmp/out", exist_ok=True)
    for f in os.listdir("/tmp/out"): os.remove("/tmp/out/"+f)
    b=io.StringIO(); t=time.time()
    with contextlib.redirect_stdout(b):
        try: exec(compile(src,"s.py","exec"),{"__name__":"s","ARGS":args})
        except BaseException: traceback.print_exc(file=b)
    return b.getvalue()+f"\n[{time.time()-t:.1f}s]", {f:open("/tmp/out/"+f,"rb").read() for f in os.listdir("/tmp/out")}
@app.function(cpu=4,memory=8192,timeout=600,max_containers=4,scaledown_window=60,volumes={"/cast":vol})
def cpu(src,args):
    vol.reload(); r=go(src,args); vol.commit(); return r
@app.function(gpu="A10G",cpu=2,memory=8192,timeout=600,max_containers=2,scaledown_window=30,volumes={"/cast":vol})
def gpu(src,args):
    vol.reload(); r=go(src,args); vol.commit(); return r
@app.local_entrypoint()
def main(script:str,out:str="out",on:str="cpu",args:str=""):
    src="".join(pathlib.Path(p).read_text()+"\n" for p in script.split(","))
    log,files=(gpu if on=="gpu" else cpu).remote(src,args)
    p=pathlib.Path(out); p.mkdir(exist_ok=True)
    for k,v in files.items(): (p/k).write_bytes(v)
    print(log); print(list(files))

@app.function(gpu="A10G",cpu=2,memory=8192,timeout=900,max_containers=8,scaledown_window=10,volumes={"/cast":vol})
def part(src,args): return go(src,args)
@app.local_entrypoint()
def film(script:str,out:str,frames:int,samples:int=40,width:int=1080,machines:int=8,step:int=1,only:str=""):
    import time
    src="".join(pathlib.Path(p).read_text()+"\n" for p in script.split(",")); p=pathlib.Path(out); p.mkdir(exist_ok=True,parents=True)
    want=[int(x) for x in only.split(";")] if only else list(range(0,frames,step)); k=-(-len(want)//machines); t=time.time(); n=0
    for log,files in part.starmap([(src,";".join(map(str,want[i:i+k]))+f"|{samples}|{width}") for i in range(0,len(want),k)],order_outputs=False):
        for a,b in files.items(): (p/a).write_bytes(b); n+=1
        print(" ".join(x for x in log.splitlines() if x.startswith(("setup","pose","Trace")) or "Error" in x),log.splitlines()[-1])
    print(n,"pictures in",round(time.time()-t),"s")
@app.local_entrypoint()
def batch(jobs:str):
    """jobs: script,script@out@args;; …  all in one go"""
    J=[j.split("@") for j in jobs.split(";;")]
    src=[("".join(pathlib.Path(p).read_text()+"\n" for p in j[0].split(",")),j[2]) for j in J]
    for j,(log,files) in zip(J,gpu_many.starmap(src)):
        p=pathlib.Path(j[1]); p.mkdir(exist_ok=True,parents=True); [q.unlink() for q in p.glob("*.jpg")]
        for a,b in files.items(): (p/a).write_bytes(b)
        pathlib.Path(j[1]+".log").write_text(log)
@app.function(gpu="A10G",cpu=2,memory=8192,timeout=400,max_containers=6,scaledown_window=5,volumes={"/cast":vol})
def gpu_many(src,args): return go(src,args)
