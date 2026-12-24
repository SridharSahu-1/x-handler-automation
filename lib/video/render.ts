import { execFile, spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { availableParallelism, tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { renderAsync } from "@resvg/resvg-js";
import type { ReelSpec } from "../db/schema";
import { beatFrame, flight, type Vec3 } from "./astra-motion.mjs";
import { soundtrack, voiceTrack, type Cue } from "./audio";
import { castOf, hostOf } from "./cast";
import { ICONS } from "./icons";
import { ACCENTS, badge, card, clamp, easeInOut, easeOut, f, glyph, INK, PAPER, pop, type Theme } from "./look";
import { loadCharacters, mascot, type Pose } from "./mascot";
import { BPM, captionChunks, emphasised, FPS, stat, timeline, wordCues, type Station } from "./script";
import { ffmpegPath } from "./pictures";
import { openClip, type Clip } from "./clips";
import { beatPulse, filmSet, loadSet, setOf, type SetName, type View } from "./sets";
import { drawShow, focus, moments, perch, prepareShow } from "./shows";
import { layout, outline, type Block } from "./type";
import { envelope, type Voice } from "./voice";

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
/** How long a scene takes to clear out before the next one's beat. */
const LEAVE = 0.2;
const HOP = 0.42;
/** What a part of each picture sounds like as it arrives. */
const SOUNDS: Record<string, Cue["sound"] | undefined> = { alerts: "ding", terminal: "key", source: "swipe", chat: "pop", cards: "pop", flow: "pop", versus: "pop" };

export type Scene = { stations: Station[]; seconds: number; frames: number; /** Sound effects, timed to the picture. */ cues: Cue[]; /** The sharp layer, on transparency. */ svgAt: (frame: number) => string; /** The moments to average into this frame: several while the picture is whipping past. */ samplesAt: (frame: number) => number[]; /** The 3D set behind it, and how the camera sees it. */ viewAt: (frame: number) => { set: SetName; view: View }; tint: number[]; /** The scene a frame belongs to, and how far into it. */ sceneAt: (frame: number) => { i: number; k: number } };

/** Everything needed to draw any frame, in any order: each frame depends only on its own time. */
export async function buildScene(spec: ReelSpec, opts: { seed: number; handle?: string; voice?: Voice | null; /** Scenes that have a clip of their own: only words are drawn over them. */ filmed?: boolean[] }): Promise<Scene> {
  const { voice, filmed = [] } = opts;
  const { stations, seconds } = timeline(spec, voice?.lines.map((l) => l.length / voice.rate));
  const accent = ACCENTS[opts.seed % ACCENTS.length];
  const skit = spec.style !== "explainer";
  const hostLook = hostOf(spec);
  const { cast, speaker } = castOf(spec);
  // A story is directed like a film: one room, cuts from shot to shot, words over the picture.
  const story = spec.style === "story";
  const acts = [spec.hookAct, ...spec.scenes.map((s) => s.act), spec.endAct];
  await loadCharacters([hostLook, ...cast.map((c) => c.look)]);
  const last = stations.length - 1;
  // Snapped to the beat's exact frame, so picture and sound land together.
  const land = stations.map((s) => beatFrame(s.start / (60 / BPM), BPM, FPS) / FPS);
  const loud = voice?.lines.map((l) => envelope(l, voice.rate, 1 / FPS));

  // Dark to open and close, light in between, and dark again for bad news: the change itself keeps you watching.
  const themes: Theme[] = [];
  stations.forEach((s, i) => {
    const beat = spec.scenes[i - 1];
    themes.push(filmed[i] || story ? { ...INK, dim: "#d3cfdd" } : s.kind !== "beat" ? INK : skit ? { ...PAPER, dim: "#7d7263" } : beat.show?.tone === "bad" ? INK : themes[i - 1] === PAPER && themes[i - 2] === PAPER ? INK : PAPER);
  });

  const scenes = await Promise.all(stations.map(async (s, i) => {
    const words = s.text.trim().split(/\s+/);
    const cues = wordCues(words, s.say, loud?.[i]);
    const beat = spec.scenes[i - 1];
    if (s.kind !== "beat") {
      const strong = emphasised(words, s.kind === "hook" ? spec.hookEmphasis : spec.endEmphasis);
      const head = await layout(s.text, { width: 900, lines: 3, max: 116, min: 68, face: (k) => (strong.has(k) ? "serif" : "bold") });
      return { head, strong, cues, captions: [], label: null, show: null };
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
    return { head, strong, cues, captions, label: s.label && skit ? await outline(s.label) : null, show: skit ? null : await prepareShow(beat.show, s.icon, stat(s.text)) };
  }));
  const handle = opts.handle ? await outline(`@${opts.handle}`) : null;
  const { part } = spec;
  const parts = part ? { now: await outline(`Part ${part.n}`), next: await outline(part.n < part.of ? `Part ${part.n + 1} next` : "The end") } : null;
  function partTag(i: number) {
    if (!parts) return "";
    const tag = i === last ? parts.next : parts.now;
    const w = tag.width * 0.4 + 60;
    return `<rect x="${f(W / 2 - w / 2)}" y="116" width="${f(w)}" height="66" rx="33" fill="${accent.main}"/>${glyph(tag.d, W / 2 - (tag.width * 40) / 200, 163, 40, accent.text)}`;
  }

  const levelAt = (i: number, t: number) => loud?.[i]?.[Math.round((t - stations[i].say.start) * FPS)] ?? (t > stations[i].say.start && t < stations[i].say.end && !voice ? 0.35 + 0.3 * Math.sin(t * 17) : 0);
  /** 1 while a line is being said, easing in and out: hands and head move with it. */
  const speakingAt = (i: number, t: number) => { const { start, end } = stations[i].say; return easeInOut((t - start + 0.15) / 0.35) * (1 - easeInOut((t - end) / 0.4)); };
  const at = (t: number) => Math.max(0, land.findLastIndex((l) => t >= l));

  /** Headline words slide up out of nothing; the stressed ones are set in italics, or boxed when the headline is the whole scene. */
  function headline(i: number, t: number) {
    const { head, strong, cues } = scenes[i];
    if (!head) return "";
    const th = themes[i];
    const s = stations[i];
    const age = t - land[i];
    const whole = s.kind !== "beat";
    const top = whole ? 270 : TITLE_Y;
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
        const x0 = run[0].w.x - 20, x1 = run.at(-1)!.w.x + run.at(-1)!.w.w + 24;
        const u = easeOut((t - cues[run[0].k] + 0.05) / 0.3);
        if (u > 0) out.push(`<rect x="${f(W / 2 + x0)}" y="${f(top + y - head.size * 0.86)}" width="${f((x1 - x0) * u)}" height="${f(head.size * 1.16)}" rx="16" fill="${accent.main}"/>`);
      }
    }
    head.words.forEach((w, k) => {
      const a = show(k);
      const fill = !whole && !strong.has(k) && strong.size ? th.dim : th.ink;
      out.push(glyph(w.glyphs.d, W / 2 + w.x, top + w.y + (whole && s.kind === "hook" ? 0 : (1 - Math.min(1, a / 0.4)) * 26), head.size, fill, a));
    });
    if (s.kind === "end" && handle) {
      const a = easeOut((age - 0.6) / 0.5);
      const w = handle.width * 0.46 + 76;
      const y = STAGE_Y + 350 + 425;
      out.push(`<g opacity="${f(a)}"><rect x="${f(W / 2 - w / 2)}" y="${f(y - 46)}" width="${f(w)}" height="82" rx="41" fill="#fff" fill-opacity="0.1" stroke="#fff" stroke-opacity="0.25" stroke-width="2"/>${glyph(handle.d, W / 2 - (handle.width * 46) / 200, y + 11, 46, "#fff")}</g>`);
    }
    return out.join("");
  }

  /** One line of captions with a marker that slides from word to word as they're said. */
  function captions(i: number, t: number) {
    const all = scenes[i].captions;
    if (!all.length) return "";
    const th = themes[i];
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
    if (k >= 0 && !over) {
      const box = (w: Block["words"][number]) => [w.x - 16, w.w + 32];
      const [x1, w1] = box(text.words[k]);
      const [x0, w0] = k ? box(text.words[k - 1]) : [x1 + w1 * 0.2, w1 * 0.6];
      const u = easeOut((t - cues[k]) / 0.13);
      if (u < 0.6) lit = k - 1; // the word turns white once the marker is under it
      out.push(`<rect x="${f(W / 2 + x0 + (x1 - x0) * u)}" y="${f(base - text.size * 0.92)}" width="${f(w0 + (w1 - w0) * u)}" height="${f(text.size * 1.3)}" rx="16" fill="${accent.main}"/>`);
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
  function camera(i: number, t: number): View {
    const leave = i < last ? 1 - easeInOut((t - (land[i + 1] - HOP)) / (HOP * 0.8)) : 1;
    const { show } = scenes[i];
    const beat = stations[i].kind === "beat";
    const lean = easeInOut((t - pays[i]) / 0.55);
    const at_ = show && beat ? focus(show) : { x: 0, y: 0 };
    // Shots alternate: push in, pull back, track sideways. The same move every time is what makes a video feel automatic.
    const age = Math.min(5, t - land[i]);
    const move = beat ? i % 3 : 0;
    const drift = !beat ? 0.2 * (1 - easeOut(age / 1.5)) + 0.014 * age : move === 0 ? 0.018 * age : move === 1 ? 0.09 * (1 - easeOut(age / 2.6)) : 0.02;
    const track = move === 2 ? (age - 1.6) * 16 * leave : !beat ? Math.sin(t * 0.6) * 10 : 0;
    const zoom = 1 + (drift + 0.075 * lean) * leave;
    const y0 = STAGE_Y + (beat ? 0 : 350);
    // Sideways it only hints at the focus: the pictures already fill the width.
    return { fx: W / 2 + at_.x * 0.2, fy: y0 + at_.y * SHOW_SCALE, zoom, dx: track, dy: -at_.y * 0.1 * lean * leave, slide: 0, pulse: 1 };
  }
  const through = (v: View) => `translate(${f(v.fx * (1 - v.zoom) + v.dx)} ${f(v.fy * (1 - v.zoom) + v.dy)}) scale(${v.zoom.toFixed(4)})`;
  /** In a skit the camera swings to whoever is talking, and closer on the last line before the twist. */
  function skitCamera(i: number, t: number): View {
    const side = (k: number) => (stations[k]?.kind === "beat" ? (speaker[k] ? 1 : -1) : 0);
    const u = easeInOut((t - land[i]) / 0.6);
    const x = side(i - 1) + (side(i) - side(i - 1)) * u;
    const close = (k: number) => (stations[k]?.kind !== "beat" ? 0 : stations[k + 1]?.kind === "end" ? 0.17 : 0.07 + (k % 2) * 0.03);
    const zoom = 1 + close(i - 1) + (close(i) - close(i - 1)) * u + 0.012 * Math.min(4, t - land[i]);
    return { fx: W / 2 + x * 60, fy: 1000, zoom, dx: -x * 46 + Math.sin(t * 0.7) * 5, dy: 0, slide: 0, pulse: 1 };
  }
  const room = setOf(cast.map((c) => c.look));
  function viewAt(frame: number) {
    const t = frame / FPS, i = at(t), talk = skit && stations[i].kind === "beat";
    if (story) return { set: room, view: storyCamera(i, t) };
    const view = talk ? skitCamera(i, t) : camera(i, t);
    const set: SetName = stations[i].kind !== "beat" ? "stage" : talk ? room : themes[i] === PAPER ? "day" : "night";
    // The neon breathes with the music.
    return { set, view: { ...view, slide: whip(i, t), pulse: beatPulse(t % (120 / BPM)) } };
  }

  // The host lives in every scene, and hops to its next spot so that it lands on the beat.
  const spots = stations.map((s, i) => {
    const show = scenes[i].show;
    const p = show ? perch(show) : { x: 0, y: 270, look: 0 };
    return { p: [W / 2 + p.x * SHOW_SCALE, STAGE_Y + (s.kind === "beat" ? 0 : 350) + p.y * SHOW_SCALE, 0] as Vec3, look: p.look, scale: s.kind !== "beat" ? 3.1 : show && show.type !== "icon" && show.type !== "cards" && show.type !== "versus" ? 1.38 : 1.6 };
  });
  function host(i: number, t: number) {
    const next = i < last && !(skit && stations[i + 1].kind === "beat") ? (t - (land[i + 1] - HOP)) / HOP : 0;
    const a = spots[i];
    const mood = spec.scenes[i - 1]?.show?.tone ?? "neutral";
    const pose: Pose = { x: a.p[0], y: a.p[1], scale: a.scale, t, who: hostLook, talk: levelAt(i, t), speaking: speakingAt(i, t), mood, look: a.look, ...(skit && stations[i].kind === "end" ? { who: cast[speaker[i]].look } : {}) };
    if (next > 0) {
      const b = spots[i + 1];
      const u = easeInOut(next);
      const p = flight(u, a.p, b.p, { height: 210, side: 0 });
      Object.assign(pose, { x: p[0], y: p[1], scale: a.scale + (b.scale - a.scale) * u, air: Math.sin(Math.PI * u), tilt: Math.sin(Math.PI * u) * Math.sign(b.p[0] - a.p[0] || 1) * 14, talk: 0, speaking: 0, look: a.look + (b.look - a.look) * u });
    } else {
      // A squash on landing, and a small bounce whenever it stresses a word.
      const since = t - land[i];
      if (i && since < 0.35) pose.scale *= 1 - 0.1 * Math.exp(-since * 12) * Math.cos(since * 30);
      pose.y -= Math.max(0, pose.talk - 0.6) * 16;
      const react = t - pays[i];
      if (react > 0 && react < 0.4) pose.y -= Math.sin((react / 0.4) * Math.PI) * 26;
      pose.react = react;
    }
    return mascot(pose);
  }

  /** A skit's two characters. Whoever talks steps up, with what they're talking about above them. */
  function duo(i: number, t: number) {
    const s = stations[i];
    const since = t - land[i];
    const out: string[] = [];
    for (const [who, person] of cast.entries()) {
      const active = speaker[i] === who;
      const was = i > 1 && speaker[i - 1] === who;
      const u = easeInOut(since / 0.3);
      const on = active ? (was ? 1 : u) : was ? 1 - u : 0;
      const dir = who ? -1 : 1;
      const x = W / 2 - dir * 245 + dir * on * 24;
      const enter = i === 1 ? pop(since - who * 0.12) : 1;
      const talk = active ? levelAt(i, t) : 0;
      if (enter > 0) out.push(mascot({ x, y: 1250 - Math.max(0, talk - 0.5) * 24, scale: (2.3 + on * 0.35) * enter, t: t + who * 0.7, talk, mood: active ? "neutral" : talkedAt(i), speaking: on * speakingAt(i, t), look: dir, react: active && stations[i + 1]?.kind === "end" ? t - pays[i] : undefined, who: person.look, tilt: active ? Math.sin(t * 6) * talk * 4 : 0 }));
      const label = scenes[speaker.indexOf(who, 1)].label;
      if (label) {
        const w = label.width * 0.4 + 60;
        out.push(`<g opacity="${f(clamp(enter) * (0.75 + 0.25 * on))}"><rect x="${f(x - w / 2)}" y="1276" width="${f(w)}" height="64" rx="32" fill="${on > 0.5 ? PAPER.ink : "#8f8d99"}"/>${glyph(label.d, x - (label.width * 40) / 200, 1322, 40, "#fff")}</g>`);
      }
      if (active) {
        const p = pop(since - 0.05);
        const cx = x + dir * 40, cy = 540 + Math.sin(t * 1.7) * 8;
        if (p > 0) {
          out.push(`<g transform="translate(${f(cx)} ${f(cy)}) rotate(${f(dir * -3)}) scale(${f(p)})">${card(PAPER, -165, -155, 330, 310, 64)}${badge(ICONS[s.icon] ?? ICONS.sparkle, 0, 0, 200, who ? PAPER.ink : accent.main)}</g>`);
        }
      }
    }
    return out.join("");
  }
  /** Cuts between whoever is talking, close, and the two of them; closer as it gets worse. */
  function storyCamera(i: number, t: number): View {
    const age = t - land[i], beat = stations[i].kind === "beat";
    const x = speaker[i] ? 245 : -245;
    if (!beat || i % 3 === 0) return { fx: W / 2, fy: 1040, zoom: (beat ? 1.24 : 1.16) + 0.03 * age, dx: beat ? (age - 1) * 9 : 0, dy: 0, slide: 0, pulse: 1, flat: true };
    const zoom = 1.64 + 0.04 * i + 0.022 * age;
    return { fx: W / 2, fy: 950, zoom, dx: -x * zoom * 0.82 + (speaker[i] ? -1 : 1) * age * 5, dy: 0, slide: 0, pulse: 1, flat: true };
  }
  /** Both characters doing what the script says. What they feel, and the phone, stays with them until something changes it. */
  function acted(i: number, t: number) {
    const since = t - land[i], act = acts[i], past = acts.slice(0, i + 1);
    const raise = easeOut(since / 0.28);
    const talks = stations[i].kind !== "hook";
    return cast.map((person, who) => {
      const active = speaker[i] === who, inner = who ? 0 : 1, dir = who ? -1 : 1;
      const own = past.findLast((a, k) => a && a !== "knock" && speaker[k] === who);
      const phone = speaker[past.lastIndexOf("show-phone")] === who;
      const arms: [number?, number?] = [];
      if (phone) arms[inner] = active && act === "show-phone" ? 0.25 + 0.4 * raise : 0.3;
      if (active && act === "accuse") arms[inner] = 0.1 + 0.48 * raise + 0.05 * Math.sin(t * 9) * speakingAt(i, t);
      if (active && (act === "shrug" || act === "plead")) for (const s of [0, 1]) if (!(phone && s === inner)) arms[s] = 0.08 + (act === "shrug" ? 0.4 : 0.5) * raise;
      if (active && act === "shock") arms[0] = arms[1] = 0.1 + 0.6 * raise;
      // A knock makes everyone jump and turn to the door, off to the right.
      const knock = act === "knock";
      const jump = (knock || (act === "shock" && active)) && since < 0.32 ? Math.sin((Math.max(0, since) / 0.32) * Math.PI) * 42 : 0;
      const face: Pose["face"] = knock || (active && act === "shock") ? "shock" : own === "show-phone" || own === "accuse" ? "stern" : own || act === "accuse" || act === "show-phone" ? "worried" : undefined;
      return mascot({
        x: W / 2 - dir * 245, y: 1250 - jump, scale: active ? 2.65 : 2.45, t: t + who * 0.7, talk: active && talks ? levelAt(i, t) : 0, speaking: active && talks ? speakingAt(i, t) : 0, mood: "neutral",
        who: person.look, look: knock ? dir + (1.7 - dir) * easeInOut(since / 0.22) : dir * 1.3, face, arms, phone: phone ? (inner as 0 | 1) : undefined,
        tilt: active && act === "accuse" ? dir * 5 * raise : !active && (act === "accuse" || act === "show-phone") ? dir * -4 * raise : 0,
      });
    }).join("");
  }
  /** The listener only looks caught out by the last line. */
  const talkedAt = (i: number): Pose["mood"] => (stations[i + 1]?.kind === "end" ? "bad" : "neutral");

  /** How far a scene has been whipped off screen, or still has to travel to arrive. */
  const cutsAway = (i: number) => i < last && !story && !(skit && stations[i].kind === "beat" && stations[i + 1].kind === "beat");
  function whip(i: number, t: number) {
    const dir = i % 2 ? -1 : 1;
    const out = cutsAway(i) ? clamp((t - land[i + 1] + LEAVE) / LEAVE) ** 3 : 0;
    const into = i && cutsAway(i - 1) ? (1 - clamp((t - land[i]) / 0.3)) ** 3 : 0;
    return -dir * out * 620 - dir * into * 420;
  }
  const samplesAt = (frame: number) => {
    const t = frame / FPS;
    const i = at(t);
    const speed = Math.abs(whip(i, t + 0.4 / FPS) - whip(i, t - 0.4 / FPS));
    const n = speed > 110 ? 9 : speed > 45 ? 5 : speed > 14 ? 3 : 1;
    // Never across a cut: half of one scene averaged with half of the next is a smear, not a blur.
    return Array.from({ length: n }, (_, k) => frame + (n > 1 ? ((k + 0.5) / n - 0.5) * 0.9 : 0)).filter((x) => at(x / FPS) === i);
  };

  const svgAt = (frame: number) => {
    const t = frame / FPS;
    const i = at(t);
    const s = stations[i];
    const age = t - land[i];
    const talkOn = skit && s.kind === "beat" && stations[i + 1].kind === "beat";
    // Scenes lift away just before the beat; a conversation keeps its stage.
    const gone = i === last || talkOn || story ? 0 : clamp((t - land[i + 1] + LEAVE) / LEAVE) ** 2;
    const fade = `opacity="${f(1 - gone * 0.7)}" transform="translate(${f(whip(i, t))} 0)"`;
    const out: string[] = [];
    if (filmed[i] || story) {
      if (!filmed[i]) out.push(`<g transform="${through(storyCamera(i, t))}">${acted(i, t)}</g>`);
      // Words need something dark behind them, whatever the shot looks like.
      const top = s.kind === "beat" ? 0 : 0.72;
      out.push(`<defs><linearGradient id="dim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="${top}"/><stop offset="0.42" stop-color="#000" stop-opacity="0"/><stop offset="0.6" stop-color="#000" stop-opacity="0"/><stop offset="0.74" stop-color="#000" stop-opacity="0.5"/><stop offset="1" stop-color="#000" stop-opacity="0.55"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#dim)"/>${headline(i, t)}${captions(i, t)}`);
    } else if (skit && s.kind === "beat") {
      out.push(`<g ${fade}><g transform="${through(skitCamera(i, t))}">${duo(i, t)}</g>${captions(i, t)}</g>`);
    } else {
      const { show } = scenes[i];
      const y = STAGE_Y + (s.kind === "beat" ? 0 : 350) + Math.sin(t * 1.4) * 5;
      const cam = through(camera(i, t));
      out.push(`<g ${fade}>${headline(i, t)}`);
      if (show) out.push(`<g transform="${cam}">`,`<g transform="translate(${W / 2} ${f(y)}) scale(${f(SHOW_SCALE * (1 - gone * 0.08))})">${drawShow(show, { age: i ? age : age + 1, hold: s.say.end - land[i], th: themes[i], accent })}</g></g>`);
      out.push(captions(i, t), "</g>", `<g transform="${cam}">${host(i, t)}</g>`);
    }
    out.push(partTag(i));
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${OUT_W}" height="${OUT_H}" viewBox="0 0 ${W} ${H}">${out.join("")}</svg>`;
  };

  const cues: Cue[] = [];
  stations.forEach((s, i) => {
    const { show } = scenes[i];
    if (story && !filmed[i] && acts[i] === "knock") for (const k of [-0.42, -0.22, -0.02]) cues.push({ at: Math.max(0, land[i] + k), sound: "knock" });
    if (i && !story) cues.push({ at: land[i], sound: skit && s.kind === "beat" ? "pop" : "hop" });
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
  const tint = [1, 3, 5].map((k) => parseInt(accent.main.slice(k, k + 2), 16));
  const sceneAt = (frame: number) => { const i = at(frame / FPS); return { i, k: frame - Math.round(land[i] * FPS) }; };
  return { stations, seconds, frames: Math.round(seconds * FPS), cues, svgAt, samplesAt, viewAt, tint, sceneAt };
}

type Places = Map<SetName, Awaited<ReturnType<typeof loadSet>>>;
/** One finished frame: the drawing over its set. Several moments averaged, as in a camera's open shutter, when things move fast. */
async function exposure(scene: Scene, places: Places, frame: number, shot?: Uint8Array): Promise<Uint8Array> {
  const moments_ = shot ? [frame] : scene.samplesAt(frame);
  const shots = await Promise.all(moments_.map((x) => renderAsync(scene.svgAt(x), RESVG)));
  const n = shots.length;
  const sum = shot ?? (n > 1 ? new Float32Array(OUT_W * OUT_H * 3) : new Uint8Array(OUT_W * OUT_H * 3));
  if (!shot) for (const x of moments_) {
    const { set, view } = scene.viewAt(x);
    filmSet(sum, places.get(set)!, view, scene.tint, OUT_W, OUT_H);
  }
  const over = shots.map((s) => s.pixels);
  const out = new Uint8Array(OUT_W * OUT_H * 3);
  // The renderer's colours are already multiplied by their opacity.
  for (let i = 0, o = 0; o < out.length; i += 4, o += 3) {
    let r = 0, g = 0, b = 0, a = 0;
    for (const p of over) { r += p[i]; g += p[i + 1]; b += p[i + 2]; a += p[i + 3]; }
    const under = (1 - a / n / 255) / n;
    out[o] = Math.min(255, r / n + sum[o] * under + 0.5);
    out[o + 1] = Math.min(255, g / n + sum[o + 1] * under + 0.5);
    out[o + 2] = Math.min(255, b / n + sum[o + 2] * under + 0.5);
  }
  return out;
}

/** Drawing should take no longer than this: the workflow step it runs in has 5 minutes. */
const BUDGET_MS = 210_000;
const RESVG = { font: { loadSystemFonts: false } } as const;

// The music dips under the voice, and the result sits at the loudness phones and feeds expect.
const FINISH = "loudnorm=I=-15:TP=-1.5:LRA=11,aresample=44100[a]";
const MIX = `[2:a]aresample=44100,highpass=f=70,acompressor=threshold=0.1:ratio=2.5:attack=8:release=120:makeup=1.6,asplit[say][key];[1:a]volume=0.55[m];[m][key]sidechaincompress=threshold=0.03:ratio=5:attack=20:release=350[duck];[say][duck]amix=inputs=2:normalize=0,${FINISH}`;

/** Renders a reel to an H.264/AAC MP4 (9:16, 720×1280, 30 fps) plus a poster image. */
export async function renderReel(spec: ReelSpec, opts: { seed: number; handle?: string; voice?: Voice | null; /** An MP4 for each scene that has one. */ clips?: (Uint8Array | null)[] }): Promise<{ mp4: Uint8Array; poster: Uint8Array; seconds: number }> {
  const scene = await buildScene(spec, { ...opts, filmed: opts.clips?.map(Boolean) });
  const bin = ffmpegPath();
  const names = [...new Set(Array.from({ length: scene.frames }, (_, k) => scene.viewAt(k).set))];
  const places: Places = new Map(await Promise.all(names.map(async (n) => [n, await loadSet(n)] as const)));
  const dir = await mkdtemp(path.join(tmpdir(), "reel-"));
  const clips = new Map<number, Clip>();
  /** The clip's own picture for a frame. Asked for in order. */
  async function shotAt(frame: number) {
    const { i, k } = scene.sceneAt(frame);
    const bytes = opts.clips?.[i];
    if (!bytes) return undefined;
    if (!clips.has(i)) {
      const file = path.join(dir, `c${i}.mp4`);
      await writeFile(file, bytes);
      clips.set(i, openClip(file, OUT_W, OUT_H, FPS));
    }
    return clips.get(i)!.frame(k);
  }
  try {
    const music = path.join(dir, "m.wav");
    const speech = path.join(dir, "s.wav");
    const mp4 = path.join(dir, "v.mp4");
    const png = path.join(dir, "p.png");
    await writeFile(music, soundtrack(scene.stations, scene.seconds, opts.seed, scene.cues));
    if (opts.voice) await writeFile(speech, voiceTrack(scene.stations, scene.seconds, opts.voice));
    const ff = spawn(bin, [
      "-y", "-loglevel", "error",
      "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${OUT_W}x${OUT_H}`, "-r", String(FPS), "-i", "pipe:0", "-i", music, ...(opts.voice ? ["-i", speech] : []),
      // A little film grain: smooth dark gradients show ugly bands without it.
      "-filter_complex", `[0:v]scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,noise=alls=3:allf=t[v];${opts.voice ? MIX : `[1:a]${FINISH}`}`,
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

    const began = Date.now();
    const width = Math.min(4, Math.max(2, availableParallelism()));
    for (let f = 0; f < scene.frames && ff.exitCode === null; f += width) {
      // On a slow machine, 15 drawings a second beats running out of time and having no video.
      const behind = f >= FPS && ((Date.now() - began) / f) * scene.frames > BUDGET_MS;
      const drawn = new Map<number, Promise<Uint8Array>>();
      const shots: (Uint8Array | undefined)[] = [];
      for (let k = 0; k < Math.min(width, scene.frames - f); k++) shots.push(await shotAt(f + k));
      const batch = await Promise.all(Array.from({ length: Math.min(width, scene.frames - f) }, (_, k) => {
        const from = behind ? k - (k % 2) : k;
        if (!drawn.has(from)) drawn.set(from, exposure(scene, places, f + from, shots[from]));
        return drawn.get(from)!;
      }));
      for (const pixels of batch) {
        if (!ff.stdin.write(pixels)) await Promise.race([new Promise((r) => ff.stdin.once("drain", r)), done]);
      }
    }
    ff.stdin.end();
    await done;
    await promisify(execFile)(bin, ["-y", "-loglevel", "error", "-ss", "0.8", "-i", mp4, "-frames:v", "1", png]);
    return { mp4: new Uint8Array(await readFile(mp4)), poster: new Uint8Array(await readFile(png)), seconds: scene.seconds };
  } finally {
    for (const c of clips.values()) c.close();
    await rm(dir, { recursive: true, force: true });
  }
}
