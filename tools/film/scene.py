"""The test scene: Mummy brings chai, sits down, hands it over, and gets a hug. Everything is built and posed in code.

World: X right, Z up, the camera looks along +Y. A body's own axes match the world's when it faces the camera.
`pose(frame)` puts everything where it is at that frame, so frames can be drawn in any order, on any machine."""
import math
import random
import bpy
import numpy as np
from mathutils import Matrix, Vector

FPS = DATA["fps"]
V = lambda *a: np.array(a, float)
rnd = random.Random(4)
nrm = lambda v: v / (np.linalg.norm(v) + 1e-9)


# ---------- little maths ----------
def ease(u):
    u = min(1, max(0, u))
    return u * u * u * (u * (6 * u - 15) + 10)


def K(t, *keys):
    """Value at time t from (time, value) keys, eased between them."""
    if t <= keys[0][0]:
        return np.array(keys[0][1], float)
    for (a, x), (b, y) in zip(keys, keys[1:]):
        if t < b:
            return np.array(x, float) + (np.array(y, float) - np.array(x, float)) * ease((t - a) / (b - a))
    return np.array(keys[-1][1], float)


def rot(yaw=0, pitch=0, roll=0):
    """Yaw + turns to screen right, pitch + leans forward, roll + tips to screen right."""
    return np.array(Matrix.Rotation(yaw, 3, "Z") @ Matrix.Rotation(pitch, 3, "X") @ Matrix.Rotation(roll, 3, "Y"))


def wob(t, k):
    return math.sin(t * 1.3 + k * 2.1) * 0.6 + math.sin(t * 2.17 + k * 4.7) * 0.4


def bend(a, b, c, n=24):
    """From a to c, rounding the corner at b."""
    m1, m2 = a + (b - a) * 0.55, c + (b - c) * 0.55
    out = []
    for u in np.linspace(0, 1, n):
        if u < 0.28:
            out.append(a + (m1 - a) * u / 0.28)
        elif u > 0.72:
            out.append(m2 + (c - m2) * (u - 0.72) / 0.28)
        else:
            w = (u - 0.28) / 0.44
            out.append(m1 * (1 - w) ** 2 + b * 2 * w * (1 - w) + m2 * w * w)
    return np.array(out)


def ik(s, w, l1, l2, hint):
    d = w - s
    L = np.linalg.norm(d)
    if L > (l1 + l2) * 0.985:
        w = s + d / L * (l1 + l2) * 0.985
        d = w - s
        L = np.linalg.norm(d)
    a = (l1 * l1 - l2 * l2 + L * L) / (2 * L)
    h = math.sqrt(max(0, l1 * l1 - a * a))
    x = nrm(d)
    side = nrm(hint - x * np.dot(hint, x))
    return s + x * a + side * h, w


# ---------- materials ----------
def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (1,)


def mat(name, color, rough=0.5, sss=0, coat=0, metal=0, sheen=0, bump=None, emit=0, spec=0.5):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = lin(color)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = 0.08
    b.inputs["Specular IOR Level"].default_value = spec
    if sheen:
        b.inputs["Sheen Weight"].default_value = sheen
        b.inputs["Sheen Roughness"].default_value = 0.4
    if sss:
        b.inputs["Subsurface Weight"].default_value = sss
        b.inputs["Subsurface Radius"].default_value = (1, 0.35, 0.18)
        b.inputs["Subsurface Scale"].default_value = 0.03
    if emit:
        b.inputs["Emission Color"].default_value = lin(color)
        b.inputs["Emission Strength"].default_value = emit
    if bump:
        kind, scale, strength = bump
        nt = m.node_tree
        co = nt.nodes.new("ShaderNodeTexCoord")
        tex = nt.nodes.new("ShaderNodeTexNoise" if kind == "noise" else "ShaderNodeTexWave")
        tex.inputs["Scale"].default_value = scale
        if kind == "noise":
            tex.inputs["Detail"].default_value = 4
        bp = nt.nodes.new("ShaderNodeBump")
        bp.inputs["Strength"].default_value = strength
        bp.inputs["Distance"].default_value = 0.004
        nt.links.new(co.outputs["Object"], tex.inputs["Vector"])
        nt.links.new(tex.outputs[0], bp.inputs["Height"])
        nt.links.new(bp.outputs[0], b.inputs["Normal"])
    return m


def eye_mat():
    m = bpy.data.materials.new("eye")
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    co = nt.nodes.new("ShaderNodeTexCoord")
    n = nt.nodes.new("ShaderNodeVectorMath"); n.operation = "NORMALIZE"
    s = nt.nodes.new("ShaderNodeSeparateXYZ")
    neg = nt.nodes.new("ShaderNodeMath"); neg.operation = "MULTIPLY"; neg.inputs[1].default_value = -1
    r = nt.nodes.new("ShaderNodeValToRGB")
    e = r.color_ramp.elements
    e[0].position, e[0].color = 0.0, lin("#f7f4f0")
    e[1].position, e[1].color = 1.0, lin("#050303")
    for p, c in ((0.765, "#f7f4f0"), (0.785, "#2a1206"), (0.83, "#6b3413"), (0.9, "#8a4a1c"), (0.925, "#0a0504")):
        x = e.new(p); x.color = lin(c)
    nt.links.new(co.outputs["Object"], n.inputs[0]); nt.links.new(n.outputs[0], s.inputs[0])
    nt.links.new(s.outputs[1], neg.inputs[0]); nt.links.new(neg.outputs[0], r.inputs[0]); nt.links.new(r.outputs[0], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.15
    b.inputs["Coat Weight"].default_value = 1
    b.inputs["Coat Roughness"].default_value = 0.02
    return m


# ---------- shapes ----------
def mesh(name, verts, faces, mats, slots=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    for m in mats if isinstance(mats, (list, tuple)) else [mats]:
        me.materials.append(m)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    if slots is not None:
        me.polygons.foreach_set("material_index", slots)
    me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    return o


def move(o, verts):
    o.data.vertices.foreach_set("co", np.asarray(verts, np.float32).ravel())
    o.data.update()


def place(o, R, p, s=1.0):
    m = np.eye(4)
    m[:3, :3] = R * (np.array(s) if np.ndim(s) else s)
    m[:3, 3] = p
    o.matrix_world = Matrix(m.tolist())


def grid_faces(n, m, wrap=True):
    k = m if wrap else m - 1
    return [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j) for i in range(n - 1) for j in range(k)]


def loft(pts, ra, rb, side, m=32, mod=None):
    """Points of a tube along pts; ra along `side`, rb across it. side may change along the way."""
    pts = np.asarray(pts)
    n = len(pts)
    tan = np.gradient(pts, axis=0)
    tan /= np.linalg.norm(tan, axis=1)[:, None] + 1e-9
    side = np.broadcast_to(side, (n, 3))
    a = side - tan * (side * tan).sum(1)[:, None]
    a = a / (np.linalg.norm(a, axis=1)[:, None] + 1e-9)
    b = np.cross(tan, a)
    th = np.linspace(0, 2 * np.pi, m, endpoint=False)
    ra, rb = np.broadcast_to(ra, n), np.broadcast_to(rb, n)
    c, s = np.cos(th)[None, :, None], np.sin(th)[None, :, None]
    k = 1 if mod is None else mod[:, :, None]
    return (pts[:, None] + (a[:, None] * c * ra[:, None, None] + b[:, None] * s * rb[:, None, None]) * k).reshape(-1, 3)


def caps(r, n, a=0.12, b=0.12):
    """Rounds off the ends of a tube's radius."""
    u = np.linspace(0, 1, n)
    k = np.ones(n)
    if a: k *= np.sqrt(np.clip(1 - np.clip(1 - u / a, 0, 1) ** 2, 1e-4, 1))
    if b: k *= np.sqrt(np.clip(1 - np.clip(1 - (1 - u) / b, 0, 1) ** 2, 1e-4, 1))
    return r * k


def tube(name, n, m, mats, slots=None):
    return mesh(name, np.random.rand(n * m, 3), grid_faces(n, m), mats, None if slots is None else [slots(i / (n - 1)) for i in range(n - 1) for _ in range(m)])


def sphere_dirs(n=48, m=72):
    v = np.linspace(-np.pi / 2, np.pi / 2, n)
    u = np.linspace(-np.pi, np.pi, m, endpoint=False)
    U, W = np.meshgrid(u, v)
    return U.ravel(), W.ravel()


def soft(name, center, half, mats, e=0.3, R=np.eye(3), n=48, m=72):
    """A cushion: between a ball (e=1) and a box (e→0)."""
    U, W = sphere_dirs(n, m)
    p = lambda x, k: np.sign(x) * np.abs(x) ** k
    q = np.stack([p(np.cos(W), e) * p(np.sin(U), e), -p(np.cos(W), e) * p(np.cos(U), e), p(np.sin(W), e)], 1) * np.array(half)
    return mesh(name, q @ R.T + np.array(center), grid_faces(n, m), mats)


def ball(name, r, mats, n=24, m=36):
    U, W = sphere_dirs(n, m)
    return mesh(name, np.stack([np.cos(W) * np.sin(U), -np.cos(W) * np.cos(U), np.sin(W)], 1) * r, grid_faces(n, m), mats)


# ---------- faces ----------
VIS = {"X": (0, 1), "A": (0, .92), "B": (.22, 1.02), "C": (.52, 1.0), "D": (1, 1.0), "E": (.58, .74), "F": (.28, .5), "G": (.2, .95), "H": (.4, .95)}


def mouth_track(cues, at, loud):
    """How open and how wide the mouth is, per frame, a touch ahead of the sound and never snapping."""
    n = DATA["frames"] * 4
    raw = np.tile(np.array([0.0, 1.0]), (n, 1))
    for a, b, k in cues:
        i, j = int((a + at - .035) * FPS * 4), int((b + at - .035) * FPS * 4)
        raw[i:max(j, i + 1)] = VIS[k]
        # How far it opens follows the voice itself; the tool is best at when the lips meet and when they round.
        if k not in "XA":
            for f in range(i, max(j, i + 1)):
                v = loud[min(len(loud) - 1, max(0, int((f / 4 / FPS - at + .035) * 100)))]
                raw[f, 0] = .35 * raw[f, 0] + .75 * v
    g = np.exp(-np.linspace(-2.2, 2.2, 13) ** 2 / 2); g /= g.sum()
    return np.stack([np.convolve(np.pad(raw[:, c], 6, "edge"), g, "valid") for c in (0, 1)], 1)[::4]


class Head:
    def __init__(self, k):
        self.k, self.R = k, k["R"]
        skin = k["skin"]
        self.U, self.W = sphere_dirs(96, 128)
        self.o = mesh("head", self.surf(self.U, self.W, 0), grid_faces(96, 128), skin)
        self.parts = [self.o]
        # ears
        for s in (-1, 1):
            U, W = sphere_dirs(24, 32)
            q = np.stack([np.cos(W) * np.sin(U) * .07, -np.cos(W) * np.cos(U) * .13, np.sin(W) * .19], 1)
            q[:, 0] += s * (0.05 * np.exp(-((q[:, 1] / .07) ** 2 + (q[:, 2] / .1) ** 2)) * -1)
            self.parts.append(mesh("ear", q @ rot(s * .35).T + V(s * 1.0, .08, -.08), grid_faces(24, 32), skin))
        self.eyes, self.lids, self.brows, self.glints = [], [], [], []
        for s in (-1, 1):
            c = self.surf(np.array([s * .39]), np.array([.03]), 0)[0] * .885
            self.eyes.append((c, ball("eyeball", .205, k["eye"], 32, 48)))
            self.lids.append((mesh("lidU", np.zeros((14 * 33, 3)), grid_faces(14, 33, False), skin), mesh("lidL", np.zeros((10 * 33, 3)), grid_faces(10, 33, False), skin), tube("lash", 25, 8, k["lash"])))
            self.brows.append(tube("brow", 20, 12, k["hair"]))
            self.glints.append(ball("glint", .026, k["glint"], 10, 12))
            self.parts.append(self.glints[-1])
        n, m = 9, 41
        self.mouth = [mesh("mouthIn", np.zeros((n * m, 3)), grid_faces(n, m, False), k["mouth"]), mesh("teeth", np.zeros((n * m, 3)), grid_faces(n, m, False), k["teeth"]), mesh("tongue", np.zeros((n * m, 3)), grid_faces(n, m, False), k["tongue"])]
        self.lip = tube("lip", 73, 12, k["lip"])
        self.parts += self.mouth + [self.lip] + self.brows + [x for l in self.lids for x in l]
        self.hair()

    def surf(self, u, v, jaw):
        """The face's surface, in head radii, in the direction u (to screen right) and v (up)."""
        x, y, z = np.cos(v) * np.sin(u), -np.cos(v) * np.cos(u), np.sin(v)
        g = lambda cx, cz, w: np.exp(-((x - cx) ** 2 + (z - cz) ** 2) / w ** 2) * (y < 0)
        r = 1 + .055 * (g(-.55, -.38, .3) + g(.55, -.38, .3)) + .135 * g(0, -.14, .095) + .03 * g(0, -.82, .25) + .02 * g(0, -.02, .1)
        r = r - .05 * (g(-.4, .05, .22) + g(.4, .05, .22))
        low = np.clip(-(z + .35) / .6, 0, 1)
        q = np.stack([x * r * (1 - .1 * low), y * r * .94, z * r * .97], -1)
        q[..., 2] -= jaw * .1 * low * np.clip(-y + .2, 0, 1)
        return q

    def hair(self):
        k = self.k
        n, m = 40, 220
        u = np.linspace(-np.pi, np.pi, m, endpoint=False)
        a = np.abs(u)
        if k["who"] == "mummy":
            line = np.interp(a, [0, .5, 1.0, 1.45, 1.75, 2.3, np.pi], [.86, .72, .5, .02, -.25, -.5, -.6])
        else:
            line = np.interp(a, [0, .7, 1.1, 1.35, 1.7, 2.2, np.pi], [.74, .7, .5, -.1, -.12, -.45, -.55])
        T = np.linspace(0, 1, n)[:, None]
        W = line[None] + (np.pi / 2 - line[None]) * T
        U = np.broadcast_to(u, W.shape)
        lift = 1.02 + .075 * np.sqrt(np.clip(T * 5, 0, 1))
        strands = .007 * np.sin(U * 64 + 5 * W) + .005 * np.sin(U * 107 + 3)
        q = self.surf(U.ravel(), W.ravel(), 0).reshape(n, m, 3)
        if k["who"] == "mummy":
            part = np.exp(-(q[..., 0] / .035) ** 2) * (q[..., 1] < .35)
            lift = lift - .05 * part
            strands = .008 * np.sin((q[..., 1] + q[..., 2] * .6) * 46) * (1 - part)
        self.parts.append(mesh("hair", (q * (lift + strands)[..., None]).reshape(-1, 3), grid_faces(n, m), k["hair"]))
        if k["who"] == "mummy":
            U, W = sphere_dirs(48, 96)
            bump = 1 + .035 * np.sin(U * 7 + W * 5)
            self.parts.append(mesh("bun", np.stack([np.cos(W) * np.sin(U), -np.cos(W) * np.cos(U), np.sin(W)], 1) * bump[:, None] * .43 + V(0, .72, .74), grid_faces(48, 96), k["hair"]))
            for i in range(26):  # jasmine around the bun
                th = i / 26 * 2 * np.pi
                d = rot(0, -.75) @ V(math.cos(th) * .43, math.sin(th) * .43, 0)
                self.parts.append(soft("gajra", V(0, .60, .62) + d, (.062, .062, .05), k["white"], .8, rot(th), 10, 14))
            self.parts.append(soft("bindi", self.surf(np.array([0.]), np.array([.33]), 0)[0] * 1.0, (.045, .02, .045), k["red"], 1, n=12, m=16))
            for s in (-1, 1):
                self.parts.append(soft("jhumka", V(s * 1.03, .02, -.33), (.05, .05, .05), k["gold"], 1, n=14, m=20))
                self.parts.append(soft("jhumka2", V(s * 1.03, .02, -.44), (.075, .075, .05), k["gold"], .7, n=14, m=20))
            self.parts.append(soft("nosepin", self.surf(np.array([.115]), np.array([-.15]), 0)[0] * 1.01, (.018, .018, .018), k["gold"], 1, n=10, m=12))
        else:
            r2 = random.Random(9)
            for i in range(46):  # locks, swept up and to one side
                a0 = r2.uniform(-1.5, 1.5) if i < 30 else r2.uniform(1.5, 4.7)
                v0, front = r2.uniform(.95, 1.35), i < 30
                a1, v1 = a0 * .95 + .42 + r2.uniform(-.1, .1), (r2.uniform(.52, .72) if abs(a0) < 1 else r2.uniform(.15, .4)) if front else r2.uniform(-.35, .1)
                w = np.linspace(0, 1, 18)
                base = self.surf(a0 + (a1 - a0) * w, v0 + (v1 - v0) * w, 0)
                h = 1.07 + (.15 if front else .06) * np.sin(w * np.pi) ** .8 + .015 * r2.random()
                q = loft(base * h[:, None], caps(.15 + .05 * r2.random(), 18, .25, .75), caps(.075, 18, .25, .75), np.cross(np.gradient(base, axis=0), base), 14)
                self.parts.append(mesh("lock", q, grid_faces(18, 14), k["hair"]))

    def pose(self, c, R, open_, wide, smile, lid, squint, brow, sad, gaze):
        r = self.R
        jaw = open_
        move(self.o, self.surf(self.U, self.W, jaw))
        for i, s in enumerate((-1, 1)):
            e, eye = self.eyes[i]
            G = R @ rot(gaze[0] - s * .05, gaze[1])
            place(eye, G, c + R @ e * r, r)
            al = np.linspace(.02, np.pi - .02, 33)
            up, lo, lash = self.lids[i]
            arc = lambda b, q: np.stack([-np.cos(al) * q, -np.sin(al) * np.cos(b) * q, np.sin(al) * np.sin(b) * q], -1) + e
            top = math.radians(52 - 74 * lid) + .10 * sad * s * -np.cos(al)
            bot = math.radians(-46 + 26 * max(squint, lid * .7))
            move(up, np.concatenate([arc(top + (1.95 - top) * w, .222) for w in np.linspace(0, 1, 14)]))
            move(lo, np.concatenate([arc(bot + (-1.95 - bot) * w, .212) for w in np.linspace(0, 1, 10)]))
            line = (np.stack([-np.cos(al) * .232, -np.sin(al) * np.cos(top) * .232, np.sin(al) * np.sin(top) * .232], -1) + e)[4:29]
            move(lash, loft(line, caps(.017 if self.k["who"] == "mummy" else .011, 25, .3, .3), caps(.017, 25, .3, .3), V(0, 0, 1), 8))
            place(self.glints[i], R, c + R @ (e + V(-.055, -.197, .075)) * r, r * (1 - ease(lid * 1.6)))
            w = np.linspace(-1, 1, 20)
            u = s * .40 + w * .20
            v = .40 + .05 * brow - .055 * w * w - .10 * sad * w * s + .03 * (w * s < 0) * 0
            move(self.brows[i], loft(self.surf(u, v, 0) * 1.018, caps(self.k["brow"], 20, .5, .5) * 1.0, caps(self.k["brow"] * .7, 20, .5, .5), V(0, 0, 1), 12))
        # the mouth is laid on the face, so it bends with the cheeks and the jaw
        w = .27 * wide * (1 + .22 * smile)
        o = open_ * .30
        p = np.linspace(-1, 1, 41)
        arch = np.sqrt(np.clip(1 - p * p, 0, 1))
        vc = -.44
        top = vc + .13 * smile * p * p + o * .22 * arch + .012 * np.exp(-(p / .35) ** 2) * (1 - open_) * 0
        bot = vc + .13 * smile * p * p - (o * .78 + .009) * arch   # shut lips still leave a dark line
        patch = lambda a, b, ww, h: np.concatenate([self.surf(w * ww * p, a + (b - a) * q, jaw) * h for q in np.linspace(0, 1, 9)])
        move(self.mouth[0], patch(top, bot, 1, 1.004))
        tooth = np.minimum(np.clip(np.abs(top - bot) - .03, 0, 1) * .42, .07)
        move(self.mouth[1], patch(top, top - tooth, .97, 1.010))
        tg = (top - bot) * .42 * np.clip(1 - (p / .72) ** 2, 0, 1)
        move(self.mouth[2], patch(bot + tg, bot, .97, 1.008))
        ang = np.linspace(0, 2 * np.pi, 73)
        pu = np.cos(ang)
        vv = np.where(np.sin(ang) >= 0, np.interp(pu, p, top), np.interp(pu, p, bot))
        # Lips lie almost flat on the face, full in the middle and thin at the corners, outside the opening.
        up = np.sin(ang) >= 0
        t = self.k["lipr"] * np.where(up, .85, 1.1) * (.22 + .78 * np.clip(1 - pu * pu, 0, 1) ** .6)
        vv = vv + np.where(up, .75, -.75) * t
        base = self.surf(w * pu, vv, jaw)
        q = loft(base * 1.002, .010, t, base, 12)
        move(self.lip, q)
        for x in self.parts:
            if x not in self.glints:
                place(x, R, c, r)


def hand_verts(curl, s):
    """Wrist at the origin, fingers along +X, palm facing -Z, thumb on the s side of Y."""
    out = []
    U, W = sphere_dirs(14, 20)
    out.append(np.stack([np.cos(W) * np.cos(U) * .036 + .034, np.cos(W) * np.sin(U) * .034, np.sin(W) * .019], 1))
    for i in range(5):
        thumb = i == 4
        base = V(.02, s * .026, -.006) if thumb else V(.056 - .004 * abs(i - 1.2), s * (.024 - .0165 * i), 0)
        L = [.02, .02, .014] if thumb else [(.021, .024, .022, .017)[i]] * 2 + [.013]
        d = nrm(V(.55, s * .8, -.25)) if thumb else V(1, s * (.10 - .07 * i), 0)
        ax = nrm(V(-s * .55 * -1, .2, .5)) if thumb else V(0, 1, 0)
        pts, a = [base - d * .012, base], 0
        for j in range(3):
            a += curl * ((.35, .5, .4)[j] if thumb else (1.0, 1.15, .8)[j]) + (.10 if not thumb else 0)
            R = np.array(Matrix.Rotation(a if not thumb else -s * a * -1, 3, Vector(ax)))
            pts.append(pts[-1] + R @ d * L[j])
        pts = np.array(pts)
        fine = np.stack([np.interp(np.linspace(0, 4, 15), range(5), pts[:, c]) for c in range(3)], 1)
        r = .0125 if thumb else (.0118, .0122, .0118, .0105)[i]
        out.append(loft(fine, caps(r, 15, 0.1, .2), caps(r, 15, .1, .2), V(0.01, 1, .01) if not thumb else V(0, 0, 1), 12))
    return np.concatenate(out)


def hand_faces():
    f = grid_faces(14, 20)
    n = 280
    for _ in range(5):
        f += [tuple(n + i for i in q) for q in grid_faces(15, 12)]
        n += 180
    return f


# ---------- people ----------
class Person:
    def __init__(self, k):
        self.k = k
        self.head = Head(k)
        self.neck = tube("neck", 8, 24, k["skin"])
        top = k["top"]
        self.torso = tube("torso", 40, 64, [top, k["trim"]], (lambda u: 1 if u < .07 and k["who"] == "son" else 0))
        self.hands, self.sleeves, self.arms, self.cuffs = [], [], [], []
        for s in (-1, 1):
            self.hands.append((mesh("hand", hand_verts(.3, -s), hand_faces(), k["skin"]), s))
            self.sleeves.append(tube("sleeve", 28, 28, [top, k["trim"]], (lambda u: 1 if u > .9 else 0)))
            self.arms.append(tube("arm", 24, 24, k["skin"]))
            for j in range(4 if k["who"] == "mummy" else 0):
                self.cuffs.append((s, j, tube("bangle", 33, 8, k["gold"] if j % 2 == 0 else k["bangle"])))
        self.legs, self.shoes = [], []
        if k["who"] == "son":
            for s in (-1, 1):
                self.legs.append(tube("leg", 28, 32, k["jeans"]))
                self.shoes.append((soft("shoe", (0, -.045, .038), (.052, .098, .044), k["shoe"], .62), soft("sole", (0, -.045, .008), (.058, .105, .017), k["white"], .5), soft("toe", (0, -.115, .026), (.045, .035, .03), k["white"], .8)))
            self.hood = tube("hood", 25, 20, top)
            self.strings = [tube("string", 10, 8, k["white"]) for _ in (0, 1)]
        else:
            self.skirt = tube("skirt", 48, 144, [k["saree"], k["border"]], lambda u: 1 if u > .925 else 0)
            self.pallu = mesh("pallu", np.zeros((60 * 40, 3)), grid_faces(60, 40, False), [k["saree"], k["border"]], [1 if j < 4 or j > 34 else 0 for i in range(59) for j in range(39)])
            sol = self.pallu.modifiers.new("t", "SOLIDIFY"); sol.thickness = .006; sol.offset = 1
            for s in (-1, 1):
                self.shoes.append((soft("foot", (0, -.04, .03), (.038, .08, .026), k["skin"], .75), soft("sandal", (0, -.04, .006), (.046, .09, .009), k["gold"], .6), soft("strap", (0, -.055, .04), (.041, .016, .02), k["gold"], .7)))

    def torso_at(self, line, side, v, th, out=0.0):
        """A point on the clothes: v from hips to neck, th around (0 is screen right, -90° the front)."""
        i = np.clip(v, 0, 1) * 39
        c = np.stack([np.interp(i, range(40), line[:, j]) for j in range(3)], -1)
        ra, rb = np.interp(i, range(40), self.ra) + out, np.interp(i, range(40), self.rb) + out
        a = np.stack([np.interp(i, range(40), side[:, j]) for j in range(3)], -1)
        tan = nrm(line[-1] - line[0])
        a = a - tan * (a @ tan)[..., None]
        a /= np.linalg.norm(a, axis=-1)[..., None]
        b = np.cross(np.broadcast_to(tan, a.shape), a)
        return c + a * (np.cos(th) * ra)[..., None] + b * (np.sin(th) * rb)[..., None]

    def pose(self, p):
        k, who = self.k, self.k["who"]
        P, Rp, Rc = p["pelvis"], rot(*p["hips"]), rot(*p["chest"])
        # spine: up from the hips, bending into the chest's direction
        H = k["torso"]
        mid = P + Rp @ V(0, 0, H * .45)
        N = mid + Rc @ V(0, 0, H * .55)
        line = bend(P - Rp @ V(0, 0, .07 if who == "son" else 0), mid, N + Rc @ V(0, 0, .01), 40)
        u = np.linspace(0, 1, 40)
        side = Rp[:, 0] * (1 - u)[:, None] + Rc[:, 0] * u[:, None]
        br = 1 + .012 * math.sin(p["t"] * 1.9)
        if who == "son":
            self.ra = np.interp(u, [0, .05, .1, .35, .7, .88, 1], [.150, .172, .185, .195, .178, .125, .068]) * br
            self.rb = np.interp(u, [0, .05, .1, .35, .7, .88, 1], [.125, .145, .155, .165, .150, .110, .064]) * br
        else:
            self.ra = np.interp(u, [0, .25, .45, .68, .86, 1], [.165, .148, .150, .168, .118, .052]) * br
            self.rb = np.interp(u, [0, .25, .45, .68, .86, 1], [.140, .125, .132, .152, .100, .05]) * br
        th = np.linspace(0, 2 * np.pi, 64, endpoint=False)
        folds = 1 + .012 * np.sin(th[None] * 5 + u[:, None] * 9) * np.exp(-((u[:, None] - .2) / .25) ** 2)
        move(self.torso, loft(line, self.ra, self.rb, side, 64, folds))
        hr = self.head.R
        c = N + Rc @ V(0, 0, .02) + rot(*p["head"]) @ V(0, -.02, hr * .93)
        move(self.neck, loft(np.linspace(N - Rc @ V(0, 0, .05), c, 8), .058, .055, Rc[:, 0], 24))
        self.head.pose(c, rot(*p["head"]), p["open"], p["wide"], p["smile"], p["lid"], p["squint"], p["brow"], p["sad"], p["gaze"])
        for i, (h, s) in enumerate(self.hands):
            S = N + Rc @ V(s * k["shoulder"], 0, -.065)
            W, d, n, curl = p["hands"][i]
            d = nrm(d); n = nrm(n - d * np.dot(n, d))
            E, W2 = ik(S, W, *k["arm"], p["elbows"][i])
            q = bend(S, E, W2 + d * .012, 40)
            f = np.linspace(0, 1, 40)
            cut = .97 if who == "son" else .42
            seg = lambda a, b, m: np.stack([np.interp(np.linspace(a, b, m), f, q[:, j]) for j in range(3)], 1)
            ref = np.cross(W2 - S, p["elbows"][i])
            g = np.linspace(0, 1, 28)
            if who == "son":
                r = np.interp(g, [0, .3, .6, .86, .9, 1], [.074, .066, .058, .056, .041, .041])
                wr = 1 + (.03 * np.sin(g * 60) * np.exp(-((g - .55) / .16) ** 2) + .03 * np.sin(g * 70) * np.exp(-((g - .82) / .07) ** 2))
                r = caps(r * wr, 28, .12, .03)
            else:
                r = caps(np.interp(g, [0, .4, 1], [.066, .06, .055]), 28, .2, .02)
            move(self.sleeves[i], loft(seg(0, cut, 28), r, r, ref, 28))
            move(self.arms[i], loft(seg(.3, 1, 24), np.interp(np.linspace(0, 1, 24), [0, .5, 1], [.045, .041, .029]), np.interp(np.linspace(0, 1, 24), [0, .5, 1], [.045, .041, .026]), ref, 24))
            move(h, hand_verts(curl, -s))
            R = np.stack([d, np.cross(-n, d), -n], 1)
            place(h, R, W2, k["hand"])
            for (cs, j, o) in self.cuffs:
                if cs == s:
                    at, ax = seg(.86 - j * .035, .87 - j * .035, 2)
                    ax = nrm(ax - at); a = nrm(np.cross(ax, V(.3, .2, 1))); b = np.cross(ax, a)
                    w = np.linspace(0, 2 * np.pi, 33)
                    ring = at + a * np.cos(w)[:, None] * .038 + b * np.sin(w)[:, None] * .038
                    move(o, loft(ring, .0052, .0052, ax, 8))
        for i, parts in enumerate(self.shoes):
            pos, yaw, pitch = p["feet"][i]
            for x in parts:
                place(x, rot(yaw, pitch), pos)
        if who == "son":
            for i, s in enumerate((-1, 1)):
                hip = P + Rp @ V(s * .078, 0, -.03)
                pos, yaw, pitch = p["feet"][i]
                an = pos + rot(yaw, pitch) @ V(0, 0, .07)
                kn, an = ik(hip, an, .225, .19, V(s * .12, -1, .5))
                g = np.linspace(0, 1, 28)
                r = np.interp(g, [0, .5, .9, 1], [.088, .070, .060, .064]) * (1 + .03 * np.sin(g * 55) * np.exp(-((g - .9) / .08) ** 2) + .025 * np.sin(g * 45) * np.exp(-((g - .5) / .1) ** 2))
                move(self.legs[i], loft(bend(hip, kn, an, 28), caps(r, 28, .1, .02), caps(r, 28, .1, .02), Rp[:, 0], 32))
            w = np.linspace(-.35, np.pi + .35, 25)  # the hood lies folded behind the neck
            ring = np.stack([np.cos(w) * .115, np.sin(w) * .10 + .005, .0 + .025 * np.sin(w)], 1)
            move(self.hood, loft((N + V(0, 0, 0)) + (ring + V(0, 0, -.045)) @ Rc.T, caps(.046, 25, .25, .25), caps(.040, 25, .25, .25), Rc[:, 2], 20))
            for i, s in enumerate((-1, 1)):
                v = np.linspace(.9, .62, 10)
                move(self.strings[i], loft(self.torso_at(line, side, v, np.full(10, -np.pi / 2 + s * .28), .006), .0055, .0055, Rc[:, 0], 8))
        else:
            path = p["skirt"]
            q = np.stack([np.interp(np.linspace(0, 1, 48), np.linspace(0, 1, len(path)), path[:, j]) for j in range(3)], 1)
            for _ in range(5):
                q[1:-1] = (q[:-2] + q[1:-1] * 2 + q[2:]) / 4
            g = np.linspace(0, 1, 48)
            sit = p["sit"]
            ra = np.interp(g, [0, .1, .5, 1], [.158, .170, .185 - .015 * sit, .235 - .045 * sit])
            rb = np.interp(g, [0, .1, .5, 1], [.135, .150, .165 - .035 * sit, .20 - .06 * sit])
            a = np.linspace(0, 2 * np.pi, 144, endpoint=False)
            front = np.exp(-((np.abs(((a - np.pi / 2 + np.pi) % (2 * np.pi)) - np.pi)) / .75) ** 2)
            mod = 1 + g[:, None] ** .7 * (.075 * front * np.sin(a * 24) + .03 * np.sin(a * 9 + g[:, None] * 2 + p["t"] * 1.2))
            s2 = np.broadcast_to(Rp[:, 0], (48, 3))
            v = loft(q, ra, rb, s2, 144, mod)
            v[:, 2] = np.maximum(v[:, 2], .006)
            move(self.skirt, v)
            # the pallu: across the front from the right hip, over the left shoulder, down the back
            A, B = np.meshgrid(np.linspace(0, 1, 60), np.linspace(-1, 1, 40), indexing="ij")
            t1 = np.interp(A, [0, .55, .68, 1], [-2.75, -.62, .35, 1.25])
            v1 = np.interp(A, [0, .3, .55, .64, .72, 1], [.10, .38, .80, .925, .86, .10])
            wid = np.interp(A, [0, .3, .6, .75, 1], [.20, .27, .13, .12, .15])
            fold = .005 * np.sin(B * 15 + A * 3)
            pt = self.torso_at(line, side, np.clip(v1 + B * wid * .9, 0, .97), t1 + B * wid * .5, .015 + fold + .012 * np.exp(-((A - .62) / .1) ** 2))
            pt += (np.clip(A - .72, 0, 1) * .25)[..., None] * Rc[:, 1]
            move(self.pallu, pt.reshape(-1, 3))


# ---------- the room ----------
def bx(name, c, h, m, bev=.01, R=None):
    x, y, z = h
    o = mesh(name, [(a * x, b * y, d * z) for a in (-1, 1) for b in (-1, 1) for d in (-1, 1)], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], m)
    o.data.polygons.foreach_set("use_smooth", [False] * 6)
    b = o.modifiers.new("b", "BEVEL"); b.width = bev; b.segments = 4
    place(o, np.eye(3) if R is None else R, V(*c))
    return o


def room():
    teal = mat("sofa", "#1f8f88", .85, sheen=.5, bump=("noise", 260, .35))
    wall = mat("wall", "#dccdb4", .9, bump=("noise", 60, .08))
    low = mat("wainscot", "#8fb8ae", .6)
    white = mat("trim", "#f3eee4", .5)
    wood = mat("wood", "#7a4524", .4, coat=.2, bump=("noise", 18, .2))
    floor = mat("floor", "#a56a3a", .35, coat=.25)
    nt = floor.node_tree
    co, br, no, mx = nt.nodes.new("ShaderNodeTexCoord"), nt.nodes.new("ShaderNodeTexBrick"), nt.nodes.new("ShaderNodeTexNoise"), nt.nodes.new("ShaderNodeMixRGB")
    mp = nt.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1, 14, 1)
    for n, v in (("Scale", 1), ("Brick Width", 1.3), ("Row Height", .16), ("Mortar Size", .003)):
        br.inputs[n].default_value = v
    br.inputs["Color1"].default_value, br.inputs["Color2"].default_value, br.inputs["Mortar"].default_value = lin("#b87a48"), lin("#9c6035"), lin("#4a2a16")
    no.inputs["Scale"].default_value = 3; no.inputs["Detail"].default_value = 8
    mx.blend_type = "MULTIPLY"; mx.inputs[0].default_value = .35
    nt.links.new(co.outputs["Object"], br.inputs["Vector"]); nt.links.new(co.outputs["Object"], mp.inputs[0]); nt.links.new(mp.outputs[0], no.inputs["Vector"])
    nt.links.new(br.outputs[0], mx.inputs[1]); nt.links.new(no.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], nt.nodes["Principled BSDF"].inputs["Base Color"])
    bx("floor", (0, -1, -.05), (6, 5, .05), floor)
    bx("wall", (0, 1.05, 2), (6, .05, 2.2), wall)
    bx("wains", (0, .99, .35), (6, .02, .35), low); bx("rail", (0, .98, .71), (6, .03, .02), white); bx("skirting", (0, .97, .05), (6, .03, .05), white)
    for i in range(-6, 7):
        bx("panel", (i * .62, .965, .39), (.24, .008, .22), low, .02)
    # sofa
    soft("base", (0, .10, .13), (.98, .40, .12), teal, .22)
    for s in (-1, 1):
        soft("seat", (s * .42, .02, .245), (.425, .39, .085), teal, .34)
        soft("back", (s * .42, .36, .52), (.43, .14, .27), teal, .42, rot(0, -.16))
        soft("arm", (s * .97, .08, .26), (.13, .42, .24), teal, .4)
        for y in (-.2, .38):
            bx("foot", (s * .85, y, .02), (.03, .03, .04), wood)
    soft("pillow", (.76, .13, .50), (.16, .07, .16), mat("p1", "#f2b632", .9, sheen=.5, bump=("noise", 300, .4)), .55, rot(-.3, -.3, .25))
    soft("pillow", (-.78, .15, .50), (.16, .07, .16), mat("p2", "#e8654a", .9, sheen=.5, bump=("noise", 300, .4)), .55, rot(.3, -.3, -.2))
    # rug
    for i, (r, c) in enumerate(((1.35, "#d98f4e"), (1.24, "#f4ead8"), (.92, "#d98f4e"), (.86, "#f4ead8"), (.5, "#2f8f88"), (.45, "#f4ead8"))):
        a = np.linspace(0, 2 * np.pi, 120, endpoint=False)
        z = .008 + i * .0012
        mesh("rug", [(math.cos(x) * r, -.65 + math.sin(x) * r * .72, z) for x in a] + [(math.cos(x) * (r + .012), -.65 + math.sin(x) * (r + .012) * .72, 0) for x in a], [tuple(range(120))] + [(j, 120 + j, 120 + (j + 1) % 120, (j + 1) % 120) for j in range(120)], mat("rug%d" % i, c, 1, sheen=.6, bump=("noise", 180, 1.0)))
    # pictures
    for x, z, w, h, c1, c2 in ((-.32, 1.42, .22, .28, "#f3dfb0", "#e2824f"), (.24, 1.36, .17, .20, "#bfe0e0", "#2b7f86"), (.62, 1.5, .12, .15, "#f6d6d0", "#b8405e")):
        bx("frame", (x, .975, z), (w, .02, h), wood, .008); bx("mount", (x, .953, z), (w - .025, .004, h - .025), white, .001); bx("art", (x, .948, z), (w - .055, .004, h - .055), mat("art", c1, .8), .001)
        soft("sun", (x + w * .2, .944, z + h * .3), (w * .2, .003, w * .2), mat("s", "#fff3d0", .8), 1)
        soft("hill", (x - w * .1, .943, z - h * .52), (w * .62, .003, h * .36), mat("h", c2, .8), .9)
    # plant
    leaf = mat("leaf", "#2f8a3e", .35, coat=.3, sss=.05)
    soft("pot", (-1.32, .42, .19), (.17, .17, .19), mat("pot", "#f1ede6", .3, coat=.6), .5); soft("soil", (-1.32, .42, .36), (.14, .14, .02), mat("soil", "#3a2416", 1), .8)
    r = random.Random(3)
    for i in range(17):
        a, L = i * 2.4, r.uniform(.55, 1.0)
        d = V(math.cos(a), math.sin(a) * .7, 0)
        root = V(-1.32, .42, .36)
        w = np.linspace(0, 1, 22)
        q = root + np.outer(w ** 1.6 * L * .42, d) + np.outer(np.sin(w * 1.75) * L, V(0, 0, 1))
        wide = np.where(w < .35, .008, .085 * np.sin(np.clip((w - .35) / .65, 0, 1) * np.pi) ** .7 + .006)
        mesh("leaf", loft(q, wide, .006, np.cross(d, V(0, 0, 1)), 12), grid_faces(22, 12), leaf)
    # lamp
    bx("pole", (1.32, .5, .75), (.013, .013, .75), wood); soft("lampfoot", (1.32, .5, .02), (.15, .15, .025), wood, .6)
    a = np.linspace(0, 2 * np.pi, 48, endpoint=False)
    shade = mat("shade", "#ffe2ae", .9, emit=1.5)
    mesh("shade", [(1.32 + math.cos(x) * R, .5 + math.sin(x) * R, z) for R, z in ((.24, 1.36), (.15, 1.68)) for x in a], grid_faces(2, 48), shade)
    # curtain
    q = [(-1.95 + .85 * i / 119, .86 + .045 * math.sin(i * .62) + .02 * math.sin(i * .23), z) for z in (0.03, 2.6) for i in range(120)]
    mesh("curtain", q, grid_faces(2, 120, False), mat("curtain", "#f0b54a", .9, sheen=.4, bump=("noise", 200, .2)))


def light(kind, loc, at, energy, size=1, color=(1, 1, 1)):
    L = bpy.data.lights.new(kind, kind)
    L.energy, L.color = energy, color
    if kind == "AREA":
        L.shape = "DISK"; L.size = size
    if kind == "SUN":
        L.angle = size
    o = bpy.data.objects.new(kind, L)
    o.location = loc
    o.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(o)


room()
light("AREA", (-2.4, -3.2, 3.0), (0, -.2, .6), 150, 1.7, (1, .93, .84))   # the window
light("AREA", (2.8, -3.4, 1.7), (0, -.2, .7), 34, 2.4, (.82, .89, 1))      # soft fill
light("AREA", (1.7, .15, 2.4), (0, -.3, .7), 26, .7, (1, .78, .55))          # warm edge from the lamp's side
light("AREA", (-1.6, .15, 2.4), (-.3, -.3, .7), 26, .7, (1, .9, .8))
wd = bpy.data.worlds.new("w"); bpy.context.scene.world = wd; wd.use_nodes = True
wd.node_tree.nodes["Background"].inputs[0].default_value = (.75, .82, 1, 1); wd.node_tree.nodes["Background"].inputs[1].default_value = .28
bpy.context.scene.view_settings.view_transform = "Standard"
bpy.context.scene.view_settings.look = "None"
bpy.context.scene.view_settings.exposure = -.12

shared = dict(
    eye=eye_mat(), glint=mat("glint", "#ffffff", .2, emit=3), mouth=mat("mouth", "#3a0a0e", .6), teeth=mat("teeth", "#fbf7ef", .25, coat=.5),
    tongue=mat("tongue", "#d9606a", .4, sss=.2), white=mat("white", "#f6f3ec", .6), gold=mat("gold", "#e8b04a", .28, metal=1), red=mat("red", "#c3122f", .3, coat=.5), lash=mat("lash", "#120a08", .6))
mummy = Person(dict(shared, who="mummy", R=.265, skin=mat("skinM", "#c98a5e", .48, sss=.22), hair=mat("hairM", "#17100e", .32, coat=.35), brow=.028, lip=mat("lipM", "#a4484a", .62, sss=.2, spec=.2), lipr=.026,
    top=mat("blouse", "#f0a91c", .7, sheen=.3, bump=("noise", 320, .3)), trim=shared["gold"], bangle=mat("bangle", "#c3122f", .15, coat=1), saree=mat("saree", "#c2185b", .5, sheen=.4, bump=("noise", 380, .25)), border=mat("border", "#e0a83c", .35, metal=.7, bump=("noise", 160, .5)),
    torso=.36, shoulder=.135, arm=(.205, .20), hand=1.05))
son = Person(dict(shared, who="son", R=.255, skin=mat("skinS", "#c08258", .5, sss=.22), hair=mat("hairS", "#1a100c", .38, coat=.3), brow=.034, lip=mat("lipS", "#94523c", .65, sss=.2, spec=.2), lipr=.015,
    top=mat("hoodie", "#f07a1d", .9, sheen=.6, bump=("noise", 300, .5)), trim=mat("rib", "#d9650f", .9, sheen=.4, bump=("wave", 90, .6)), jeans=mat("jeans", "#2c4a7c", .85, bump=("noise", 420, .5)), shoe=mat("shoe", "#d8342f", .5, coat=.2),
    torso=.33, shoulder=.14, arm=(.19, .19), hand=1.0))

cup = tube("cup", 14, 48, mat("cup", "#f7f2e8", .18, coat=1))
band = tube("band", 4, 48, mat("cupband", "#2b7f86", .2, coat=1))
tea = soft("tea", (0, 0, 0), (.037, .037, .002), mat("tea", "#a8622e", .12, coat=.6), 1, n=8, m=40)
ear_ = tube("cupear", 20, 12, cup.data.materials[0])

cam = bpy.data.cameras.new("c"); camo = bpy.data.objects.new("c", cam); bpy.context.collection.objects.link(camo); bpy.context.scene.camera = camo
cam.sensor_fit = "HORIZONTAL"; cam.sensor_width = 36; cam.lens = 80
cam.dof.use_dof = True; cam.dof.aperture_fstop = 1.1

# ---------- the acting ----------
SAY = DATA["say"]  # when each line starts
T1, T2 = SAY
MOUTH = [mouth_track(DATA["lips"][0], T1, DATA["loud"][0]), mouth_track(DATA["lips"][1], T2, DATA["loud"][1])]
END1, END2 = T1 + DATA["lips"][0][-1][1], T2 + DATA["lips"][1][-1][1]
GIVE = END1 - .25          # the cup changes hands
HUG = END2 - .15
WALK, TURN, SIT = 2.5, 2.95, 3.75
X0, X1, STEP = -1.62, -.36, .21


def blink(t, times):
    return max([0] + [1 - abs((t - b) / .075) if abs(t - b) < .075 else 0 for b in times])


def stride(t, side):
    """A foot's place along the walk, its height and its pitch. Planted feet don't slide."""
    n = round((X1 - X0) / STEP)
    T = WALK / n
    u = t / T
    i = math.floor(u)
    if i >= n:
        return X1, 0, 0
    mine = (i % 2 == 0) == (side < 0)
    fr = u - i
    lastp = lambda j: min(X1, X0 + STEP * (j + .5))
    if mine:
        w = ease(fr)
        return lastp(i - 1) + (min(X1, lastp(i + 1)) - lastp(i - 1)) * w, .055 * math.sin(fr * math.pi), .5 * math.sin(fr * 2 * math.pi) * -1
    return lastp(i), 0, .25 * max(0, fr - .6)


def pose(frame):
    t = frame / FPS
    walk = 1 - ease((t - WALK + .25) / .35)
    turn = ease((t - WALK + .15) / (TURN - WALK + .25))
    sit = ease((t - TURN) / (SIT - TURN))
    hug = ease((t - HUG) / .8)
    beat = t / (WALK / round((X1 - X0) / STEP))
    sq = hug * (.5 + .5 * math.sin(max(0, t - HUG - .8) * 2.6))  # a slow squeeze
    # the cup
    C = K(t, (0, (0, 0, 0)), (.01, (0, 0, 0)))
    carry = V(X0 + (X1 - X0) * min(1, t / WALK) + .20 * (1 - turn) + .13 * turn, -.62 - .02 * (1 - turn) - .20 * turn + .32 * sit, .66 - .02 * sit + .008 * math.sin(beat * 2 * math.pi) * walk)
    offer, give, rest = V(.03, -.48, .70), V(.07, -.48, .70), V(.60, -.45, .50)
    a, b, c = ease((t - T1 + .1) / .8), ease((t - GIVE) / .5), ease((t - GIVE - .45) / .8)
    C = carry + (offer - carry) * a
    C = C + (give - C) * b
    C = C + (rest - C) * c + V(0, -.07, .05) * math.sin(c * math.pi)
    # Mummy
    yaw = 1.35 * (1 - turn)
    x = X0 + (X1 - X0) * min(1, t / WALK)
    P = V(x, -.62 + .45 * sit, .42 - .055 * sit - .05 * math.sin(sit * math.pi) * 0 + .012 * abs(math.sin(beat * math.pi)) * walk) + V(.05, .03, 0) * hug
    lean = .55 * math.sin(sit * math.pi) + .04 * walk
    talk = 1 if T1 < t < END1 else 0
    hy, hp, hr = K(t, (0, (1.2, .05, 0)), (1.2, (.95, .02, .06)), (2.3, (.9, .05, 0)), (3.0, (.25, .12, 0)), (3.8, (.35, .1, 0)), (4.2, (.8, .03, .06)), (END1, (.78, .05, .08)), (GIVE + .5, (.72, .22, .02)), (T2 + .2, (.8, .06, .08)), (HUG, (.75, .1, .06)), (HUG + .8, (.38, .20, .20)), (20, (.38, .20, .20)))
    o, w = MOUTH[0][frame]
    hp += .05 * o * talk + .03 * wob(t * 2, 1) * talk
    feet = []
    for s in (-1, 1):
        fx, fz, fp = stride(t, s)
        away = V(fx, -.62 + s * -.055, fz)          # walking to the right, her left foot is the far one
        here = V(X1 + s * .06, -.62, 0)
        feet.append((away + (here - away) * turn, 1.35 * (1 - turn), fp * walk))
    mid = (feet[0][0] + feet[1][0]) / 2
    hem = V(mid[0], mid[1], .03) + V(-.02 * walk, 0, 0)
    knee = V(P[0], P[1] - .25, P[2] + .02)
    stand = np.linspace(P + V(0, 0, .03), hem, 12)
    seated = np.concatenate([np.linspace(P + V(0, .0, .03), knee, 6), np.linspace(knee + V(0, -.05, -.05), V(P[0], P[1] - .33, .03), 6)])
    R = rot(yaw)
    swing = math.sin(beat * math.pi) * .13 * walk
    # her hands: [wrist, fingers' direction, palm's direction, curl]
    gd = nrm(K(t, (0, (1, -.25, 0)), (WALK, (1, -.25, 0)), (TURN + .2, (.1, -1, 0)), (T1, (.2, -1, 0)), (T1 + .7, (1, -.25, 0)), (20, (1, -.25, 0))))
    gn = nrm(K(t, (0, (.0, 1, 0)), (WALK, (.0, 1, 0)), (TURN + .2, (-1, 0, 0)), (T1, (-1, 0, 0)), (T1 + .7, (-.2, -1, 0)), (20, (-.2, -1, 0))))
    far = C - gd * .05 - gn * .052 + V(0, 0, -.024)                    # the hand with the cup
    lap = P + V(.10, -.30, .13)
    let = ease((t - GIVE - .28) / .55)
    L = far + (lap - far) * let + V(-.05, 0, .03) * math.sin(let * math.pi)
    Ld, Ln, Lc = gd + (V(.25, -.95, -.15) - gd) * let, gn + (V(0, 0, -1) - gn) * let, 1.0 - .75 * ease(let * 2)
    near = P + R @ V(-.24, -swing * 1.4 - .03, .02)
    lap2 = P + V(-.12, -.29, .13)
    N1 = near + (lap2 - near) * sit
    Nd = nrm(R @ V(0, -.25, -1)) * (1 - sit) + V(.15, -.95, -.15) * sit
    Nn = nrm(R @ V(1, 0, 0)) * (1 - sit) + V(0, 0, -1) * sit
    wave = talk * ease((t - T1) / .4) * (1 - ease((t - END1 + .3) / .4))   # talks with the free hand
    N1 = N1 + (P + V(-.17, -.27, .30 + .035 * wob(t * 3, 2)) - N1) * wave
    Nd = Nd + (V(.25, -.5, .8) - Nd) * wave; Nn = Nn + (V(.8, -.3, -.3) - Nn) * wave
    # the hug: one arm round his back, the other hand on his arm
    son_x = .36 - .17 * hug
    back = V(son_x + .10, -.0, .66 + .02 * math.sin(t * 2.6)); front = V(son_x + .03, -.315, .60 + .012 * sq)
    L = L + (back - L) * hug + V(.05, -.10, .16) * math.sin(hug * math.pi); Ld = Ld + (V(1, -.35, -.1) - Ld) * hug; Ln = Ln + (V(0, -1, 0) - Ln) * hug; Lc = Lc + (.35 - Lc) * hug
    N1 = N1 + (front - N1) * hug + V(0, -.10, .05) * math.sin(hug * math.pi); Nd = Nd + (V(1, .25, .25) - Nd) * hug; Nn = Nn + (V(.1, 1, 0) - Nn) * hug
    happy = max(hug, .0)
    mummy.pose(dict(t=t, pelvis=P, hips=(yaw + .10 * swing * 5 * walk, .0, .05 * math.sin(beat * math.pi) * walk), chest=(yaw + .38 * a * sit - .15 * hug, lean + .05 * a + .03 * math.sin(t * 1.9) * .3 - .09 * hug, .10 * a - .02 * hug - .03 * math.sin(beat * math.pi) * walk),
        head=(hy + .02 * wob(t, 3), hp + .015 * wob(t, 4), hr + .015 * wob(t, 5)), open=o, wide=w, smile=.55 + .25 * hug + .1 * walk - .2 * o, lid=max(blink(t, (1.4, 3.05, 5.9, 7.6)), ease((t - HUG - .5) / .35)), squint=.25 + .75 * happy, brow=.35 + .5 * talk * (.5 + .5 * math.sin(t * 5)) + .5 * hug, sad=.35 * hug,
        gaze=(K(t, (0, .1), (3.0, .1), (3.6, .25), (GIVE, .25), (GIVE + .3, .05), (GIVE + .9, .2), (20, .2)) * 1.0, float(K(t, (0, 0), (GIVE - .1, 0), (GIVE + .2, .25), (GIVE + .9, 0), (20, 0)))),
        hands=[(N1, Nd, Nn, .35 + .1 * wob(t, 6) - .1 * hug), (L, Ld, Ln, Lc)], elbows=[nrm(R @ V(-.7, .5, -.6)) * (1 - hug) + V(-.5, -.6, -.6) * hug, nrm(R @ V(.6, .4, -.8)) * (1 - hug) + V(.2, .5, -.5) * hug], feet=feet, skirt=stand + (seated - stand) * sit, sit=sit))
    # Son
    P = V(.36 - .05 * hug, -.17 - .03 * hug, .365)
    talk = 1 if T2 < t < END2 else 0
    hy, hp, hr = K(t, (0, (-.25, .35, 0)), (.5, (-.25, .35, 0)), (1.0, (-.95, .0, -.05)), (2.4, (-.75, -.02, 0)), (3.8, (-.75, 0, .0)), (T1 + .5, (-.78, .0, -.08)), (GIVE - .2, (-.72, .22, 0)), (GIVE + .5, (-.3, .32, 0)), (T2 - .05, (-.7, .0, -.05)), (T2 + .9, (-.72, -.05, -.12)), (HUG, (-.62, .0, -.12)), (HUG + .8, (-.10, .20, -.42)), (20, (-.10, .20, -.42)))
    o, w = MOUTH[1][frame]
    hp += .05 * o * talk + .03 * wob(t * 2, 7) * talk
    feet = []
    for i, s in enumerate((-1, 1)):
        k = math.sin(t * 3.1 + i * math.pi) * .035 * (1 - hug * .6)
        feet.append((P + V(s * .085, -.30 + k * 1.3, -.235 + abs(k) * .3), s * .12, -.15 - k * 3))
    take = ease((t - GIVE + .55) / .6)
    sd = nrm(K(t, (0, (-.3, -1, 0)), (GIVE - .2, (-1, -.35, 0)), (GIVE + .45, (-1, -.35, 0)), (GIVE + 1.2, (-.25, -1, 0)), (20, (-.25, -1, 0))))
    sn = nrm(K(t, (0, (-1, 0, 0)), (GIVE - .2, (.3, -1, 0)), (GIVE + .45, (.3, -1, 0)), (GIVE + 1.2, (-1, .25, 0)), (20, (-1, .25, 0))))
    grab = (C if t > GIVE else offer) - sd * .05 - sn * .052 + V(0, 0, -.018 * (1 - c))
    lapR, lapL = P + V(.13, -.26, .10), P + V(-.12, -.27, .10)
    Rr = lapR + (grab - lapR) * take + V(0, -.05, .06) * math.sin(take * math.pi)
    Rd = V(-.2, -1, -.1) + (sd - V(-.2, -1, -.1)) * take; Rn = V(0, 0, -1) + (sn - V(0, 0, -1)) * take
    say = talk * ease((t - T2) / .35)
    Ls = lapL + (P + V(-.10, -.25, .30 + .03 * wob(t * 3, 9)) - lapL) * say * (1 - hug)   # hand to his heart
    waist = V(-.36 + .02, -.33, .53)
    Ls = Ls + (waist - Ls) * hug + V(0, -.09, .06) * math.sin(hug * math.pi)
    Lsd = V(.1, -1, -.1) + (V(.75, .3, .6) - V(.1, -1, -.1)) * say * (1 - hug); Lsd = Lsd + (V(-1, .28, .1) - Lsd) * hug
    Lsn = V(0, 0, -1) + (V(.1, 1, 0) - V(0, 0, -1)) * max(say, hug)
    son.pose(dict(t=t + .7, pelvis=P, hips=(-.12 - .2 * hug, 0, -.06 * hug), chest=(-.25 - .2 * take * (1 - c) - .30 * hug, .04 + .10 * take * (1 - c) + .24 * hug, -.05 - .36 * hug),
        head=(hy + .02 * wob(t, 8), hp + .015 * wob(t, 9), hr + .015 * wob(t, 10)), open=o, wide=w, smile=float(K(t, (0, .2), (.9, .2), (1.3, .85), (20, .85))) - .25 * o, lid=max(blink(t, (.8, 2.7, 5.2, 7.2)), ease((t - HUG - .35) / .35), .25 * (1 - ease(t / .9))), squint=.25 + .75 * hug + .3 * talk, brow=.3 + .6 * ease((t - .7) / .4) * (1 - ease((t - 2) / .5)) + .5 * talk, sad=.25 * talk + .3 * hug,
        gaze=(float(K(t, (0, 0), (.5, 0), (.75, -.3), (20, -.2))), float(K(t, (0, .2), (.5, .2), (.8, 0), (GIVE - .2, 0), (GIVE, .2), (GIVE + .6, .1), (T2 - .1, 0), (20, 0)))),
        hands=[(Ls, Lsd, Lsn, .3), (Rr, Rd, Rn, .3 + .7 * ease((take - .7) / .3))], elbows=[V(-.5, -.1, -.8) * (1 - hug) + V(-.1, -.5, -.8) * hug, V(.8, .2, -.6)], feet=feet))
    # the cup itself, upright whatever the hands do
    z = np.concatenate([np.linspace(0, 1, 9), np.linspace(1, .25, 5)])
    r = np.concatenate([np.interp(np.linspace(0, 1, 9), [0, .1, .5, 1], [.002, .026, .036, .043]), np.interp(np.linspace(1, .25, 5), [.25, 1], [.03, .040])])
    move(cup, loft(C + np.outer(z * .085 - .042, V(0, 0, 1)) + V(0, 0, 1) * np.linspace(0, 1e-5, 14)[:, None], r, r, V(1, 0, 0), 48))
    zz = np.linspace(.62, .78, 4); move(band, loft(C + np.outer(zz * .085 - .042, V(0, 0, 1)), np.interp(zz, [.5, 1], [.0367, .0437]), np.interp(zz, [.5, 1], [.0367, .0437]), V(1, 0, 0), 48))
    place(tea, np.eye(3), C + V(0, 0, .026))
    w = np.linspace(-1.9, 1.9, 20); dirh = nrm(V(.75, -.65, 0))
    move(ear_, loft(C + np.outer(.033 + np.cos(w) * .024, dirh) + np.outer(np.sin(w) * .024, V(0, 0, 1)), .0055, .0055, np.cross(dirh, V(0, 0, 1)), 12))
    # the camera: width of the picture in metres, and what it looks at
    if t < T1 - .15:
        u = ease(t / 3.4); at, wide_, off = V(min(-.06, X0 + (X1 - X0) * min(1, t / WALK) + .36 + .04 * u), -.3, .74), 1.62 - .12 * u, V(.25 - .1 * u, 0, .22)
    elif t < T2 - .15:
        u = (t - T1) / (T2 - T1); at, wide_, off = V(-.03 + .04 * u, -.3, .78), 1.22 - .06 * u, V(.35, 0, .12)
    elif t < HUG + .05:
        u = (t - T2) / (HUG - T2); at, wide_, off = V(.43, -.3, .80), .90 - .06 * u, V(-.7, 0, .06)
    else:
        u = ease((t - HUG) / 3); at, wide_, off = V(-.05, -.3, .78), 1.18 - .18 * u, V(.12, 0, .14)
    dist = wide_ * cam.lens / 36
    eye = at + nrm(V(off[0] * .5, -1, off[2] * .6)) * dist
    camo.location = eye
    camo.rotation_euler = Vector(at + V(0, 0, .10) - eye).to_track_quat("-Z", "Y").to_euler()
    cam.dof.focus_distance = dist - .05
