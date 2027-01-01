"""Draws a 3D explainer reel: opens the scene in Chrome, collects its pictures, checks them, joins them with the sound.
The same file runs on Google Colab, on Modal and on a Mac, and needs only Python with numpy and Pillow, Chrome and ffmpeg.

python3 draw.py FOLDER OUT.mp4 [--upto FRAMES] [--report DIR]
FOLDER: scene/*.js, three/*.js, fonts/*.ttf, job.json, music.m4a, voice.m4a

Some graphics drivers leave out whole parts of a picture without saying so. So a few pictures are first drawn by the processor,
which is slow but right; the first way of using the card that matches them draws the reel; and the finished reel is compared with
a second drawing of itself, made in the opposite order. A reel that fails is never handed over."""
import argparse, glob, http.server, json, os, pathlib, platform, re, shutil, subprocess, sys, tempfile, threading, time
import numpy as np
from PIL import Image

PAGE = b"""<!doctype html><script>const bad=m=>fetch('/error',{method:'POST',body:String(m)});onerror=(m,a,l,c)=>bad(m+' '+a+':'+l+':'+c);onunhandledrejection=e=>bad(e.reason?.stack??e.reason)</script>
<script type="importmap">{"imports":{"three":"/three/three.module.js"}}</script><script type="module" src="/scene/film.js" onerror="bad('the drawing code did not load')"></script>"""
KINDS = {".js": "text/javascript", ".json": "application/json", ".ttf": "font/ttf"}
SLOW = re.compile("swiftshader|llvmpipe|softpipe|software|basic render", re.I)
SMALL, FULL = .5, 1.5    # sizes: 360x640 for checking, 1080x1920 for the reel
LIMIT = 22               # how far a patch of 1/18 of the width may be off, out of 255

# Name, how Chrome uses the card, how the scene is drawn, how many browsers at once. Tried in this order.
# On Colab's T4 the driver's own edge smoothing (through EGL) loses whole parts of the car, so there the picture is drawn at twice the
# size and shrunk. Vulkan is right as it is, but restarts when several browsers use it.
VULKAN = ["--use-gl=angle", "--use-angle=vulkan", "--enable-features=Vulkan", "--disable-vulkan-surface"]
WAYS = [("metal", ["--use-angle=metal"], "over=1", 3)] if platform.system() == "Darwin" else [
    ("double size", ["--use-gl=angle", "--use-angle=gl-egl"], "over=2", 3),
    ("double size, one at a time", ["--use-gl=angle", "--use-angle=gl-egl"], "over=2", 1),
    ("vulkan, one at a time", VULKAN, "over=1", 1),
    ("vulkan, double size", VULKAN, "over=2", 1)]
PROCESSOR = ("processor", ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"], "over=1", 2)


def find_chrome():
    names = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"]
    for c in [os.environ.get("CHROME"), *map(shutil.which, names), "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"]:
        if c and os.path.exists(c): return c
    sys.exit("Chrome isn't installed here.")


def driver(tmp):
    """Tells Chrome where the NVIDIA driver is, for when it came from outside and the system wasn't told. As NVIDIA and Khronos describe:
    github.com/NVIDIA/libglvnd/blob/master/src/EGL/icd_enumeration.md, github.com/KhronosGroup/Vulkan-Loader (VK_DRIVER_FILES)"""
    if platform.system() == "Darwin": return {}
    known, env = subprocess.run(["ldconfig", "-p"], capture_output=True, text=True).stdout, {}
    for lib, names, more in [("libEGL_nvidia.so.0", ["__EGL_VENDOR_LIBRARY_FILENAMES"], {}), ("libGLX_nvidia.so.0", ["VK_DRIVER_FILES", "VK_ICD_FILENAMES"], {"api_version": "1.3.0"})]:
        at = re.findall(r"=> (\S*" + re.escape(lib) + ")", known) or sorted(glob.glob("/usr/lib*/**/" + lib, recursive=True))
        if not at: continue
        note = pathlib.Path(tmp, lib + ".json")
        note.write_text(json.dumps({"file_format_version": "1.0.0", "ICD": {"library_path": at[0]} | more}))
        env |= {n: str(note) for n in names} | {"LD_LIBRARY_PATH": os.path.dirname(at[0]) + ":" + os.environ.get("LD_LIBRARY_PATH", "")}
    return env


def shoot(folder, to, frames, way, scale, workers=None, limit=900, say=None):
    """Draws these pictures into a folder, as 12.jpg. Returns the name of the graphics card."""
    folder, to, t0 = pathlib.Path(folder).resolve(), pathlib.Path(to), time.time()
    to.mkdir(parents=True, exist_ok=True); workers = min(workers or way[3], len(frames))
    lists = [frames[k::workers] for k in range(workers)]
    state, changed = dict(card=None, error=None, done=0, got=0), threading.Condition()

    class Desk(http.server.BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"
        def log_message(self, *a): pass
        def answer(self, body=b"", kind="text/plain", code=200):
            self.send_response(code); self.send_header("Content-Type", kind); self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)
        def do_GET(self):
            path = self.path.split("?")[0]
            if path == "/": return self.answer(PAGE, "text/html")
            if m := re.fullmatch(r"/list/(\d+)", path): return self.answer(json.dumps(lists[int(m[1])]).encode(), KINDS[".json"])
            f = (folder / path.lstrip("/")).resolve()
            if folder not in f.parents or not f.is_file(): return self.answer(code=404)
            self.answer(f.read_bytes(), KINDS.get(f.suffix, "application/octet-stream"))
        def do_POST(self):
            body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
            with changed:
                if self.path == "/card": state["card"] = body.decode()
                elif self.path == "/error": state["error"] = state["error"] or body.decode()[:800]
                elif self.path == "/done": state["done"] += 1
                elif m := re.fullmatch(r"/frame/(\d+)", self.path): (to / (m[1] + ".jpg")).write_bytes(body); state["got"] += 1
                changed.notify_all()
            self.answer()

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Desk); server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True).start()
    tmp, chromes, told, (_, flags, query, _) = tempfile.mkdtemp(prefix="explain-chrome-"), [], 0, way
    common = ["--headless=new", "--no-first-run", "--disable-background-timer-throttling", "--ignore-gpu-blocklist"] + ([] if platform.system() == "Darwin" else ["--no-sandbox", "--disable-dev-shm-usage"])
    try:
        for k in range(workers):
            url = f"http://127.0.0.1:{server.server_port}/?k={k}&scale={scale}&{query}"
            chromes.append(subprocess.Popen([find_chrome(), f"--user-data-dir={tmp}/{k}", *common, *flags, url], env=os.environ | driver(tmp), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
        with changed:
            while state["done"] < workers:
                changed.wait(1); took = time.time() - t0
                if state["error"]: raise RuntimeError("the scene failed: " + state["error"])
                if state["card"] and way is not PROCESSOR and SLOW.search(state["card"]): raise RuntimeError("doesn't reach the graphics card")
                if not state["got"] and took > (240 if way is PROCESSOR else 75): raise RuntimeError("Chrome didn't start drawing")
                if any(c.poll() is not None for c in chromes) and state["done"] < workers: raise RuntimeError("Chrome closed before it was finished")
                if took > limit: raise RuntimeError(f"too slow: {state['got']} of {len(frames)} pictures in {limit} seconds")
                if say and state["got"] - told >= 200: told = state["got"]; say(f"  {told} of {len(frames)} pictures, {took:.0f} s")
        if missing := [i for i in frames if not (to / f"{i}.jpg").is_file()]: raise RuntimeError(f"{len(missing)} pictures are missing")
        return state["card"]
    finally:
        for c in chromes: c.kill()
        for c in chromes: c.wait()
        server.shutdown(); shutil.rmtree(tmp, ignore_errors=True)


def off(a, b):
    """How far the worst patch of two pictures differs, 0 to 255."""
    x, y = (np.asarray(Image.open(p).convert("RGB").resize((360, 640), Image.BOX), dtype=np.float32) for p in (a, b))
    d = np.abs(x - y).mean(2)
    return float(d.reshape(32, 20, 18, 20).mean((1, 3)).max())


def compare(a, b, frames): return {i: off(pathlib.Path(a, f"{i}.jpg"), pathlib.Path(b, f"{i}.jpg")) for i in frames}


def sheet(rows, frames, out):
    """Pictures side by side, one row for each way."""
    s = Image.new("RGB", (150 * len(frames), 267 * len(rows)))
    for y, d in enumerate(rows):
        for x, i in enumerate(frames):
            if (p := pathlib.Path(d, f"{i}.jpg")).is_file(): s.paste(Image.open(p).resize((150, 267)), (150 * x, 267 * y))
    s.save(out, quality=88)


def show(a, b, wrong, report, name):
    if report: sheet([a, b], wrong[:: -(-len(wrong) // 12)], pathlib.Path(report, name + ".jpg"))


def draw(folder, out, upto=None, report=None, say=print):
    """report: a folder for what was tried, with the pictures that were wrong."""
    folder, t0 = pathlib.Path(folder), time.time()
    job = json.loads((folder / "job.json").read_text())
    total = min(upto or 10**9, round(job["seconds"] * job["fps"]))
    box = pathlib.Path(tempfile.mkdtemp(prefix="explain-"))
    notes = []
    def tell(s): notes.append(s); say(s)
    try:
        # A run of neighbours from one browser, as in a real reel, and some from everywhere.
        sample = sorted({i for i in range(0, 90, 6)} | {round(k * (total - 1) / 12) for k in range(13)}); sample = [i for i in sample if i < total]
        tell(f"Drawing {len(sample)} pictures the slow, sure way, to compare with..."); t = time.time()
        shoot(folder, box / "sure", sample, PROCESSOR, SMALL); tell(f"  {time.time() - t:.0f} s")
        frames, right = list(range(total)), None
        for n, way in enumerate(WAYS):
            t, at = time.time(), box / str(n)
            try:
                tell(f"Trying: {way[0]}")
                card = shoot(folder, at / "try", sample, way, SMALL, workers=1, limit=150); far = compare(box / "sure", at / "try", sample)
                wrong = [i for i in sample if far[i] > LIMIT]
                tell(f"  {len(wrong)} of {len(sample)} test pictures wrong, worst {max(far.values()):.0f}, {time.time() - t:.0f} s, {card}")
                if wrong: show(box / "sure", at / "try", wrong, report, f"{n}-test"); continue
                t = time.time(); shoot(folder, at / "full", frames, way, FULL, say=say); drawn = time.time() - t
                tell(f"  reel drawn in {drawn:.0f} s. Checking every picture..."); t = time.time()
                shoot(folder, at / "again", frames[::-1], way, SMALL)
                far = compare(at / "full", at / "again", frames); sure = compare(at / "full", box / "sure", sample)
                wrong = [i for i in frames if far[i] > LIMIT or sure.get(i, 0) > LIMIT]
                tell(f"  {len(wrong)} of {total} pictures wrong, worst {max([*far.values(), *sure.values()]):.0f}, checked in {time.time() - t:.0f} s")
                if wrong: show(at / "full", at / "again", wrong, report, f"{n}-reel"); continue
                right = at / "full"; break
            except RuntimeError as e: tell(f"  {e}")
        if not right: raise RuntimeError("No way of drawing passed the check, so there is no video.")
        subprocess.run([os.environ.get("FFMPEG", "ffmpeg"), "-y", "-loglevel", "error", "-framerate", str(job["fps"]), "-i", f"{right}/%d.jpg", "-i", str(folder / "music.m4a"), "-i", str(folder / "voice.m4a"),
            "-filter_complex", "[1:a]volume=.42,aresample=48000[m];[2:a]aresample=48000,volume=1.3[s];[m][s]amix=inputs=2:normalize=0,alimiter=limit=.95[a]", "-map", "0:v", "-map", "[a]",
            "-c:v", "libx264", "-preset", "fast", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-t", str(total / job["fps"]), "-movflags", "+faststart", str(out)], check=True)
        tell(f"Done in {time.time() - t0:.0f} s: every picture passed.")
        return dict(card=card, way=way[0], frames=total, drawn=round(drawn, 1), seconds=round(time.time() - t0, 1))
    finally:
        if report: pathlib.Path(report, "report.txt").write_text("\n".join(notes))
        shutil.rmtree(box, ignore_errors=True)


if __name__ == "__main__":
    a = argparse.ArgumentParser(); a.add_argument("folder"); a.add_argument("out"); a.add_argument("--upto", type=int); a.add_argument("--report")
    v = a.parse_args()
    if v.report: os.makedirs(v.report, exist_ok=True)
    try: print(json.dumps(draw(v.folder, v.out, v.upto, v.report)))
    except RuntimeError as e: sys.exit(str(e))
