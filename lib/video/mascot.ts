import { readFile } from "node:fs/promises";
import path from "node:path";
import { HOSTS, ROLES, type Character } from "./cast";
import { BAD, clamp, f, pop } from "./look";
import { cutPng, readPicture, type Bitmap } from "./pictures";

export type Pose = {
  x: number; y: number; scale: number; t: number;
  /** 0..1, how loud the voice is right now: moves the mouth. */ talk: number;
  /** 0..1, whether it has the floor: talks with its hands. */ speaking?: number;
  mood: "good" | "bad" | "neutral";
  /** -1 looks left, 1 looks right. */ look?: number;
  who: Character;
  /** 0..1 while in the air. */ air?: number;
  tilt?: number;
  /** Seconds since it had something to react to: arms go up and a small mark pops out beside it. */ react?: number;
  /** What its face says between words. */ face?: "stern" | "worried" | "shock";
  /** Where it holds its arms, 0 hanging to 1 raised: left and right as we see them. */ arms?: [number?, number?];
  /** Has a phone in this hand. */ phone?: 0 | 1;
};

// The characters are 3D models, drawn ahead of time by tools/toys in pieces: a body, both arms from hanging to raised,
// and a head at seven turns with nine expressions each. Here the pieces are posed, frame by frame.
type Expression = "small" | "mid" | "wide" | "oo" | "blink" | "sad" | "sob" | "wow";
const W = 360;
/** Where the soles are in the picture, and how big a pixel is at scale 1 (a character is then about 180 tall). */
const FEET = 404;
const UNIT = 0.5;
const TURNS = 7;
const TURN = 0.18; // radians between two head turns
const REACH = 8; // arm positions, from 0

type Sheet = { pack: Bitmap; parts: Record<string, number[]>; cut: Map<string, string> };
const loaded = new Map<Character, Promise<Sheet>>();
const ready = new Map<Character, Sheet>();

/** Reads the pictures of everyone who appears. Call it before drawing them. */
export async function loadCharacters(who: Character[]): Promise<void> {
  await Promise.all([...new Set(who)].map(async (n) => {
    if (!loaded.has(n)) {
      loaded.set(n, (async () => {
        const { w, h, parts } = JSON.parse(await readFile(path.join(/* turbopackIgnore: true */ process.cwd(), "lib/video/cast", `${n}.json`), "utf8"));
        return { pack: await readPicture(`cast/${n}.webp`, w, h, 4), parts, cut: new Map() };
      })());
    }
    try {
      ready.set(n, await loaded.get(n)!);
    } catch (e) {
      loaded.delete(n);
      throw e;
    }
  }));
}
export const EVERYONE: Character[] = [...HOSTS, ...ROLES];

function part(who: Character, name: string): string {
  const sheet = ready.get(who);
  if (!sheet) throw new Error(`${who} hasn't been loaded`);
  const at = sheet.parts[name];
  if (!at) return ""; // a car has no arms
  let png = sheet.cut.get(name);
  if (!png) sheet.cut.set(name, (png = cutPng(sheet.pack, at[4], at[5], at[2], at[3])));
  return `<image x="${at[0]}" y="${at[1]}" width="${at[2]}" height="${at[3]}" href="${png}"/>`;
}

/** Smooth wandering between -1 and 1: idle movement that never repeats. */
function wander(t: number, lane: number) {
  const at = (n: number) => (((Math.imul(n * 131 + lane * 977 + 7, 2654435761) >>> 0) % 2001) / 1000) - 1;
  const n = Math.floor(t), u = t - n;
  return at(n) + (at(n + 1) - at(n)) * u * u * (3 - 2 * u);
}

function expression(p: Pose, wow: boolean): Expression | null {
  const { t, talk } = p;
  if (p.face) {
    if ((t + 0.9) % 2.9 < 0.13) return "blink";
    if (talk <= 0.16) return p.face === "shock" ? "wow" : "sad";
  } else if (p.mood === "bad") return talk > 0.3 ? "sob" : "sad";
  // Speech closes and rounds the lips as well as opening them.
  if (talk > 0.16) return (Math.imul(Math.floor(t * 7.5) + 3, 2654435761) >>> 0) % 4 === 0 && talk < 0.75 ? "oo" : talk > 0.7 ? "wide" : talk > 0.42 ? "mid" : "small";
  if (wow) return "wow";
  return (t + 0.9) % 2.9 < 0.13 ? "blink" : null;
}

const hands = new Map<string, [number, number]>();
/** Where the hand is in an arm's picture: the part of it farthest from the shoulder. */
function hand(who: Character, side: 0 | 1, k: number): [number, number] {
  const key = `${who}-${side}-${k}`;
  let at = hands.get(key);
  if (!at) {
    const { pack, parts } = ready.get(who)!;
    const [x, y, w, h, px, py] = parts[`${side ? "r" : "l"}${k}`] ?? [0, 0, 0, 0, 0, 0];
    const sx = W / 2 + (side ? 47 : -47), sy = 265;
    let far = 0;
    at = [sx, sy];
    for (let j = 0; j < h; j += 2) for (let i = 0; i < w; i += 2) {
      if (pack.data[((py + j) * pack.w + px + i) * 4 + 3] < 200) continue;
      const d = Math.hypot(x + i - sx, y + j - sy);
      if (d > far) { far = d; at = [x + i, y + j]; }
    }
    // The fist's middle, not its edge.
    at = [at[0] + (sx - at[0]) * 0.13, at[1] + (sy - at[1]) * 0.13];
    hands.set(key, at);
  }
  return at;
}
/** A phone in the hand at (x, y), screen towards us. */
const phone = (x: number, y: number, dir: number) =>
  `<defs><linearGradient id="ph" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8fd3ff"/><stop offset="1" stop-color="#7a4dff"/></linearGradient></defs><g transform="translate(${f(x)} ${f(y - 34)}) rotate(${-8 * dir})"><rect x="-27" y="-46" width="58" height="100" rx="12" fill="#0b0b14"/><rect x="-30" y="-48" width="58" height="100" rx="12" fill="#2b2b3a"/><rect x="-25" y="-42" width="48" height="88" rx="8" fill="url(#ph)"/><rect x="-18" y="-26" width="28" height="13" rx="6" fill="#fff"/><rect x="-10" y="-7" width="28" height="13" rx="6" fill="#fff" opacity=".7"/><path d="M-1 30c-14-9-11-20-4-20 3 0 4 3 4 3s1-3 4-3c7 0 10 11-4 20" fill="#ff3d6e"/><path d="M-25 -34q0-8 8-8h14l-22 44z" fill="#fff" opacity=".22"/></g>`;

/** One character. The origin is between its feet. */
export function mascot(p: Pose): string {
  const { t, talk, mood, who } = p;
  const air = p.air ?? 0;
  const speaking = p.speaking ?? 0;
  const since = p.react ?? -1;
  const cheer = since < 0 ? 0 : Math.max(0, pop(since, 0.35)) * clamp((1.5 - since) / 0.45);
  // Squash and stretch: a breath at rest, a stretch in the air.
  const sy = 1 + Math.sin(t * 2.6) * 0.012 + air * 0.08 + talk * 0.018;
  const lean = (p.tilt ?? 0) + wander(t * 0.7, 1) * 1.4 + speaking * wander(t * 1.7, 2) * 2.4;

  // The head leads: it looks where the action is, glances away now and then, and nods on loud syllables.
  const yaw = (p.look ?? 0) * 0.32 + wander(t * 0.55, 3) * 0.2 + speaking * wander(t * 1.3, 4) * 0.16;
  const turn = Math.round(clamp(yaw / TURN / (TURNS - 1) + 0.5) * (TURNS - 1));
  const nod = talk * 5 + speaking * wander(t * 2.2, 5) * 2.5;
  const headTilt = wander(t * 0.8, 6) * 2.2 + speaking * wander(t * 1.6, 7) * 3.5 - (p.tilt ?? 0) * 0.35;

  // Arms: loose at rest, one then the other while talking, both up to celebrate, hands to the face for bad news.
  const arm = (side: 0 | 1) => {
    const idle = 0.07 + 0.06 * wander(t * 0.6, 8 + side);
    const talkWith = 0.36 + 0.26 * wander(t * 1.5, 10 + side) + 0.1 * talk;
    const say = speaking * clamp(0.62 + 0.75 * wander(t * 0.45 + side * 3.5, 12 + side));
    const up = mood === "bad" ? 0.56 : 0.93 + 0.07 * Math.sin(t * 16 + side * 2);
    const u = idle + (talkWith - idle) * say;
    const held = p.arms?.[side];
    if (held !== undefined) return clamp(held + (0.03 + 0.05 * speaking) * wander(t * 1.8, 14 + side) + talk * 0.05);
    return clamp(Math.max(u + (up - u) * Math.min(1, cheer), air * 0.8));
  };
  const limb = (side: 0 | 1) => {
    const at = arm(side) * REACH, k = Math.round(at), dir = side ? -1 : 1;
    // Between two drawn positions the arm turns a little at the shoulder, so it never steps.
    return `<g transform="rotate(${f((at - k) * 5 * dir)} ${W / 2 - dir * 47} 265)">${part(who, `${side ? "r" : "l"}${k}`)}${p.phone === side ? phone(...hand(who, side, k), dir) : ""}</g>`;
  };
  const face = expression(p, cheer > 0.4 && since < 0.7);

  const out = [`<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(lean)}) scale(${f(p.scale / Math.sqrt(sy))} ${f(p.scale * sy)})">`];
  if (air < 0.05) for (const [rx, a] of [[66, 0.08], [52, 0.1], [36, 0.13]]) out.push(`<ellipse cx="0" cy="1" rx="${rx}" ry="${f(rx * 0.16)}" fill="#000" opacity="${a}"/>`);
  if (who === "chai") for (const k of [-1, 1]) {
    const u = (t * 0.55 + (k > 0 ? 0.5 : 0)) % 1;
    out.push(`<path d="M${k * 14} ${f(-136 - u * 34)}q9 -10 0 -20t0 -20" stroke="#cdb9a5" stroke-width="6" stroke-linecap="round" fill="none" opacity="${f(0.6 * Math.sin(u * Math.PI))}"/>`);
  }
  out.push(`<g transform="scale(${UNIT}) translate(${-W / 2} ${-FEET})">${part(who, "body")}`);
  const head = `<g transform="translate(0 ${f(nod)}) rotate(${f(headTilt)} ${W / 2} 235)">${part(who, `h${turn}`)}${face ? part(who, `h${turn}-${face}`) : ""}</g>`;
  out.push(head, limb(0), limb(1), "</g>");
  if (cheer > 0.01) {
    // "!" for bad news, a burst for everything else.
    if (mood === "bad") out.push(`<g transform="translate(92 -168) rotate(12) scale(${f(cheer)})"><path d="M0 -34V2" stroke="${BAD}" stroke-width="13" stroke-linecap="round"/><circle cx="0" cy="22" r="7.5" fill="${BAD}"/></g>`);
    else for (const a of [-50, -25, 0, 25, 50]) {
      const r = (a * Math.PI) / 180, from = 150 + 22 * cheer, len = 20 * cheer * clamp((0.8 - since) / 0.4);
      if (len > 0.5) out.push(`<path d="M${f(Math.sin(r) * from * 0.8)} ${f(-48 - Math.cos(r) * from)}l${f(Math.sin(r) * len)} ${f(-Math.cos(r) * len)}" stroke="#ffb02e" stroke-width="8" stroke-linecap="round"/>`);
    }
  }
  return `${out.join("")}</g>`;
}
