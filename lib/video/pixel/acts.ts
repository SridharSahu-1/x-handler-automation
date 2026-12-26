import type { Person } from "./cast";
import { back, box, cl, el, ez, INK, mix, n1, steam, type Kit } from "./art";
import type { Face, Hand, Pose } from "./people";

// What people do with their hands and faces. Every act is finished on screen: a cup reaches the lips, a phone is held.
// Positions are in head units from the middle of the face, written for the hand on the right and mirrored for the left.

export const ACTS = ["tell", "point", "me", "ask", "accuse", "refuse", "chop", "shrug", "plead", "shock", "thumbs-up", "heart", "facepalm", "think", "wave", "wipe", "phone", "show-phone", "call", "sip", "type", "knock"] as const;
export const FEELS = ["joy", "laugh", "warm", "panic", "shock", "confused", "angry", "sad", "cry", "plead", "sly", "smug", "ohno", "bored"] as const;
export type Act = (typeof ACTS)[number];
export type Feel = (typeof FEELS)[number];

/** Seconds an act needs before the first word. */
export const LEAD: Partial<Record<Act, number>> = { sip: 2.35, phone: 0.9, call: 0.55, think: 0.6, type: 0.8, knock: 0.7, wipe: 0.7, shock: 0.3 };

export const FACES: Record<Feel, Face> = {
  joy: { sm: 1, low: 0.35, bi: 0.4, bo: 0.45, blush: 0.4, tilt: 3 },
  laugh: { sm: 1, low: 0.8, lid: 0.25, bi: 0.3, bo: 0.5, blush: 0.5, nod: -0.3, shrug: 0.2 },
  warm: { sm: 0.65, low: 0.35, lid: 0.9, bi: 0.4, bo: 0.2, blush: 0.35, tilt: 5 },
  panic: { lid: 1.28, bi: 0.95, bo: 0.4, sm: -0.35, sweat: 1, wob: 0.6 },
  shock: { lid: 1.35, bi: 1, bo: 1, sm: -0.1, op: 0.42, rd: 0.5, nod: -0.25 },
  confused: { lid: 1.05, bi: 0.8, bo: -0.35, sm: -0.2, tilt: -8 },
  angry: { bi: -0.95, bo: 0.45, lid: 0.85, sm: -0.55, nod: 0.18 },
  sad: { bi: 1, bo: -0.35, lid: 0.78, sm: -0.55, nod: 0.3, tear: 0.5, tilt: -4 },
  cry: { bi: 1.15, bo: -0.3, lid: 0.95, sm: -0.4, wob: 1, tear: 2, tilt: -4 },
  plead: { bi: 1.15, bo: 0, lid: 1.15, sm: -0.15, tear: 0.6, nod: 0.2, tilt: 6 },
  sly: { lid: 0.62, low: 0.4, bi: -0.2, bo: 0.65, sm: 0.75, tilt: 6 },
  smug: { lid: 0.52, low: 0.4, bi: 0.1, bo: 0.55, sm: 0.85, nod: -0.3 },
  ohno: { lid: 1.15, bi: 0.95, bo: 0, sm: -0.45, wob: 0.8, sweat: 1, nod: -0.1 },
  bored: { lid: 0.48, bi: -0.05, bo: -0.1, sm: -0.2, tilt: -3, nod: 0.1 },
};
const CALM: Required<Omit<Face, "br" | "lean" | "sway">> = { turn: 0, nod: 0, tilt: 0, lid: 1, low: 0, px: 0, py: 0, bi: 0.05, bo: 0.05, sm: 0.25, op: 0, rd: 0, wob: 0, blush: 0, puff: 0, tear: 0, sweat: 0, shrug: 0 };
/** One feeling turning into another. */
export function blend(from: Feel | undefined, to: Feel, k: number): Face {
  const a: Face = { ...CALM, ...(from ? FACES[from] : {}) }, b: Face = { ...CALM, ...FACES[to] }, out: Face = {};
  for (const q of Object.keys(CALM) as (keyof typeof CALM)[]) out[q] = mix(a[q]!, b[q]!, k);
  // Tears start when the feeling has arrived, they don't grow out of nothing.
  if (b.tear! >= 1 && k < 1) out.tear = mix(a.tear!, 1, k);
  return out;
}

export type Stage = {
  P: Person; x: number; y: number; s: number;
  /** Which way the other person is. */ f: 1 | -1;
  /** Seconds since the first word; negative before it. */ u: number;
  /** How long the line is, and when its stressed word falls. */ len: number; hit: number;
  /** Film time. */ t: number;
  /** Two people share the picture: arms stay closer. */ shared: boolean;
};
export type Played = { L: Hand; R: Hand; face: Face; /** Stands on the table in front of them. */ table?: (K: Kit, y: number) => void; /** Light a screen throws on them. */ glow?: boolean };
type Spot = { x: number; y: number; pose: Pose; a?: number; flip?: number; free?: number; ex?: number; ey?: number; item?: Hand["item"]; over?: Hand["over"] };
const REST: Spot = { x: 342, y: 1105, pose: "fist" };

/** The phone, in the hand's own space: seen from behind, edge-on at the ear, or showing its screen. */
function phone(K: Kit, w: { hx: number; hy: number; a: number }, s: number, flip: number, view: "back" | "edge" | "screen") {
  K.g(`translate(${n1(w.hx)} ${n1(w.hy)}) rotate(${n1(w.a)}) scale(${(s * 1.12 * flip).toFixed(3)} ${(s * 1.12).toFixed(3)})`, () => {
    if (view === "edge") return K.p(box(8, -178, 36, 196, 12), "#2e3340", { w: 10 });
    K.p(box(2, -190, 116, 214, 16), "#2e3340", { w: 10 });
    if (view === "back") { K.p(box(74, -176, 30, 44, 8), "#4b5264", { flat: true }); K.p(el(89, -164, 7), "#9fb3c4", { flat: true }); K.p(el(89, -146, 7), "#9fb3c4", { flat: true }); }
    else { K.p(box(12, -178, 96, 190, 8), "#ece3d6", { flat: true }); K.p(box(12, -178, 96, 30, 8), "#1f6f5c", { flat: true }); K.p(box(20, -136, 62, 26, 7), "#ffffff", { flat: true }); K.p(box(20, -100, 74, 38, 7), "#ffffff", { flat: true }); K.p(box(40, -50, 60, 24, 7), "#c9ecba", { flat: true }); }
  });
}

/** The cup of the chai scene, tipping as `q` goes to 1. Drawn for a scale of .76. */
function cup(K: Kit, x: number, y: number, s: number, q: number, drunk: number, t: number, hot: boolean) {
  const f = Math.round, C = "#a8423c", C2 = "#7e2f35", cream = "#f1e4c3";
  K.g(`translate(${n1(x)} ${n1(y)}) scale(${(s / 0.76).toFixed(3)})`, () => {
    const T = -60, B = 176 - 46 * q;
    K.p(`M-112 ${T}Q0 ${f(T - 34 * q)} 112 ${T}L84 ${f(B)}Q0 ${f(B + 28)} -84 ${f(B)}Z`, C);
    K.p(`M50 ${f(T + 16 - 24 * q)}L36 ${f(B + 14)}Q70 ${f(B + 10)} 84 ${f(B)}L110 ${T + 14}Z`, C2, { flat: true });
    if (q < 0.5) { const o = 1 - q * 2; K.p(el(0, T, 112, 6 + 22 * o), cream); K.p(el(0, T + 5 + drunk * 7, 94 - drunk * 6, Math.max(3, (19 - drunk * 3) * o)), "#b8713a", { flat: true }); }
    else K.l(`M-108 ${T + 3}Q0 ${f(T - 34 * q + 7)} 108 ${T + 3}`, cream, 11);
    if (q > 0.15) { K.p(el(0, B + 4, 83, 24 * q), C2); K.p(el(0, B + 4, 62, 16 * q), C, { flat: true }); }
    const h = B - 56 - 20 * q;
    K.p(`M0 ${f(h + 10)}q-58 -48 -28 -76q22 -12 28 12q6 -24 28 -12q30 28 -28 76Z`, cream, { w: 4 });
    if (hot) steam(K, 0, -110, t, 0.8);
  });
}

/** Both hands, the act's own face changes, and whatever is held. */
export function play(K: Kit, act: Act, g: Stage): Played {
  const { u, len, f, x, y, s, t, P } = g, near = g.shared ? 0.78 : 1;
  const at = (d: number, q: Spot): Hand => ({ x: x + d * q.x * s, y: y + q.y * s, pose: q.pose, ...(q.a === undefined ? {} : { a: d * q.a }), flip: d * (q.flip ?? 1), ...(q.ex === undefined ? {} : { ex: x + d * q.ex * s, ey: y + (q.ey ?? 900) * s }), ...(q.free === undefined ? {} : { free: q.free }), item: q.item, over: q.over });
  /** From hanging to there, and back. */
  const go = (d: number, q: Spot, k: number): Hand => {
    if (k <= 0.001) return at(d, REST);
    const far = Math.abs(q.x) > 250 ? near : 1, a = mix(180, q.a ?? 180, k);
    // Up through a small arc, not along a ruler.
    const lift = Math.sin(cl(k) * Math.PI) * 60;
    return at(d, { ...q, x: mix(REST.x, q.x * far, k) + lift, y: mix(REST.y, q.y, k), pose: k > 0.42 ? q.pose : "fist", flip: k > 0.42 ? q.flip : 1, a, free: k < 0.95 ? 200 : (q.free ?? 70), item: k > 0.42 ? q.item : undefined, over: k > 0.42 ? q.over : undefined, ...(q.ex === undefined ? {} : { ex: mix(380, q.ex, k), ey: mix(900, q.ey ?? 900, k) }) });
  };
  const both = (l: Hand, r: Hand, face: Face = {}, extra: Partial<Played> = {}): Played => ({ L: l, R: r, face, ...extra });
  /** One hand acts, the other hangs. */
  const one = (d: number, q: Spot, k: number, face: Face = {}, extra: Partial<Played> = {}) => (d < 0 ? both(go(-1, q, k), at(1, REST), face, extra) : both(at(-1, REST), go(1, q, k), face, extra));
  const two = (q: Spot, k: number, face: Face = {}) => both(go(-1, q, k), go(1, q, k), face);

  // On the stressed word, held through the line, down again after it.
  const h = g.hit, up = back((u - (h - 0.3)) / 0.34) * (u > h - 0.3 ? 1 : 0), down = 1 - ez((u - len - 0.2) / 0.4), k = up * down;
  /** For acts that are already going on when the line starts. */
  const early = (sec: number) => ez((u + sec) / 0.4) * (1 - ez((u - len - 0.3) / 0.4));
  const beat = Math.sin((u - h) * 8) * Math.exp(-Math.max(0, u - h) * 1.6), inner = f, outer = -f;

  switch (act) {
    case "tell": return one(outer, { x: 372, y: 500 - beat * 26, pose: "open", a: 12 + beat * 16 }, k, { nod: 0.12 * beat });
    case "point": return one(outer, { x: 356, y: 440 - beat * 34, pose: "point", a: 4 + beat * 12, flip: 1 }, k, { bo: 0.25 * k, nod: -0.12 * k });
    case "me": return one(outer, { x: 130, y: 490 + beat * 14, pose: "flat", a: 300, flip: -1 }, k, { nod: -0.15 * k });
    case "ask": return one(inner, { x: 440, y: 610 + beat * 16, pose: "open", a: 58 }, k, { lean: 0.35 * f * k, nod: 0.1 * k });
    case "accuse": return one(inner, { x: 440, y: 500 + beat * 22, pose: "point", a: 74 + beat * 8, flip: 1 }, k, { lean: 0.6 * f * k, nod: 0.12 * k });
    case "refuse": { const w = Math.sin(u * 13) * k; return two({ x: 372, y: 470 + Math.abs(w) * 10, pose: "open", a: 4 + w * 16 }, k, { turn: w * 0.35, lean: -0.3 * f * k }); }
    case "chop": { const c = ez((u - h) / 0.12); return one(outer, { x: 330, y: mix(360, 600, c), pose: "flat", a: mix(18, 40, c) }, k, { nod: 0.4 * c * down }); }
    case "shrug": return two({ x: 448, y: 621 - beat * 18, pose: "open", a: 62 + beat * 6 }, k, { shrug: 0.9 * k, tilt: 6 * k });
    case "plead": { const w = Math.sin(u * 10) * 8; return two({ x: 40, y: 545 + w, pose: "flat", a: 346, flip: -1, ex: 400, ey: 720 }, early(0.2), { shrug: 0.25 * k, lean: 0.3 * f * k }); }
    case "shock": return two({ x: 226, y: 300, pose: "flat", a: 350, flip: -1, ex: 430, ey: 640 }, early(0.3), { lean: -0.35 * f, shrug: 0.3 * k });
    case "thumbs-up": return one(outer, { x: 340, y: 500 - beat * 40, pose: "thumb", a: 4, flip: -1 }, k, { nod: 0.15 * beat });
    case "heart": { const q = early(0); return both(go(-1, { x: f < 0 ? 120 : 96, y: f < 0 ? 490 : 570, pose: "flat", a: 298, flip: -1 }, q), go(1, { x: f < 0 ? 96 : 120, y: f < 0 ? 570 : 490, pose: "flat", a: 298, flip: -1 }, q), { nod: 0.15 * k, tilt: 4 * k }); }
    case "facepalm": return one(outer, { x: 176, y: 150, pose: "flat", a: 332, flip: -1, ex: 470, ey: 420, free: 90 }, k, { lid: mix(1, 0, k), nod: 0.5 * k, tilt: outer * -5 * k });
    case "think": return one(outer, { x: 150, y: 420, pose: "point", a: 344, flip: -1, ex: 360, ey: 800 }, early(0.6), { px: outer * 0.6 * (u < h ? 1 : 0), py: u < h ? -0.7 : 0, tilt: outer * 5 });
    case "wave": return one(outer, { x: 392, y: 390, pose: "open", a: 6 + Math.sin(u * 13) * 20 }, early(0.25), { nod: -0.1 });
    case "wipe": { const q = early(0.7) * (1 - ez((u - 0.2) / 0.35)), rb = Math.sin(u * 16) * 30 * q; return one(outer, { x: 196 + rb, y: 146, pose: "fist", a: 328, flip: -1, ex: 430, ey: 410, free: 80 }, q, { nod: 0.25 * q, lid: mix(1, 0.1, q) }); }
    case "phone": {
      const q = early(2.7), look = 1 - ez((u - 0.05) / 0.3);
      return one(outer, { x: 210, y: 560, pose: "grip", a: 356, flip: -1, item: (w) => phone(K, w, s, -outer, "back") }, q, { py: 0.85 * look, nod: 0.45 * look, px: outer * 0.3 * look }, { glow: q > 0.5 });
    }
    case "show-phone": {
      const thumb = (w: { hx: number; hy: number; a: number }) => { phone(K, w, s, -inner, "screen"); K.g(`translate(${n1(w.hx)} ${n1(w.hy)}) rotate(${n1(w.a)}) scale(${(s * 1.12 * -inner).toFixed(3)} ${(s * 1.12).toFixed(3)})`, () => { K.l("M-24 -20Q-16 -64 30 -78", INK, 38); K.l("M-24 -20Q-16 -64 30 -78", P.skin, 26); }); };
      return one(inner, { x: 372, y: 470 + beat * 14, pose: "grip", a: 4, flip: -1, over: thumb }, Math.max(k, 0), { lean: 0.4 * f * k });
    }
    case "call": return one(outer, { x: 316, y: 196, pose: "grip", a: 350, flip: -1, ex: 470, ey: 560, item: (w) => phone(K, w, s, -outer, "edge") }, ez((u + 0.6) / 0.35), { tilt: outer * 3 });
    case "sip": {
      const v = u + 2.35, raise = ez((v - 0.35) / 0.38) * (1 - ez((v - 1.8) / 0.38)), q = ez((v - 0.74) / 0.24) * (1 - ez((v - 1.68) / 0.2)), gulp = [1.06, 1.4].reduce((a, c) => a + Math.max(0, 1 - Math.abs(v - c) / 0.1), 0), drunk = ez((v - 0.9) / 0.7), low = ez((u - 0.1) / 0.5);
      const cy = mix(618, 282, raise) - 29 * q + gulp * 12 + low * 60, hy = cy + 197 - 45 * q, blow = v < 0.35 ? 1 : 0;
      const spot = (d: number): Spot => ({ x: 179, y: hy, pose: "grip", a: -9 - 8 * q, flip: -1, ex: 362, ey: mix(910, 684, raise), free: 90, ...(d < 0 ? { item: () => cup(K, x, y + cy * s, s, q, drunk, t, raise < 0.35) } : {}) });
      const drinking = v < 2.1 ? 1 : 0;
      return both(at(-1, spot(-1)), at(1, spot(1)), drinking ? { op: blow * 0.2, rd: blow, puff: blow, sm: 0.1, wob: 0, lid: v > 0.62 && v < 1.75 ? 0 : 0.85, nod: 0.05 - 0.5 * q, shrug: 0.25 * raise, py: blow * 0.7, br: gulp * 5 } : {});
    }
    case "type": { const b = (o: number) => Math.abs(Math.sin(t * 11 + o)) * 22; return both(at(-1, { x: 150, y: 960 - b(0), pose: "over", a: 180, free: 90 }), at(1, { x: 150, y: 960 - b(1.4), pose: "over", a: 180, free: 90 }), u < h ? { py: 0.6, nod: 0.25 } : {}, {
      glow: true, table: (Q, ty) => Q.g(`translate(${n1(x)} ${n1(ty)}) scale(${(s / 0.76).toFixed(3)})`, () => { Q.p(box(-190, -236, 380, 250, 16), "#6b7480"); Q.p(box(-174, -222, 348, 218, 10), "#7f8995", { flat: true }); Q.p(el(0, -116, 24), "#cfd8de", { w: 4 }); Q.p(box(-220, 6, 440, 24, 10), "#525a66"); }) }); }
    case "knock": { const q = ez((u + 0.35) / 0.2) * (1 - ez((u - len * 0.55) / 0.3)); return both(at(-1, REST), at(1, REST), { turn: outer * 0.75 * q, px: outer * 0.7 * q, nod: -0.2 * q, bi: 0.6 * q, bo: 0.6 * q, lid: 1 + 0.25 * q }); }
  }
}

/** A big hand holding the phone up to the camera. `lines` draws what is on it. */
export function bigPhone(K: Kit, P: Person, u: number, screen: (K: Kit, u: number) => void) {
  const q = back(u / 0.32), y = mix(1700, 0, q);
  K.g(`translate(0 ${n1(y)}) rotate(${n1(-2 + Math.sin(u * 1.6) * 0.7)} 540 1100)`, () => {
    K.p("M700 1500Q900 1420 930 1560L1010 2300H420L470 1600Z", P.skin); K.p("M860 1560L1010 2300H900L820 1620Z", P.skin2, { flat: true });
    for (let i = 0; i < 4; i++) { K.l(`M300 ${1010 + i * 130}Q210 ${990 + i * 130} 236 ${1060 + i * 130}`, INK, 92); K.l(`M300 ${1010 + i * 130}Q210 ${990 + i * 130} 236 ${1060 + i * 130}`, P.skin, 74); }
    K.p(box(250, 520, 580, 1120, 60), "#2e3340", { w: 12 }); K.p(box(274, 548, 532, 1064, 40), "#ece3d6", { flat: true });
    K.clip(box(274, 548, 532, 1064, 40), () => screen(K, u));
    K.p(box(470, 560, 140, 26, 13), "#2e3340", { flat: true });
    K.l("M930 1540Q900 1340 812 1270", INK, 108); K.l("M930 1540Q900 1340 812 1270", P.skin, 90); K.l("M800 1262l-14 -12", "#f3bd96", 44);
  });
}
