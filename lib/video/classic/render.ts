import type { ReelSpec } from "../../db/schema";
import { beatFrame } from "../astra-motion.mjs";
import { castOf, ROLES, type Role } from "../cast";
import { ACCENTS, INK, PAPER, type Theme } from "../look";
import { dress, fromRole, type Person } from "./people";
import { FIRST, PALETTES, type Palette } from "./design";
import { captionChunks, emphasised, FPS, stat, timeline, wordCues } from "../script";
import type { Photos } from "./photos";
import { prepareShow } from "./prepare";
import { layout, outline } from "../type";
import { envelope, type Voice } from "../voice";
import { sceneFrom, type Scene } from "./frames";
import { encode } from "./encode";
export type { Scene } from "./frames";

export async function prepareScene(spec: ReelSpec, opts: { seed: number; handle?: string; voice?: Voice | null; photos?: Photos }) {
  const { voice } = opts;
  const { stations, seconds, beat } = timeline(spec, voice?.lines.map((l) => l.length / voice.rate));
  const design = spec.design ?? FIRST;
  const palette: Palette = PALETTES[design.palette] ?? { ...PALETTES.paper, paper: PAPER, ink: INK, accent: ACCENTS[opts.seed % ACCENTS.length] };
  const { paper: LIGHT, ink: DARK } = palette;
  const bpm = Math.round(60 / beat);
  const graphics = spec.design?.staging === "graphics";
  const skit = !graphics && spec.style === "skit";
  const { cast, speaker } = castOf(spec);
  // Whoever the script describes is drawn from that description; the rest look like what they're called. Someone who
  // isn't a person (an AI, a bank) has no face: they get their icon.
  const drawn = new Map((spec.people ?? []).map((p, k) => [p.label.trim().toLowerCase(), dress(p, opts.seed, k)]));
  const looks = cast.map((c, k): Person | null => drawn.get(c.label?.trim().toLowerCase() ?? "") ?? ((ROLES as readonly string[]).includes(c.look) ? fromRole(c.look as Role, c.label ?? c.look, spec.scenes.find((x) => x.label === c.label)?.voice ?? "male", opts.seed, k) : null));
  const presenter = skit ? looks[0] : !graphics && spec.presenter === "person" ? ([...drawn.values()][0] ?? null) : null;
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

  return { spec, seed: opts.seed, stations, seconds, beat, design, palette, skit, cast, speaker, looks, presenter,
    staging, last, land, loud: loud?.map(l => Array.from(l)), dark: themes.map(th => th === DARK),
    scenes: scenes.map(s => ({ ...s, strong: [...s.strong] })), handle };
}
export type Plan = Awaited<ReturnType<typeof prepareScene>>;

export async function buildScene(spec: ReelSpec, opts: { seed: number; handle?: string; voice?: Voice | null; photos?: Photos }): Promise<Scene> {
  return sceneFrom(await prepareScene(spec, opts));
}

export async function renderReel(spec: ReelSpec, opts: { seed: number; handle?: string; voice?: Voice | null; photos?: Photos }): Promise<{ mp4: Uint8Array; poster: Uint8Array; seconds: number }> {
  return encode(await buildScene(spec, opts), spec, opts);
}
