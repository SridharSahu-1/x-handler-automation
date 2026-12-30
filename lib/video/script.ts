import type { ReelSpec } from "../db/schema";
import { ICONS } from "./icons";
import { trackOf } from "./tracks";

export const FPS = 30;
export const BPM = 120;
/** At 120 BPM a beat is exactly half a second, so every cut can sit on the music. */
export const BEAT = 60 / BPM;
/** X allows 140s without Premium; short loops get watched to the end, which is what gets them shown. */
export const MAX_SECONDS = 40;
/** The voice starts just after a scene lands, and the scene holds briefly after it. */
export const VOICE_LEAD = 0.3;
const VOICE_TAIL = 0.4;

export type SpokenLine = { text: string; voice: "female" | "male"; mood?: string; who?: string };
export type Station = { kind: "hook" | "beat" | "end"; label?: string; icon: string; voice: SpokenLine["voice"]; text: string; start: number; end: number; /** When the line is spoken (or, with no voice, read). */ say: { start: number; end: number } };

/** Beats a scene stays up when nobody speaks: time to read it on a phone. */
function beatsFor(text: string, kind: Station["kind"], beat: number) {
  const words = text.trim().split(/\s+/).length;
  const seconds = 1.1 + words * 0.3 + (kind === "end" ? 1.2 : 0);
  return Math.max(kind === "beat" ? 4 : 5, Math.ceil(seconds / beat));
}

/** Lays the script out on the beat grid: hook → scenes → punchline or takeaway. With a voice, scenes last as long as their line. */
export function timeline(spec: ReelSpec, spoken?: number[]): { stations: Station[]; seconds: number; /** Seconds in a beat of this reel's music. */ beat: number } {
  const raw = [
    { kind: "hook" as const, icon: spec.hookIcon, voice: spec.narrator, text: spec.hook },
    ...spec.scenes.map((s) => ({ kind: "beat" as const, label: s.label, icon: s.icon, voice: s.voice, text: s.text })),
    { kind: "end" as const, icon: spec.endIcon, voice: spec.endVoice, text: spec.end },
  ];
  const length = 60 / trackOf(spec.design?.track).bpm;
  let beat = 0;
  const stations = raw.map((r, i) => {
    const start = beat * length;
    const line = spoken?.[i];
    const beats = line === undefined ? beatsFor(r.text, r.kind, length) : Math.max(3, Math.ceil((VOICE_LEAD + line + VOICE_TAIL + (r.kind === "end" ? 1.2 : 0)) / length));
    beat += beats;
    const from = start + (line === undefined ? 0.1 : VOICE_LEAD);
    return { ...r, start, end: beat * length, say: { start: from, end: from + (line ?? beats * length * 0.6) } };
  });
  return { stations, seconds: beat * length, beat: length };
}

/** The script as it's read aloud, one entry per scene. */
export function spokenLines(spec: ReelSpec): SpokenLine[] {
  return [
    { text: spec.hook, voice: spec.narrator, mood: "Hooking a friend in with something surprising" },
    ...spec.scenes.map((s) => ({ text: s.text, voice: s.voice, mood: s.mood, who: s.label })),
    { text: spec.end, voice: spec.endVoice, mood: spec.endMood },
  ];
}

/** Everything the viewer reads and hears, for the critic and the fact-checker. */
export function reelText(spec: ReelSpec): string {
  return [spec.hook, ...spec.scenes.map((s) => `${s.label ? `${s.label}: ` : ""}${s.text}${s.title ? ` [headline: ${s.title}]` : ""}${s.show?.items.length ? (s.show.type === "photo" ? ` [stock photo: ${s.show.items[0]}]` : ` [on screen: ${s.show.items.join(" / ")}]`) : ""}`), spec.end].join("\n");
}

/** Characters that fit in each picture, where that isn't 26. */
const ROOM: Partial<Record<NonNullable<ReelSpec["scenes"][number]["show"]>["type"], number>> = { source: Infinity, photo: Infinity, timeline: 36, checklist: 32, screen: 30, quote: 110 };

/** Problems with a script that need no LLM. */
export function reelProblems(spec: ReelSpec): string[] {
  const out: string[] = [];
  if (spec.hook.length > 60) out.push(`reel hook too long (${spec.hook.length}/60 characters)`);
  if (spec.scenes.length < 2) out.push("reel needs at least 2 scenes");
  spec.scenes.forEach((s, i) => {
    if (s.text.length > 65) out.push(`reel scene ${i + 1} too long to say in one breath (${s.text.length}/65 characters)`);
    if ((s.title?.length ?? 0) > 36) out.push(`reel scene ${i + 1} headline too long (${s.title!.length}/36 characters)`);
    const room = s.show && ROOM[s.show.type] !== undefined ? ROOM[s.show.type]! : 26;
    s.show?.items.forEach((t) => t.length > room && out.push(`reel scene ${i + 1}: on-screen text "${t}" too long (${t.length}/${room} characters)`));
  });
  if (spec.style === "story" && (!spec.hookShot || !spec.endShot || spec.scenes.some((s) => !s.shot))) out.push("story needs `hookShot`, `endShot` and a `shot` for every scene");
  if (spec.end.length > 65) out.push(`reel ending too long (${spec.end.length}/65 characters)`);
  // Spoken lines are said to a friend: nobody says "max_tokens" or "JSON schema" with brackets out loud.
  for (const t of [spec.hook, ...spec.scenes.map((s) => s.text), spec.end]) {
    const code = t.match(/\w+_\w+|\w+\(\)|[{}<>[\]`|]/);
    if (code) out.push(`reel line says code out loud ("${code[0]}"): say it in plain words`);
  }
  const { seconds } = timeline(spec);
  if (seconds > MAX_SECONDS) out.push(`reel too long (${seconds}s, max ${MAX_SECONDS}s): cut words or a scene`);
  return out;
}

export const ICON_NAMES = Object.keys(ICONS);

/** A name from the icon set; models sometimes invent a near miss ("phone-call", "Wallet"). */
export function pickIcon(name: string, fallback: string): string {
  const n = name.trim().toLowerCase().replace(/[\s_]+/g, "-");
  if (ICONS[n]) return n;
  const parts = n.split("-");
  return ICON_NAMES.find((k) => parts.includes(k)) ?? ICON_NAMES.find((k) => k.split("-").some((p) => p.length > 3 && parts.includes(p))) ?? fallback;
}

/** An amount worth showing big ("₹2,000", "40%", "$1.5 billion"), if the line has one. */
export type Stat = { before: string; value: number; decimals: number; after: string };
export function stat(text: string): Stat | null {
  const m = text.match(/([₹$€£])\s?(\d[\d,]*(?:\.\d+)?)(?:\s?(lakh crore|lakh|crore|million|billion|trillion|k|cr|bn)\b)?|(\d[\d,]*(?:\.\d+)?)\s?(%|(?:lakh crore|lakh|crore|million|billion|trillion|x)\b)/i);
  if (!m) return null;
  const digits = (m[2] ?? m[4]).replace(/,/g, "");
  const unit = m[3] ?? m[5] ?? "";
  if (/^x$/i.test(unit) && Number(digits) < 3) return null; // "2x" on its own says nothing
  return { before: m[1] ?? "", value: Number(digits), decimals: digits.split(".")[1]?.length ?? 0, after: unit };
}

/** Which words carry the stress: the ones in `phrase`, when it really is part of the line. */
export function emphasised(words: string[], phrase?: string): Set<number> {
  const plain = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}₹%]/gu, "");
  const want = (phrase ?? "").split(/\s+/).map(plain).filter(Boolean);
  if (!want.length || want.length >= words.length) return new Set();
  const have = words.map(plain);
  const at = have.findIndex((_, i) => want.every((w, k) => have[i + k] === w));
  return new Set(at < 0 ? [] : want.map((_, k) => at + k));
}

/** Splits a line into the few words shown at a time, breaking after punctuation where it can. */
export function captionChunks(text: string): string[][] {
  const out: string[][] = [[]];
  for (const word of text.trim().split(/\s+/)) {
    const cur = out.at(-1)!;
    const full = cur.length >= 4 || (cur.length > 0 && [...cur, word].join(" ").length > 24);
    if (full || (cur.length > 1 && /[,.?!:;…]$/.test(cur.at(-1)!))) out.push([word]);
    else cur.push(word);
  }
  // A single short word never stands alone at the end.
  const last = out.at(-1)!, prev = out.at(-2);
  if (prev && last.length === 1 && last[0].length < 8) {
    if (prev.length > 2) last.unshift(prev.pop()!);
    else { prev.push(...last); out.pop(); }
  }
  return out;
}

/** When each word is said. No model gives timings, so a word's share is its length, counted only over the parts where there's sound. */
export function wordCues(words: string[], say: { start: number; end: number }, loudness?: Float32Array, hop = 1 / FPS): number[] {
  // "₹2,000" is one short word to look at and four to say.
  const weight = words.map((w) => w.length + 2 + 3 * (w.match(/\d/g)?.length ?? 0));
  const total = weight.reduce((a, b) => a + b, 0);
  const voiced: number[] = [];
  loudness?.forEach((v, i) => { if (v > 0.08) voiced.push(i); });
  let run = 0;
  return weight.map((w) => {
    const share = run / total;
    run += w;
    return voiced.length > 4 ? say.start + voiced[Math.floor(share * voiced.length)] * hop : say.start + (say.end - say.start) * share;
  });
}
