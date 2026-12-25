"""Films a story in the cloud: python film.py stories/upi.json <folder with line0.wav…> [--frames 10,60] [--scale 0.5] [--samples 28] [--on a10] [--plan]

Order: --plan (times every line, writes plan.json) → text.ts (phone screens, captions) → this again (pictures) → finish.sh (sound)."""
import argparse, array, json, os, sys, time, wave
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
import cloud
from cloud import app, lips, CORES

FPS = 24
# Machine -> function, machines at a time, dollars an hour (Modal, Dec 2026: 0.0473 a core, 0.008 a GiB of memory).
MACHINES = {"cpu": ("render", 36, CORES * .0473 + .048), "t4": ("render_t4", 8, .54 + .143), "l4": ("render_l4", 8, .74 + .143), "a10": ("render_a10", 8, .99 + .143)}
a = argparse.ArgumentParser()
a.add_argument("story"); a.add_argument("out"); a.add_argument("--plan", action="store_true")
a.add_argument("--frames"); a.add_argument("--scale", type=float, default=1); a.add_argument("--samples", type=int, default=28)
a.add_argument("--on", choices=MACHINES, default="a10"); a.add_argument("--batch", type=int, help="frames per machine visit"); a.add_argument("--to", default="frames")
o = a.parse_args()
at = lambda *p: os.path.join(o.out, *p)
story = json.load(open(o.story))


def loud(path):  # 0..1, a hundred times a second
    w = wave.open(path); x = array.array("h", w.readframes(w.getnframes())); n = w.getframerate() // 100
    e = [(sum(v * v for v in x[i:i + n]) / n) ** .5 for i in range(0, len(x) - n, n)]
    top = sorted(e)[int(len(e) * .93)]
    return [min(1, v / top) for v in e]


t, lines = .3, []
for i, l in enumerate(story["lines"]):
    w = wave.open(at(f"line{i}.wav")); n = w.getnframes() / w.getframerate()
    t += l.get("gap", .28) if i else 0
    lines.append(dict(l, start=round(t, 3), end=round(t + n, 3))); t += n
frames = round((t + 1.9) * FPS)
taken = [l for l in lines if "take" in l]
plan = dict(cast=story["cast"], enter=story.get("enter"), lines=lines, fps=FPS, frames=frames, card=story.get("card"), chat=story["chat"], news=story["news"],
    holds=[dict(at=-9, who=story["cast"][0])] + [dict(at=l["start"] - .12, who=l["take"]) for l in taken], screen_at=[0] + [l["start"] + .4 for l in taken][:1])
json.dump(plan, open(at("plan.json"), "w"), ensure_ascii=False, indent=1)
print(f"{frames} frames, {frames / FPS:.1f}s")
if o.plan:
    sys.exit()
os.makedirs(at(o.to), exist_ok=True)
scene = "\n".join(open(os.path.join(here, f)).read() for f in ("kit.py", "director.py"))
want = [int(x) for x in o.frames.split(",")] if o.frames else list(range(frames))
name, many, price = MACHINES[o.on]
with app.run():
    began = time.time()
    if not os.path.exists(at("lips.json")):
        cues = list(lips.map([open(at(f"line{i}.wav"), "rb").read() for i in range(len(lines))]))
        json.dump(cues, open(at("lips.json"), "w"))
    data = dict(plan, lips=json.load(open(at("lips.json"))), loud=[loud(at(f"line{i}.wav")) for i in range(len(lines))], screens=[open(at(f), "rb").read() for f in ("chat.png", "news.png")])
    size = o.batch or max(1, -(-len(want) // many))
    busy = []
    for part in getattr(cloud, name).starmap([(scene, data, want[i:i + size], round(720 * o.scale), round(1280 * o.scale), o.samples) for i in range(0, len(want), size)], order_outputs=False):
        for f, jpg, s in part:
            open(at(o.to, f"{f:04d}.jpg"), "wb").write(jpg); busy.append(s)
    print(f"{len(busy)} frames in {time.time() - began:.0f}s, {sum(busy) / len(busy):.1f}s each, drawing cost ${sum(busy) / 3600 * price:.3f} on {o.on} (start-up is extra)")
