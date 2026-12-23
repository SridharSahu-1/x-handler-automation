import { execFile, spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { availableParallelism, tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { renderAsync } from "@resvg/resvg-js";
import ffmpegStatic from "ffmpeg-static";
import type { ReelSpec } from "../db/schema";
import { beatFrame, flight, type Vec3 } from "./astra-motion.mjs";
import { soundtrack, voiceTrack } from "./audio";
import { ICONS } from "./icons";
import { BPM, captionChunks, FPS, stat, timeline, wordCues, type Station } from "./script";
import { drawShow, prepareShow } from "./shows";
import { layout, outline } from "./type";
import { envelope, type Voice } from "./voice";

// Scenes are laid out on a 1080×1920 canvas and drawn at 720×1280, X's recommended portrait size.
// Full HD costs over twice the CPU, which gets close to Vercel's 5-minute step limit on a long reel.
const W = 1080;
const H = 1920;
const OUT_W = 720;
const OUT_H = 1280;
/** The tile sits here; the top and bottom ~15% stay clear of the app's own buttons. */
const HERO_Y = 640;
const TILE = 380;
/** Captions are centred here. */
const TEXT_Y = 1230;
const RING = 285;
/** The soft lights are drawn at this size and scaled up: they're blurry anyway, and cost most of the CPU at full size. */
const GLOW_W = 90;
const GLOW_H = 160;

// Two soft lights over near-black, and one bright accent that always means "look here".
const PALETTES = [
  { bg: ["#0a0a1f", "#05050f"], glow: ["#5b3df5", "#c02ad1"], accent: ["#7df9ff", "#4aa8ff"] },
  { bg: ["#04161a", "#03090c"], glow: ["#0fa3a3", "#2d5bff"], accent: ["#c6ff6b", "#3ff0a5"] },
  { bg: ["#1a0812", "#0b0408"], glow: ["#e0315f", "#7a2bff"], accent: ["#ffd07a", "#ff8a5c"] },
  { bg: ["#07112b", "#040816"], glow: ["#1f6bff", "#00b8d9"], accent: ["#ffe27a", "#ffb03a"] },
];

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const easeOut = (x: number) => 1 - (1 - clamp(x)) ** 4;
const easeInOut = (x: number) => ((x = clamp(x)), x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
/** 0→1 with one small overshoot: things arrive with weight, then settle. */
const pop = (t: number, seconds = 0.55) => {
  const u = clamp(t / seconds);
  return u >= 1 ? 1 : 1 - Math.exp(-6.5 * u) * Math.cos(u * 7);
};
const f1 = (x: number) => x.toFixed(1);
const f3 = (x: number) => x.toFixed(3);

export type Scene = { stations: Station[]; seconds: number; frames: number; /** The sharp layer, on transparency. */ svgAt: (frame: number) => string; /** The lights behind it: GLOW_W×GLOW_H RGB. */ glowAt: (frame: number) => Uint8Array };

/** Everything needed to draw any frame, in any order: each frame depends only on its own time. */
export async function buildScene(spec: ReelSpec, opts: { seed: number; handle?: string; voice?: Voice | null }): Promise<Scene> {
  const { voice } = opts;
  const { stations, seconds } = timeline(spec, voice?.lines.map((l) => l.length / voice.rate));
  const pal = PALETTES[opts.seed % PALETTES.length];
  const skit = spec.style === "skit";
  // Snapped to the beat's exact frame, so picture and sound land together.
  const land = stations.map((s) => beatFrame(s.start / (60 / BPM), BPM, FPS) / FPS);
  const loud = voice?.lines.map((l) => envelope(l, voice.rate, 1 / FPS));

  const scenes = await Promise.all(stations.map(async (s, i) => {
    const words = s.text.trim().split(/\s+/);
    const cues = wordCues(words, s.say, loud?.[i]);
    // The hook stays whole (it's the first frame and the poster) and so does the ending; lines in
    // between are a few big words at a time, which is all anyone reads while watching.
    const parts = s.kind === "beat" ? captionChunks(s.text) : [words];
    let k = 0;
    const captions = await Promise.all(parts.map(async (part) => {
      const from = k;
      k += part.length;
      const text = await layout(part.join(" "), s.kind === "beat" ? { width: 940, lines: 2, max: 156, min: 84 } : { width: 940, lines: 3, max: 132, min: 72 });
      return { text, cues: cues.slice(from, k) };
    }));
    const show = spec.scenes[i - 1]?.show;
    const num = !skit && !show && s.kind === "beat" ? stat(s.text) : null;
    return { captions, label: s.label && skit ? await outline(s.label) : null, num, unit: num?.after ? await outline(num.after) : null, show: show && s.kind === "beat" && !skit ? await prepareShow(show) : null };
  }));
  const digits = Object.fromEntries(await Promise.all([..."0123456789.,₹$€£"].map(async (c) => [c, await outline(c)] as const)));
  const handle = opts.handle ? await outline(`@${opts.handle}`) : null;

  // In a skit each voice owns one side of the stage; everything else stays centred.
  const side = (i: number) => (skit && stations[i].kind === "beat" ? (stations[i].voice === "female" ? -245 : 245) : 0);
  const home = (i: number): Vec3 => [W / 2 + side(i), HERO_Y, 0];
  const rand = (i: number, k: number) => ((Math.imul(i * 7 + k + 1 + opts.seed * 31, 2654435761) >>> 0) % 1000) / 1000;
  const dust = Array.from({ length: 34 }, (_, i) => ({ x: rand(i, 1) * W, y: rand(i, 2) * H, z: 0.3 + rand(i, 3) * 0.9, p: rand(i, 4) * 6.28 }));

  const glyph = (d: string, x: number, y: number, size: number, fill: string, extra = "") =>
    `<path transform="translate(${f1(x)} ${f1(y)}) scale(${f3(size / 100)})" d="${d}" fill="${fill}"${extra}/>`;

  function background(t: number, travel: number) {
    const out: string[] = [];
    // A floor in perspective that rolls towards you, faster while travelling between scenes.
    const roll = (t * 0.22 + travel * 1.4) % 1;
    for (let k = 0; k < 9; k++) {
      const u = ((k + roll) / 9) ** 2.4;
      out.push(`<rect x="0" y="${f1(1500 + u * 420)}" width="${W}" height="${f1(1 + u * 2.4)}" fill="#fff" opacity="${f3(0.03 + u * 0.1)}"/>`);
    }
    const spokes = Array.from({ length: 13 }, (_, k) => `M${W / 2 + (k - 6) * 90} 1500L${W / 2 + (k - 6) * 330} 1920`).join("");
    out.push(`<path d="${spokes}" stroke="url(#floor)" stroke-width="2" fill="none"/>`);
    for (const p of dust) {
      const y = (((p.y - (t * 26 + travel * 520) * p.z) % H) + H) % H;
      out.push(`<circle cx="${f1(p.x + Math.sin(t * 0.7 + p.p) * 16)}" cy="${f1(y)}" r="${f1(1.6 + p.z * 2.6)}" fill="#fff" opacity="${f3(0.12 + 0.3 * p.z * (0.5 + 0.5 * Math.sin(t * 1.7 + p.p)))}"/>`);
    }
    return out.join("");
  }

  /** Orbits and a tilting glass tile holding the icon, or the line's big number. */
  function hero(i: number, t: number, level: number) {
    const s = stations[i];
    const { num, unit, show } = scenes[i];
    if (show) return drawShow(show, { x: W / 2, y: HERO_Y + Math.sin(t * 1.5) * 8, age: t - land[i], hold: s.say.end - land[i], icon: ICONS[s.icon] ?? ICONS.sparkle, accent: pal.accent, level });
    const age = t - land[i];
    const inn = i ? pop(age) : 1;
    const accent = skit && s.kind === "beat" && s.voice === "female" ? "url(#accentB)" : "url(#accent)";
    const [x, y] = [home(i)[0], HERO_Y + Math.sin(t * 1.5) * 10];
    const out: string[] = [];
    if (i && age < 0.8) out.push(`<circle cx="${x}" cy="${f1(y)}" r="${f1(170 + easeOut(age / 0.8) * 330)}" fill="none" stroke="${accent}" stroke-width="${f1(10 * (1 - age / 0.8) + 0.1)}" opacity="${f3(1 - age / 0.8)}"/>`);
    // Orbit rings draw themselves in, each with a small satellite.
    for (const [k, r] of [RING, RING + 60].entries()) {
      const len = 2 * Math.PI * r;
      const drawn = i ? easeInOut((age - 0.1 - k * 0.12) / 0.9) : 1;
      const spin = t * (k ? -34 : 48) + k * 140;
      out.push(`<g transform="translate(${x} ${f1(y)}) rotate(${f1(spin)})"><circle r="${r}" fill="none" stroke="#fff" stroke-opacity="${k ? 0.12 : 0.2}" stroke-width="2.5" stroke-dasharray="${f1(len * drawn)} ${f1(len)}"/><circle cx="${r}" r="${f1((k ? 7 : 11) * drawn)}" fill="${accent}"/></g>`);
    }
    if (num) {
      const u = easeOut((t - s.say.start + 0.1) / 1.1);
      const shown = (num.value * u).toLocaleString(num.before === "₹" ? "en-IN" : "en-US", { minimumFractionDigits: num.decimals, maximumFractionDigits: num.decimals });
      const chars = [...(num.before + shown)].map((c) => digits[c]).filter(Boolean);
      const inline = /^(%|x|k)$/i.test(num.after);
      const percent = num.after === "%";
      const width = chars.reduce((a, g) => a + g.width, 0) + (inline && unit ? unit.width + 6 : 0);
      const size = Math.min(250, 46_000 / width) * (0.94 + level * 0.05) * inn;
      let cx = x - (width * size) / 200;
      const base = y + size * (unit && !inline ? 0.2 : 0.36);
      for (const g of inline && unit ? [...chars, unit] : chars) { out.push(glyph(g.d, cx, base, size, accent)); cx += (g.width * size) / 100; }
      if (unit && !inline) out.push(glyph(unit.d, x - (unit.width * 72) / 200, base + 96, 72, "#fff", ` opacity="${f3(u)}"`));
      // For a percentage the ring is the chart.
      if (percent && num.value <= 100) {
        const len = 2 * Math.PI * RING;
        out.push(`<circle cx="${x}" cy="${f1(y)}" r="${RING}" transform="rotate(-90 ${x} ${f1(y)})" fill="none" stroke="${accent}" stroke-width="16" stroke-linecap="round" stroke-dasharray="${f1((len * num.value * u) / 100)} ${f1(len)}"/>`);
      }
      return out.join("");
    }
    // Turning about its vertical axis, the tile narrows a little and its shine slides across.
    const turn = Math.sin(t * 1.1 + i) * 0.5 + (i ? (1 - easeOut(age / 0.7)) * 1.35 : 0);
    const sx = Math.cos(turn) * inn * (1 + level * 0.05);
    const h = TILE / 2;
    out.push(
      `<g transform="translate(${x} ${f1(y)}) skewY(${f1(Math.sin(turn) * 7)}) scale(${f3(sx)} ${f3(inn * (1 + level * 0.05))})">`,
      `<rect x="${-h + 10}" y="${-h + 26}" width="${TILE - 20}" height="${TILE}" rx="84" fill="#000" opacity="0.28"/>`,
      `<rect x="${-h}" y="${-h}" width="${TILE}" height="${TILE}" rx="84" fill="url(#glass)" stroke="url(#edge)" stroke-width="3"/>`,
      `<ellipse cx="${f1(-turn * 150)}" cy="${-h + 62}" rx="150" ry="54" fill="url(#shine)"/>`,
      `<g transform="translate(-126 -126) scale(0.985)" fill="${accent}">${ICONS[s.icon] ?? ICONS.sparkle}</g>`,
      `</g>`,
    );
    return out.join("");
  }

  /** Loudness for one bar of a waveform, `k` bars from its middle (gentle movement when nobody speaks). */
  function bar(i: number, t: number, k: number) {
    const s = stations[i];
    const env = loud?.[i];
    if (env) return (env[Math.round((t - s.say.start) * FPS) - Math.abs(k)] ?? 0) * (1 - (Math.abs(k) / 13) ** 2);
    const speaking = clamp((t - s.say.start) * 8 + 1) * clamp((s.say.end - t) * 6 + 1);
    return speaking * (0.35 + 0.25 * Math.sin(t * 9 + k * 1.3) * Math.sin(t * 5.1 - k)) * (1 - (Math.abs(k) / 13) ** 2);
  }

  function wave(i: number, t: number) {
    const bars = Array.from({ length: 23 }, (_, n) => {
      const len = 8 + 76 * Math.max(0, bar(i, t, n - 11));
      return `M${W / 2 + (n - 11) * 15} ${f1(1010 - len / 2)}v${f1(len)}`;
    }).join("");
    return `<path d="${bars}" stroke="url(#accentU)" stroke-width="7" stroke-linecap="round" fill="none"/>`;
  }

  /** The two speakers of a skit share one stage: whoever talks steps forward, the other waits. */
  function stage(i: number, t: number, level: number) {
    const s = stations[i];
    const out: string[] = [];
    const draw = (who: Station["voice"], idx: number, active: boolean) => {
      const since = t - land[i];
      // Ease between waiting and talking whenever the turn passes over.
      const was = i > 1 ? stations[i - 1].voice === who : false;
      const u = easeInOut(since / 0.4);
      const on = active ? (was ? 1 : u) : was ? 1 - u : 0;
      const x = W / 2 + (who === "female" ? -245 : 245);
      const y = HERO_Y + Math.sin(t * 1.5 + (who === "female" ? 0 : 2)) * 9 - on * 26;
      const enter = i === 1 ? pop(since - (active ? 0 : 0.15)) : 1;
      const z = (0.8 + 0.3 * on + (active ? level * 0.06 : 0)) * enter;
      const accent = who === "female" ? "url(#accentB)" : "url(#accent)";
      const station = stations[idx];
      const label = scenes[idx].label;
      const nod = active ? Math.sin(t * 7) * level * 3 : 0;
      out.push(`<g transform="translate(${x} ${f1(y)}) rotate(${f1(nod)}) scale(${f3(z)})" opacity="${f3(0.4 + 0.6 * on)}">`);
      if (active && since < 0.7) out.push(`<rect x="${f1(-215 - since * 130)}" y="${f1(-235 - since * 130)}" width="${f1(430 + since * 260)}" height="${f1(470 + since * 260)}" rx="${f1(80 + since * 90)}" fill="none" stroke="${accent}" stroke-width="6" opacity="${f3(1 - since / 0.7)}"/>`);
      out.push(
        `<rect x="-205" y="-205" width="410" height="470" rx="76" fill="#000" opacity="0.3"/>`,
        `<rect x="-215" y="-235" width="430" height="470" rx="76" fill="url(#glass)" stroke="${on > 0.5 ? accent : "url(#edge)"}" stroke-width="4"/>`,
        `<ellipse cx="-30" cy="-180" rx="170" ry="46" fill="url(#shine)"/>`,
      );
      const swap = active && !was ? pop(since - 0.08, 0.5) : active ? pop(since, 0.45) : 1;
      out.push(`<g transform="translate(0 -62) scale(${f3(0.86 * Math.max(0.01, swap))}) translate(-128 -128)" fill="${accent}">${ICONS[station.icon] ?? ICONS.sparkle}</g>`);
      if (label) out.push(glyph(label.d, -(label.width * Math.min(54, 34_000 / label.width)) / 200, 124, Math.min(54, 34_000 / label.width), "#fff"));
      const bars = Array.from({ length: 15 }, (_, k) => {
        const v = active ? Math.max(0, bar(i, t, k - 7)) : 0;
        const len = 6 + 54 * v;
        return `M${(k - 7) * 18} ${f1(180 - len / 2)}v${f1(len)}`;
      }).join("");
      out.push(`<path d="${bars}" stroke="#fff" stroke-opacity="${f3(0.35 + 0.65 * on)}" stroke-width="7" stroke-linecap="round" fill="none"/></g>`);
    };
    // Each side shows its speaker's latest line, or their first one if they haven't spoken yet.
    const other = s.voice === "female" ? "male" : "female";
    const beats = stations.flatMap((x, k) => (x.kind === "beat" ? [k] : []));
    const idx = beats.filter((k) => k <= i && stations[k].voice === other).at(-1) ?? beats.find((k) => stations[k].voice === other);
    if (idx !== undefined) draw(other, idx, false);
    draw(s.voice, i, true);
    return out.join("");
  }

  function words(i: number, t: number) {
    const s = stations[i];
    const { captions } = scenes[i];
    const out: string[] = [];
    const age = t - land[i];
    // Each group of words shows just before it's said and leaves as the next one comes.
    const at = (c: number) => (c ? captions[c].cues[0] - 0.08 : 0);
    let c = captions.length - 1;
    while (c > 0 && t < at(c)) c--;
    const { text, cues } = captions[c];
    const since = c ? t - at(c) : age;
    const enter = i || c ? pop(since, 0.34) : 1;
    // Tall text grows downwards, never up into the waveform.
    const top = Math.max(1085, TEXT_Y - text.height / 2);
    out.push(`<g transform="translate(${W / 2} ${f1(TEXT_Y + (1 - Math.min(1, enter)) * 40)}) scale(${f3(0.82 + 0.18 * enter)}) translate(${-W / 2} ${-TEXT_Y})" opacity="${f3(i || c ? clamp(since / 0.1) : 1)}">`);
    text.words.forEach((w, k) => {
      const said = clamp((t - cues[k]) / 0.1);
      const next = cues[k + 1] ?? captions[c + 1]?.cues[0] ?? s.say.end + 0.15;
      const now = said * clamp((next + 0.06 - t) / 0.12);
      const x = W / 2 + w.x;
      const y = top + w.y - now * 6;
      out.push(glyph(w.glyphs.d, x + 3, y + 6, text.size, "#000", ` opacity="0.35"`));
      out.push(glyph(w.glyphs.d, x, y, text.size, "#fff", ` opacity="${f3(0.5 + 0.5 * said)}"`));
      const tint = s.kind === "end" ? said : now;
      if (tint > 0.01) out.push(glyph(w.glyphs.d, x, y, text.size, "url(#accentText)", ` opacity="${f3(tint)}"`));
    });
    out.push("</g>");
    if (s.kind === "end" && handle) {
      const a = easeOut((age - 0.5) / 0.6);
      const y = top + text.height + 96;
      out.push(glyph(handle.d, W / 2 - (handle.width * 46) / 200, y, 46, "#fff", ` opacity="${f3(a * 0.9)}"`));
      out.push(`<rect x="${f1(W / 2 - 130 * a)}" y="${f1(y + 26)}" width="${f1(260 * a)}" height="5" rx="2.5" fill="${pal.accent[0]}"/>`);
    }
    return out.join("");
  }

  /** A little push in each time new words land: the picture never just sits there. */
  function punch(i: number, t: number) {
    let z = 0;
    for (const c of scenes[i].captions.slice(1)) { const d = t - c.cues[0]; if (d > 0 && d < 0.8) z += 0.035 * Math.exp(-d * 6) * Math.min(1, d * 20); }
    return 1 + z;
  }

  const DEFS = `<defs>
<linearGradient id="accent" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${pal.accent[0]}"/><stop offset="1" stop-color="${pal.accent[1]}"/></linearGradient>
<linearGradient id="accentB" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="${pal.accent[1]}"/></linearGradient>
<linearGradient id="accentText" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pal.accent[0]}"/><stop offset="1" stop-color="${pal.accent[1]}"/></linearGradient>
<linearGradient id="accentU" gradientUnits="userSpaceOnUse" x1="0" y1="960" x2="0" y2="1060"><stop offset="0" stop-color="${pal.accent[0]}"/><stop offset="1" stop-color="${pal.accent[1]}"/></linearGradient>
<linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.24"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.07"/><stop offset="1" stop-color="#fff" stop-opacity="0.14"/></linearGradient>
<linearGradient id="edge" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.75"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.08"/><stop offset="1" stop-color="#fff" stop-opacity="0.4"/></linearGradient>
<radialGradient id="shine"><stop offset="0" stop-color="#fff" stop-opacity="0.3"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<linearGradient id="floor" gradientUnits="userSpaceOnUse" x1="0" y1="1500" x2="0" y2="1920"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity="0.12"/></linearGradient>
<linearGradient id="streak"><stop offset="0" stop-color="${pal.accent[0]}" stop-opacity="0"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.8"/><stop offset="1" stop-color="${pal.accent[0]}" stop-opacity="0"/></linearGradient>
</defs>`;

  const LEAVE = 0.3;
  const rgb = (hex: string) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
  const [bgTop, bgBottom, glow0, glow1, haloColor] = [...pal.bg, ...pal.glow, pal.accent[1]].map(rgb);
  const levelAt = (i: number, t: number) => loud?.[i]?.[Math.round((t - stations[i].say.start) * FPS)] ?? 0;

  const glowAt = (frame: number) => {
    const t = frame / FPS;
    const i = Math.max(0, land.findLastIndex((l) => t >= l));
    const inn = i ? pop(t - land[i]) : 1;
    const lights = [glow0, glow1, glow0].map((color, k) => {
      const a = t * (0.32 + k * 0.09) + k * 2.1 + opts.seed;
      return { color, x: W / 2 + Math.cos(a) * 430, y: H * (0.24 + k * 0.28) + Math.sin(a * 0.8) * 260, r: [760, 700, 560][k], core: 0.5, mid: 0.17 };
    });
    // The hero's halo swells with the voice.
    lights.push({ color: haloColor, x: home(i)[0], y: HERO_Y, r: Math.max(1, (450 + levelAt(i, t) * 100) * inn), core: 0.38, mid: 0.1 });
    const out = new Uint8Array(GLOW_W * GLOW_H * 3);
    const cell = W / GLOW_W;
    for (let y = 0, o = 0; y < GLOW_H; y++) {
      for (let x = 0; x < GLOW_W; x++, o += 3) {
        const v = y / (GLOW_H - 1);
        let [r, g, b] = bgTop.map((c, k) => c + (bgBottom[k] - c) * v);
        for (const l of lights) {
          const d = Math.hypot((x + 0.5) * cell - l.x, (y + 0.5) * cell - l.y) / l.r;
          if (d >= 1) continue;
          const a = d < 0.5 ? l.core + (l.mid - l.core) * d * 2 : l.mid * (2 - d * 2);
          r += (l.color[0] - r) * a; g += (l.color[1] - g) * a; b += (l.color[2] - b) * a;
        }
        out[o] = r + 0.5; out[o + 1] = g + 0.5; out[o + 2] = b + 0.5;
      }
    }
    return out;
  };
  const svgAt = (frame: number) => {
    const t = frame / FPS;
    let travel = 0;
    for (let i = 1; i < stations.length; i++) travel += easeInOut((t - land[i] + LEAVE) / 0.75);
    const out = [background(t, travel)];
    stations.forEach((s, i) => {
      const last = i === stations.length - 1;
      if (t < land[i] || (!last && t >= land[i + 1])) return;
      const talk = skit && s.kind === "beat";
      const nextTalks = talk && stations[i + 1].kind === "beat";
      const gone = last ? 0 : clamp((t - land[i + 1] + LEAVE) / LEAVE) ** 2;
      const age = t - land[i];
      const level = levelAt(i, t);
      const drift = (1 + 0.012 * age) * punch(i, t);
      if (talk) {
        // Turns in a conversation share the stage, so only the words change.
        out.push(`<g opacity="${f3(nextTalks ? 1 : 1 - gone)}" transform="translate(${W / 2} 900) scale(${f3(punch(i, t) * (nextTalks ? 1 : 1 + gone * 0.4))}) translate(${-W / 2} -900)">${stage(i, t, level)}</g>`);
        out.push(`<g opacity="${f3(1 - gone)}">${words(i, t)}</g>`);
        return;
      }
      // Scenes hand over differently each time: through the lens, sideways, or up.
      const [inX, inY, inZ] = [[0, 0, 0.72], [W * 0.7, 0, 0.95], [0, 520, 0.95], [-W * 0.7, 0, 0.95]][i % 4];
      const [outX, outY, outZ] = last ? [0, 0, 1] : [[0, 0, 1.6], [-W * 0.7, 0, 1], [0, -520, 1], [W * 0.7, 0, 1]][(i + 1) % 4];
      const come = i ? 1 - easeOut(age / 0.5) : 0;
      const zoom = (1 + (inZ - 1) * come) * (1 + (outZ - 1) * gone) * drift;
      out.push(`<g opacity="${f3((1 - gone) * (i ? clamp(age / 0.12) : 1))}" transform="translate(${f1(W / 2 + inX * come + outX * gone)} ${f1(900 + inY * come + outY * gone)}) scale(${f3(zoom)}) translate(${-W / 2} -900)">${hero(i, t, level)}${scenes[i].show ? "" : wave(i, t)}${words(i, t)}</g>`);
    });
    // One light leaves this scene and lands exactly on the next one's beat, with a flash.
    for (let i = 1; i < stations.length; i++) {
      // Only between plain icon scenes: anywhere else it would fly across words, or interrupt a conversation.
      const plain = (k: number) => !scenes[k].show && !(skit && stations[k].kind === "beat");
      if (!plain(i - 1) && !plain(i)) continue;
      const u = (t - (land[i] - 0.45)) / 0.45;
      if (u >= 0 && u < 1 && plain(i - 1)) {
        for (let k = 9; k >= 0; k--) {
          const p = flight(clamp(easeInOut(u) - k * 0.03), home(i - 1), home(i), { height: 60, side: i % 2 ? 330 : -330 });
          out.push(`<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1(26 - k * 2.2)}" fill="${k ? pal.accent[0] : "#fff"}" opacity="${f3((1 - k * 0.095) * clamp(u * 5))}"/>`);
        }
      }
      const after = t - land[i];
      if (after >= 0 && after < 0.35) out.push(`<ellipse cx="${W / 2}" cy="${HERO_Y}" rx="${f1(500 + after * 1500)}" ry="${f1(16 * (1 - after / 0.35) + 0.5)}" fill="url(#streak)" opacity="${f3(1 - after / 0.35)}"/>`);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${OUT_W}" height="${OUT_H}" viewBox="0 0 ${W} ${H}">${DEFS}${out.join("")}</svg>`;
  };
  return { stations, seconds, frames: Math.round(seconds * FPS), svgAt, glowAt };
}

const RESVG = { font: { loadSystemFonts: false } } as const;

// The music dips under the voice, and the result sits at the loudness phones and feeds expect.
const FINISH = "loudnorm=I=-15:TP=-1.5:LRA=11,aresample=44100[a]";
const MIX = `[2:a]aresample=44100,highpass=f=70,acompressor=threshold=0.1:ratio=2.5:attack=8:release=120:makeup=1.6,asplit[say][key];[1:a]volume=0.55[m];[m][key]sidechaincompress=threshold=0.03:ratio=5:attack=20:release=350[duck];[say][duck]amix=inputs=2:normalize=0,${FINISH}`;

/** Renders a reel to an H.264/AAC MP4 (9:16, 720×1280, 30 fps) plus a poster image. */
export async function renderReel(spec: ReelSpec, opts: { seed: number; handle?: string; voice?: Voice | null }): Promise<{ mp4: Uint8Array; poster: Uint8Array; seconds: number }> {
  const scene = await buildScene(spec, opts);
  const bin = process.env.FFMPEG_PATH || ffmpegStatic;
  if (!bin) throw new Error("ffmpeg isn't available on this platform (set FFMPEG_PATH)");
  const dir = await mkdtemp(path.join(tmpdir(), "reel-"));
  try {
    const music = path.join(dir, "m.wav");
    const speech = path.join(dir, "s.wav");
    const glow = path.join(dir, "glow.rgb");
    const mp4 = path.join(dir, "v.mp4");
    const png = path.join(dir, "p.png");
    await writeFile(glow, Buffer.concat(Array.from({ length: scene.frames }, (_, f) => scene.glowAt(f))));
    await writeFile(music, soundtrack(scene.stations, scene.seconds, opts.seed));
    if (opts.voice) await writeFile(speech, voiceTrack(scene.stations, scene.seconds, opts.voice));
    const ff = spawn(bin, [
      "-y", "-loglevel", "error",
      "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${OUT_W}x${OUT_H}`, "-r", String(FPS), "-i", "pipe:0", "-i", music, ...(opts.voice ? ["-i", speech] : []),
      "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${GLOW_W}x${GLOW_H}`, "-r", String(FPS), "-i", glow,
      // (overlay must be format=rgb: its gbrp mode darkens every colour by 16.)
      // A little film grain: smooth dark gradients show ugly bands without it.
      "-filter_complex", `[${opts.voice ? 3 : 2}:v]scale=${OUT_W}:${OUT_H}:flags=bicubic,format=gbrp[bg];[bg][0:v]overlay=format=rgb:alpha=premultiplied,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,noise=alls=3:allf=t[v];${opts.voice ? MIX : `[1:a]${FINISH}`}`,
      "-map", "[v]", "-map", "[a]",
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
      "-c:a", "aac", "-b:a", "160k", "-t", String(scene.seconds), "-movflags", "+faststart", mp4,
    ]);
    let stderr = "";
    ff.stderr.on("data", (d) => (stderr += d));
    const done = new Promise<void>((resolve, reject) => {
      ff.on("error", reject);
      ff.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${code}: ${stderr.slice(-400)}`))));
    });
    done.catch(() => {}); // surfaced by the await below; this only stops an early exit being "unhandled"
    ff.stdin.on("error", () => {}); // a broken pipe means ffmpeg died: `done` carries the reason

    const width = Math.min(4, Math.max(2, availableParallelism()));
    for (let f = 0; f < scene.frames && ff.exitCode === null; f += width) {
      const batch = await Promise.all(Array.from({ length: Math.min(width, scene.frames - f) }, (_, k) => renderAsync(scene.svgAt(f + k), RESVG)));
      for (const img of batch) {
        if (!ff.stdin.write(img.pixels)) await Promise.race([new Promise((r) => ff.stdin.once("drain", r)), done]);
      }
    }
    ff.stdin.end();
    await done;
    await promisify(execFile)(bin, ["-y", "-loglevel", "error", "-ss", "0.8", "-i", mp4, "-frames:v", "1", png]);
    return { mp4: new Uint8Array(await readFile(mp4)), poster: new Uint8Array(await readFile(png)), seconds: scene.seconds };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
