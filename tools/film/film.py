"""Films scene.py in the cloud. python film.py <out> [--frames 10,60,...] [--scale 0.5] [--samples 48]"""
import argparse, json, os, sys, time, wave
sys.path.insert(0, os.path.dirname(__file__))
from cloud import app, lips, render, CORES

a = argparse.ArgumentParser()
a.add_argument("out"); a.add_argument("--voice", nargs="+", required=True); a.add_argument("--say", default="4.0,6.9"); a.add_argument("--seconds", type=float, default=11.4)
a.add_argument("--fps", type=int, default=24); a.add_argument("--frames"); a.add_argument("--scale", type=float, default=1); a.add_argument("--samples", type=int, default=48)
o = a.parse_args()
os.makedirs(o.out, exist_ok=True)
scene = open(os.path.join(os.path.dirname(__file__), "scene.py")).read()
total = round(o.seconds * o.fps)
want = [int(x) for x in o.frames.split(",")] if o.frames else list(range(total))
with app.run():
    t = time.time()
    cache = os.path.join(o.out, "lips.json")
    if not os.path.exists(cache):
        json.dump(list(lips.map([open(v, "rb").read() for v in o.voice])), open(cache, "w"))
    import array
    def loud(path):  # 0..1, a hundred times a second
        w = wave.open(path); x = array.array("h", w.readframes(w.getnframes())); n = w.getframerate() // 100
        e = [(sum(v * v for v in x[i:i + n]) / n) ** .5 for i in range(0, len(x) - n, n)]
        top = sorted(e)[int(len(e) * .93)]
        return [min(1, v / top) for v in e]
    data = dict(loud=[loud(v) for v in o.voice], fps=o.fps, frames=total, say=[float(x) for x in o.say.split(",")], lips=json.load(open(cache)))
    size = max(1, min(8, -(-len(want) // 36)))
    parts = [want[i:i + size] for i in range(0, len(want), size)]
    busy = []
    for part in render.starmap([(scene, data, p, round(720 * o.scale), round(1280 * o.scale), o.samples) for p in parts], order_outputs=False):
        for f, jpg, s in part:
            open(os.path.join(o.out, f"{f:04d}.jpg"), "wb").write(jpg); busy.append(s)
    print(f"{len(busy)} frames in {time.time() - t:.0f}s, {sum(busy) / len(busy):.1f}s each, {sum(busy) * CORES / 3600:.2f} core-hours")
