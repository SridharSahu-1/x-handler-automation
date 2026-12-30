import { execFile, spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { availableParallelism, tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { renderAsync } from "@resvg/resvg-js";
import ffmpegStatic from "ffmpeg-static";
import type { ReelSpec } from "../../db/schema";
import { beatFrame, type Vec3 } from "../astra-motion.mjs";
import { soundtrack, voiceTrack, type Cue } from "../audio";
import { castOf, ROLES, type Role } from "../cast";
import { ICONS } from "../icons";
import { ACCENTS, badge, card, clamp, easeInOut, easeOut, f, glyph, icon, INK, PAPER, pop, type Theme } from "../look";
import { dress, fromRole, portrait, type Person, type Pose } from "./people";
import { FIRST, PALETTES, type Palette } from "./design";
import { trackOf } from "../tracks";
import { captionChunks, emphasised, FPS, stat, timeline, wordCues, type Station } from "../script";
import type { Photos } from "./photos";
import { ALONE, drawShow, focus, moments, perch, prepareShow } from "./shows";
import { layout, outline, type Block } from "../type";
import { envelope, type Voice } from "../voice";

// Scenes are laid out on a 1080×1920 canvas and drawn at 720×1280, X's recommended portrait size.
// Full HD costs over twice the CPU, which gets close to Vercel's 5-minute step limit on a long reel.
const W = 1080;
const H = 1920;
const OUT_W = 720;
const OUT_H = 1280;
// Top to bottom: headline, picture, captions. The outer ~12% stays clear of the app's own buttons.
const TITLE_Y = 205;
const STAGE_Y = 865;
const CAPTION_Y = 1480;
/** The pictures are designed 860-900 wide; this fills the frame a little more. */
const SHOW_SCALE = 1.03;
/** The backdrop is drawn at this size and scaled up: it's all soft light, and costs most of the CPU at full size. */
const GLOW_W = 90;
const GLOW_H = 160;
/** How long a scene takes to clear out before the next one's beat. */
const LEAVE = 0.2;
const HOP = 0.42;
/** What a part of each picture sounds like as it arrives. */
const SOUNDS: Record<string, Cue["sound"] | undefined> = { photo: "swipe", alerts: "ding", terminal: "key", source: "swipe", chat: "pop", cards: "pop", flow: "pop", versus: "pop", giant: "pop", timeline: "pop", split: "swipe", screen: "ding", bars: "swipe", checklist: "pop", map: "ding", quote: "swipe" };

export type Scene = { stations: Station[]; seconds: number; /** The moment that makes the best cover: the whole hook is lit. */ cover: number; frames: number; /** Sound effects, timed to the picture. */ cues: Cue[]; /** The sharp layer, on transparency. */ svgAt: (frame: number) => string; /** The backdrop behind it: GLOW_W×GLOW_H RGB. */ glowAt: (frame: number) => Uint8Array };

/** Everything needed to draw any frame, in any order: each frame depends only on its own time. */
export async function buildScene(spec: ReelSpec, opts: { seed: number; handle?: string; voice?: Voice | null; photos?: Photos }): Promise<Scene> {
  const { voice } = opts;
  const { stations, seconds, beat } = timeline(spec, voice?.lines.map((l) => l.length / voice.rate));
  const design = spec.design ?? FIRST;
  const palette: Palette = PALETTES[design.palette] ?? { ...PALETTES.paper, paper: PAPER, ink: INK, accent: ACCENTS[opts.seed % ACCENTS.length] };
  const { accent, paper: LIGHT, ink: DARK } = palette;
  const bpm = Math.round(60 / beat);
  const skit = spec.style === "skit";
  const { cast, speaker } = castOf(spec);
  // Whoever the script describes is drawn from that description; the rest look like what they're called. Someone who
  // isn't a person (an AI, a bank) has no face: they get their icon.
  const drawn = new Map((spec.people ?? []).map((p, k) => [p.label.trim().toLowerCase(), dress(p, opts.seed, k)]));
  const looks = cast.map((c, k): Person | null => drawn.get(c.label?.trim().toLowerCase() ?? "") ?? ((ROLES as readonly string[]).includes(c.look) ? fromRole(c.look as Role, c.label ?? c.look, spec.scenes.find((x) => x.label === c.label)?.voice ?? "male", opts.seed, k) : null));
  const presenter = skit ? looks[0] : spec.presenter === "person" ? ([...drawn.values()][0] ?? null) : null;
  const staging = skit ? design.staging : "";
  const last = stations.length - 1;
  // Snapped to the beat's exact frame, so picture and sound land together.
  const land = stations.map((s) => beatFrame(s.start / beat, bpm, FPS) / FPS);
  const loud = voice?.lines.map((l) => envelope(l, voice.rate, 1 / FPS));

  // Dark to open and close, light in between, and dark again for bad news: the change itself keeps you watching.
  const themes: Theme[] = [];
  stations.forEach((s, i) => {
    const beat = spec.scenes[i - 1];
    if (s.kind !== "beat") themes.push(design === FIRST || (s.kind === "hook" ? opts.seed % 2 : opts.seed % 3) ? DARK : LIGHT);
    else if (skit) themes.push(staging === "close" && speaker[i] ? DARK : LIGHT);
    else themes.push(beat.show?.tone === "bad" ? DARK : themes[i - 1] === LIGHT && themes[i - 2] === LIGHT ? DARK : LIGHT);
  });

  /** How the opening and the ending fill the frame. */
  const openOn = (i: number) => (skit && i === last && staging !== "text" ? "stage" : i ? design.ending : design.opening);

  const scenes = await Promise.all(stations.map(async (s, i) => {
    const words = s.text.trim().split(/\s+/);
    const cues = wordCues(words, s.say, loud?.[i]);
    const beat = spec.scenes[i - 1];
    if (s.kind !== "beat") {
      const strong = emphasised(words, s.kind === "hook" ? spec.hookEmphasis : spec.endEmphasis);
      const face = (k: number) => (strong.has(k) ? "serif" as const : "bold" as const);
      const head = await layout(s.text, openOn(i) === "poster" ? { width: 900, lines: 4, max: 176, min: 84, face } : { width: 900, lines: 3, max: 116, min: 68, face });
      return { head, strong, cues, captions: [], label: null, show: skit && s.kind === "end" && staging !== "text" ? null : await prepareShow(undefined, s.icon, null), said: null };
    }
    let k = 0;
    const captions = await Promise.all(captionChunks(s.text).map(async (part) => {
      const from = k;
      k += part.length;
      return { text: await layout(part.join(" "), { width: 900, lines: 1, max: 78, min: 54 }), cues: cues.slice(from, k) };
    }));
    const titleWords = beat.title?.trim().split(/\s+/).filter(Boolean) ?? [];
    const strong = emphasised(titleWords, beat.emphasis);
    const head = titleWords.length && !skit ? await layout(titleWords.join(" "), { width: 880, lines: 2, max: 84, min: 54, face: (n) => (strong.has(n) ? "serif" : "bold") }) : null;
    return { head, strong, cues, captions, label: s.label && skit ? await outline(s.label) : null, show: skit ? null : await prepareShow(beat.show, s.icon, stat(s.text), opts.photos?.get(i - 1), design), said: staging === "text" ? await layout(s.text, { width: 620, lines: 4, max: 58, min: 44 }) : null };
  }));
  const handle = opts.handle ? await outline(`@${opts.handle}`) : null;

  const rand = (i: number, k: number) => ((Math.imul(i * 7 + k + 1 + opts.seed * 31, 2654435761) >>> 0) % 1000) / 1000;
  const slabs = Array.from({ length: 12 }, (_, i) => ({ x: rand(i, 1) * W, y: rand(i, 2) * H, w: 90 + rand(i, 3) * 130, z: 0.4 + rand(i, 4) }));
  const levelAt = (i: number, t: number) => loud?.[i]?.[Math.round((t - stations[i].say.start) * FPS)] ?? (t > stations[i].say.start && t < stations[i].say.end && !voice ? 0.35 + 0.3 * Math.sin(t * 17) : 0);
  const at = (t: number) => Math.max(0, land.findLastIndex((l) => t >= l));

  function backdrop(th: Theme, t: number) {
    const line = th.ink, soft = th === LIGHT ? 0.05 : 0.045;
    if (design.backdrop === "plain") return "";
    if (design.backdrop === "dots") return `<path d="${Array.from({ length: 13 * 22 }, (_, k) => `M${(k % 13) * 90} ${Math.floor(k / 13) * 90 + 10}h.1`).join("")}" stroke="${line}" stroke-opacity="${soft * 1.7}" stroke-width="9" stroke-linecap="round"/>`;
    if (design.backdrop === "rays") return `<path d="${Array.from({ length: 12 }, (_, k) => { const a = (k * Math.PI) / 6 + t * 0.05; return `M540 900L${f(540 + Math.cos(a) * 1500)} ${f(900 + Math.sin(a) * 1500)}L${f(540 + Math.cos(a + 0.26) * 1500)} ${f(900 + Math.sin(a + 0.26) * 1500)}Z`; }).join("")}" fill="${line}" opacity="${soft * 0.8}"/>`;
    if (design.backdrop === "stripes") return `<path d="${Array.from({ length: 24 }, (_, k) => { const x = k * 130 - 1100 + ((t * 14) % 130); return `M${f(x)} ${H}L${f(x + 1100)} 0`; }).join("")}" stroke="${line}" stroke-opacity="${soft * 0.7}" stroke-width="38"/>`;
    if (th === LIGHT) return `<path d="${Array.from({ length: 12 }, (_, k) => `M${k * 98 + 1} 0V${H}`).join("")}${Array.from({ length: 20 }, (_, k) => `M0 ${k * 98 + 20}H${W}`).join("")}" stroke="#000" stroke-opacity="0.028" stroke-width="2"/>`;
    return slabs.map((s) => {
      const y = (((s.y - t * 16 * s.z) % (H + 100)) + H + 100) % (H + 100) - 50;
      return `<rect x="${f(s.x - s.w / 2)}" y="${f(y)}" width="${f(s.w)}" height="${f(s.w * 0.36)}" rx="10" fill="#fff" opacity="${f(0.01 + 0.013 * s.z)}"/>`;
    }).join("");
  }

  /** Headline words slide up out of nothing; the stressed ones are set in italics, or boxed when the headline is the whole scene. */
  function headline(i: number, t: number) {
    const { head, strong, cues } = scenes[i];
    if (!head) return "";
    const th = themes[i];
    const s = stations[i];
    const age = t - land[i];
    const whole = s.kind !== "beat";
    const place = whole ? openOn(i) : design.titles;
    // Posters and left-hand titles line up on the left edge.
    const flush = place === "poster" || place === "left";
    const rowLeft = new Map<number, number>();
    if (flush) for (const w of head.words) rowLeft.set(w.y, Math.min(rowLeft.get(w.y) ?? Infinity, w.x));
    const X = (w: Block["words"][number]) => (flush ? 90 + w.x - rowLeft.get(w.y)! : W / 2 + w.x);
    const top = place === "poster" ? Math.max(250, 760 - head.height / 2) : place === "banner" ? 1100 : whole ? 270 : TITLE_Y;
    const photo = !whole && scenes[i].show?.type === "photo" && scenes[i].show?.full;
    const out: string[] = [];
    const show = (k: number) => {
      if (!whole) return easeOut((age - 0.05 - k * 0.07) / 0.35);
      // The first frame is also the thumbnail, so the hook is readable from the start and brightens as it's said.
      const said = clamp((t - cues[k] + 0.05) / 0.18);
      return s.kind === "hook" ? 0.38 + 0.62 * said : easeOut((age - 0.05 - k * 0.05) / 0.35) * (0.38 + 0.62 * said);
    };
    if (whole && strong.size) {
      for (const y of new Set(head.words.map((w) => w.y))) {
        const run = head.words.map((w, k) => ({ w, k })).filter(({ w, k }) => w.y === y && strong.has(k));
        if (!run.length) continue;
        const x0 = X(run[0].w) - 20, x1 = X(run.at(-1)!.w) + run.at(-1)!.w.w + 24;
        const u = easeOut((t - cues[run[0].k] + 0.05) / 0.3);
        if (u > 0) out.push(`<rect x="${f(x0)}" y="${f(top + y - head.size * 0.86)}" width="${f((x1 - x0) * u)}" height="${f(head.size * 1.16)}" rx="16" fill="${accent.main}"/>`);
      }
    }
    if (!whole && place === "tag" && !photo) {
      const w = Math.max(...head.words.map((z) => z.x + z.w)) * 2 + 76, u = easeOut(age / 0.35);
      out.push(`<rect x="${f(W / 2 - (w * u) / 2)}" y="${f(top - 22)}" width="${f(w * u)}" height="${f(head.height + 40)}" rx="28" fill="${th.ink}"/>`);
    }
    if (!whole && place === "left") out.push(`<rect x="56" y="${f(top)}" width="10" height="${f(head.height * easeOut(age / 0.4))}" rx="5" fill="${accent.main}"/>`);
    head.words.forEach((w, k) => {
      const a = show(k);
      const tag = !whole && place === "tag" && !photo;
      const fill = photo ? "#fff" : tag ? th.card : whole && strong.has(k) ? "#fff" : !whole && !strong.has(k) && strong.size ? (design.palette === "first" ? th.dim : th.ink) : !whole && strong.size && design.palette !== "first" ? accent.main : th.ink;
      out.push(glyph(w.glyphs.d, X(w), top + w.y + (whole && s.kind === "hook" ? 0 : (1 - Math.min(1, a / 0.4)) * 26), head.size, fill, a));
    });
    if (s.kind === "end" && handle) {
      const a = easeOut((age - 0.6) / 0.5);
      const w = handle.width * 0.46 + 76;
      const y = place === "banner" ? 1620 : 1555, x = place === "poster" ? 90 + w / 2 : W / 2;
      out.push(`<g opacity="${f(a)}"><rect x="${f(x - w / 2)}" y="${f(y - 46)}" width="${f(w)}" height="82" rx="41" fill="${th.ink}" fill-opacity="0.1" stroke="${th.ink}" stroke-opacity="0.25" stroke-width="2"/>${glyph(handle.d, x - (handle.width * 46) / 200, y + 11, 46, th.ink)}</g>`);
    }
    return out.join("");
  }

  /** One line of captions with a marker that slides from word to word as they're said. */
  function captions(i: number, t: number) {
    const all = scenes[i].captions;
    if (!all.length) return "";
    // Over a coloured full-frame picture the words take the colour that reads on it.
    const onColour = scenes[i].show?.type === "giant" ? "#fff" : null;
    const th = onColour ? { ...themes[i], ink: "#ffffff", dim: "#ffffff99" } : themes[i];
    const style = design.captions === "marker" && onColour ? "plain" : design.captions;
    const from = (c: number) => (c ? all[c].cues[0] - 0.06 : land[i]);
    let c = all.length - 1;
    while (c > 0 && t < from(c)) c--;
    const { text, cues } = all[c];
    const enter = easeOut((t - from(c)) / 0.16);
    const base = CAPTION_Y + (1 - enter) * 18;
    let k = cues.length - 1;
    while (k >= 0 && t < cues[k]) k--;
    const out: string[] = [];
    let lit = k;
    const over = t > stations[i].say.end + 0.12;
    if (style === "pill") {
      const w = Math.max(...text.words.map((z) => z.x + z.w)) * 2 + 80;
      out.push(`<rect x="${f(W / 2 - w / 2)}" y="${f(base - text.size * 1.08)}" width="${f(w)}" height="${f(text.size * 1.6)}" rx="${f(text.size * 0.4)}" fill="#0e0e11" opacity="${f(0.92 * enter)}"/>`);
    }
    if (style === "pill" || style === "plain") {
      const on = style === "pill" ? "#ffd84d" : onColour ? "#17171b" : accent.main;
      const ink = style === "pill" ? "#ffffff" : th.ink;
      text.words.forEach((w, n) => out.push(glyph(w.glyphs.d, W / 2 + w.x, base - (n === k && !over ? 6 * (1 - clamp((t - cues[n]) / 0.25)) : 0), text.size, n === k && !over ? on : ink, enter * (n <= k || over ? 1 : 0.45))));
      return out.join("");
    }
    if (k >= 0 && !over) {
      const box = (w: Block["words"][number]) => [w.x - 16, w.w + 32];
      const [x1, w1] = box(text.words[k]);
      const [x0, w0] = k ? box(text.words[k - 1]) : [x1 + w1 * 0.2, w1 * 0.6];
      const u = easeOut((t - cues[k]) / 0.13);
      if (u < 0.6) lit = k - 1; // the word turns white once the marker is under it
      const under = style === "underline";
      if (under) lit = -1;
      out.push(`<rect x="${f(W / 2 + x0 + (x1 - x0) * u)}" y="${f(under ? base + text.size * 0.24 : base - text.size * 0.92)}" width="${f(w0 + (w1 - w0) * u)}" height="${f(under ? 14 : text.size * 1.3)}" rx="${under ? 7 : 16}" fill="${onColour ?? accent.main}"/>`);
    }
    text.words.forEach((w, n) => out.push(glyph(w.glyphs.d, W / 2 + w.x, base, text.size, n === lit && !over ? accent.text : n <= k || over ? th.ink : th.dim, enter)));
    return out.join("");
  }

  // The moment each scene makes its point.
  const pays = stations.map((s, i) => {
    const { show, strong, cues } = scenes[i];
    if (s.kind !== "beat" || !show) return strong.size ? cues[Math.max(...strong)] : s.say.start + (s.say.end - s.say.start) * 0.6;
    return Math.min(land[i] + moments(show, s.say.end - land[i]).pay, s.end - 0.5);
  });
  /** The camera drifts in while a line is said, leans in when it makes its point, and is back before the next. */
  function camera(i: number, t: number) {
    const leave = i < last ? 1 - easeInOut((t - (land[i + 1] - HOP)) / (HOP * 0.8)) : 1;
    const { show } = scenes[i];
    const lean = easeInOut((t - pays[i]) / 0.55);
    const at_ = show && stations[i].kind === "beat" ? focus(show) : { x: 0, y: 0 };
    const zoom = 1 + (0.012 * Math.min(3, t - land[i]) + 0.075 * lean) * leave;
    const y0 = STAGE_Y + (stations[i].kind === "beat" ? 0 : 350);
    // Sideways it only hints at the focus: the pictures already fill the width.
    const fx = W / 2 + at_.x * 0.2, fy = y0 + at_.y * SHOW_SCALE;
    const pull = 0.1 * lean * leave;
    return `translate(${f(fx * (1 - zoom))} ${f(fy * (1 - zoom) - at_.y * pull)}) scale(${zoom.toFixed(4)})`;
  }

  // The host lives in every scene, and hops to its next spot so that it lands on the beat.
  const spots = stations.map((s, i) => {
    const show = scenes[i].show;
    const p = show ? perch(show) : { x: 0, y: 210, look: 0 };
    if (s.kind !== "beat" && !(skit && i === last && staging !== "text")) {
      const on = openOn(i);
      if (on === "poster") return { p: [850, 1440, 0] as Vec3, look: -1, r: 165 };
      if (on === "banner") return { p: [W / 2, 680, 0] as Vec3, look: 0, r: 330 };
      return { p: [W / 2, 1130, 0] as Vec3, look: 0, r: 310 };
    }
    if (skit) return { p: [W / 2, 1130, 0] as Vec3, look: 0, r: 310 };
    return { p: [W / 2 + p.x * SHOW_SCALE, STAGE_Y + Math.min(350, p.y) * SHOW_SCALE, 0] as Vec3, look: p.look, r: 118 };
  });
  /** Nobody stands in front of a picture that fills the frame. */
  const present = (i: number) => (skit && i === last ? staging !== "text" && looks[speaker[i]] !== null : (presenter !== null && (!skit || i === 0)) && !scenes[i].show?.full && !ALONE.includes(scenes[i].show?.type ?? ""));
  function host(i: number, t: number) {
    if (!present(i)) return "";
    const next = i < last && present(i + 1) && !(skit && stations[i + 1].kind === "beat") ? (t - (land[i + 1] - HOP)) / HOP : 0;
    const a = spots[i], b = spots[i + 1];
    const u = next > 0 ? easeInOut(next) : 0;
    const who = skit && i === last ? looks[speaker[i]]! : presenter!;
    const since = t - land[i];
    // The frame glides to its next place; it grows in when nobody was there before.
    const grown = i && !present(i - 1) ? Math.max(0.01, easeOut(since / 0.4)) : 1;
    const x = u ? a.p[0] + (b.p[0] - a.p[0]) * u : a.p[0], y = u ? a.p[1] + (b.p[1] - a.p[1]) * u : a.p[1];
    return framed(who, x, y, (u ? a.r + (b.r - a.r) * u : a.r) * grown, { t, talk: next > 0 ? 0 : levelAt(i, t), mood: spec.scenes[i - 1]?.show?.tone ?? "neutral", look: a.look, gesture: gestureAt(i, t) }, themes[i]);
  }
  /** A hand comes up as the point is made, and goes down again. */
  const gestureAt = (i: number, t: number) => easeInOut((t - pays[i] + 0.35) / 0.35) * (1 - easeInOut((t - stations[i].say.end + 0.1) / 0.35));
  /** Someone in a round frame, their head just breaking its top edge. */
  function framed(who: Person | null, x: number, y: number, r: number, pose: Omit<Pose, "x" | "y" | "scale">, th: Theme, fill = accent.main, sign = ICONS.robot) {
    const id = `r${Math.round(x)}-${Math.round(y)}`;
    const small = r < 200;
    const disc = `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="#fff" opacity="0.14"/>`;
    if (!who) return `${disc}${icon(sign, x, y, r * 1.1, "#fff")}<circle cx="${f(x)}" cy="${f(y)}" r="${f(r * (1.08 + pose.talk * 0.12))}" fill="none" stroke="${fill}" stroke-width="${f(r * 0.04)}" opacity="0.6"/>`;
    return `${small ? `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r + 9)}" fill="${th.card}"/>` : `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r + 26)}" fill="none" stroke="${fill}" stroke-width="5" opacity="0.35"/>`}${disc}<clipPath id="${id}"><path d="M${f(x - r)} ${f(y - r * 1.4)}H${f(x + r)}V${f(y)}A${f(r)} ${f(r)} 0 0 1 ${f(x - r)} ${f(y)}Z"/></clipPath><g clip-path="url(#${id})">${portrait(who, { ...pose, x, y: y + r * 1.06, scale: r / 162 })}</g>`;
  }

  /** A skit's two characters. Whoever talks steps up, with what they're talking about above them. */
  function duo(i: number, t: number) {
    const s = stations[i];
    const since = t - land[i];
    const out: string[] = [];
    for (const who of cast.keys()) {
      const active = speaker[i] === who;
      const was = i > 1 && speaker[i - 1] === who;
      const u = easeInOut(since / 0.3);
      const on = active ? (was ? 1 : u) : was ? 1 - u : 0;
      const dir = who ? -1 : 1;
      const x = W / 2 - dir * 250 + dir * on * 14;
      const enter = i === 1 ? pop(since - who * 0.12) : 1;
      const talk = active ? levelAt(i, t) : 0;
      if (enter > 0) out.push(`<g opacity="${f(0.85 + 0.15 * on)}">${framed(looks[who], x, 1040, (205 + on * 32) * enter, { t: t + who * 0.7, talk, mood: active ? "neutral" : talkedAt(i), look: dir * 0.9, gesture: active ? gestureAt(i, t) : 0 }, themes[i], who ? LIGHT.ink : accent.main, iconOf(who))}</g>`);
      const label = scenes[speaker.indexOf(who, 1)].label;
      if (label) {
        const w = label.width * 0.4 + 60;
        out.push(`<g opacity="${f(clamp(enter) * (0.5 + 0.5 * on))}"><rect x="${f(x - w / 2)}" y="1290" width="${f(w)}" height="64" rx="32" fill="${LIGHT.ink}" opacity="${on > 0.5 ? 1 : 0.35}"/>${glyph(label.d, x - (label.width * 40) / 200, 1336, 40, "#fff")}</g>`);
      }
      if (active) {
        const p = pop(since - 0.05);
        const cx = W / 2, cy = 520 + Math.sin(t * 1.7) * 6;
        if (p > 0) {
          out.push(`<g transform="translate(${f(cx)} ${f(cy)}) rotate(${f(dir * -3)}) scale(${f(p)})">${card(LIGHT, -165, -155, 330, 310, 64)}${badge(ICONS[s.icon] ?? ICONS.sparkle, 0, 0, 200, who ? LIGHT.ink : accent.main)}</g>`);
        }
      }
    }
    return out.join("");
  }
  /** What stands in for someone who isn't a person. */
  const iconOf = (who: number) => ICONS[({ robot: "robot", phone: "phone", laptop: "laptop", coin: "bank", cloud: "cloud", globe: "globe" } as Record<string, string>)[cast[who].look] ?? "chat-circle-dots"] ?? ICONS.sparkle;
  const nameTag = (who: number, x: number, y: number, fill: string, ink: string, opacity = 1) => {
    const label = scenes[speaker.indexOf(who, 1)]?.label;
    if (!label) return "";
    const w = label.width * 0.46 + 64;
    return `<g opacity="${f(opacity)}"><rect x="${f(x - w / 2)}" y="${f(y - 38)}" width="${f(w)}" height="74" rx="37" fill="${fill}"/>${glyph(label.d, x - (label.width * 46) / 200, y + 16, 46, ink)}</g>`;
  };
  /** Cut to whoever is talking, close up, like a film. */
  function closeUp(i: number, t: number) {
    const who = speaker[i], since = t - land[i], th = themes[i], dir = who ? -1 : 1;
    const talk = levelAt(i, t), u = easeOut(since / 0.35), x = W / 2 - dir * 70 + dir * (1 - u) * -160;
    const tile = pop(since - 0.12);
    const body = looks[who], pose = { t: t + who, talk, mood: spec.scenes[i - 1].show?.tone ?? "neutral", look: dir * 0.8, gesture: gestureAt(i, t) };
    // A panel of colour behind them, open at the bottom where the captions are.
    const push = 1 + 0.02 * Math.min(4, since);
    return `<rect x="70" y="250" width="940" height="1100" rx="56" fill="${accent.main}" opacity="${th === DARK ? 0.55 : 0.9}"/><clipPath id="close"><path d="M0 0H1010V1294a56 56 0 0 1 -56 56H126a56 56 0 0 1 -56 -56V0Z"/></clipPath><g clip-path="url(#close)">${body ? portrait(body, { ...pose, x, y: 1375, scale: 3 * push }) : icon(iconOf(who), W / 2, 850, 560, "#fff")}</g>${tile > 0 ? `<g transform="translate(${f(W / 2 + dir * 340)} 400) scale(${f(tile)})">${badge(ICONS[stations[i].icon] ?? ICONS.sparkle, 0, 0, 150, "#fff", "#17171b")}</g>` : ""}${nameTag(who, W / 2 - dir * 300, 330, "#ffffff", "#17171b", u)}`;
  }
  /** Two people on the phone, each on their own side of the screen. */
  function call(i: number, t: number) {
    const since = t - land[i], out: string[] = [];
    const side = (k: number) => (k > 0 && stations[k]?.kind === "beat" ? (speaker[k] ? -1 : 1) : 0);
    // The line between them leans over to give whoever is talking more room.
    const mid = W / 2 + 90 * (side(i - 1) + (side(i) - side(i - 1)) * easeInOut(since / 0.35));
    out.push(`<path d="M0 0H${f(mid + 60)}L${f(mid - 60)} 1340H0Z" fill="${accent.main}"/><path d="M${f(mid + 60)} 0H${W}V1340H${f(mid - 60)}Z" fill="${DARK.card}"/>`);
    for (const who of looks.keys()) {
      const active = speaker[i] === who, talk = active ? levelAt(i, t) : 0;
      const x = who ? (mid + W) / 2 : mid / 2;
      const body = looks[who], half = who ? `M${f(mid + 60)} 0H${W}V1340H${f(mid - 60)}Z` : `M0 0H${f(mid + 60)}L${f(mid - 60)} 1340H0Z`;
      out.push(`<clipPath id="half${who}"><path d="${half}"/></clipPath><g clip-path="url(#half${who})">${body ? portrait(body, { x: x + (who ? 8 : -8), y: 1350, scale: active ? 2.15 : 1.95, t: t + who * 0.7, talk, mood: active ? "neutral" : talkedAt(i), look: who ? -0.6 : 0.6, gesture: 0 }) : icon(iconOf(who), x, 980, 300, "#fff")}</g>${active ? "" : `<path d="${half}" fill="#000" opacity="0.38"/>`}`, nameTag(who, x, 330, "#ffffff", "#17171b", active ? 1 : 0.6));
      if (active) for (let k = 0; k < 5; k++) { const h = 14 + 70 * talk * Math.abs(Math.sin(t * 13 + k * 1.3)); out.push(`<rect x="${f(x - 58 + k * 26)}" y="${f(500 - h / 2)}" width="14" height="${f(h)}" rx="7" fill="#fff"/>`); }
    }
    const tile = pop(since - 0.1);
    if (tile > 0) out.push(`<g transform="translate(${f(mid + 22)} 440) scale(${f(tile)})">${badge(ICONS[stations[i].icon] ?? ICONS.phone, 0, 0, 150, "#fff", "#17171b")}</g>`);
    return out.join("");
  }
  /** The whole scene as a chat on a phone: bubbles stack up as they're said. */
  function thread(i: number, t: number) {
    const th = themes[i], since = t - land[i], out: string[] = [];
    const height = (k: number) => scenes[k].said!.height + 70 + (k > 1 && speaker[k] === speaker[k - 1] ? 22 : 92);
    // Fills from the top like a new chat, and scrolls once it reaches the bottom.
    const filled = (n: number) => { let sum = 440; for (let k = 1; k <= n; k++) sum += height(k); return Math.min(1560, sum); };
    let sum = 440; for (let k = 1; k <= i; k++) sum += height(k);
    let y = filled(i) + (1 - easeOut(since / 0.3)) * Math.max(0, sum - 1560 > height(i) ? height(i) : sum - 1560);
    for (let k = i; k >= 1 && y > 420; k--) {
      const b = scenes[k].said!, me = speaker[k] === 1, h = b.height + 70;
      const w = Math.max(...b.words.map((z) => z.x + z.w)) * 2 + 90;
      const x = me ? W - 80 - w / 2 : 80 + w / 2, u = k === i ? pop(since) : 1;
      if (u > 0) out.push(`<g opacity="${f(clamp((y - h - 380) / 80))}" transform="translate(${f(x)} ${f(y - h / 2)}) scale(${f(Math.max(0.01, u))})"><rect x="${f(-w / 2)}" y="${f(-h / 2)}" width="${f(w)}" height="${f(h)}" rx="44" fill="${me ? accent.main : th.card}"/>${b.words.map((z, n) => glyph(z.glyphs.d, z.x, -b.height / 2 + z.y, b.size, me ? "#fff" : th.ink, k < i || t >= scenes[k].cues[n] - 0.05 ? 1 : 0.35)).join("")}</g>`);
      y -= height(k);
    }
    const other = scenes[speaker.indexOf(0, 1)]?.label;
    out.push(`<rect x="0" y="0" width="${W}" height="390" fill="${th.card}"/><path d="M0 390H${W}" stroke="${th.ink}" stroke-opacity="0.12" stroke-width="3"/>`, framed(looks[0], 150, 296, 66, { t, talk: speaker[i] === 0 ? levelAt(i, t) : 0, mood: "neutral" }, th, accent.main, iconOf(0)));
    if (other) out.push(glyph(other.d, 246, 284, 60, th.ink));
    for (let k = 0; k < 3; k++) out.push(`<circle cx="${254 + k * 26}" cy="${f(332 - 7 * Math.max(0, Math.sin(t * 8 - k)))}" r="8" fill="${accent.main}"/>`);
    return out.join("");
  }

  /** The listener looks worried once the other one has got going. */
  const talkedAt = (i: number): Pose["mood"] => (i % 2 ? "neutral" : "bad");

  const svgAt = (frame: number) => {
    const t = frame / FPS;
    const i = at(t);
    const s = stations[i];
    const age = t - land[i];
    const talkOn = skit && s.kind === "beat" && stations[i + 1].kind === "beat";
    // Scenes lift away just before the beat; a conversation keeps its stage.
    const gone = i === last || talkOn ? 0 : clamp((t - land[i + 1] + LEAVE) / LEAVE) ** 2;
    const fade = `opacity="${f(1 - gone)}"`;
    const out = [backdrop(themes[i], t)];
    // Every reel has its own way of cutting: the new scene lifts, slides, pushes up or closes in.
    const inn = i && !(skit && s.kind === "beat" && stations[i - 1].kind === "beat") ? 1 - easeOut(age / 0.38) : 0;
    const enter = inn < 0.002 || !design.cuts || design.cuts === "lift" ? "" : design.cuts === "slide" ? `transform="translate(${f(inn * 420)} 0)"` : design.cuts === "push" ? `transform="translate(0 ${f(inn * 340)})"` : `transform="translate(${f(-W * 0.09 * inn)} ${f(-H * 0.09 * inn)}) scale(${f(1 + 0.18 * inn)})"`;
    if (staging && staging !== "duo" && s.kind === "beat") {
      // A light leading in on the one who isn't talking would only confuse: these are plain cuts.
      const cut = i < last && stations[i + 1].kind !== "beat" ? fade : "";
      out.push(`<g ${cut}>${staging === "close" ? closeUp(i, t) + captions(i, t) : staging === "call" ? call(i, t) + captions(i, t) : thread(i, t)}</g>`);
    } else if (skit && s.kind === "beat") {
      // The camera swings gently to whoever is talking, and closer on the last line before the twist.
      const side = (k: number) => (stations[k]?.kind === "beat" ? (speaker[k] ? 1 : -1) : 0);
      const u = easeInOut(age / 0.45);
      const x = side(i - 1) + (side(i) - side(i - 1)) * u;
      const close = (k: number) => (stations[k]?.kind !== "beat" ? 0.02 : stations[k + 1]?.kind === "end" ? 0.1 : 0.05);
      const zoom = 1 + close(i - 1) + (close(i) - close(i - 1)) * u;
      const fx = W / 2 + x * 90;
      out.push(`<g ${fade}><g transform="translate(${f(fx * (1 - zoom) - x * 14)} ${f(980 * (1 - zoom))}) scale(${zoom.toFixed(4)})">${duo(i, t)}</g>${captions(i, t)}</g>`);
    } else {
      const { show } = scenes[i];
      const y = STAGE_Y + (s.kind === "beat" ? 0 : 350) + Math.sin(t * 1.4) * 5 - gone * 70;
      const cam = camera(i, t);
      const whole = s.kind !== "beat" && !(skit && i === last && staging !== "text") ? openOn(i) : "";
      out.push(`<g ${fade}><g ${enter}>`);
      if (show?.full) out.push(drawShow(show, { age, hold: s.say.end - land[i], th: themes[i], accent, bg: themes[i] === LIGHT ? palette.light : palette.dark }));
      // A picture that fills the frame says it all: only a photo or an amount still gets its headline.
      if (!show?.full || show.type === "photo" || show.type === "number") out.push(headline(i, t));
      // Banners show the thing itself, big, when nobody presents.
      if (whole === "banner" && !present(i) && show) out.push(`<g transform="translate(${W / 2} ${f(690 + Math.sin(t * 1.6) * 10)}) rotate(${f(Math.sin(t * 0.9) * 2)}) scale(${f(i ? pop(age) || 0.01 : 1)})">${badge(show.icon, 0, 0, 560, accent.main)}</g>`);
      else if (whole === "poster" && !present(i) && show) out.push(`<g opacity="0.9" transform="translate(850 1440) rotate(-8) scale(${f(i ? pop(age - 0.1) || 0.01 : 1)})">${badge(show.icon, 0, 0, 300, accent.main)}</g>`);
      if (show && !show.full && whole !== "banner" && whole !== "poster" && !(whole && present(i))) out.push(`<g transform="${cam}">`,`<g transform="translate(${W / 2} ${f(y)}) scale(${f(SHOW_SCALE * (whole ? 0.76 : 1) * (1 - gone * 0.08))})">${drawShow(show, { age: i ? age : age + 1, hold: s.say.end - land[i], th: themes[i], accent, bg: themes[i] === LIGHT ? palette.light : palette.dark })}</g></g>`);
      out.push("</g>", captions(i, t), "</g>", `<g transform="${cam}">${host(i, t)}</g>`);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${OUT_W}" height="${OUT_H}" viewBox="0 0 ${W} ${H}">${out.join("")}</svg>`;
  };

  const rgb = (hex: string) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
  const glow = rgb(accent.glow), light = rgb(palette.light), dark = rgb(palette.dark);
  const paint = (th: Theme, x: number, y: number, t: number): number[] => {
    if (th === LIGHT) {
      // Paper under a lamp: brighter at the top, a touch darker at the edges.
      const d = Math.hypot((x - W / 2) / 900, (y - 60) / 900);
      const edge = Math.max(0, Math.hypot((x - W / 2) / W, (y - H / 2) / H) - 0.45) * 26;
      const k = Math.max(0, 1 - d) * 16;
      return light.map((c, n) => Math.min(255, Math.max(0, c + k * (n === 2 ? 1.3 : 1) - edge)));
    }
    const d = Math.hypot((x - W / 2) / (640 + 30 * Math.sin(t)), (y - 1020) / 520);
    const k = Math.max(0, 1 - d) ** 1.6 * 0.75;
    return dark.map((c, n) => c + (glow[n] - c) * k);
  };
  const glowAt = (frame: number) => {
    const t = frame / FPS;
    const i = at(t);
    const cell = W / GLOW_W;
    // A new theme opens like an iris from where the host lands.
    const age = t - land[i];
    const wipe = i && themes[i] !== themes[i - 1] && age < 0.4;
    const radius = easeInOut((age + 0.08) / 0.48) * 1900;
    const [cx, cy] = spots[i].p;
    const out = new Uint8Array(GLOW_W * GLOW_H * 3);
    for (let y = 0, o = 0; y < GLOW_H; y++) {
      for (let x = 0; x < GLOW_W; x++, o += 3) {
        const px = (x + 0.5) * cell, py = (y + 0.5) * cell;
        let c = paint(themes[i], px, py, t);
        if (wipe) {
          const m = clamp((radius - Math.hypot(px - cx, py - cy)) / 40);
          if (m < 1) { const b = paint(themes[i - 1], px, py, t); c = c.map((v, n) => b[n] + (v - b[n]) * m); }
        }
        out[o] = c[0] + 0.5; out[o + 1] = c[1] + 0.5; out[o + 2] = c[2] + 0.5;
      }
    }
    return out;
  };
  const cues: Cue[] = [];
  stations.forEach((s, i) => {
    const { show } = scenes[i];
    if (i) cues.push({ at: land[i], sound: skit && s.kind === "beat" ? "pop" : "hop" });
    if (s.kind !== "beat" || !show) return;
    const { at: times } = moments(show, s.say.end - land[i]);
    const sound = SOUNDS[show.type];
    times.forEach((k, n) => {
      if (!sound || land[i] + k > s.end - 0.1) return;
      // A typed line is a few key presses, one per word.
      for (let w = 0; w < (sound === "key" ? show.lines[n].words.length * 2 : 1); w++) cues.push({ at: land[i] + k + 0.05 + w * 0.05, sound });
    });
    if (show.tone !== "neutral") cues.push({ at: pays[i] + 0.1, sound: show.tone });
  });
  return { stations, seconds, cover: Math.max(0.8, stations[0].say.end - 0.05), frames: Math.round(seconds * FPS), cues, svgAt, glowAt };
}

const RESVG = { font: { loadSystemFonts: false } } as const;

// The music dips under the voice, and the result sits at the loudness phones and feeds expect.
const FINISH = "loudnorm=I=-15:TP=-1.5:LRA=11,aresample=44100[a]";
const MIX = `[2:a]aresample=44100,highpass=f=70,acompressor=threshold=0.1:ratio=2.5:attack=8:release=120:makeup=1.6,asplit[say][key];[1:a]volume=0.55[m];[m][key]sidechaincompress=threshold=0.03:ratio=5:attack=20:release=350[duck];[say][duck]amix=inputs=2:normalize=0,${FINISH}`;

/** Renders a reel to an H.264/AAC MP4 (9:16, 720×1280, 30 fps) plus a poster image. */
export async function renderReel(spec: ReelSpec, opts: { seed: number; handle?: string; voice?: Voice | null; photos?: Photos }): Promise<{ mp4: Uint8Array; poster: Uint8Array; seconds: number }> {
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
    await writeFile(music, soundtrack(scene.stations, scene.seconds, opts.seed, scene.cues, trackOf(spec.design?.track)));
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
    await promisify(execFile)(bin, ["-y", "-loglevel", "error", "-ss", scene.cover.toFixed(2), "-i", mp4, "-frames:v", "1", png]);
    return { mp4: new Uint8Array(await readFile(mp4)), poster: new Uint8Array(await readFile(png)), seconds: scene.seconds };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
