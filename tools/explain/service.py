"""The backup for Google Colab: draws the same reel with the same program on Modal, from its free monthly credit.
modal deploy tools/explain/service.py"""
import pathlib, modal
HERE = pathlib.Path(__file__).parent
RATE = .000150 + 4 * .0000131 + 8 * .00000222    # dollars a second: a T4 card, 4 processor cores, 8 GB. Check against modal.com/pricing
CHROME = "https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb"
image = (modal.Image.debian_slim(python_version="3.13").apt_install("wget", "ffmpeg", "libegl1", "libgl1", "libgles2")
         .run_commands(f"wget -q -O /tmp/chrome.deb {CHROME} && apt-get install -y /tmp/chrome.deb && rm /tmp/chrome.deb")
         .pip_install("numpy", "pillow")
         .add_local_file(HERE / "draw.py", "/root/draw.py"))
app = modal.App("reel-explain")


@app.function(image=image, gpu="T4", cpu=4, memory=8192, timeout=900, max_containers=1, scaledown_window=5, retries=0)
def explain(files: dict[str, bytes], upto: int | None = None):
    """files: the reel's folder, path to contents. Gives back the finished MP4 and what it cost."""
    import tempfile, time, draw
    t0, box = time.time(), pathlib.Path(tempfile.mkdtemp())
    for name, data in files.items():
        f = (box / name).resolve()
        if box.resolve() not in f.parents: raise ValueError("bad file name: " + name)
        f.parent.mkdir(parents=True, exist_ok=True); f.write_bytes(data)
    r = draw.draw(box, box / "out.mp4", upto=upto)
    return r | dict(video=(box / "out.mp4").read_bytes(), cost=round((time.time() - t0 + 20) * RATE, 3))


@app.local_entrypoint()
def look(folder: str, out: str, upto: int = 0):
    """Try one: modal run tools/explain/service.py --folder DIR --out x.mp4 --upto 90"""
    p = pathlib.Path(folder)
    r = explain.remote({str(f.relative_to(p)): f.read_bytes() for f in p.rglob("*") if f.is_file()}, upto or None)
    pathlib.Path(out).write_bytes(r.pop("video")); print(r)
