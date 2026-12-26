import { wav } from "../audio";
import type { Act } from "./acts";
import type { Direction, Film, Shot } from "./board";
import { placeOf, type Ambience } from "./places";

// Everything heard besides the voices, made from nothing: the room, the small sounds of what people do, and the music.

const R = 44_100, TAU = Math.PI * 2;
type Buf = Float32Array;

/** Noise between two pitches. */
function band(n: number, lo: number, hi: number, rnd: () => number): Buf {
  const out = new Float32Array(n), a = 1 - Math.exp((-TAU * hi) / R), b = 1 - Math.exp((-TAU * lo) / R);
  let x1 = 0, x2 = 0, y = 0, z = 0, peak = 1e-6;
  for (let i = 0; i < n; i++) {
    x1 += a * (rnd() - x1); x2 += a * (x1 - x2); y += b * (x2 - y); z += b * (x2 - y - z);
    out[i] = x2 - y - z; peak = Math.max(peak, Math.abs(out[i]));
  }
  for (let i = 0; i < n; i++) out[i] /= peak;
  return out;
}

export function pixelSound(film: Pick<Film, "shots" | "lines" | "seconds">, d: Direction, seed: number): Uint8Array {
  const N = Math.ceil(film.seconds * R), mix = new Float32Array(N);
  let s = (seed * 2654435761) >>> 0 || 1;
  const rnd = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 2 ** 31 - 1; }, some = () => (rnd() + 1) / 2;
  const put = (at: number, sec: number, gain: number, fn: (t: number, i: number) => number) => { const from = Math.round(at * R), n = Math.round(sec * R); for (let i = Math.max(0, -from); i < n && from + i < N; i++) mix[from + i] += gain * fn(i / R, i); };
  const hiss = (at: number, sec: number, lo: number, hi: number, gain: number, shape: (t: number) => number) => { const b = band(Math.round(sec * R) + 1, lo, hi, rnd); put(at, sec, gain, (t, i) => b[i] * shape(t)); };
  const hump = (sec: number, p = 2) => (t: number) => Math.sin((Math.PI * t) / sec) ** p;
  const tap = (at: number, gain: number, lo = 90, hi = 700) => hiss(at, 0.12, lo, hi, gain, (t) => Math.exp(-t * 38));
  const bell = (at: number, f: number, gain: number, fall = 7) => put(at, 0.6, gain, (t) => (Math.sin(TAU * f * t) + 0.5 * Math.sin(2 * TAU * f * t)) * Math.exp(-t * fall));
  const chirp = (at: number, sec: number, f: number, slide: number, gain: number) => put(at, sec, gain, (t) => Math.sin(TAU * (f * t + slide * t * t)) * hump(sec)(t));

  // The room, one stretch per place.
  const where = (q: Shot) => placeOf(q.place).sound;
  for (let i = 0; i < film.shots.length; ) {
    let j = i;
    while (j < film.shots.length && where(film.shots[j]) === where(film.shots[i])) j++;
    room(where(film.shots[i]), film.shots[i].from, film.shots[j - 1].to);
    i = j;
  }
  function room(kind: Ambience, from: number, to: number) {
    const sec = to - from, edge = (t: number) => Math.min(1, t / 0.12, (sec - t) / 0.12);
    const [lo, hi, g] = ({ rain: [900, 6500, 0.03], home: [120, 600, 0.012], office: [90, 420, 0.028], street: [80, 700, 0.045], night: [100, 380, 0.012], birds: [500, 2500, 0.006] } as const)[kind];
    hiss(from, sec, lo, hi, g, edge);
    const every = (gap: number, fn: (t: number) => void) => { for (let t = from + gap * (0.3 + 0.7 * some()); t < to - 0.4; t += gap * (0.6 + 0.8 * some())) fn(t); };
    if (kind === "home") every(1, (t) => tap(Math.round(t), 0.02, 1500, 5000));
    if (kind === "office") every(1.1, (t) => { for (let k = 0; k < 4; k++) tap(t + k * 0.11 + some() * 0.03, 0.03, 1200, 4200); });
    if (kind === "street") { every(4.5, (t) => { for (const k of [0, 0.16]) put(t + k, 0.12, 0.03, (x) => (Math.sin(TAU * 430 * x) + Math.sin(TAU * 540 * x)) * hump(0.12, 0.5)(x)); }); every(5, (t) => hiss(t, 1.6, 100, 900, 0.07, hump(1.6))); }
    if (kind === "night") every(0.9, (t) => { for (let k = 0; k < 3; k++) put(t + k * 0.07, 0.05, 0.014, (x) => Math.sin(TAU * 4300 * x) * hump(0.05)(x)); });
    if (kind === "birds") every(0.8, (t) => { for (let k = 0; k < 2 + some() * 3; k++) put(t + k * 0.12, 0.09, 0.022, (x) => Math.sin(TAU * (3100 * x + 5.7 * Math.sin(TAU * 14 * x))) * hump(0.09, 1)(x)); });
  }

  // What people do.
  const DO: Partial<Record<Act, (say: number, hit: number) => void>> = {
    sip: (say) => { const a = say - 2.35; hiss(a, 0.35, 500, 2600, 0.07, hump(0.35, 1)); hiss(a + 0.78, 0.5, 1500, 5200, 0.15, (t) => hump(0.5, 1.2)(t) * (1 + 0.6 * Math.sin(TAU * 27 * t))); for (const g of [1.04, 1.38]) chirp(a + g, 0.16, 240, -520, 0.2); },
    phone: (say) => { for (const k of [0, 0.18]) put(say - 1 + k, 0.13, 0.06, (t) => Math.sign(Math.sin(TAU * 160 * t)) * hump(0.13, 0.5)(t)); },
    "show-phone": (_, hit) => hiss(hit - 0.25, 0.22, 700, 4000, 0.06, hump(0.22)), call: () => {},
    type: (say) => { for (let k = 0; k < 9; k++) tap(say - 0.8 + k * 0.1 + some() * 0.03, 0.09, 1200, 4500); },
    knock: (say) => { for (const k of [-0.68, -0.46, -0.26]) { tap(say + k, 0.55, 120, 900); put(say + k, 0.14, 0.22, (t) => Math.sin(TAU * 150 * t) * Math.exp(-t * 34)); } },
    chop: (_, hit) => { hiss(hit - 0.1, 0.12, 700, 5000, 0.07, hump(0.12)); tap(hit + 0.03, 0.3, 120, 1500); }, facepalm: (_, hit) => tap(hit, 0.35, 300, 2600), shock: (say) => tap(say - 0.05, 0.16, 300, 2400), wipe: (say) => { for (const k of [-0.7, 0.05]) hiss(say + k, 0.28, 1800, 6000, 0.05, hump(0.28)); },
  };
  const swish = (at: number) => hiss(at - 0.24, 0.2, 500, 2600, 0.028, hump(0.2));
  d.beats.forEach((b, i) => { const [a, z] = film.lines[i], hit = a + b.hit * (z - a); if (DO[b.act]) DO[b.act]!(a, hit); else swish(hit); if (b.feel === "shock" || b.react === "shock") bell(hit + 0.15, 1318.5, 0.035); });
  for (const q of film.shots) {
    const step = (from: number, to: number) => { for (let t = from; t < to; t += 0.49) tap(q.from + t, 0.13); };
    if (q.kind === "arrive") step(0.1, 1.4);
    if (q.kind === "leave") step(0.6, 2.6);
    if (q.kind === "enter") { bell(q.from + 0.1, 1760, 0.06, 4); bell(q.from + 0.26, 1396.9, 0.05, 4); step(0.2, 1.5); }
    if (q.kind === "intro") { for (const k of [0.25, 0.42, 0.55, 0.8]) bell(q.from + k, 2637 + 400 * k, 0.03, 16); tap(q.from + 0.08, 0.4, 200, 2200); tap(q.from + 0.2, 0.3, 300, 3000); }
    if (q.kind === "letter") { for (const k of [0, 0.22, 0.4]) hiss(q.from + k, 0.24, 1500, 7000, 0.07, hump(0.24)); chirp(q.from + 2.3, 0.09, 700, 1800, 0.08); }
    if (q.kind === "almost") { // Two hearts, faster as they get closer, and then the phone.
      for (let t = 0.1, g = 0.86; t < 2.6; t += g, g *= 0.86) for (const [k, v] of [[0, 0.5], [0.17, 0.34]] as const) put(q.from + t + k, 0.2, v, (x) => Math.sin(TAU * (62 - 60 * x) * x) * Math.exp(-x * 20));
      for (const k of [2.75, 2.93, 3.3, 3.48, 3.85, 4.03]) put(q.from + k, 0.14, 0.09, (x) => Math.sign(Math.sin(TAU * 160 * x)) * hump(0.14, 0.5)(x));
    }
    if (q.kind === "call") for (const k of [0, 0.2, 0.4, 1, 1.2, 1.4]) { bell(q.from + k, 1046.5, 0.09, 9); bell(q.from + k + 0.1, 1318.5, 0.08, 9); }
    if (q.kind === "arm") { hiss(q.from, 0.3, 400, 3200, 0.09, hump(0.3)); bell(q.from + 0.45, 659.3, 0.05, 3); }
    if (q.kind === "screen") { hiss(q.from, 0.25, 600, 4500, 0.09, hump(0.25)); for (let k = 0; k < (d.screen?.lines.length ?? 0); k++) bell(q.from + 0.32 + k * 0.35, k ? 988 : 1318.5, 0.05, 14); }
    if (q.kind === "hug") { step(0.1, 1.9); hiss(q.from + 2.02, 0.35, 150, 1500, 0.1, hump(0.35)); }
    if (q.cut) hiss(q.from - 0.24, 0.5, 900, 7000, 0.05, hump(0.5));
  }

  // Music: a plucked string over soft pads. It stops for a breath before the last line, and comes back on it.
  const pluck = (at: number, f: number, gain: number, len = 1.8, damp = 1) => put(at, len, gain, (t) => { let v = 0; for (let h = 1; h < 6; h++) v += (Math.sin(TAU * f * h * t * (1 + 0.0004 * h * h)) * Math.exp(-t * (1.6 + h * 1.1) * damp)) / h ** 1.4; return v * 0.6 * Math.min(1, t / 0.004); });
  const pad = (at: number, fs: number[], sec: number, gain: number) => put(at, sec, gain / fs.length, (t) => fs.reduce((v, f) => v + Math.sin(TAU * f * t) + Math.sin(TAU * f * 1.003 * t) + 0.25 * Math.sin(2 * TAU * f * t), 0) * Math.min(1, t / 0.6, Math.max(0, (sec - t) / 0.7)));
  const key = 2 ** (((seed % 5) - 2) / 12), n = (semis: number) => 146.83 * key * 2 ** (semis / 12);
  const last = film.lines.at(-1)![0], hush = last - 0.55, end = film.lines.at(-1)![1] + 0.15;
  const M = {
    warm: { beat: 0.65, chords: [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]], tune: [12, 16, 19, 16, 14, 12, 9, 12, 16, 14, 12, 11], gain: 0.06, damp: 1 },
    funny: { beat: 0.27, chords: [[0, 4, 7], [5, 9, 12], [0, 4, 7], [7, 11, 14]], tune: [12, -1, 16, -1, 19, 16, -1, 12, 14, -1, 17, -1, 21, 17, -1, 14, 12, -1, 16, 12, 19, -1, 7, -1, 14, 11, -1, 7, 11, 14, -1, -1], gain: 0.055, damp: 3.2 },
    tense: { beat: 0.42, chords: [[0, 3, 7], [-4, 0, 3], [-2, 1, 5], [-5, -1, 2]], tune: [12, -1, 15, 12, -1, 10, 12, -1, 8, -1, 12, 15, -1, 14, -1, 11], gain: 0.05, damp: 2 },
  }[d.mood];
  const bar = M.beat * (d.mood === "warm" ? 4 : 8);
  for (let t = 0, i = 0; t < hush; t += M.beat, i++) { const q = M.tune[i % M.tune.length]; if (q >= 0) pluck(t, n(q), M.gain, 1.6, M.damp); if (d.mood === "funny" && i % 4 === 0) { put(t, 0.22, 0.12, (x) => Math.sin(TAU * (95 * x - 70 * x * x)) * Math.exp(-x * 16)); } if (d.mood === "funny" && i % 4 === 2) tap(t, 0.05, 900, 3500); if (d.mood === "tense" && i % 2 === 0) put(t, 0.3, 0.07, (x) => Math.sin(TAU * 73.4 * key * x) * Math.exp(-x * 11)); }
  for (let t = 0, i = 0; t < hush - 0.3; t += bar, i++) pad(t, M.chords[i % 4].map((q) => n(q)), Math.min(bar + 0.7, hush - t + 0.3), 0.05);
  const soft = d.closing === "hug" || d.mood === "warm";
  (soft ? [0, 4, 7, 12, 16, 19, 24] : [12, 19, 16, 24]).forEach((q, i) => pluck(end + i * (soft ? 0.09 : 0.11), n(q), 0.085, 2.6, soft ? 0.8 : 1.6));
  pad(end, (soft ? [0, 7, 12, 16] : [0, 4, 7]).map(n), Math.max(1.2, film.seconds - end), 0.075);
  if (d.closing === "stare" && !soft) put(end, 0.5, 0.2, (t) => Math.sin(TAU * (90 * t - 40 * t * t)) * Math.exp(-t * 8));
  for (let i = 0; i < Math.min(N, R * 0.4); i++) mix[N - 1 - i] *= i / (R * 0.4);
  let peak = 0;
  for (const v of mix) peak = Math.max(peak, Math.abs(v));
  if (peak > 0.95) for (let i = 0; i < N; i++) mix[i] *= 0.95 / peak;
  return wav(mix, R);
}
