import type { ReelSpec } from "../../db/schema";
import { spokenLines } from "../script";
import { layout, type Block } from "../type";
import { envelope, type Voice } from "../voice";
import { bigPhone, blend, LEAD, play, type Act, type Feel, type Stage } from "./acts";
import { back, box, cl, dust, el, ez, FPS, H, HEART, INK, kit, mix, n1, scatter, W, type Kit } from "./art";
import { person, type Who } from "./cast";
import { armUp, bust, bustArm, hand, walker, type Face, type Hand } from "./people";
import { placeOf, type PlaceName } from "./places";

// The storyboard: which picture is up at every moment, who is in it, and where the camera is.

export type Mood = "warm" | "funny" | "tense";
export type Closing = "hug" | "laugh" | "leave" | "stare" | "enter" | "almost";
export type PixelBeat = { who: 0 | 1; act: Act; feel: Feel; /** The listener's face. */ react: Feel; /** Where in the line the stressed word falls, 0-1. */ hit: number; place: PlaceName; /** "Next day", over the first moment of it. */ card?: string };
export type Direction = {
  cast: [Who, Who]; /** They talk on the phone, each in their own place. */ apart: boolean; night: boolean; mood: Mood;
  /** The first speaker walks in. */ walkIn: boolean; closing: Closing;
  /** What a phone in the story shows. */ screen: { app: string; lines: string[] } | null;
  /** Who walks in on them, for the "enter" ending. */ guest?: Who;
  /** Someone who sets the scene off, with a few words of theirs on screen. */ intro?: { who: Who; card: string };
  /** A letter, read just before a line. */ letter?: { line: number; text: string[] };
  /** From this line on they stand face to face and the lights go down. */ near?: number;
  /** Whose call breaks the "almost" ending. */ caller?: string;
  /** The name on someone's arm, shown just before a line. */ arm?: { line: number; who: 0 | 1; text: string };
  beats: PixelBeat[];
};
type Kind = "arrive" | "two" | "close" | "split" | "screen" | "arm" | "letter" | "near" | "intro" | "call" | "react" | "guest" | Closing;
export type Shot = { kind: Kind; from: number; to: number; /** The line being said, or the last one. */ line: number; who: 0 | 1; place: PlaceName; cut?: boolean };
export type Plan = { shots: Shot[]; /** When each line is said. */ lines: [number, number][]; seconds: number };

const HOLD: Record<Closing, number> = { hug: 3.6, laugh: 1.9, leave: 2.7, stare: 1.5, enter: 2.3, almost: 4.4 };
const other = (w: 0 | 1): 0 | 1 => (w ? 0 : 1);

/** Lays the story out in time. `lengths` are the recorded lines in seconds; without them, time to read. */
export function planShots(spec: ReelSpec, d: Direction, lengths?: number[]): Plan {
  const said = spokenLines(spec), len = said.map((l, i) => lengths?.[i] ?? Math.max(1.1, 0.5 + l.text.split(/\s+/).length * 0.33));
  const shots: Shot[] = [], lines: Plan["lines"] = [];
  let t = 0, shown = false, seen = ""; // the place we last saw both of them in
  const add = (s: Shot) => { if (s.to - s.from > 0.05) shots.push(s); };
  if (d.intro) { add({ kind: "intro", from: 0, to: 1.9, line: 0, who: d.beats[0].who, place: d.beats[0].place }); t = 1.9; }
  d.beats.forEach((b, i) => {
    const prev = d.beats[i - 1], last = i === d.beats.length - 1, moved = !d.apart && (!prev || prev.place !== b.place), cut = !!prev && moved;
    // A breath before the last line is what makes it land.
    const lead = Math.max(b.card ? 1.15 : moved && i ? 0.7 : last ? 0.6 : 0.3, LEAD[b.act] ?? 0), base = { line: i, who: b.who, place: b.place };
    let from = t, say = t + lead;
    if (!i && d.walkIn && !d.apart) {
      say = Math.max(0.5, (LEAD[b.act] ?? 0) + 0.2);
      add({ ...base, kind: "arrive", from, to: 1.45 });
      from = 1.45;
      if (b.act === "sip" || b.act === "phone") say = from + (LEAD[b.act] ?? 0);
    }
    if (d.arm?.line === i) { add({ ...base, who: d.arm.who, kind: "arm", from: t, to: t + 1.7 }); from += 1.7; say += 1.7; }
    if (d.letter?.line === i) { add({ ...base, kind: "letter", from: t, to: t + 3.4 }); from += 3.4; say += 3.4; }
    const end = say + len[i], out = end + (last ? 0.35 : 0.3);
    if (d.near !== undefined && i >= d.near) { add({ ...base, kind: "near", from, to: out }); lines.push([say, end]); t = out; return; }
    const wide: Kind = d.apart ? "split" : "two";
    const insert = !shown && !!d.screen && (b.act === "show-phone" || b.act === "phone");
    if (insert && b.act === "show-phone") {
      shown = true;
      const at = Math.max(from + 0.9, say + Math.min(b.hit * len[i] + 0.35, len[i] - 0.5));
      add({ ...base, kind: moved || !i ? wide : "close", from, to: at, cut });
      add({ ...base, kind: "screen", from: at, to: Math.max(out, at + 1.5) });
      lines.push([say, end]);
      t = Math.max(out, at + 1.5);
      return;
    }
    if (insert) {
      // Reading it to themselves: we look over their shoulder first.
      shown = true;
      add({ ...base, kind: "close", from, to: from + 0.75, cut });
      add({ ...base, kind: "screen", from: from + 0.75, to: from + 2.25 });
      say = Math.max(say, from + 2.6);
      add({ ...base, kind: "close", from: from + 2.25, to: say + len[i] + 0.3 });
      lines.push([say, say + len[i]]);
      t = say + len[i] + 0.3;
      return;
    }
    if (moved && i && len[i] > 1.7 && !(b.act in LEAD)) {
      // A new place: see where we are, then who is talking.
      const at = say + Math.min(0.7, len[i] * 0.4);
      add({ ...base, kind: wide, from, to: at, cut });
      seen = b.place;
      add({ ...base, kind: "close", from: at, to: out });
    } else {
      const both = (i ? moved || (!last && (i % 3 === 0 || (!d.apart && seen !== b.place))) : !d.walkIn || d.apart) && b.act !== "sip" && b.act !== "type";
      if (both || (!i && d.walkIn)) seen = b.place;
      add({ ...base, kind: both ? wide : "close", from, to: out, cut });
    }
    lines.push([say, end]);
    t = out;
  });
  const n = d.beats.length - 1, z = d.beats[n], end = { line: n, place: z.place };
  if (d.closing === "almost" && d.near !== undefined) {
    add({ ...end, kind: "almost", who: z.who, from: t, to: t + HOLD.almost }); t += HOLD.almost;
    add({ ...end, kind: "call", who: 0, from: t, to: t + 1.9 }); t += 1.9;
    add({ ...end, kind: "stare", who: 1, from: t, to: t + 2.3 });
    return { shots, lines, seconds: t + 2.3 };
  }
  add({ ...end, kind: "react", who: other(z.who), place: d.apart ? placeFor(d, other(z.who)) : z.place, from: t, to: t + 1.05 });
  t += 1.05;
  const closing: Closing = (d.apart && d.closing !== "hug") || (d.closing === "enter" && !d.guest) || d.closing === "almost" ? "stare" : d.closing;
  // Two people on the phone who end in a hug had to travel for it.
  add({ ...end, kind: closing, who: z.who, place: closing === "hug" && d.apart ? "door" : z.place, from: t, to: t + HOLD[closing] + (closing === "hug" && d.apart ? 0.6 : 0), ...(closing === "hug" && d.apart ? { cut: true } : {}) });
  if (closing === "enter") { t += HOLD.enter; add({ ...end, kind: "guest", who: 0, from: t, to: t + 2.4 }); }
  return { shots, lines, seconds: shots.at(-1)!.to };
}
/** Where someone is while the two are apart. */
const placeFor = (d: Direction, w: 0 | 1) => d.beats.find((b) => b.who === w)?.place ?? d.beats[0].place;

export type Back = { place: PlaceName; night: boolean; soft: boolean; wide: boolean; /** Part of the picture, in story pixels. */ x0: number; x1: number; /** Its own camera: the room moves less than the people. */ z: number; cx: number; cy: number };
export type Film = Plan & { frames: number; draw(frame: number, lag: Kit["lag"]): { backs: Back[]; svg: string }; shotAt(t: number): number };

const words = (b: Block, x: number, y: number, fill: string) => b.words.map((w) => `<path transform="translate(${n1(x + w.x)} ${n1(y + w.y)}) scale(${n1(b.size) / 100})" d="${w.glyphs.d}" fill="${fill}"/>`).join("");
/** The lines of a laid out text, as boxes to put behind them. */
const rows = (b: Block) => [...new Set(b.words.map((w) => w.y))].map((y) => { const r = b.words.filter((w) => w.y === y); return { y, x0: Math.min(...r.map((w) => w.x)), x1: Math.max(...r.map((w) => w.x + w.w)) }; });
function tag(K: Kit, b: Block, y: number, bg: string, fg: string, age: number, pad = 34) {
  rows(b).forEach((r, i) => {
    const u = cl((age - i * 0.07) / 0.2);
    if (u <= 0) return;
    const h = b.size * 1.5, dy = i * b.size * 0.42, top = y + dy + r.y - b.size * 1.08, w = r.x1 - r.x0 + pad * 2;
    K.g(`translate(540 ${n1(top + h / 2)}) scale(${Math.max(0.05, back(u)).toFixed(3)}) translate(-540 ${n1(-top - h / 2)})`, () => {
      K.p(box(540 - w / 2, top + 11, w, h, 14), "#1d1420", { flat: true, op: 0.35 }); K.p(box(540 - w / 2, top, w, h, 14), bg, { w: 7 }); K.p(box(550 - w / 2, top + 8, w - 20, 9, 4), "#ffffff", { flat: true, op: 0.2 });
      K.raw(words({ ...b, words: b.words.filter((q) => q.y === r.y) }, 540, y + dy, fg));
    });
  });
}

export async function makeFilm(spec: ReelSpec, d: Direction, voice: Voice | null, opts: { seed: number }): Promise<Film> {
  const said = spokenLines(spec), plan = planShots(spec, d, voice?.lines.map((l) => l.length / voice.rate)), { shots, lines, seconds } = plan;
  const env = voice?.lines.map((l) => envelope(l, voice.rate, 1 / 12)), P = d.cast.map(person), G = d.guest && person(d.guest), page = d.letter && await Promise.all(d.letter.text.map((x) => layout(x, { width: 640, lines: 2, max: 62, min: 34 }))), says = d.intro && await layout(d.intro.card, { width: 820, lines: 2, max: 70, min: 44 }), ring = d.caller ? await Promise.all([d.caller, "calling…"].map((x, i) => layout(x, { width: 420, lines: 1, max: i ? 40 : 78, min: 26 }))) : null, inked = d.arm && await layout(d.arm.text, { width: 460, lines: 1, max: 170, min: 60 });
  const captions = await Promise.all(said.map((l) => layout(l.text, { width: 860, lines: 2, max: 66, min: 46 })));
  const cards = await Promise.all(d.beats.map((b) => (b.card ? layout(b.card, { width: 700, lines: 1, max: 78, min: 40 }) : null)));
  const part = spec.part ? await Promise.all([`Part ${spec.part.n}`, spec.part.n < spec.part.of ? `Part ${spec.part.n + 1} next` : "The end"].map((x) => layout(x, { width: 600, lines: 1, max: 44, min: 30 }))) : null;
  const screen = d.screen && { app: await layout(d.screen.app, { width: 360, lines: 1, max: 42, min: 24 }), lines: await Promise.all(d.screen.lines.map((x, i) => layout(x, { width: 400, lines: 3, max: i ? 48 : 64, min: 30 }))) };

  const blink = (t: number) => { const q = t % 2.9; return q < 0.07 ? 0.4 : q < 0.16 ? 0 : q < 0.22 ? 0.5 : 1; };
  /** What this person felt before line i. */
  const before = (i: number, w: 0 | 1): Feel | undefined => { const b = d.beats[i - 1]; return b && (b.who === w ? b.feel : b.react); };
  /** Mouth, brows and head follow the voice. */
  const talk = (e: Face, i: number, t: number) => {
    const k = (t - lines[i][0]) * 12, n = Math.floor(k);
    if (k < 0 || t > lines[i][1] + 0.08) return;
    const v = env?.[i], x = v ? mix(v[n] ?? 0, v[n + 1] ?? 0, k - n) : 0.25 + 0.6 * Math.abs(Math.sin(k * 1.35) * Math.cos(k * 0.52));
    e.op = cl(x * 0.95); e.wob = 0;
    e.rd = e.op > 0.13 ? cl(0.5 * Math.max(0, Math.sin(n * 2.4))) : 0;
    e.nod = (e.nod ?? 0) + x * 0.2; e.bi = (e.bi ?? 0) + x * 0.12; e.bo = (e.bo ?? 0) + x * 0.12; e.tilt = (e.tilt ?? 0) + Math.sin(k * 0.55) * 1.6 * Math.min(1, x * 2);
  };
  const alive = (e: Face, t: number, w: number) => { if ((e.lid ?? 1) > 0.3) e.lid = (e.lid ?? 1) * blink(t + w * 1.3); e.br = (e.br ?? 0) + Math.sin(t * 2.6 + w) * 5; e.sway = Math.sin(t * 1.9 + w); };

  /** Someone from the chest up, doing what line i asks of them. */
  function actor(K: Kit, w: 0 | 1, i: number, t: number, x: number, y: number, s: number, shared: boolean, done = false) {
    const b = d.beats[i], [start, end] = lines[i], len = end - start, hit = b.hit * len, f = w ? -1 : 1, u = t - start, me = b.who === w;
    // The speaker's feeling arrives with the word, the listener's just after it.
    const e = blend(before(i, w), me ? b.feel : b.react, done ? 1 : me ? ez((u - Math.min(0, hit - 0.5)) / 0.35) : ez((u - hit - 0.12) / 0.35));
    const look = me ? Math.sin(u * 0.9 + i) > 0.55 ? 0.1 : 0.45 : 0.55;
    e.turn = (e.turn ?? 0) + f * (shared ? 0.42 : 0.24); e.px = (e.px ?? 0) + f * look;
    let table: ((K: Kit, y: number) => void) | undefined, hands: Pick<ReturnType<typeof play>, "L" | "R">;
    const g: Stage = { P: P[w], x, y, s, f, u, len, hit, t, shared };
    if (me && !done) {
      const a = play(K, b.act, g);
      const { lid, op, rd, puff, sm, px, py, wob, ...add } = a.face;
      for (const [q, v] of Object.entries(add) as [keyof Face, number][]) e[q] = (e[q] ?? 0) + v;
      if (lid !== undefined) e.lid = Math.min(e.lid ?? 1, lid);
      if (py !== undefined) e.py = py; if (px !== undefined) e.px = (px || e.px) ?? 0; if (op !== undefined) e.op = op; if (rd !== undefined) e.rd = rd; if (puff !== undefined) e.puff = puff; if (sm !== undefined) e.sm = sm; if (wob !== undefined) e.wob = wob;
      hands = a; table = a.table;
      if (a.glow) K.glow(x, y + 120 * s, 420 * s, "#a9d4ff", 0.2);
    } else {
      const sw = Math.sin(t * 1.7 + w) * 8, rest = (q: number) => ({ x: x + q * 342 * s, y: y + 1105 * s + sw, pose: "fist" as const });
      const cup = d.beats[i - 1]; // whoever just had their chai still holds it
      hands = cup?.act === "sip" && cup.who === w && cup.place === b.place ? play(K, "sip", { ...g, u: 3 + Math.max(0, u), len: 99, hit: 0 }) : d.apart ? play(K, "call", { ...g, u: 2, len: 9 }) : { L: rest(-1), R: rest(1) };
      // A nod or a small start when it lands.
      const j = u - hit - 0.12; if (j > 0 && j < 0.5 && !done) e.br = (e.br ?? 0) - Math.sin((j / 0.5) * 3.14) * (/shock|panic|ohno/.test(b.react) ? 26 : 9);
    }
    const shaking = e.shrug !== undefined && (me ? b.feel : b.react) === "laugh";
    if (me && !done) talk(e, i, t);
    if (shaking && (e.op ?? 0) < 0.2) { e.op = 0.45 + 0.3 * Math.abs(Math.sin(t * 15)); e.br = (e.br ?? 0) + Math.sin(t * 30) * 6; }
    alive(e, t, w);
    bust(K, P[w], x, y, s, { ...e, ...hands });
    return table;
  }

  /** The two of them in full, for walking in, hugging and walking off. */
  function full(K: Kit, s: Shot, t: number) {
    const u = t - s.from, i = s.line, b = d.beats[i], floor = 1640, size = 1.08, SPEED = 4 * 96 * size;
    const shade = (x: number) => K.p(el(x + 12, floor + 6, 150, 20), "#2a1a24", { flat: true, op: 0.32 });
    const face = (w: 0 | 1, feel: Feel, turn: number): Face => { const e = blend(undefined, feel, 1); e.turn = turn; e.px = turn * 0.8; if (feel === "laugh") e.op = 0.45 + 0.3 * Math.abs(Math.sin(t * 15 + w)); if (b.who === w && s.kind === "arrive") talk(e, i, t); alive(e, t, w); delete e.br; return e; };
    if (s.kind === "arrive") {
      const w = b.who, f = w ? -1 : 1, X = w ? 770 : 310, x = X - f * SPEED * Math.max(0, 1.05 - u), go = 1 - ez((u - 0.88) / 0.22), o = other(w), ox = w ? 300 : 780;
      shade(x); shade(ox);
      walker(K, P[o], ox, floor, size, { ...face(o, u > 0.5 && d.mood !== "tense" ? "joy" : "bored", -f * (u > 0.45 ? 0.55 : -0.3)), face: -f as 1 | -1 });
      walker(K, P[w], x, floor, size, { ...face(w, b.feel, f * 0.65), face: f, go, gait: (f * (x - X)) / SPEED + 0.25, bag: P[w].name === "Aarav" || P[w].name === "Riya" });
    } else if (s.kind === "leave") {
      const w = s.who, f = w ? 1 : -1, X = w ? 760 : 320, v = Math.max(0, u - 0.45), x = X + f * SPEED * v * Math.min(1, v / 0.5 + 0.3), o = other(w), ox = w ? 300 : 780;
      shade(x); shade(ox);
      const look = u > 1.5 ? 0 : 0.6 * f;
      walker(K, P[o], ox, floor, size, { ...face(o, b.react, look), face: f as 1 | -1, ...(u > 1.6 ? { near: { x: ox + f * (215 + Math.sin(t * 9) * 16), y: floor - 560 * size, pose: "open" as const, a: f * (14 + Math.sin(t * 9) * 16), bend: -f, k: ez((u - 1.6) / 0.3) } } : {}) });
      walker(K, P[w], x, floor, size, { ...face(w, b.feel, 0.65 * (u < 0.35 ? -f : f)), face: (u < 0.35 ? -f : f) as 1 | -1, go: ez((u - 0.4) / 0.25), gait: (f * (x - X)) / SPEED + 0.25 });
    } else if (s.kind === "enter" && G) {
      // They both turn; whoever they were talking about is standing there.
      const X = 552, x = X - SPEED * Math.max(0, 1.5 - u), go = 1 - ez((u - 1.32) / 0.22), k = ez((u - 0.5) / 0.3);
      for (const [w, ox, f] of [[0, 212, 1], [1, 886, -1]] as const) { const e = face(w, k > 0.5 ? (w === b.who ? "sly" : "shock") : w === b.who ? b.feel : b.react, mix(0.5 * f, w ? -0.7 : u < 1 ? -0.6 : 0.6, k)); shade(ox); walker(K, P[w], ox, floor - 60, size * 0.94, { ...e, face: f }); }
      const e = blend(undefined, "smug", 1); e.turn = mix(0.6, 0.1, ez((u - 1.4) / 0.3)); e.px = 0.3; alive(e, t, 2); delete e.br;
      shade(x); walker(K, G, x, floor + 50, size * 1.08, { ...e, face: 1, go, gait: (x - X) / (SPEED * 1.08) + 0.25 });
    } else hug(K, u, t, s.place === "door" && d.apart);
  }

  /** One comes running, the other opens their arms, and they hold on. */
  function hug(K: Kit, u: number, t: number, bag: boolean) {
    const Y = 1590, z = 1.2, A = P[0], B = P[1], XE = 520, v = 710 / 1.8, x = u < 1.5 ? -190 + v * u : u < 2.1 ? -190 + v * (1.5 + (u - 1.5) - (u - 1.5) ** 2 / 1.2) : XE, on = u - 2.05;
    const gait = 0.25 + (x - XE) / (4 * 96 * 1.104), go = 1 - ez((u - 1.8) / 0.3), g = ez(on / 0.35), sway = on > 0.3 ? Math.sin(on * 2.6) * 7 : 0, open = ez((u - 0.75) / 0.6), mx = mix(880, 820, open) - 90 * ez((u - 1.75) / 0.45), wrap = ez((u - 1.6) / 0.5), ms = 1.03, hold = ez((u - 1.45) / 0.35);
    const held = ez(on / 0.3), mu: Face = { turn: -0.75, sm: mix(0.4, 1, open), lid: mix(mix(1, 1.2, open), 0, held), low: held, px: -0.6, bi: mix(0.3, 0.9, open), bo: mix(0.3, 0.6, open), op: open * (1 - ez((u - 1.4) / 0.4)) * 0.5, tilt: -9 * held, nod: 0.1 * held, tear: 0.4 * open, blush: mix(0.3, 1, held) };
    const bo: Face = { turn: 0.75, sm: mix(0.8, 1, held), lid: mix(1.1, 0, held), low: 0.1, px: 0.6, bi: mix(0.6, 1, held), bo: mix(0.4, -0.1, held), op: 0.2 * (1 - held), tilt: mix(4, 12, held), nod: 0.25 * held, tear: 0.4 * held, blush: mix(0.4, 1, held) };
    K.g(`rotate(${n1(sway * 0.25)} 720 ${Y})`, () => {
      const reach = { x: mix(mx - 60, mx - 292, open), y: mix(Y - 300 * ms, Y - 548 * ms, open) + Math.sin(u * 9) * 8, pose: "flat" as const, a: -64, flip: -1, bend: -1 };
      K.p(el(x + 10, Y + 22, 150, 20), "#3a1a1c", { flat: true, op: 0.35 }); K.p(el(mx + 20, Y + 20, 170, 20), "#3a1a1c", { flat: true, op: 0.35 });
      walker(K, B, mx, Y, ms, { ...mu, face: -1, lean: g * 0.3, hx: mix(10, -52, g), far: wrap > 0.6 ? { x: x - 20, y: Y - 420 * ms, pose: "flat", bend: -1 } : open > 0.05 ? { ...reach, y: reach.y - 46, x: reach.x + 34 } : null, noNear: true });
      walker(K, A, x, Y, z * 0.92, { ...bo, face: 1, gait, go, bag, lean: on < 0 ? 0.25 : 0.35, hx: mix(12, -40, g), hy: mix(0, 26, g), far: hold > 0.3 ? { x: mx + 10, y: Y - 440 * ms, pose: "flat", bend: 1 } : null, near: hold > 0.02 ? { x: mix(x + 60, mx + 58, hold), y: Y - mix(330, 392, hold), pose: "flat", a: mix(120, 82, hold), flip: -1, bend: 1 } : null });
      walker(K, B, mx, Y, ms, { face: -1, armOnly: true, lean: g * 0.3, near: wrap > 0 ? { x: mix(mx - 292, x - 66, wrap), y: mix(Y - 548 * ms, Y - 482 * ms + Math.max(0, Math.sin(on * 7)) * 20 * (on > 0.6 ? 1 : 0), wrap), pose: "flat", a: -84, flip: -1, bend: -1 } : open > 0.05 ? reach : null });
    });
    if (on > 0.35) for (let i = 0; i < 6; i++) { const q = ((on - 0.35) * 0.45 + i / 6) % 1; if (on * 0.45 > i / 9) K.g(`translate(${n1(640 + Math.sin(i * 2.3 + t) * 230)} ${n1(740 - q * 300)}) scale(${n1((0.5 + 0.4 * Math.sin(q * 3.14)) * 10) / 10})`, () => K.p(HEART, "#d9534f", { w: 8 })); }
  }

  /** Face to face, close enough to hear each other breathe. */
  function facing(K: Kit, s: Shot, t: number) {
    const u = t - s.from, i = s.line, b = d.beats[i], end = s.kind === "almost", first = lines[d.near!][0], S = 0.8, RING = 2.75;
    // The space between them closes slowly, all the way through; the phone throws them apart.
    const calm = ez((t - first + 0.4) / (lines.at(-1)![1] - first)), lean = end ? ez(u / 2.1) : 0, off = end ? ez((u - RING - 0.12) / 0.22) : 0, gap = mix(mix(mix(322, 276, calm), 236, lean), 300, off);
    const shut = end ? ez((u - 0.7) / 0.9) * (1 - ez((u - RING) / 0.12)) : 0, breath = Math.sin(t * 2.1) * 6;
    const wipe = !end && i === d.near! + 1 ? ez((t - lines[i][0] + 0.35) / 0.6) : end ? 1 - off : 0;
    for (const w of [1, 0] as const) {
      const f = w ? -1 : 1, me = b.who === w, x = 540 - f * gap, y = (w ? 800 : 862) + breath * (w ? 1 : -0.7) + off * -14;
      const e: Face = blend(before(i, w), me ? b.feel : b.react, end ? 1 : ez((t - lines[i][0]) / 0.5));
      e.turn = f * mix(0.72, 0.86, calm); e.px = f * 0.6; e.py = w ? 0.25 : -0.3; e.tilt = f * mix(2, w ? 9 : 4, lean) * (1 - off); e.nod = mix(e.nod ?? 0, w ? 0.25 : -0.3, calm); e.wob = 0; e.sweat = 0;
      if (!end && me) talk(e, i, t);
      if (end) { e.op = off * 0.35; e.rd = off; e.sm = mix(mix(e.sm ?? 0, 0.25, lean), -0.2, off); e.blush = mix(0.3, 1, lean); e.bi = mix(e.bi ?? 0, off ? 0.9 : 0.35, lean); e.bo = mix(e.bo ?? 0, off ? 0.9 : 0.1, lean); e.tear = w ? 0 : 0.5; }
      alive(e, t, w); delete e.br;
      e.lid = Math.min(e.lid ?? 1, 1 - shut * 0.35) * (1 - shut) + off * 0.35; e.low = (e.low ?? 0) * (1 - shut);
      if (off > 0.3) { e.px = f * 0.1; e.py = 0.9; }
      // His hand comes up to her cheek; hers rests on his chest.
      const cheek = { x: 540 - gap + mix(330, 226, wipe), y: mix(1420, 1112, wipe) + breath, pose: "flat" as const, a: mix(-20, -40, wipe), flip: 1, free: 80, ex: x - 60, ey: 1380 };
      const chest = { x: mix(x + 250, 540 + gap - 120, ez((t - first) / 0.8) * (1 - off)), y: mix(1600, 1330, ez((t - first) / 0.8) * (1 - off)) + breath, pose: "flat" as const, a: 52, flip: -1, free: 85 };
      const hands = w ? (wipe > 0.02 ? { L: cheek } : {}) : { R: chest };
      if (w) { bust(K, P[w], x, y, S, e); later = () => bustArm(K, P[1], x, y, S, e, hands as { L?: Hand }); } else { bust(K, P[w], x, y, S, { ...e, ...hands }); }
    }
    later?.(); later = null;
    if (end && u > RING - 0.05) K.glow(540, 1560, 620, "#a9d4ff", n1((0.55 + 0.25 * Math.sin(u * 26)) * 10) / 10);
  }
  let later: (() => void) | null = null;

  /** A page that has been folded and unfolded many times. */
  function letterUp(K: Kit, u: number) {
    if (!page) return;
    const up = back(u / 0.45);
    K.g(`translate(0 ${n1((1 - up) * 1300 + Math.sin(u * 1.8) * 7)}) rotate(${n1(-4 + Math.sin(u * 1.3) * 0.8)} 540 960)`, () => {
      K.p("M150 500L930 480L950 1430L520 1446L140 1424Z", "#1d1420", { flat: true, op: 0.4 }); K.p("M140 480L540 470L930 484L944 1404L540 1412L128 1400Z", "#f4e6c4", { w: 10 });
      K.p("M540 470L930 484L944 1404L540 1412Z", "#ead7ad", { flat: true, op: 0.6 }); K.l("M134 940Q540 926 938 944", "#d3ba86", 7); K.l("M540 480V1404", "#d3ba86", 5);
      for (let y = 650; y < 1380; y += 92) K.l(`M190 ${y}H890`, "#d9c69a", 4);
      let y = 560;
      page.forEach((b, i) => { const k = cl((u - 0.45 - i * 0.55) / 0.5); if (k > 0) K.clip(box(120, y - 40, 60 + 780 * k, b.height + 90), () => K.raw(words(b, 540, y, i ? "#2f3a5a" : "#8d2434"))); y += b.height + 74; });
      // A drop falls on the ink.
      const w = cl((u - 2.3) / 0.25); if (w > 0) { K.p(el(700, 1240, 46 * w, 36 * w), "#cdb98a", { flat: true, op: 0.8 }); K.p(el(700, 1240, 26 * w, 20 * w), "#bfe6f2", { flat: true, op: 0.8 }); }
    });
    K.g(`translate(0 ${n1((1 - up) * 1300 + Math.sin(u * 1.8) * 7)})`, () => { hand(K, P[0], 176, 1470, 24, 2.3, "grip", 1); hand(K, P[0], 912, 1470, -24, 2.3, "grip", -1); });
  }

  /** Her phone, with the one name she didn't want him to see. */
  const incoming = (K: Kit, u: number) => {
    if (!ring) return;
    K.p(box(274, 548, 532, 1064), "#1b2338", { flat: true }); const q = (u * 1.6) % 1;
    for (const o of [0, 0.5]) { const k = (q + o) % 1; K.l(el(540, 800, 110 + 90 * k), "#6fa8dc", 8, { op: n1((1 - k) * 8) / 10 }); }
    K.p(el(540, 800, 108), "#e2557a", { w: 6 }); K.g("translate(540 806) scale(1.5)", () => K.p(HEART, "#fff6e4", { w: 5 }));
    K.raw(words(ring[0], 540, 975, "#fff")); K.raw(words(ring[1], 540, 1090, "#9fb4d4"));
    const j = Math.sin(u * 40) * 5; for (const [x, c, a] of [[400, "#d9534f", 135], [680, "#57b368", 0]] as const) { K.p(el(x + (a ? 0 : j), 1290, 62), c, { w: 6 }); K.g(`translate(${n1(x + (a ? 0 : j))} 1290) rotate(${a})`, () => K.l("M-22 -20Q-20 20 22 22", "#fff", 17)); }
  };

  const chat = (K: Kit, u: number) => {
    if (!screen) return;
    K.p(box(274, 548, 532, 150), "#1f6f5c", { flat: true }); K.p(el(344, 640, 34), "#f2b632", { w: 5 }); K.raw(words(screen.app, 570, 610, "#fff"));
    let y = 740;
    screen.lines.forEach((b, i) => {
      const k = back((u - 0.3 - i * 0.35) / 0.2), h = b.height + 56, mine = i % 2 === 1, x = mine ? 330 : 296;
      if (u > 0.3 + i * 0.35) K.g(`translate(540 ${n1(y + h / 2)}) scale(${Math.max(0.05, k).toFixed(3)}) translate(-540 ${n1(-y - h / 2)})`, () => { K.p(box(x, y, 456, h, 22), mine ? "#d5f5c8" : "#fff", { w: 5 }); K.raw(words(b, x + 228, y + 28, i ? "#2b2226" : "#b3202f")); });
      y += h + 30;
    });
  };

  const shotAt = (t: number) => Math.max(0, shots.findLastIndex((s) => s.from <= t + 1e-6));
  function draw(frame: number, lag: Kit["lag"]) {
    const t = frame / FPS, n = shotAt(t), s = shots[n], u = t - s.from, L = s.to - s.from, k = cl(u / L), i = s.line, b = d.beats[i], K = kit(t, lag), pick = scatter(opts.seed * 31 + n * 7 + 3), r = pick();
    const wide = s.kind === "arrive" || s.kind === "leave" || s.kind === "hug" || s.kind === "enter", soft = s.kind === "close" || s.kind === "react" || s.kind === "guest" || ["arm", "letter", "near", "almost", "intro", "call", "screen"].includes(s.kind) || s.kind === "stare" && (d.apart || d.closing === "almost"), p = placeOf(s.place);
    K.rim = p.rim;
    // Close shots push in, or ease out now and then; a strong word gets a quick punch of the camera.
    const hitAt = lines[i][0] + b.hit * (lines[i][1] - lines[i][0]), strong = /shock|angry|panic|ohno/.test(b.feel) || b.act === "chop" || b.act === "accuse", punch = s.kind === "close" && strong ? 0.07 * back((t - hitAt) / 0.16) * (t > hitAt ? 1 : 0) : 0;
    const f = s.who ? -1 : 1, push: [number, number] = r < 0.7 ? [1.06, 1.17] : [1.17, 1.07];
    const z = s.kind === "arrive" ? mix(1.02, 1.1, ez(k)) : s.kind === "hug" ? mix(1, 1.19, ez((u - 1.5) / 2.2)) : s.kind === "leave" ? mix(1.12, 1, k) : s.kind === "two" ? mix(1.02, 1.08, k) : s.kind === "laugh" ? mix(1.04, 1.12, k) : s.kind === "split" ? 1 : s.kind === "enter" ? mix(1, 1.05, ez(k)) : s.kind === "near" ? mix(1.02, 1.1, ez(cl((t - lines[d.near!][0]) / 8))) : s.kind === "almost" ? mix(1.1, 1.32, ez(u / 2.4)) - 0.2 * ez((u - 2.87) / 0.25) : s.kind === "letter" ? mix(1, 1.08, k) : s.kind === "intro" ? mix(1.05, 1.16, ez(k)) : s.kind === "call" ? mix(1.02, 1.12, k) : s.kind === "arm" ? mix(1, 1.09, k) : s.kind === "guest" ? mix(1.02, 1.2, ez(k)) : s.kind === "screen" ? mix(1, 1.05, k) : s.kind === "stare" ? mix(1.05, 1.3, ez(k)) : s.kind === "react" ? mix(1.12, 1.25, k) : mix(push[0], push[1], k) + punch;
    const quake = s.kind === "close" && b.feel === "shock" && t > hitAt && t < hitAt + 0.35 ? Math.sin(t * 90) * 7 : 0;
    const cx = s.kind === "hug" ? mix(540, 606, ez((u - 1.5) / 2.2)) : s.kind === "close" || s.kind === "react" ? 540 + Math.sin(t * 0.7 + n) * 6 : 540, cy = (wide ? mix(960, s.kind === "hug" ? 905 : 1010, k) : s.kind === "two" || s.kind === "split" ? 960 : 890) + quake;
    const depth = wide ? 0.85 : 0.5, bz = 1 + (Math.max(z, 1.02) - 1) * depth, seen = (w: 0 | 1) => (d.apart ? placeFor(d, w) : s.place);
    const cam = (Z: number, X: number, Y: number) => `translate(540 960) scale(${Z.toFixed(4)}) translate(${n1(-X)} ${n1(-Y)})`;
    const bg = { night: d.night, soft, wide, z: bz, cx: mix(540, cx, depth), cy: mix(960, cy, depth) };
    let backs: Back[] = [{ ...bg, place: s.place, x0: 0, x1: W }];
    if (s.kind === "split") backs = ([0, 1] as const).map((w) => ({ ...bg, soft: true, place: seen(w), x0: w ? 540 : 0, x1: w ? W : 540 }));
    if (s.kind !== "split" && !soft) K.g(cam(bz, bg.cx, bg.cy), () => p.live?.(K, t, d.night));

    K.g(cam(z, cx, cy), () => {
      if (wide) return full(K, s, t);
      if (s.kind === "arm") return armUp(K, P[s.who], u, (q) => { if (inked) q.g(`translate(0 ${n1(-inked.height / 2)})`, () => q.raw(words(inked, 0, 0, "#2c4259"))); });
      if (s.kind === "letter") return letterUp(K, u);
      if (s.kind === "near" || s.kind === "almost") return facing(K, s, t);
      if (s.kind === "call") return bigPhone(K, P[0], u, incoming);
      if (s.kind === "intro" && d.intro) {
        // She dangles the key, and winks.
        const Q = person(d.intro.who), e = blend("bored", "sly", ez((u - 0.3) / 0.4)); e.turn = mix(-0.3, 0.1, ez(u / 0.5)); e.px = 0.2; e.sway = Math.sin(t * 1.9); e.tilt = 6 * ez((u - 0.3) / 0.4); e.br = Math.sin(t * 2.6) * 5;
        const up = ez(u / 0.35), hx = mix(840, 836, up), hy = mix(1700, 1150, up);
        bust(K, Q, 540, 850, 0.76, { ...e, L: { x: 278, y: 1690, pose: "fist" }, R: { x: hx, y: hy, pose: "drop", a: mix(150, 10, up), over: (h) => { const a = Math.sin(t * 9) * 16 * Math.max(0.3, 1 - u * 0.5); K.g(`translate(${n1(h.hx + 6)} ${n1(h.hy - 118)}) rotate(${n1(a)})`, () => { K.l(el(0, 26, 24), INK, 19); K.l(el(0, 26, 24), "#f2c14e", 9); K.l("M0 52V136M0 108H26M0 132H22", INK, 26); K.l("M0 52V136M0 108H26M0 132H22", "#f2c14e", 13); }); } } });
        return p.front(K, 1610, t);
      }
      if (s.kind === "guest" && G) {
        // A slow smile, then the arms fold down and she waits.
        const e = blend("bored", "sly", ez((u - 0.7) / 0.5)); e.turn = mix(0.35, 0, ez(u / 0.6)); e.px = 0; if (u > 1.7 && u < 1.82) e.lid = 0; e.br = Math.sin(t * 2.6) * 5; e.sway = Math.sin(t * 1.9); e.tilt = mix(0, 7, ez((u - 0.7) / 0.5));
        const up = ez((u - 0.25) / 0.45);
        bust(K, G, 540, 850, 0.76, { ...e, L: { x: 278, y: 1690, pose: "fist" }, R: { x: mix(802, 828, up), y: mix(1690, 1180 + Math.sin(t * 6) * 5, up), pose: up > 0.4 ? "open" : "fist", a: mix(180, 14 + Math.sin(t * 6) * 5, up) } });
        return p.front(K, 1610, t);
      }
      if (s.kind === "screen") return bigPhone(K, P[s.who], u, chat);
      if (s.kind === "split") {
        for (const w of [other(b.who), b.who] as const) K.clip(box(w ? 540 : 0, 0, 540, H), () => { K.rim = placeOf(seen(w)).rim; actor(K, w, i, t, w ? 812 : 268, 880, 0.58, true); K.g(`translate(${w ? 270 : -270} 0)`, () => placeOf(seen(w)).front(K, 1500, t)); });
        return K.p(box(530, -20, 20, H + 40), "#f6ead2", { w: 8 });
      }
      if (s.kind === "two" || s.kind === "laugh") {
        const done = s.kind === "laugh";
        if (done) {
          for (const w of [0, 1] as const) { const e = blend(w === b.who ? b.feel : b.react, "laugh", ez(u / 0.3)); e.turn = (w ? -1 : 1) * 0.35; e.px = w ? -0.5 : 0.5; e.op = 0.45 + 0.35 * Math.abs(Math.sin(t * 14 + w)); e.shrug = 0.25 + 0.12 * Math.sin(t * 28 + w); e.tilt = (w ? -1 : 1) * (4 + 4 * Math.sin(t * 5 + w)); e.nod = -0.25 + 0.2 * Math.sin(t * 5 + w); alive(e, t, w); const x = w ? 808 : 272, q = ez((u - 0.2) / 0.3), side = w ? 1 : -1; const belly = { x: mix(x + side * 212, x + side * 40, q), y: mix(1515, 1240, q) + Math.sin(t * 14) * 5, pose: "flat" as const, a: side * mix(180, 290, q), flip: -side, free: 85 }, rest = { x: x - side * 212, y: 1515, pose: "fist" as const }; bust(K, P[w], x, 830, 0.62, { ...e, ...(w ? { L: rest, R: belly } : { L: belly, R: rest }) }); }
        } else { const o = other(b.who); actor(K, o, i, t, o ? 808 : 272, 830, 0.62, true); const table = actor(K, b.who, i, t, b.who ? 808 : 272, 830, 0.62, true); p.front(K, 1480, t); table?.(K, 1480); return; }
        return p.front(K, 1480, t);
      }
      // One person, close.
      const x = 540 - f * 26, y = 850;
      if (s.kind === "react" || s.kind === "stare") {
        const w = s.kind === "react" || d.closing === "almost" ? s.who : d.beats[i].who, e = d.closing === "almost" ? blend("shock", "sad", ez((u - 0.7) / 0.6)) : blend(w === b.who ? b.feel : b.react, w === b.who ? b.feel : b.react, 1);
        if (s.kind === "stare") { e.turn = 0; e.px = 0; e.py = 0; e.lid = u > 0.75 && u < 0.87 ? 0 : Math.min(1, e.lid ?? 1); e.br = Math.sin(t * 2.6) * 5; }
        else { e.turn = (e.turn ?? 0) + f * 0.24 * (u < 0.55 ? 1 : 0.1); e.px = u < 0.5 ? f * 0.5 : 0; if (b.react === "laugh") { e.op = 0.45 + 0.3 * Math.abs(Math.sin(t * 15)); e.br = Math.sin(t * 30) * 6; } alive(e, t, w); }
        const rest = (q: number) => ({ x: 540 + q * 262, y: 1690, pose: "fist" as const });
        const held = d.apart ? play(K, "call", { P: P[w], x: 540, y, s: 0.76, f: w ? -1 : 1, u: 2, len: 9, hit: 1, t, shared: false }) : { L: rest(-1), R: rest(1) };
        bust(K, P[w], 540, y, 0.76, { ...e, L: held.L, R: held.R });
        return p.front(K, 1610, t);
      }
      const table = actor(K, b.who, i, t, x, y, 0.76, false);
      p.front(K, 1610, t); table?.(K, 1610);
    });
    if (!["screen", "arm", "letter", "call"].includes(s.kind)) dust(K, t);
    // Only the neon is left on.
    const low = d.near === undefined || t < lines[d.near][0] - 0.3 ? 0 : s.kind === "stare" ? 0.5 : ez((t - lines[d.near][0] + 0.3) / 1.2);
    if (low > 0 && s.kind !== "call") { K.dim(540, 860, 330, 1150, "#160c26", n1(low * 7.5) / 10); K.glow(60, 500, 760, "#ff4f8b", n1(low * 3.4) / 10); K.glow(1040, 1250, 640, "#4f7dff", n1(low * 2.4) / 10); }
    if (s.kind === "intro" && says) tag(K, says, 262, "#6b3f7d", "#fff6e4", u - 0.35);

    // Words. A line's caption stays with it across cuts.
    const now = lines.findLastIndex(([a]) => t >= a - 0.05);
    if (now >= 0 && now === i && !wide || (now >= 0 && s.kind === "arrive")) {
      const [bg_, fg] = P[d.beats[now].who].tag;
      if (t < lines[now][1] + 0.35) tag(K, captions[now], 262, bg_, fg, t - lines[now][0] + 0.05);
    }
    const first = shots.findIndex((q) => q.line === i), card = cards[i];
    if (card && n === first && t < Math.max(lines[i][0], s.from + 0.7)) tag(K, card, 270, "#1d1420", "#ffe9bd", u + 0.05, 60);
    if (part && t < 2.6) tag(K, part[0], 150, "#1d1420", "#ffe9bd", 1, 26);
    if (part && (s.kind === "hug" || s.kind === "laugh" || s.kind === "leave" || s.kind === "stare" || s.kind === "guest") && !(d.closing === "almost" && s.kind === "stare" && u < 0.7)) tag(K, part[1], 300, "#1d1420", "#ffe9bd", u - 0.5, 40);
    // Between places the picture breaks into blocks and comes back.
    const next = shots[n + 1], wipe = Math.max(s.cut ? 1 - u / 0.28 : 0, next?.cut ? 1 - (s.to - t) / 0.24 : 0, frame < 0 ? 1 : 0);
    if (wipe > 0) { const q = scatter(11); for (let y = 0; y < H; y += 120) for (let x = 0; x < W; x += 120) if (q() < wipe * 1.05) K.p(box(x, y, 121, 121), "#1d1420", { flat: true }); }
    // The last moment closes in on them like an old cartoon.
    const left = seconds - t;
    if (left < 0.4) { const R = Math.max(0, 1500 * ez(left / 0.4)); K.raw(`<path fill-rule="evenodd" fill="#1d1420" d="M-10 -10H1090V1930H-10Z${el(540, wide ? 1000 : 820, Math.max(1, R))}"/>`); }
    return { backs, svg: K.svg() };
  }
  return { ...plan, frames: Math.round(seconds * FPS), draw, shotAt };
}
