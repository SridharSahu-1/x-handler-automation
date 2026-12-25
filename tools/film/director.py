"""Acts out a story on the kit. DATA has the lines (who, start, end, what each person does, which shot) and the sound of each.

Every act is written once, for someone whose partner is on their right on screen, and mirrored for the other one.
x is towards the partner, y towards the wall (so minus is towards the camera), z up, measured from the hips."""
LINES, LEFT, RIGHT = DATA["lines"], DATA["cast"][0], DATA["cast"][1]
END = DATA["frames"] / FPS
DOWN, UP = V(0, 0, -1), V(0, 0, 1)

LAP_IN, LAP_OUT = ((.12, -.28, .125), (-.12, -1, -.12), DOWN, .3, 0), ((-.12, -.28, .125), (.12, -1, -.12), DOWN, .3, 0)
GRIP = .04   # fingers lie flat behind a phone
EL_IN, EL_OUT = (.7, .2, -.7), (-.6, .2, -.7)
OPEN_OUT = ((-.18, -.28, .31), (-.25, -.5, .8), (.6, -.7, -.1), .3, 0)


def act(name, t, k):
    """What the body does: chest and head (yaw, pitch, roll), face (smile, squint, brow, sad, lid), eyes, two hands."""
    w = lambda i, sp=1.0: wob(t * sp, k + i)
    d = dict(chest=(.12, .04, 0), head=(.75, .02, .03), face=(.35, .2, .1, 0, 0), gaze=(.08, 0), hi=LAP_IN, ho=LAP_OUT, ei=EL_IN, eo=EL_OUT)
    lift = lambda h, dz, dx=0: ((h[0][0] + dx, h[0][1], h[0][2] + dz), *h[1:])
    if name == "rush":        # hurrying in with the phone held out in front
        d.update(chest=(0, .10, 0), head=(-.32, .0, .05), face=(-.35, 0, 1.0, .9, -.12), gaze=(0, 0), hi=((.06, -.33, .36 + .012 * w(1, 4)), (0, -.25, 1), (-.93, -.3, .05), GRIP, 0), ho=((-.24, -.03 - .10 * math.sin(t * 8), .10), (0, -.45, -1), (1, 0, 0), .4, 0))
    elif name == "worry":
        d.update(chest=(.2, .08, 0), face=(-.3, .05, .8, 1, 0), ho=lift(OPEN_OUT, .02 * w(1, 3)))
    elif name == "surprise":
        d.update(chest=(.1, -.06, 0), head=(.78, -.06, 0), face=(.05, 0, 1.1, .2, -.3), hi=lift(((.10, -.29, .26), (.2, -.6, .8), (0, -1, -.2), .25, 0), .01 * w(1, 3)))
    elif name == "show":      # the phone, held up for the other one (and us) to see
        d.update(chest=(.32, .09, .06), head=(.8, .04, .06), face=(-.25, .1, .9, .9, -.05), hi=((.31, -.35, .27 + .01 * w(1, 3)), (.12, -.12, 1), (.35, -.93, .1), GRIP, 0), ho=lift(OPEN_OUT, .035 * w(2, 3)))
    elif name == "look":      # leaning in to see it
        d.update(chest=(.28, .12, .05), head=(.62, .16, .06), face=(0, .45, .2, .1, 0), gaze=(.1, .12))
    elif name == "read":      # the phone in front of one's own chest
        d.update(chest=(.08, .08, 0), head=(.05, .34, 0), face=(.05, .3, .3, .1, 0), gaze=(0, .2), hi=((.10, -.34, .17), (-.1, -.62, .78), (-.05, .78, .62), GRIP, 0))
    elif name == "explain":   # one finger up, the phone kept in the other hand
        d.update(chest=(.2, .05, .02), head=(.7, .0, .06 + .03 * w(3, 2)), face=(.5, .2, .45 + .2 * w(4, 3), 0, 0), hi=((.14, -.33, .20), (.1, -.6, .8), (-.1, .8, .6), GRIP, 0), ho=((-.17, -.30, .36 + .03 * w(1, 3)), (.05, -.2, 1), (.25, -1, 0), 1, 1))
    elif name == "present":   # shows it too, calm and sure
        d.update(chest=(.2, .06, .03), head=(.6, .03, .06), face=(.6, .25, .5, 0, 0), hi=((.10, -.36, .30), (.05, -.12, 1), (.1, -1, .1), GRIP, 0))
    elif name == "count":     # weighing it on an open palm
        d.update(chest=(.22, .06, .03), head=(.72, .03, .08), face=(.55, .25, .3 + .3 * w(4, 3), 0, 0), hi=((.14, -.33, .20), (.1, -.6, .8), (-.1, .8, .6), GRIP, 0), ho=((-.16 + .03 * w(1, 2), -.33, .28 + .03 * w(2, 3)), (-.25, -.9, .3), (.1, -.25, 1), .2, 0))
    elif name == "listen":
        d.update(face=(.15, .15, .35, .35, 0), head=(.78, .03, .08))
    elif name == "hope":      # relief on its way: hands together
        d.update(chest=(.24, .05, .03), head=(.8, -.03, .1), face=(.65, .1, .9, .5, -.08), hi=((.035, -.31, .31), (-.12, -.3, 1), (-1, -.1, 0), .15, 0), ho=((-.035, -.31, .31), (.12, -.3, 1), (1, -.1, 0), .15, 0))
    elif name == "sure":      # nods, warm
        d.update(chest=(.2, .05, .03), head=(.74, .07 + .10 * math.sin(t * 7), .06), face=(1, .5, .4, 0, 0), ho=((-.03, -.27, .27), (.75, .1, .5), (.1, 1, 0), .3, 0), hi=((.14, -.33, .16), (.1, -.7, .6), (-.1, .7, .7), GRIP, 0))
    elif name == "relief":
        d.update(chest=(.1, -.05, 0), head=(.45, -.04, .08), face=(1, .7, .4, .1, .25), ho=((-.02, -.27, .29), (.75, .1, .5), (.1, 1, 0), .3, 0))
    elif name == "gimme":     # palm up, waiting to be paid
        d.update(chest=(.36, .10, .05), head=(.78, .03, .12), face=(1, .45, .75 + .3 * math.sin(t * 6), 0, 0), hi=((.29, -.35, .25 + .008 * math.sin(t * 9)), (.85, -.5, .12), (0, -.3, 1), .12 + .10 * math.sin(t * 9), 0), ho=((-.17, -.24, .14), (.5, -.8, -.2), DOWN, .4, 0))
    elif name == "caught":    # turns slowly to us, stunned
        d.update(chest=(-.05, -.04, 0), head=(-.05, .02, -.05), face=(-.12, 0, 1.25, .55, -.28), gaze=(0, 0), hi=((.14, -.33, .18), (.1, -.7, .6), (-.1, .7, .7), GRIP, 0))
    out = {}
    for key, v in d.items():
        out[key] = np.concatenate([np.ravel(np.array(x, float)) for x in v]) if key in ("hi", "ho") else np.array(v, float)
    return out


def track(who):
    """[(when, act)] for one person: each line says what they do, and `mid` what they change to part-way."""
    out = [(-9, LINES[0]["do"][who])]
    for l in LINES:
        if who in l["do"]:
            # The speaker moves a little before the words; the other reacts a little after.
            out.append((l["start"] - (.6 if "take" in l else .22) if l["who"] == who else l["start"] + .18, l["do"][who]))
        for m in l.get("mid", []):
            if who in m["do"]:
                out.append((l["start"] + m["at"] * (l["end"] - l["start"]), m["do"][who]))
    return out


TRACK = {w: track(w) for w in (LEFT, RIGHT)}
MOUTH = {w: np.tile(np.array([0.0, 1.0]), (DATA["frames"], 1)) for w in (LEFT, RIGHT)}
for i, l in enumerate(LINES):
    m = mouth_track(DATA["lips"][i], l["start"], DATA["loud"][i])
    a, b = max(0, int((l["start"] - .1) * FPS)), int((l["end"] + .15) * FPS)
    MOUTH[l["who"]][a:b] = m[a:b]
r3 = random.Random(5)
BLINKS = {w: [x * 2.7 + r3.uniform(0, 1.6) for x in range(20)] for w in (LEFT, RIGHT)}

# the one on the left walks in during the first line, and sits down during the second
ENTER = DATA.get("enter")
WALK, SITTING = 2.0, (LINES[1]["start"] + .05, LINES[1]["start"] + .85) if ENTER else None
X0, X1, STEP = -1.45, -.36, .218


def stride(t, side):
    n = round((X1 - X0) / STEP)
    u = t / (WALK / n)
    i = math.floor(u)
    if i >= n:
        return X1, 0, 0
    fr, spot = u - i, lambda j: min(X1, X0 + STEP * (j + .5))
    if (i % 2 == 0) == (side < 0):
        return spot(i - 1) + (spot(i + 1) - spot(i - 1)) * ease(fr), .06 * math.sin(fr * math.pi), -.5 * math.sin(fr * 2 * math.pi)
    return spot(i), 0, .25 * max(0, fr - .6)


# ---------- the phone ----------
black = mat("phone", "#15171c", .25, coat=1)
phone = soft("phone", (0, 0, 0), (.043, .0065, .084), black, .22, n=40, m=80)
SCREENS = []
for i, png in enumerate(DATA["screens"]):
    open(f"/tmp/s{i}.png", "wb").write(png)
    m = bpy.data.materials.new("screen"); m.use_nodes = True
    nt, b = m.node_tree, m.node_tree.nodes["Principled BSDF"]
    tx = nt.nodes.new("ShaderNodeTexImage"); tx.image = bpy.data.images.load(f"/tmp/s{i}.png")
    nt.links.new(tx.outputs[0], b.inputs["Emission Color"]); b.inputs["Emission Strength"].default_value = .95
    b.inputs["Base Color"].default_value = (.01, .01, .01, 1); b.inputs["Roughness"].default_value = .3
    o = mesh("screen", [(-.0385, -.0072, -.077), (.0385, -.0072, -.077), (.0385, -.0072, .077), (-.0385, -.0072, .077)], [(0, 1, 2, 3)], m)
    uv = o.data.uv_layers.new()
    for j, c in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
        uv.data[j].uv = c
    SCREENS.append(o)


def held(who, idx):
    W, d, n = PEOPLE[who].wrists[idx]
    n = nrm(n - d * np.dot(n, d))
    return W + d * .088 + n * .030, np.stack([np.cross(-n, d), -n, d], 1)


def shot_at(t):
    """The shot on screen now, and how far through it we are."""
    cuts = []
    for l in LINES:
        if "shot" in l:
            cuts.append((max(0, l["start"] - .12) if l is not LINES[0] else 0, l["shot"]))
        cuts += [(l["start"] + m["at"] * (l["end"] - l["start"]), m["shot"]) for m in l.get("mid", []) if "shot" in m]
    i = max(j for j, c in enumerate(cuts) if t >= c[0])
    end = cuts[i + 1][0] if i + 1 < len(cuts) else END
    return cuts[i][1], (t - cuts[i][0]) / max(.1, end - cuts[i][0]), t - cuts[i][0]


def body(who, t, frame):
    to, k, person = (1 if who == LEFT else -1), (0 if who == LEFT else 11), PEOPLE[who]
    tr = TRACK[who]
    S = act(tr[0][1], t, k)
    for at, name in tr[1:]:
        u = ease((t - at) / .55)
        if u <= 0:
            continue
        N = act(name, t, k)
        arc = math.sin(u * math.pi)
        for key in S:
            d = N[key] - S[key]
            S[key] = S[key] + d * u
            if key in ("hi", "ho"):   # hands swing out in front on their way, never through the body
                S[key][:3] += V(0, -.35, .15) * arc * min(.25, np.linalg.norm(d[:3]))
    # legs and hips
    enters = who == LEFT and ENTER
    if enters:
        walk = 1 - ease((t - WALK + .2) / .3)
        turn = ease((t - WALK + .1) / .5)
        sit = ease((t - SITTING[0]) / (SITTING[1] - SITTING[0]))
        yaw = 1.35 + (.55 - 1.35) * turn - .55 * sit
        beat = t / (WALK / round((X1 - X0) / STEP))
        P = V(X0 + (X1 - X0) * min(1, max(0, t / WALK)), -.62 + .45 * sit, .42 - .055 * sit + .013 * abs(math.sin(beat * math.pi)) * walk)
        up = .55 * math.sin(sit * math.pi)
    else:
        walk, turn, sit, yaw, beat, up = 0, 1, 1, 0, 0, 0
        P = V(-.36 * to, -.17, .365)
    R = rot(yaw)
    M = V(to, 1, 1)
    hands = []
    for key in ("hi", "ho"):
        h = S[key]
        hands.append((P + R @ (h[:3] * M), nrm(R @ (h[3:6] * M)), nrm(R @ (h[6:9] * M)), float(h[9]), float(h[10])))
    elbows = [nrm(R @ (S["ei"] * M)), nrm(R @ (S["eo"] * M))]
    if to > 0:   # lists run from screen left to screen right
        hands, elbows = hands[::-1], elbows[::-1]
    o, w = MOUTH[who][min(frame, DATA["frames"] - 1)]
    talk = min(1, o * 3)
    chest, head, face = S["chest"], S["head"], S["face"]
    feet, extra = [], {}
    for i, s in enumerate((-1, 1)):
        if enters:
            fx, fz, fp = stride(max(0, t), s)
            away, here = V(fx, -.62 - s * .055, fz), V(X1 + s * .06, -.62, 0)
            feet.append((away + (here - away) * turn, yaw, fp * walk))
        elif person.k["who"] == "son":
            g = math.sin(t * 2.6 + i * math.pi) * .03
            feet.append((P + V(s * .085, -.30 + g * 1.3, -.235 + abs(g) * .3), s * .12, -.15 - g * 3))
        else:
            feet.append((V(P[0] + s * .06, -.62, 0), 0, 0))
    if person.k["who"] == "mummy":
        mid = (feet[0][0] + feet[1][0]) / 2
        knee = V(P[0], P[1] - .25, P[2] + .02)
        stand = np.linspace(P + V(0, 0, .03), V(mid[0] - .02 * walk, mid[1], .03), 12)
        seated = np.concatenate([np.linspace(P + V(0, 0, .03), knee, 6), np.linspace(knee + V(0, -.05, -.05), V(P[0], P[1] - .33, .03), 6)])
        extra = dict(skirt=stand + (seated - stand) * sit, sit=sit)
    blink = max([0] + [1 - abs((t - b) / .075) for b in BLINKS[who] if abs(t - b) < .075])
    # Walking, the head follows the body; from then on the act aims it at the partner.
    facing = head[0] * to if not enters else (yaw + head[0]) * (1 - turn) + head[0] * turn if TRACK[who][0][1] != "rush" else 1.02 + (head[0] - 1.02) * ease((t - LINES[1]["start"]) / .5)
    person.pose(dict(t=t + k, pelvis=P, hips=(yaw + .06 * math.sin(beat * math.pi) * walk, 0, .05 * math.sin(beat * math.pi) * walk),
        chest=(yaw + chest[0] * to, chest[1] + up + .008 * math.sin(t * 1.9 + k) + .03 * o, chest[2] * to - .03 * math.sin(beat * math.pi) * walk),
        head=(facing + .02 * wob(t, k + 3), head[1] + .02 * wob(t, k + 4) + .06 * o + .03 * talk * wob(t * 2.2, k), head[2] * to + .02 * wob(t, k + 5) + .03 * talk * wob(t * 1.6, k + 7)),
        open=o, wide=w, smile=face[0] - .2 * o, lid=max(blink, face[4]), squint=face[1], brow=face[2] + .35 * talk * (.5 + .5 * math.sin(t * 5)), sad=face[3],
        gaze=(S["gaze"][0] * to, S["gaze"][1]), hands=hands, elbows=elbows, feet=feet, **extra))


def pose(frame):
    t = frame / FPS
    for who in (LEFT, RIGHT):
        body(who, t, frame)
    # the phone goes from hand to hand; `holds` says who has it from when
    inner = {LEFT: 1, RIGHT: 0}
    C, Q = None, None
    for l in DATA["holds"]:
        c, r = held(l["who"], inner[l["who"]])
        q = Matrix(r.tolist()).to_quaternion()
        u = 1 if C is None else float(t >= l["at"])   # changes hands on a cut
        C, Q = (c, q) if C is None else (C + (c - C) * u, Q.slerp(q, u))
    PR = np.array(Q.to_matrix())
    place(phone, PR, C)
    now = max([0] + [i for i, at in enumerate(DATA["screen_at"]) if t >= at])
    for i, o in enumerate(SCREENS):
        place(o, PR, C)
        o.hide_render = i != now
    # the camera: what it looks at, the picture's width in metres, and from which side
    shot, u, since = shot_at(t)
    aim, up_ = V(0, 0, .10), None
    if shot == "enter":
        x = X0 + (X1 - X0) * min(1, t / WALK)
        at, wide, off = V(min(-.10, x + .30), -.35, .80), 1.36 - .12 * u, V(.25, 0, .12)
    elif shot == "two":
        at, wide, off = V(0, -.3, .76), 1.24 - .08 * u, V(.12, 0, .12)
    elif shot == "left":
        at, wide, off = V(-.40, -.3, .80), .92 - .07 * u, V(.6, 0, .06)
    elif shot == "right":
        at, wide, off = V(.40, -.3, .80), .92 - .07 * u, V(-.6, 0, .06)
    elif shot == "punch":     # a quick push into the face that has just understood
        at, wide, off = V(.36, -.3, .82), 1.0 - .34 * ease(since / .5) - .03 * u, V(-.05, 0, .05)
    if shot == "phone":
        n, up_ = -PR[:, 1], PR[:, 2]
        at, wide, aim = C, .150 - .012 * u, V(0, 0, 0)
        dist = wide * cam.lens / 36
        eye = at + nrm(n + V(.06, 0, .05)) * dist
        z = nrm(eye - at); x = nrm(np.cross(up_, z)); m = np.eye(4); m[:3, :3] = np.stack([x, np.cross(z, x), z], 1); m[:3, 3] = eye
        camo.matrix_world = Matrix(m.tolist())
        cam.dof.focus_distance = dist
        cam.dof.aperture_fstop = 2.2
        return
    cam.dof.aperture_fstop = 1.1 if shot != "enter" else 1.6
    dist = wide * cam.lens / 36
    eye = at + nrm(V(off[0] * .5, -1, off[2] * .6)) * dist
    q = Vector(at + aim - eye).to_track_quat("-Z", "Y")
    camo.matrix_world = Matrix.Translation(Vector(eye)) @ q.to_matrix().to_4x4()
    cam.dof.focus_distance = dist - .05
