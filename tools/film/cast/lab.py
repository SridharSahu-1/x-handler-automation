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
@app.function(cpu=4,memory=8192,timeout=300,max_containers=4,scaledown_window=60,volumes={"/cast":vol})
def cpu(src,args):
    vol.reload(); r=go(src,args); vol.commit(); return r
@app.function(gpu="A10G",cpu=2,memory=8192,timeout=300,max_containers=2,scaledown_window=30,volumes={"/cast":vol})
def gpu(src,args):
    vol.reload(); r=go(src,args); vol.commit(); return r
@app.local_entrypoint()
def main(script:str,out:str="out",on:str="cpu",args:str=""):
    src="".join(pathlib.Path(p).read_text()+"\n" for p in script.split(","))
    log,files=(gpu if on=="gpu" else cpu).remote(src,args)
    p=pathlib.Path(out); p.mkdir(exist_ok=True)
    for k,v in files.items(): (p/k).write_bytes(v)
    print(log); print(list(files))
