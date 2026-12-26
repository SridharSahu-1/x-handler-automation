import type { Person } from "./cast";
import { box, el, INK, mix, n1, type Kit } from "./art";

// People who can act: heads that turn, brows, lids, mouth shapes, arms with real elbows, gripping hands, and a walk.
// Distances are in head units (a face is about 520 wide) times the scale `s`.

export type Pose = "open" | "ok" | "flat" | "over" | "drop" | "fist" | "grip" | "point" | "thumb";
type Arm = { d: number; hx: number; hy: number; a: number };
/** Where a hand is on screen. `a` is the angle it points, `flip` the side its thumb is on, `ex`/`ey` pull the elbow. */
export type Hand = { x: number; y: number; pose: Pose; a?: number; flip?: number; ex?: number; ey?: number; ek?: number; /** How far the wrist may bend, in degrees. */ free?: number; /** Drawn behind the fingers. */ item?: (w: Arm) => void; /** Drawn over the hand. */ over?: (w: Arm) => void };
export type Face = Partial<Record<"turn" | "nod" | "tilt" | "lid" | "low" | "px" | "py" | "bi" | "bo" | "sm" | "op" | "rd" | "wob" | "blush" | "puff" | "tear" | "sweat" | "br" | "shrug" | "lean" | "sway", number>>;

const REST: Required<Face> = { turn: 0, nod: 0, tilt: 0, lid: 1, low: 0, px: 0, py: 0, bi: 0, bo: 0, sm: 0.2, op: 0, rd: 0, wob: 0, blush: 0, puff: 0, tear: 0, sweat: 0, br: 0, shrug: 0, lean: 0, sway: 0 };
const flat = { flat: true };
const GOLD = "#f2c14e";
/** Rewrites the numbers of a path, in x y pairs. */
const place = (str: string, X: (v: number) => number, Y: (v: number) => number) => { let i = 0; return str.replace(/-?\d+(\.\d+)?/g, (v) => String(Math.round(i++ % 2 ? Y(+v) : X(+v)))); };

const PALM = "M-34 8Q-48 -44 -40 -72Q-2 -90 40 -72Q48 -40 34 8Z";
const HANDS: Record<Pose, { f: string[]; t?: string; /** A finger that crosses the others. */ x?: string; p: string; /** Knuckles show. */ k?: boolean; side?: boolean }> = {
  open: { f: ["M-29 -66L-50 -134", "M-9 -72L-16 -158", "M13 -72L20 -154", "M33 -64L52 -126"], t: "M-30 -20Q-58 -38 -82 -74", p: PALM },
  ok: { f: ["M-6 -72L-2 -160", "M15 -72L28 -154", "M34 -64L58 -128"], t: "M-30 -18Q-70 -34 -76 -84", x: "M-28 -66Q-40 -122 -76 -92", p: PALM },
  flat: { f: ["M-31 -64L-30 -134", "M-10 -72L-9 -158", "M13 -72L14 -154", "M35 -62L35 -126"], t: "M-32 -18Q-54 -44 -50 -86", p: PALM },
  over: { f: ["M-30 -58L-31 -96", "M-10 -64L-10 -106", "M12 -64L12 -104", "M32 -58L33 -92"], p: PALM, k: true },
  drop: { f: ["M34 -60Q40 -100 14 -140", "M14 -70Q22 -116 4 -150", "M-8 -72Q-6 -120 -6 -152"], t: "M-32 -20Q-58 -80 -20 -142", x: "M-27 -66Q-34 -112 -14 -150", p: PALM },
  fist: { f: ["M-28 -66Q-30 -96 -18 -88", "M-8 -72Q-8 -104 4 -92", "M13 -72Q14 -102 24 -88", "M33 -64Q36 -88 40 -74"], p: PALM, k: true },
  grip: { f: ["M16 -106Q50 -114 82 -108", "M18 -78Q56 -86 92 -80", "M18 -50Q54 -56 88 -51", "M14 -24Q44 -28 74 -23"], p: "M-28 8Q-46 -60 -22 -104Q0 -126 34 -118L38 -14Q24 6 20 10Z", side: true },
  point: { f: ["M-27 -64L-34 -166", "M-6 -72Q-6 -100 6 -86", "M14 -72Q16 -98 26 -84", "M33 -62Q38 -84 42 -70"], x: "M-34 -22Q-30 -54 8 -52", p: PALM, k: true },
  thumb: { f: ["M-20 -74Q22 -84 40 -66", "M-20 -52Q26 -60 46 -44", "M-18 -30Q26 -36 44 -22", "M-14 -10Q18 -14 34 -4"], t: "M-26 -60Q-38 -104 -26 -146", p: "M-34 8Q-50 -30 -44 -70Q-20 -88 10 -80L14 6Z", side: true },
};

export function hand(K: Kit, P: Person, x: number, y: number, a: number, s: number, pose: Pose = "open", flip = 1) {
  const Q = HANDS[pose];
  K.g(`translate(${n1(x)} ${n1(y)}) rotate(${n1(a)}) scale(${(s * flip).toFixed(3)} ${s.toFixed(3)})`, () => {
    const w = Q.side ? 27 : 25;
    if (Q.t) K.l(Q.t, INK, w + 14);
    K.p(Q.p, P.skin, { w: 14 });
    if (Q.t) K.l(Q.t, P.skin, w + 1);
    K.p(Q.p, P.skin, flat);
    for (const f of Q.f) K.l(f, INK, w + 13);
    for (const f of Q.f) { K.l(f, INK, w + 9); K.l(f, P.skin, w); }
    if (pose === "flat" || pose === "over") for (const f of Q.f) { const [tx, ty] = f.split("L")[1].split(" ").map(Number); K.l(`M${tx} ${ty - 3}v${pose === "over" ? 4 : 7}`, "#f3bd96", 12); }
    if (Q.x) { K.l(Q.x, INK, w + 13); K.l(Q.x, P.skin, w); }
    if (Q.side) K.l("M-20 -20Q-30 -60 -10 -96", P.skin2, 9);
    else {
      K.p("M-30 4Q-42 -44 -34 -66Q0 -80 34 -66Q42 -40 30 4Z", P.skin, flat);
      if (pose === "point") { K.l(Q.x!, INK, w + 9); K.l(Q.x!, P.skin, w); }
      K.l("M30 0Q38 -40 32 -60", P.skin2, 10);
      if (Q.k && pose !== "point") K.l("M-20 -60v8M2 -64v8M22 -60v8", P.skin2, 8); else if (pose !== "flat" && !Q.k) K.l("M-24 -34Q0 -20 24 -40", P.skin2, 6);
    }
    if (P.bare) K.p("M-36 -4Q0 6 36 -4L37 34H-37Z", P.skin, flat);
    else if (P.bangles) { K.p("M-42 -8Q0 8 42 -8L42 14Q0 32 -42 14Z", P.a, { w: 9 }); K.p("M-44 14Q0 32 44 14L44 32Q0 50 -44 32Z", GOLD, { w: 9 }); }
    else K.p("M-46 -4Q0 12 46 -4L48 34H-48Z", P.wear === "shirt" || P.wear === "open" ? P.c : P.c2, { w: 10 });
  });
}

/** Two bones. Returns where it ended, its elbow and the angle of the lower one. */
function limb(K: Kit, ax: number, ay: number, tx: number, ty: number, l1: number, l2: number, bend: number, w: number, col: string, shade?: string) {
  let hx = tx, hy = ty, dx = hx - ax, dy = hy - ay, d = Math.hypot(dx, dy) || 1;
  const m = (l1 + l2) * 0.995;
  if (d > m) { hx = ax + (dx * m) / d; hy = ay + (dy * m) / d; dx = hx - ax; dy = hy - ay; d = m; }
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)), ex = ax + (dx * a) / d - (dy / d) * h * bend, ey = ay + (dy * a) / d + (dx / d) * h * bend;
  const p = `M${n1(ax)} ${n1(ay)}Q${n1(mix(ax, ex, 0.85))} ${n1(mix(ay, ey, 0.85))} ${n1(ex)} ${n1(ey)}L${n1(hx)} ${n1(hy)}`;
  K.l(p, INK, w + 12); K.l(p, col, w);
  if (shade) { K.l(`M${n1(ax + w * 0.2)} ${n1(ay + w * 0.1)}L${n1(ex + w * 0.2)} ${n1(ey + w * 0.16)}L${n1(hx + w * 0.1)} ${n1(hy + w * 0.2)}`, shade, w * 0.36); K.l(`M${n1(ex - w * 0.3)} ${n1(ey - w * 0.1)}q${n1(w * 0.3)} ${n1(w * 0.12)} ${n1(w * 0.5)} ${n1(-w * 0.05)}`, shade, 7); }
  return { x: hx, y: hy, ex, ey, a: Math.atan2(hy - ey, hx - ex) * 57.3 + 90 };
}

const INKED = "#34506a";
/** What is drawn on a bare forearm, along a line of 100 from the elbow to the wrist; `r` is half its width. */
function tattoo(K: Kit, kind: NonNullable<Person["tattoo"]>, r: number) {
  const across = (y: number, w: number, c = INKED) => K.l(`M${-r} ${y}Q0 ${y + 5} ${r} ${y}`, c, w, { cap: "butt" });
  const rose = (y: number, k: number) => {
    K.l(`M0 ${y + 8 * k}Q${5 * k} ${y + 24 * k} ${-2 * k} ${y + 40 * k}`, "#3f6b4a", 3.4 * k);
    for (const d of [-1, 1]) K.p(`M0 ${y + 22 * k}q${d * 5 * k} ${-10 * k} ${d * 15 * k} ${-7 * k}q${-d * 3 * k} ${10 * k} ${-d * 15 * k} ${7 * k}Z`, "#4f8259", flat);
    K.p(el(0, y, 13 * k, 12 * k), "#8d2434", flat); K.p(el(-2 * k, y - 2 * k, 9 * k, 8 * k), "#c63f50", flat); K.l(`M${-5 * k} ${y - 2 * k}q${5 * k} ${-7 * k} ${9 * k} 0q${-3 * k} ${7 * k} ${-8 * k} ${4 * k}`, "#7a1b2a", 2.4 * k);
  };
  if (kind === "rose") rose(38, 1);
  else if (kind === "band") { across(24, 9); across(37, 3.5); for (const x of [-0.5, 0, 0.5]) K.p(`M${x * r - 5} 46h10l-5 11Z`, INKED, flat); across(63, 3.5); }
  else {
    across(16, 6); for (const x of [-0.6, 0, 0.6]) K.p(el(x * r, 25, 2.6), INKED, flat);
    rose(38, 0.74); for (const d of [-1, 1]) { K.l(`M${d * r * 0.95} 30q${-d * 8} 8 ${-d * 1} 17t${-d * 4} 16`, INKED, 3.6); K.l(`M${d * r * 0.7} 54l${-d * 7} 8`, INKED, 3); }
    K.p(`M${-r} 74Q${-r * 0.5} 66 0 74T${r} 74V83Q${r * 0.5} 77 0 83T${-r} 83Z`, INKED, flat); across(91, 5);
  }
}
/** Skin from just under the elbow, with the tattoo on it. */
function forearm(K: Kit, P: Person, ex: number, ey: number, hx: number, hy: number, r1: number, r2: number) {
  const D = Math.hypot(hx - ex, hy - ey) || 1;
  K.g(`translate(${n1(ex)} ${n1(ey)}) rotate(${n1(Math.atan2(hy - ey, hx - ex) * 57.3 - 90)})`, () => {
    const at = 0.08 * D, arm = `M${n1(-r1 * 0.9)} ${n1(at)}Q${n1(-r1 * 0.96)} ${n1(D * 0.36)} ${n1(-r2 * 0.94)} ${n1(D)}H${n1(r2 * 0.94)}Q${n1(r1 * 0.96)} ${n1(D * 0.36)} ${n1(r1 * 0.9)} ${n1(at)}Z`;
    K.p(arm, P.skin, flat);
    K.clip(arm, () => {
      const k = Math.max(D, r1 * 3.4) / 100;
      if (P.tattoo) K.g(`scale(${k.toFixed(3)})`, () => tattoo(K, P.tattoo!, r1 / k));
      K.p(`M${n1(r1 * 0.45)} 0L${n1(r2 * 0.4)} ${n1(D)}H${n1(r1 + 9)}V0Z`, P.skin2, { flat: true, op: 0.55 });
    });
    // The rolled cuff.
    K.p(box(-r1 - 5, at - r1 * 0.3, 2 * r1 + 10, r1 * 0.56, r1 * 0.2), P.c2, { w: Math.max(4, r1 * 0.13) });
  });
}

/** A sleeve that narrows to the wrist. `part` 1 is the upper arm, 2 the forearm, so hands can cross the body. */
function sleeve(K: Kit, w: { sx: number; sy: number; ex: number; ey: number; hx: number; hy: number }, r: number[], col: string, shade: string, drape: string | undefined, part: 1 | 2, P: Person) {
  const { sx, sy, ex, ey, hx, hy } = w;
  const seg = (ax: number, ay: number, ra: number, bx: number, by: number, rb: number) => {
    const d = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / d, ny = (bx - ax) / d, f = Math.round;
    return `M${f(ax + nx * ra)} ${f(ay + ny * ra)}L${f(bx + nx * rb)} ${f(by + ny * rb)}L${f(bx - nx * rb)} ${f(by - ny * rb)}L${f(ax - nx * ra)} ${f(ay - ny * ra)}Z`;
  };
  if (part === 1) {
    for (const [g, c] of [[6, INK], [0, drape ?? col]] as const) { K.p(seg(sx, sy, r[0] + g, ex, ey, r[1] + g), c, flat); K.p(el(sx, sy, r[0] + g), c, flat); K.p(el(ex, ey, r[1] + g), c, flat); }
    return;
  }
  for (const [g, c] of [[6, INK], [0, col]] as const) {
    K.p(seg(ex, ey, r[1] + g, hx, hy, r[2] + g), c, flat);
    if (g) continue;
    K.p(el(ex, ey, r[1]), c, flat);
    if (drape) {
      const D = Math.hypot(ex - sx, ey - sy) || 1, ux = (ex - sx) / D, uy = (ey - sy) / D, cx = mix(sx, ex, 0.72), cy = mix(sy, ey, 0.72), q = r[1] * 1.12;
      K.l(`M${n1(cx - uy * q)} ${n1(cy + ux * q)}L${n1(cx + uy * q)} ${n1(cy - ux * q)}`, GOLD, 15, { cap: "butt" });
    }
  }
  if (P.bare) return forearm(K, P, ex, ey, hx, hy, r[1], r[2]);
  const d = Math.hypot(hx - ex, hy - ey) || 1, nx = -(hy - ey) / d, ny = (hx - ex) / d, q = ny > 0 ? 1 : -1;
  K.l(`M${n1(ex + nx * q * r[1] * 0.5)} ${n1(ey + ny * q * r[1] * 0.5)}L${n1(hx + nx * q * r[2] * 0.5)} ${n1(hy + ny * q * r[2] * 0.5)}`, shade, r[2] * 0.6);
  K.l(`M${n1(mix(ex, sx, 0.2) - r[1] * 0.5)} ${n1(mix(ey, sy, 0.2))}q${n1(r[1] * 0.5)} ${n1(r[1] * 0.3)} ${n1(r[1])} 0`, shade, 6);
}

/** Hair that hangs behind the shoulders, so it has to be there before the body is. */
function hairBehind(K: Kit, P: Person, x: number, y: number, s: number, e: Required<Face>) {
  if (P.cut !== "pony" && P.cut !== "waves") return;
  const T = e.turn, sw = Math.sin(K.now * 2.1) * 10 + e.tilt * -3 + e.sway * 14, D = (str: string, ox = 0) => place(str, (v) => x + (v + ox) * s, (v) => y + v * s);
  K.g(`rotate(${n1(e.tilt)} ${n1(x)} ${n1(y + 260 * s)})`, () => {
    if (P.cut === "waves") {
      K.p(D(`M-296 -90Q-372 90 -330 240Q-392 340 ${-338 + sw} 470Q-300 560 -190 520L190 520Q300 560 ${338 + sw} 470Q392 340 330 240Q372 90 296 -90Z`, -T * 30), P.hair);
      for (const d of [-1, 1]) { K.l(D(`M${d * 300} 40Q${d * 336} 160 ${d * 292} 260Q${d * 344} 350 ${d * 296 + sw} 470`, -T * 30), P.hair2, 13 * s); K.l(D(`M${d * 262} 180Q${d * 290} 300 ${d * 250 + sw} 420`, -T * 30), P.hair2, 8 * s); }
    } else {
      const o = 200 - T * 150;
      K.p(D(`M${o - 110} -330Q${o + 150} -390 ${o + 210} -150Q${o + 250} 90 ${o + 190 + sw} 330Q${o + 170 + sw * 1.6} 470 ${o + 90 + sw * 2} 540Q${o + 110 + sw} 400 ${o + 60 + sw} 300Q${o + 20} 60 ${o} -100Z`), P.hair);
      K.l(D(`M${o + 40} -300Q${o + 170} -200 ${o + 170} 20Q${o + 190} 220 ${o + 136 + sw} 410`), P.hair2, 14 * s);
      K.l(D(`M${o} -290Q${o + 110} -180 ${o + 110} 60Q${o + 130} 200 ${o + 104 + sw} 330`), P.hair2, 8 * s);
    }
  });
}

const FRONT: Record<Exclude<Person["cut"], "messy">, { d: string; shine: string[] }> = {
  bun: { d: "M-274 20Q-312 -200 -190 -300Q-90 -372 0 -352Q90 -372 190 -300Q312 -200 274 20Q252 -110 150 -190Q60 -250 0 -284Q-60 -250 -150 -190Q-252 -110 -274 20Z", shine: ["M48 -320Q170 -272 234 -140", "M-48 -320Q-170 -272 -234 -140"] },
  // Swept across from a side parting, with a strand left free by the ear.
  pony: { d: "M-276 30Q-322 -200 -200 -312Q-90 -392 20 -374Q140 -384 214 -304Q316 -200 276 30Q262 -80 214 -140Q150 -180 80 -210Q-20 -250 -84 -292Q-110 -214 -170 -164Q-252 -96 -276 30Z", shine: ["M-60 -330Q90 -326 214 -190", "M-100 -320Q-200 -262 -240 -130", "M-20 -300Q110 -270 236 -130"] },
  waves: { d: "M-282 90Q-336 -190 -214 -322Q-100 -410 30 -388Q160 -396 230 -310Q330 -190 284 90Q288 -40 250 -120Q196 -150 150 -200Q100 -262 70 -300Q10 -210 -90 -166Q-190 -128 -244 -60Q-280 10 -282 90Z", shine: ["M60 -340Q-60 -230 -210 -160", "M90 -330Q210 -262 254 -110", "M20 -350Q-130 -290 -240 -140"] },
  // Chin length, swept over from a deep side parting.
  bob: { d: "M-286 60Q-338 -190 -222 -318Q-110 -408 40 -388Q190 -388 250 -290Q326 -180 286 60Q282 -60 236 -140Q190 -170 158 -226Q136 -262 128 -300Q60 -170 -70 -120Q-180 -84 -236 -30Q-276 0 -286 60Z", shine: ["M120 -330Q20 -210 -150 -150", "M150 -330Q236 -250 266 -110", "M80 -350Q-60 -250 -220 -120"] },
  spiky: { d: "M-280 -10Q-312 -170 -264 -262L-278 -352L-196 -346L-160 -436L-66 -390L10 -470L76 -396L176 -440L198 -350L284 -346L274 -246Q314 -160 280 -10Q268 -90 250 -142Q160 -206 0 -210Q-160 -206 -250 -142Q-268 -90 -280 -10Z", shine: ["M-180 -330L-140 -260", "M-50 -372L-26 -280", "M70 -372L86 -280", "M184 -330L180 -250"] },
  side: { d: "M-280 0Q-322 -190 -244 -300Q-150 -412 40 -398Q232 -392 290 -262Q322 -130 280 0Q272 -76 256 -140Q196 -176 150 -240Q20 -186 -110 -206Q-190 -196 -250 -130Q-270 -70 -280 0Z", shine: ["M150 -250Q10 -330 -160 -296", "M150 -280Q30 -372 -110 -346", "M190 -280Q244 -240 266 -160"] },
  thin: { d: "M-282 20Q-318 -120 -262 -222Q-200 -304 -96 -330Q0 -352 100 -330Q206 -304 264 -222Q318 -120 282 20Q264 -60 244 -126Q196 -218 90 -262Q0 -284 -90 -262Q-196 -218 -244 -126Q-264 -60 -282 20Z", shine: ["M-120 -306Q0 -336 120 -300", "M-262 -150Q-240 -200 -200 -236"] },
};

export function head(K: Kit, P: Person, x: number, y: number, s: number, e0: Face = {}) {
  const e = { ...REST, ...e0 }, bun = P.cut === "bun", messy = P.cut === "messy", T = e.turn, V = e.nod;
  const X = (v: number) => x + v * s, Y = (v: number) => y + v * s, D = (str: string, ox = 0, oy = 0) => place(str, (v) => X(v + ox), (v) => Y(v + oy));
  const thick = P.lash ? 15 : 21, /** Eyes stay dark when hair is grey. */ grey = P.hair === "#a9a3ad", dark = grey ? "#4a4048" : P.hair;
  K.g(`rotate(${n1(e.tilt)} ${n1(X(0))} ${n1(Y(260))})`, () => {
    const hx = T * 14, bk = -T * 34, fx = T * 62, fy = V * 34; // hair, back of the head, features
    if (bun) { K.p(el(X(150 - T * 120), Y(-300 + V * 10), 150 * s, 135 * s), P.hair); K.l(D("M70 -360Q150 -420 235 -350", -T * 120), P.hair2, 14 * s); K.l(D("M90 -320Q160 -370 225 -290", -T * 120), P.hair2, 9 * s); K.p(D("M-280 -60Q-316 190 -200 300L200 300Q316 190 280 -60Z", bk), P.hair); }
    else K.p(D(P.cut === "bob" ? "M-290 -80Q-352 120 -300 296Q-232 306 -170 250L170 250Q232 306 300 296Q352 120 290 -80Z" : P.sex === "female" ? "M-284 -60Q-306 120 -230 210L230 210Q306 120 284 -60Z" : messy ? "M-285 -60Q-300 90 -240 150L240 150Q300 90 285 -60Z" : "M-282 -60Q-292 40 -240 90L240 90Q292 40 282 -60Z", bk), P.hair);
    for (const d of [-1, 1]) {
      const w = 1 - Math.max(0, d * T) * 0.9;
      if (w <= 0.25) continue;
      K.p(el(X(d * 260 - T * 30), Y(34 + V * -8), 44 * s * w, 62 * s), P.skin2); K.l(D(`M${d * 262} 12Q${d * 276} 34 ${d * 258} 58`, -T * 30), P.line, 7 * s);
      if (P.ear === "hoop") { K.l(el(X(d * 266 - T * 30), Y(136), 30 * s * w, 36 * s), INK, 17 * s); K.l(el(X(d * 266 - T * 30), Y(136), 30 * s * w, 36 * s), GOLD, 9 * s); }
      else if (P.ear) K.p(el(X(d * 264 - T * 30), Y(108), 22 * s * w, 27 * s), GOLD, { w: 5 });
      if (P.ear === "jhumka") { const sw = Math.sin(K.now * 3 + d) * 7 - e.tilt; K.p(D(`M${d * 264 - 32} 172Q${d * 264} 112 ${d * 264 + 32} 172Z`, -T * 30 + sw), GOLD, { w: 5 }); for (const q of [-22, 0, 22]) K.p(el(X(d * 264 + q - T * 30 + sw), Y(180), 8 * s), P.a, flat); }
    }
    const pf = e.puff * 26, dr = e.op * 26, face = D(`M-262 -90Q${-276 - pf} 100 ${-196 - pf} ${206 + dr * 0.5}Q-96 ${308 + dr} ${T * 40} ${308 + dr}Q96 ${308 + dr} ${196 + pf} ${206 + dr * 0.5}Q${276 + pf} 100 262 -90Q250 -300 0 -300Q-250 -300 -262 -90Z`);
    const mx = fx * 1.05, my = 184 + fy + e.op * 8;
    K.p(face, P.skin);
    K.clip(face, () => {
      K.p(D(`M-300 340L-300 130Q-150 ${284 + dr} ${T * 40} ${290 + dr}Q160 ${284 + dr} 300 110L300 340Z`), P.skin2, { flat: true, op: 0.8 });
      K.p(D(messy ? "M-300 -300L300 -300L300 -80Q210 -130 160 -190Q90 -100 0 -106Q-90 -86 -160 -96Q-240 -90 -300 -60Z" : "M-300 -300L300 -300L300 -90Q200 -190 0 -262Q-200 -190 -300 -90Z", T * 10), P.skin2, { flat: true, op: 0.85 });
      K.p(D(T >= 0 ? "M-300 -200L-190 -60Q-226 120 -150 330L-300 330Z" : "M300 -200L190 -60Q226 120 150 330L300 330Z"), P.skin2, { flat: true, op: 0.5 });
      if (P.stubble) K.p(D(`M-290 40Q-236 150 -170 138Q-90 118 0 116Q90 118 170 138Q236 150 290 40L300 400L-300 400Z`, fx * 0.4, fy * 0.5), P.hair, { flat: true, op: 0.3 });
      K.p(D("M320 20L320 340L-60 340Z"), "#ffd9a0", { flat: true, op: 0.3 });
      if (P.beard) {
        const b = fx * 0.75, q = my + 4;
        K.p(D(`M-300 -20Q-250 60 -222 124Q-190 172 ${b - 112} ${q - 34}Q${b - 60} ${q - 62} ${b} ${q - 50}Q${b + 60} ${q - 62} ${b + 112} ${q - 34}Q190 172 222 124Q250 60 300 -20L300 420L-300 420Z`), P.hair, flat);
        K.p(D(`M${mx - 72} ${q - 16}Q${mx} ${q - 34} ${mx + 72} ${q - 16}Q${mx + 60} ${q + 30 + dr} ${mx} ${q + 32 + dr}Q${mx - 60} ${q + 30 + dr} ${mx - 72} ${q - 16}Z`), P.skin2, flat);
        for (const d of [-1, 1]) K.l(D(`M${b + d * 150} 200Q${b + d * 120} 252 ${b + d * 70} 276`), P.hair2, 7 * s);
      }
      if (e.blush > 0) for (const d of [-1, 1]) { K.p(el(X(d * 160 + fx), Y(112 + fy), 58 * s, 30 * s), "#d9645f", { flat: true, op: 0.42 * e.blush }); for (const q of [-22, 0, 22]) K.l(D(`M${d * 160 + q + 6} 100L${d * 160 + q - 6} 122`, fx, fy), "#b9483f", 6 * s, { op: e.blush }); }
      for (const d of [-1, 1]) eye(d);
      // Tears run down the cheeks.
      if (e.tear >= 1) for (const d of [-1, 1]) { const q = Math.min(1, e.tear - 1), cx = d * 150 + fx; K.l(D(`M${cx} ${44 + fy}Q${cx + d * 12} ${90 + fy} ${cx + d * 4} ${mix(50, 196, q) + fy}`), "#bfe6f2", 12 * s); K.p(el(X(cx + d * 4), Y(mix(50, 200, q) + fy), 12 * s, 15 * s), "#d9f2f8", { w: 4 }); }
      K.p(D("M-12 66L2 28L26 88Q2 106 -24 88Z", fx * 1.3, fy * 1.1), P.skin2, flat); K.p(el(X(-6 + fx * 1.3), Y(72 + fy), 9 * s), "#f3bd96", flat); K.l(D("M-20 92Q2 106 24 90", fx * 1.3, fy), P.line, 6 * s);
      if (P.nosepin) K.p(el(X(24 + fx * 1.35), Y(78 + fy), 5 * s), "#f8dc7a", flat);
      mouth();
      if (e.puff > 0.1) for (const d of [-1, 1]) K.l(D(`M${d * 182 + fx * 0.5} 120Q${d * 206 + fx * 0.5} 156 ${d * 180 + fx * 0.5} 190`), P.skin2, 9 * s);
    });

    function eye(d: number) {
      const w = 60 * (1 - Math.max(0, d * T) * 0.42) * (1 + Math.max(0, -d * T) * 0.05), cx = d * (116 - Math.abs(T) * 8) + fx, cy = -6 + fy, o = Math.max(0, e.lid), up = 50 * o, lo = 42 * (1 - e.low * 0.85) * Math.min(1, o * 1.4);
      const sad = (e.bi - e.bo) * 9, left = d < 0 ? sad : -sad; // the inner corner lifts when sad
      if (o < 0.16 || up + lo < 14) {
        const h = e.low > 0.4 ? -26 : 20, q = h < 0 ? 8 : 0;
        K.l(D(`M${cx - w} ${cy + 8 + q}Q${cx} ${cy + 8 + h * 1.5} ${cx + w} ${cy + 8 + q}`), dark, 15 * s);
        if (h > 0) K.l(D(`M${cx + d * w} ${cy + 8}L${cx + d * (w + 16)} ${cy + 2}`), dark, 10 * s);
        if (e.tear > 0.2) K.p(el(X(cx + d * w * 0.6), Y(cy + 22), 13 * s, 11 * s), "#cfeef7", { w: 4 });
        return;
      }
      const shape = D(`M${cx - w} ${cy + 6 + left}Q${cx - w * 0.6} ${cy - up * 1.25} ${cx + w * 0.05} ${cy - up * 1.05}Q${cx + w * 0.72} ${cy - up * 1.1} ${cx + w} ${cy + 6 - left}Q${cx + w * 0.6} ${cy + lo * 1.15} ${cx} ${cy + lo}Q${cx - w * 0.6} ${cy + lo * 1.1} ${cx - w} ${cy + 6 + left}Z`);
      K.p(shape, "#f5ecd9", flat);
      K.clip(shape, () => {
        const ix = cx + e.px * 24 + T * 6, iy = cy + e.py * 20;
        K.p(el(X(ix), Y(iy), 32 * s, 41 * s), "#3b2733", flat); K.p(el(X(ix), Y(iy + 15), 22 * s, 20 * s), "#8a5a48", flat); K.p(el(X(ix), Y(iy), 14 * s, 18 * s), "#1d1420", flat); K.p(el(X(ix - 11), Y(iy - 16), 10 * s, 11 * s), "#fff", flat); K.p(el(X(ix + 12), Y(iy + 14), 6 * s), "#fff", flat);
        K.p(`M${Math.round(X(cx - w - 9))} ${Math.round(Y(cy - 90))}H${Math.round(X(cx + w + 9))}V${Math.round(Y(cy - up * 0.62))}H${Math.round(X(cx - w - 9))}Z`, "#2a213044", flat);
        if (e.tear > 0) { const q = Math.min(1.4, e.tear); K.p(D(`M${cx - w} ${cy + lo - 26 * q}Q${cx} ${cy + lo - 14 * q} ${cx + w} ${cy + lo - 26 * q}L${cx + w} ${cy + 70}L${cx - w} ${cy + 70}Z`), "#bfe6f2", { flat: true, op: 0.9 }); }
      });
      K.l(D(`M${cx - w - (d < 0 ? 12 : 0)} ${cy + 4 + left}Q${cx - w * 0.6} ${cy - up * 1.3} ${cx + w * 0.05} ${cy - up * 1.1}Q${cx + w * 0.72} ${cy - up * 1.15} ${cx + w + (d > 0 ? 12 : 0)} ${cy + 4 - left}`), dark, (P.lash ? 17 : 14) * s);
      // Young women get a flick of lashes at the outer corner.
      if (P.lash && !bun) { K.l(D(`M${cx + d * (w + 4)} ${cy - 4}L${cx + d * (w + 30)} ${cy - 24}`), dark, 10 * s); K.l(D(`M${cx + d * w * 0.8} ${cy - up * 0.72}L${cx + d * (w + 12)} ${cy - up * 0.72 - 26}`), dark, 8 * s); }
      K.l(D(`M${cx - w * 0.5} ${cy + lo + 5}Q${cx} ${cy + lo + 12} ${cx + w * 0.55} ${cy + lo + 4}`), P.skin2, 6 * s);
      if (o > 0.5) K.l(D(`M${cx - w * 0.6} ${cy - up * 1.45}Q${cx} ${cy - up * 1.62} ${cx + w * 0.6} ${cy - up * 1.4}`), P.skin2, 6 * s);
    }
    function mouth() {
      const w = (62 + 26 * Math.max(0, e.sm) + 8 * e.op) * (1 - e.rd * 0.55), c = 34 * e.sm, wb = e.wob, lip = P.lash && !bun ? "#b8434f" : "#8a3f3c";
      if (e.op < 0.13) {
        if (wb > 0.05) K.l(D(`M${mx - w * 0.8} ${my + 8}Q${mx - w * 0.45} ${my - 16 * wb} ${mx - w * 0.15} ${my - 2}T${mx + w * 0.35} ${my - 4 * wb}T${mx + w * 0.8} ${my + 10}`), lip, 10 * s);
        else {
          K.l(D(`M${mx - w * 0.8} ${my - c * 0.5}Q${mx} ${my + c * 1.35} ${mx + w * 0.8} ${my - c * 0.5}`), lip, 10 * s);
          if (e.sm > 0.45) for (const d of [-1, 1]) K.l(D(`M${mx + d * w * 0.82} ${my - c * 0.5 - 9}Q${mx + d * (w * 0.82 + 11)} ${my - c * 0.5} ${mx + d * (w * 0.82 + 3)} ${my - c * 0.5 + 10}`), P.skin2, 7 * s);
          K.l(D(`M${mx - 18} ${my + 36}Q${mx} ${my + 42} ${mx + 18} ${my + 36}`), P.skin2, 7 * s);
        }
      } else {
        const h = 16 + 74 * e.op * (1 + e.rd * 0.2), top = e.rd > 0.4 ? -h * 0.35 : -c * 0.35, mo = D(`M${mx - w * 0.8} ${my - c * 0.4}Q${mx - w * 0.3} ${my + top - 4} ${mx} ${my + top}Q${mx + w * 0.3} ${my + top - 4} ${mx + w * 0.8} ${my - c * 0.4}Q${mx + w * 0.66} ${my + h} ${mx} ${my + h}Q${mx - w * 0.66} ${my + h} ${mx - w * 0.8} ${my - c * 0.4}Z`);
        K.p(mo, "#4f1d2b", { w: 7 * s + 1, ink: lip });
        K.clip(mo, () => {
          if (e.rd < 0.4) K.p(D(`M${mx - w} ${my - 50}L${mx + w} ${my - 50}L${mx + w} ${my + top * 0.5 + 13}Q${mx} ${my + top * 0.5 + 20} ${mx - w} ${my + top * 0.5 + 13}Z`), "#fbf1df", flat);
          K.p(el(X(mx), Y(my + h * 1.05), w * 0.46 * s, h * 0.42 * s), "#d9645f", flat);
        });
      }
      if (P.tache) { const u = my - 34 - e.op * 6; K.p(D(`M${mx} ${u - 6}Q${mx - 34} ${u - 32} ${mx - 78} ${u - 2}Q${mx - 94} ${u + 14} ${mx - 112} ${u + 8}Q${mx - 74} ${u + 38} ${mx} ${u + 16}Q${mx + 74} ${u + 38} ${mx + 112} ${u + 8}Q${mx + 94} ${u + 14} ${mx + 78} ${u - 2}Q${mx + 34} ${u - 32} ${mx} ${u - 6}Z`), P.hair, { w: 4 }); K.l(D(`M${mx - 60} ${u - 2}Q${mx - 34} ${u - 14} ${mx - 12} ${u + 2}`), P.hair2, 6 * s); }
    }

    if (P.bindi) K.p(el(X(fx * 0.7), Y(-126 + fy * 0.6), (bun ? 19 : 12) * s), bun ? "#a8423c" : P.a, { w: 4 });
    if (P.cut === "messy") {
      K.p(D("M-288 20Q-350 -190 -250 -320Q-150 -450 30 -430Q250 -430 310 -250Q340 -110 288 20Q274 -60 262 -130Q206 -146 172 -206Q116 -116 14 -122Q42 -166 42 -204Q-36 -104 -146 -112Q-120 -148 -112 -186Q-196 -136 -258 -112Q-272 -50 -288 20Z", hx), P.hair);
      for (const q of ["M-210 -330Q-90 -410 60 -392", "M-262 -240Q-230 -300 -170 -340", "M150 -372Q240 -330 280 -230", "M-60 -330Q20 -350 110 -320"]) K.l(D(q, hx), P.hair2, 17 * s);
      for (const q of ["M-200 -150Q-140 -190 -112 -250", "M-20 -130Q40 -190 46 -260", "M200 -160Q180 -220 176 -270"]) K.l(D(q, hx), P.hair2, 7 * s);
      K.p(D("M-60 -425Q-20 -520 70 -500Q30 -470 50 -420Z", hx + T * -20), P.hair); K.p(D("M20 -430Q80 -490 130 -458Q90 -440 90 -412Z", hx + T * -20), P.hair, { w: 5 });
    } else {
      const f = FRONT[P.cut];
      K.p(D(f.d, hx), P.hair);
      if (bun) K.l(D("M0 -346L0 -292", hx), grey ? P.hair2 : "#a8423c", 12 * s);
      f.shine.forEach((q, i) => K.l(D(q, hx), P.hair2, (i < 2 ? 13 : 8) * s));
      if (P.sex === "female") { K.p(D("M-262 -40Q-300 60 -262 130Q-268 60 -246 -20Z", hx - T * 12), P.hair, { w: 4 }); if (P.cut === "bob") for (const d of [-1, 1]) { K.p(D(`M${d * 250} -70Q${d * 330} 90 ${d * 292} 268Q${d * 238} 262 ${d * 214} 226Q${d * 262} 100 ${d * 236} -40Z`, hx - T * 12), P.hair, { w: 5 }); K.l(D(`M${d * 278} 0Q${d * 298} 120 ${d * 268} 236`, hx - T * 12), P.hair2, 13 * s); } }
      if (P.cut === "pony") { K.p(D("M262 -30Q306 90 270 210Q262 90 244 -10Z", hx - T * 12), P.hair, { w: 4 }); K.p(el(X(150 - T * 130), Y(-352 + V * 10), 44 * s, 34 * s), P.a, { w: 5 }); }
    }
    K.l(D(bun ? "M150 -330Q262 -270 290 -90" : "M190 -372Q300 -310 316 -160", hx + (messy || bun ? 0 : -18)), K.rim, 10 * s, { op: P.cut === "thin" || P.cut === "spiky" ? 0 : 0.85 });
    // Brows and glasses sit over the hair.
    const brow = P.cut === "thin" || grey ? "#6d6570" : P.hair;
    for (const d of [-1, 1]) { const cx = d * (120 - Math.abs(T) * 8) + fx, cy = -104 + fy, w = 62 * (1 - Math.max(0, d * T) * 0.35); K.l(D(`M${cx + d * w} ${cy + 12 - e.bo * 34}Q${cx} ${cy - 20 - (e.bi + e.bo) * 17} ${cx - d * w} ${cy + 4 - e.bi * 34}`), brow, thick * s); }
    if (P.glasses) {
      const c = "#3a2f3d";
      for (const d of [-1, 1]) {
        const w = 82 * (1 - Math.max(0, d * T) * 0.38), cx = d * (118 - Math.abs(T) * 8) + fx, cy = 4 + fy, r = D(`M${cx - w} ${cy - 40}Q${cx - w} ${cy - 66} ${cx - w + 28} ${cy - 66}L${cx + w - 28} ${cy - 66}Q${cx + w} ${cy - 66} ${cx + w} ${cy - 40}L${cx + w} ${cy + 26}Q${cx + w - 6} ${cy + 66} ${cx} ${cy + 66}Q${cx - w + 6} ${cy + 66} ${cx - w} ${cy + 26}Z`);
        K.p(r, "#dff2f5", { flat: true, op: 0.16 }); K.l(r, c, 12 * s);
        K.l(D(`M${cx - w * 0.5} ${cy - 40}L${cx - w * 0.72} ${cy - 6}`), "#ffffff", 8 * s, { op: 0.7 });
        if (d * T < 0.75) K.l(D(`M${cx + d * w} ${cy - 30}L${d * 262 - T * 30} ${cy - 12}`), c, 10 * s);
      }
      K.l(D(`M-38 -16Q0 -32 38 -16`, fx, fy), c, 11 * s);
    }
    if (e.sweat > 0) K.p(D("M214 -150Q250 -90 226 -70Q196 -64 194 -92Q196 -120 214 -150Z", 0, e.sweat * 40), "#bfe6f2", { w: 5 });
  });
}

/** Chest up, facing us. `y` is the middle of the face; hands are screen positions. */
export const bust = (K: Kit, P: Person, x: number, y: number, s: number, e: Face & { L?: Hand; R?: Hand }) => body(K, P, x, y, s, e, false);
/** Only the arms, to lay over someone standing in front. */
export const bustArm = (K: Kit, P: Person, x: number, y: number, s: number, e: Face, hands: { L?: Hand; R?: Hand }) => body(K, P, x, y, s, { ...e, ...hands }, true);
function body(K: Kit, P: Person, x: number, y: number, s: number, e0: Face & { L?: Hand; R?: Hand }, only: boolean) {
  const e = { ...REST, ...e0 }, sh = e.shrug * 70, saree = P.wear === "saree", br = e.br;
  const X = (v: number) => x + v * s, Y = (v: number) => y + v * s + br, D = (str: string) => place(str, X, Y);
  const wide = P.sex === "female" && !saree ? 0.9 : 1, col = P.c, col2 = P.c2;
  const torso = D(`M${-190 * wide} ${330 - sh}Q${-370 * wide} ${372 - sh} ${-400 * wide} ${560 - sh}L${-390 * wide} 1500L${390 * wide} 1500L${400 * wide} ${560 - sh}Q${370 * wide} ${372 - sh} ${190 * wide} ${330 - sh}Z`);
  const neck = (deep: number) => { K.p(D(`M-96 190L-118 ${380 - sh}Q0 ${deep} 118 ${380 - sh}L96 190Z`), P.skin2); };
  if (!only) {
  hairBehind(K, P, X(e.lean * 60), y + br * 1.6 - e.shrug * 8, s, e);
  K.p(torso, col);
  if (saree) {
    neck(500);
    K.p(D(`M124 ${338 - sh}Q350 ${370 - sh} 398 ${560 - sh}L390 1500L-320 1500Q-70 760 124 ${338 - sh}Z`), P.a); K.l(D(`M112 ${366 - sh}Q-80 770 -308 1490`), GOLD, 24 * s, { cap: "butt" });
    K.l(D(`M150 ${380 - sh}Q-10 780 -210 1490`), P.a2, 8 * s); K.l(D("M250 420Q170 760 40 1300"), P.a2, 8 * s); K.l(D("M340 480Q300 800 220 1300"), P.a2, 8 * s);
    for (const [a, b] of [[230, 520], [310, 660], [130, 740], [250, 860], [60, 940], [190, 1040]]) K.p(el(X(a), Y(b), 15 * s), GOLD, flat);
    K.l(D(`M-96 ${366 - sh}Q0 470 96 ${366 - sh}`), GOLD, 10 * s); K.p(el(X(0), Y(424 - sh), 15 * s), GOLD, { w: 4 });
  } else if (P.wear === "hoodie") {
    K.p(D(`M220 ${345 - sh}Q360 ${380 - sh} 400 ${560 - sh}L390 1500L240 1500Q300 700 220 ${345 - sh}Z`), col2, flat); K.p(D(`M-262 ${362 - sh}Q-250 245 0 245Q250 245 262 ${362 - sh}Q214 520 0 556Q-214 520 -262 ${362 - sh}Z`), col2);
    neck(486); K.p(D(`M-168 ${372 - sh}Q0 548 168 ${372 - sh}L136 ${352 - sh}Q0 490 -136 ${352 - sh}Z`), P.a);
    const sw = e.sway * 20;
    K.l(D(`M-92 490Q-100 600 ${-104 + sw} 690`), P.a, 14 * s); K.l(D(`M92 490Q104 600 ${108 + sw} 680`), P.a, 14 * s);
    for (const q of ["M-250 640Q-200 700 -210 800", "M170 760Q120 850 140 960", "M-120 900Q-60 960 -70 1060"]) K.l(D(q), col2, 9 * s);
  } else if (P.wear === "kurti") {
    K.p(D(`M200 ${345 - sh}Q330 ${380 - sh} 360 ${560 - sh}L350 1500L230 1500Q280 700 200 ${345 - sh}Z`), col2, flat);
    neck(470);
    K.p(D(`M-128 ${360 - sh}L0 ${600 - sh}L128 ${360 - sh}L96 ${340 - sh}L0 ${520 - sh}L-96 ${340 - sh}Z`), GOLD, { w: 5 }); K.p(D(`M-90 ${356 - sh}L0 ${524 - sh}L90 ${356 - sh}Q0 440 -90 ${356 - sh}Z`), P.skin2, flat);
    for (const [a, b] of [[0, 680], [0, 780], [0, 880]]) { K.p(el(X(a), Y(b), 13 * s), GOLD, { w: 4 }); }
    for (const q of [-1, 1]) for (const b of [720, 860, 1000]) K.p(el(X(q * 130), Y(b), 9 * s), GOLD, flat);
    K.l(D(`M-40 ${380 - sh}Q0 430 40 ${380 - sh}`), GOLD, 7 * s); K.p(el(X(0), Y(416 - sh), 10 * s), GOLD, flat);
    // The dupatta: over both shoulders, one end longer.
    K.p(D(`M-160 ${326 - sh}Q-330 ${380 - sh} -330 ${540 - sh}L-300 1500L-170 1500Q-230 760 -150 ${430 - sh}Z`), P.a); K.p(D(`M160 ${326 - sh}Q330 ${380 - sh} 330 ${540 - sh}L320 1500L190 1500Q236 760 150 ${430 - sh}Z`), P.a);
    for (const q of [-1, 1]) { K.l(D(`M${q * 200} ${420 - sh}Q${q * 262} 760 ${q * 232} 1480`), P.a2, 8 * s); K.l(D(`M${q * 262} ${440 - sh}Q${q * 300} 760 ${q * 276} 1480`), P.a2, 7 * s); for (const b of [620, 780, 940, 1100]) K.p(el(X(q * (250 + (b % 3) * 8)), Y(b), 10 * s), GOLD, flat); }
  } else if (P.wear === "leather") {
    // An open biker jacket over a plain top.
    K.p(D(`M200 ${345 - sh}Q${360 * wide} ${380 - sh} ${400 * wide} ${560 - sh}L${390 * wide} 1500L240 1500Q296 700 200 ${345 - sh}Z`), col2, flat);
    K.p(D(`M-128 ${334 - sh}Q-150 700 -170 1500L170 1500Q150 700 128 ${334 - sh}Z`), P.a); K.p(D(`M60 ${470 - sh}Q90 800 96 1500L170 1500Q150 700 128 ${334 - sh}Z`), P.a2, flat);
    neck(470); K.l(D(`M-120 ${372 - sh}Q0 486 120 ${372 - sh}`), P.a2, 13 * s);
    K.l(D(`M-92 ${364 - sh}Q-40 580 0 600Q40 580 92 ${364 - sh}`), GOLD, 6 * s); K.p(el(X(0), Y(606), 14 * s), GOLD, { w: 4 });
    for (const q of [-1, 1]) {
      K.l(D(`M${q * 148} 700Q${q * 160} 1000 ${q * 172} 1500`), "#a9aab5", 8 * s, { cap: "butt" });
      K.p(D(`M${q * 104} ${312 - sh}L${q * 176} ${330 - sh}L${q * 262} ${470 - sh}L${q * 206} ${520 - sh}L${q * 232} ${570 - sh}L${q * 140} 730Q${q * 132} ${520 - sh} ${q * 104} ${312 - sh}Z`), col, { w: 7 });
      K.l(D(`M${q * 130} ${350 - sh}L${q * 222} ${476 - sh}M${q * 208} ${574 - sh}L${q * 156} 676`), "#6d6780", 7 * s);
      K.p(el(X(q * 232), Y(476 - sh), 9 * s), "#c9cad3", flat);
    }
    K.l(D("M-330 620Q-300 760 -306 900"), "#6d6780", 9 * s); K.l(D("M-286 640Q-262 740 -266 820"), "#565168", 7 * s);
  } else if (P.wear === "tee") {
    // A loose band tee.
    K.p(D(`M220 ${345 - sh}Q${360 * wide} ${380 - sh} ${400 * wide} ${560 - sh}L${390 * wide} 1500L240 1500Q296 700 220 ${345 - sh}Z`), col2, flat);
    neck(476); K.l(D(`M-124 ${368 - sh}Q0 496 124 ${368 - sh}`), INK, 28 * s); K.l(D(`M-124 ${368 - sh}Q0 496 124 ${368 - sh}`), col2, 19 * s);
    K.l(D(`M-98 ${322 - sh}Q0 ${398 - sh} 98 ${322 - sh}`), INK, 17 * s, { cap: "butt" });
    K.p(D("M-20 600L70 600L26 700L92 700L-52 890L-14 760L-84 760Z"), P.a, { w: 6 }); K.l(D("M-150 940L150 940M-104 980L104 980"), P.a2, 13 * s, { cap: "butt" });
    for (const q of ["M-240 660Q-200 760 -214 880", "M196 900Q160 980 170 1080"]) K.l(D(q), col2, 9 * s);
  } else {
    const inner = P.wear === "open" ? P.a : undefined;
    K.p(D(`M220 ${345 - sh}Q${360 * wide} ${380 - sh} ${400 * wide} ${560 - sh}L${390 * wide} 1500L240 1500Q296 700 220 ${345 - sh}Z`), col2, flat);
    if (inner) { K.p(D(`M-128 ${334 - sh}Q-150 700 -170 1500L170 1500Q150 700 128 ${334 - sh}Z`), inner); K.p(D(`M60 ${470 - sh}Q90 800 96 1500L170 1500Q150 700 128 ${334 - sh}Z`), P.a2, flat); if (P.name === "Riya") K.p(`M${n1(X(0))} ${n1(Y(760))}${place("q-64 -54 -30 -84q24 -14 30 14q6 -28 30 -14q34 30 -30 84Z", (v) => v * s * 1.3, (v) => v * s * 1.3)}`, "#e2557a", { w: 5 }); }
    neck(inner ? 500 : 460);
    if (inner) K.l(D(`M-122 ${372 - sh}Q0 512 122 ${372 - sh}`), P.a2, 14 * s);
    else {
      K.l(D(`M0 ${470 - sh}L0 1500`), col2, 9 * s); for (const b of [640, 780, 920, 1060]) K.p(el(X(20), Y(b), 9 * s), P.a, { w: 3 });
      if (P.name === "Boss") { K.p(D(`M-34 ${430 - sh}L34 ${430 - sh}L24 ${490 - sh}L62 900L0 980L-62 900L-24 ${490 - sh}Z`), P.a); for (const b of [580, 690, 800]) K.l(D(`M-44 ${b + 30}L44 ${b - 30}`), P.a2, 14 * s); K.p(D(`M-34 ${430 - sh}L34 ${430 - sh}L24 ${496 - sh}L-24 ${496 - sh}Z`), P.a2, { w: 5 }); }
      if (P.name === "Dev" || P.name === "Papa") { K.p(D("M150 660L270 660L262 800L210 826L158 800Z"), col2, { w: 5 }); if (P.name === "Dev") K.l(D("M196 640L196 700"), "#e2557a", 14 * s); }
    }
    // Collar.
    const cc = inner || P.name === "Boss" ? col : P.a;
    for (const q of [-1, 1]) K.p(D(`M${q * 96} ${318 - sh}L${q * 150} ${338 - sh}Q${q * 170} ${430 - sh} ${q * 120} ${510 - sh}L${q * (inner ? 96 : 14)} ${(inner ? 470 : 452) - sh}Z`), cc, { w: 5 });
    if (P.wear === "scarf") { K.p(D(`M-190 ${322 - sh}Q0 ${500 - sh} 190 ${322 - sh}L236 ${372 - sh}Q190 520 170 900L60 910Q70 640 40 ${540 - sh}Q-120 ${560 - sh} -236 ${380 - sh}Z`), P.a); for (const b of [620, 700, 780, 850]) K.l(D(`M66 ${b}L172 ${b - 8}`), "#f1e4c3", 9 * s); K.l(D(`M-190 ${372 - sh}Q-20 ${520 - sh} 150 ${410 - sh}`), P.a2, 9 * s); }
  }
  // Shadow of the head on the neck, and of the arms on the body.
  K.clip(D(`M-98 190L-120 ${386 - sh}Q0 486 120 ${386 - sh}L98 190Z`), () => K.p(el(X(e.lean * 60 + e.turn * 20), Y(262), 150 * s, 92 * s), "#5a2a2c", { flat: true, op: 0.42 }));
  K.clip(torso, () => { K.p(D("M-420 420Q-250 700 -300 1500L-420 1500Z"), "#2a2145", { flat: true, op: 0.2 }); K.p(D("M-420 1050L420 980L420 1500L-420 1500Z"), "#2a2145", { flat: true, op: 0.14 }); });
  head(K, P, X(e.lean * 60), y + br * 1.6 - e.shrug * 8, s, e);
  }

  const arms = [-1, 1].flatMap((d) => {
    const q = d < 0 ? e0.L : e0.R;
    if (!q) return [];
    const sx = X(d * 322 * wide), sy = Y(486 - sh), hx = q.x, hy = q.y;
    let ex = sx + d * 34 * s + 0.2 * (hx - sx), ey = sy + 300 * s;
    if (hy > ey - 60 * s) ey = Math.max(sy + 90 * s, hy - 190 * s);
    if (q.ex !== undefined && q.ey !== undefined) { const k = q.ek ?? 1; ex = mix(ex, q.ex, k); ey = mix(ey, q.ey, k); }
    const long = 300 * s, l = Math.hypot(hx - ex, hy - ey);
    if (l > long) { ex = hx + ((ex - hx) * long) / l; ey = hy + ((ey - hy) * long) / l; }
    const fa = Math.atan2(hy - ey, hx - ex) * 57.3 + 90, max = q.free ?? 62;
    let a = q.a ?? fa;
    const dv = ((((a - fa + 540) % 360) + 360) % 360) - 180;
    if (Math.abs(dv) > max) a = fa + Math.sign(dv) * max;
    return [{ d, q, sx, sy, ex, ey, hx, hy, a }];
  });
  const slim = P.sex === "female", r = (slim ? [58, 46, 33] : [66, 54, 40]).map((v) => v * s * (wide < 1 ? 0.94 : 1));
  const drape = (d: number) => (saree && d > 0 ? P.a : undefined);
  for (const w of arms) {
    sleeve(K, w, r, col, col2, drape(w.d), 1, P);
    const c = P.wear === "kurti" ? undefined : (drape(w.d) ?? col);
    if (c) { K.p(el(w.sx - w.d * 30 * s, w.sy + 4 * s, r[0] * 0.98), c, flat); K.p(el(w.sx - w.d * 62 * s, w.sy + 34 * s, r[0] * 0.9), c, flat); }
  }
  for (const w of arms) sleeve(K, w, r, col, col2, drape(w.d), 2, P);
  for (const w of arms) {
    // The wrist trails behind the arm and catches up.
    const id = P.name + w.d, p = K.lag.get(id), now = K.now;
    let l = 0;
    if (p && now > p.t && now - p.t < 0.2) {
      const vx = (w.hx - p.x) / (now - p.t), vy = (w.hy - p.y) / (now - p.t), q = w.a / 57.3, side = vx * Math.cos(q) + vy * Math.sin(q);
      l = p.l + ((w.q.pose === "grip" || w.q.pose === "over" ? 0 : Math.max(-20, Math.min(20, -side * 0.022))) - p.l) * 0.45;
    }
    K.lag.set(id, { x: w.hx, y: w.hy, t: now, l });
    w.a += l;
  }
  for (const w of arms) w.q.item?.(w);
  for (const w of arms) { hand(K, P, w.hx, w.hy, w.a, s * 1.12, w.q.pose, w.q.flip ?? w.d); w.q.over?.(w); }
}

type Reach = { x: number; y: number; pose?: Pose; a?: number; flip?: number; bend?: number; /** How far there it is. */ k?: number };
export type Stride = Face & { face?: 1 | -1; /** Where in the step, 0-1. */ gait?: number; /** 0 standing, 1 walking. */ go?: number; bag?: boolean; hx?: number; hy?: number; far?: Reach | null; near?: Reach | null; /** Only the near arm: to put it over someone else. */ armOnly?: boolean; noNear?: boolean };

/** The whole body from the side, for walking and hugging. x = hips, y = ground. The step is driven by distance, so feet stay put. */
export function walker(K: Kit, P: Person, x: number, y: number, s: number, e: Stride) {
  const f = e.face ?? 1, p = e.gait ?? 0.25, go = e.go ?? 0, A = 96 * s, TAU = 6.2832, wob = (o: number) => Math.sin(TAU * 2 * (p - o)), saree = P.wear === "saree", kurti = P.wear === "kurti";
  const bob = 9 * Math.cos(TAU * 2 * (p - 0.05)) * s * go, hy = y - (317 - 4 * go) * s + bob, sy = hy - 250 * s + bob * 0.25, sx = x + f * (26 + (10 + 5 * wob(0.1)) * go) * s * go + (e.lean ?? 0) * f * 90 * s;
  const leg = (o: number, col: string, shade: string) => {
    const c = (((p + o) % 1) + 1) % 1;
    let fx: number, lift = 0, rot = 0;
    if (c < 0.5) { fx = A * (1 - 4 * c); rot = c < 0.09 ? -20 * (1 - c / 0.09) : c > 0.33 ? ((c - 0.33) / 0.17) ** 1.5 * 36 : 0; }
    else { const k = (c - 0.5) / 0.5; fx = A * (-1 + 2 * k * k * (3 - 2 * k)); lift = Math.sin(Math.PI * Math.min(1, k * 1.08)) * 46; rot = k < 0.55 ? 36 * (1 - k / 0.55) : (-20 * (k - 0.55)) / 0.45; }
    fx = mix(o ? 26 * s : -26 * s, fx, go); rot *= go;
    const up = Math.max(0, Math.sin(rot / 57.3)) * 62 * s, ax = x + f * fx, ay = y - 22 * s - lift * s * go - up;
    limb(K, x + f * (o ? 8 : -8) * s, hy, ax, ay - 8 * s, 146 * s, 146 * s, -f, (P.sex === "female" ? 58 : 70) * s, col, shade);
    K.g(`rotate(${n1(rot * f)} ${n1(ax)} ${n1(ay - 4 * s)})`, () => K.p(`M${n1(ax - f * 40 * s)} ${n1(ay - 20 * s)}Q${n1(ax + f * 10 * s)} ${n1(ay - 34 * s)} ${n1(ax + f * 78 * s)} ${n1(ay + 2 * s)}Q${n1(ax + f * 86 * s)} ${n1(ay + 24 * s)} ${n1(ax + f * 70 * s)} ${n1(ay + 26 * s)}H${n1(ax - f * 42 * s)}Z`, P.shoe, { w: 6 }));
  };
  const arm = (q: Reach | null | undefined, o: number, dark: boolean) => {
    const g = -Math.cos(TAU * (p - 0.05)) * o * go, tx = sx + f * (20 + (g > 0 ? 128 : 112) * g) * s, ty = sy + (56 + 306 - (g > 0 ? 74 * g : -30 * g)) * s, b = q?.k ?? 1;
    const w = limb(K, sx, sy + 56 * s, q ? mix(tx, q.x, b) : tx, q ? mix(ty, q.y, b) : ty, 160 * s, 160 * s, q?.bend ?? f, (P.sex === "female" ? 58 : 66) * s, dark ? P.c2 : P.c, dark ? undefined : P.c2);
    if (!dark && !saree) { K.p(el(sx - f * 13 * s, sy + 50 * s, 33 * s), P.c, flat); K.p(el(sx - f * 30 * s, sy + 66 * s, 30 * s), P.c, flat); }
    if (P.bare) { const R = (P.sex === "female" ? 26 : 30) * s; forearm(K, P, w.ex, w.ey, w.x, w.y, R, R * 0.86); }
    hand(K, P, w.x, w.y, q?.a ?? w.a, s * 0.62, q?.pose ?? "fist", q?.flip ?? f);
  };
  if (!e.armOnly) {
    arm(e.far, -1, true);
    if (!saree) {
      leg(0.5, P.legs2, P.legs2);
      if (e.bag) K.g(`translate(0 ${n1(9 * Math.cos(TAU * 2 * (p - 0.17)) * s * go)})`, () => { K.p(box(Math.min(sx - f * 60 * s, sx - f * 190 * s), sy + 10 * s, 130 * s, 230 * s, 34), "#7a4640"); K.p(box(Math.min(sx - f * 90 * s, sx - f * 176 * s), sy + 120 * s, 90 * s, 86 * s, 16), "#93584c", { w: 5 }); });
      leg(0, P.legs, P.legs2);
      const hem = kurti ? 150 : 34, flare = kurti ? 24 : 0, swing = kurti ? wob(0.2) * 10 * go : 0;
      K.p(`M${n1(sx - f * 76 * s)} ${n1(sy)}Q${n1(sx - f * 104 * s)} ${n1(hy - 60 * s)} ${n1(x - f * (84 + flare - swing) * s)} ${n1(hy + hem * s)}H${n1(x + f * (88 + flare + swing) * s)}Q${n1(sx + f * 104 * s)} ${n1(hy - 80 * s)} ${n1(sx + f * 70 * s)} ${n1(sy)}Q${n1(sx)} ${n1(sy - 34 * s)} ${n1(sx - f * 76 * s)} ${n1(sy)}Z`, P.c);
      K.l(`M${n1(x - f * (84 + flare - swing) * s)} ${n1(hy + (hem - 14) * s)}H${n1(x + f * (86 + flare + swing) * s)}`, kurti ? GOLD : P.c2, (kurti ? 14 : 20) * s, { cap: "butt" });
      if (P.wear === "open" || P.wear === "leather") K.p(`M${n1(sx + f * 40 * s)} ${n1(sy + 4 * s)}Q${n1(sx + f * 66 * s)} ${n1(hy - 80 * s)} ${n1(x + f * 50 * s)} ${n1(hy + 32 * s)}H${n1(x + f * 86 * s)}Q${n1(sx + f * 102 * s)} ${n1(hy - 80 * s)} ${n1(sx + f * 70 * s)} ${n1(sy)}Z`, P.a, { w: 5 });
      if (P.name === "Boss") K.p(`M${n1(sx + f * 60 * s)} ${n1(sy + 6 * s)}L${n1(sx + f * 92 * s)} ${n1(hy - 90 * s)}L${n1(sx + f * 66 * s)} ${n1(hy - 60 * s)}Z`, P.a, { w: 5 });
      if (kurti) K.l(`M${n1(sx + f * 56 * s)} ${n1(sy + 8 * s)}Q${n1(sx - f * 30 * s)} ${n1(sy + 60 * s)} ${n1(x - f * 104 * s)} ${n1(hy + 90 * s + wob(0.3) * 12 * s * go)}`, P.a, 34 * s);
      if (e.bag) K.l(`M${n1(sx - f * 30 * s)} ${n1(sy - 6 * s)}Q${n1(sx + f * 36 * s)} ${n1(sy + 70 * s)} ${n1(sx - f * 40 * s)} ${n1(sy + 180 * s)}`, "#7a4640", 22 * s);
    } else {
      K.p(`M${n1(sx - 74 * s)} ${n1(sy)}Q${n1(sx - 100 * s)} ${n1(hy - 70 * s)} ${n1(x - 110 * s)} ${n1(hy + 40 * s)}Q${n1(x - 150 * s)} ${n1(y - 60 * s)} ${n1(x - 150 * s)} ${n1(y - 6 * s)}H${n1(x + 146 * s)}Q${n1(x + 150 * s)} ${n1(y - 90 * s)} ${n1(x + 106 * s)} ${n1(hy + 30 * s)}Q${n1(sx + 104 * s)} ${n1(hy - 80 * s)} ${n1(sx + 70 * s)} ${n1(sy)}Q${n1(sx)} ${n1(sy - 32 * s)} ${n1(sx - 74 * s)} ${n1(sy)}Z`, P.a);
      K.l(`M${n1(x - 146 * s)} ${n1(y - 26 * s)}H${n1(x + 144 * s)}`, GOLD, 20 * s, { cap: "butt" }); K.l(`M${n1(sx + f * 60 * s)} ${n1(sy + 10 * s)}Q${n1(sx - f * 20 * s)} ${n1(hy - 60 * s)} ${n1(x - f * 100 * s)} ${n1(hy + 60 * s)}`, GOLD, 16 * s);
      for (const q of [-60, 0, 60]) K.l(`M${n1(x + q * s)} ${n1(hy + 70 * s)}Q${n1(x + q * 1.4 * s)} ${n1(y - 140 * s)} ${n1(x + q * 1.5 * s + wob(0.2) * 8 * s * go)} ${n1(y - 50 * s)}`, P.a2, 8 * s);
    }
    const hx = sx + f * (e.hx ?? 10) * s, hyy = sy - 170 * s + 5 * Math.cos(TAU * 2 * (p - 0.14)) * s * go + (e.hy ?? 0) * s, face: Required<Face> = { ...REST, ...e, tilt: (e.tilt ?? 0) + f * (2 + 1.8 * wob(0.16)) * go, br: 0 };
    hairBehind(K, P, hx, hyy, s * 0.62, face);
    K.p(box(sx - 34 * s, sy - 70 * s, 68 * s, 90 * s, 10), P.skin2, flat);
    head(K, P, hx, hyy, s * 0.62, face);
  }
  if (!e.noNear) arm(e.near, 1, false);
}

/** A forearm held out across the picture, close enough to read the name on it. `name` draws the lettering around 0 0. */
export function armUp(K: Kit, P: Person, u: number, name: (K: Kit) => void) {
  const y = 1010 + Math.sin(u * 2.2) * 6;
  K.g(`translate(${n1(540 - 700 * (1 - Math.min(1, u / 0.3)) ** 3)} ${n1(y)}) rotate(-13)`, () => {
    K.p("M-900 -190Q-420 -262 40 -196Q330 -160 470 -138L470 132Q300 160 40 214Q-420 270 -900 200Z", P.skin, { w: 16 });
    K.p("M-900 90Q-420 160 40 120Q330 88 470 60L470 132Q300 160 40 214Q-420 270 -900 200Z", P.skin2, { flat: true, op: 0.6 });
    K.l("M-300 -176Q-60 -172 160 -142", "#f3bd96", 16, { op: 0.7 });
    hand(K, P, 480, -4, 90, 3.1, "flat", -1);
    K.p("M-1000 -300H-420Q-384 0 -420 300H-1000Z", P.c, { w: 16 }); K.p("M-470 -296H-396Q-360 0 -396 296H-470Q-434 0 -470 -296Z", P.c2, { w: 12 });
    if (P.tattoo) for (const [x, w] of [[-330, 34], [-286, 12]]) K.l(`M${x} ${-188 + (x + 330) * 0.1}Q${x + 26} 10 ${x} 206`, INKED, w, { cap: "butt" });
    K.g("translate(50 14)", () => { name(K); K.l("M-250 92Q-60 128 60 92T270 84", INKED, 12); K.g("translate(292 -34) rotate(12) scale(.62)", () => K.p("M0 40q-64 -54 -30 -84q24 -14 30 14q6 -28 30 -14q34 30 -30 84Z", "#b3303f", flat)); });
  });
}
