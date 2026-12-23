import type { ReelSpec } from "../db/schema";
import { ICONS } from "./icons";

export const FPS = 30;
export const BPM = 120;
/** At 120 BPM a beat is exactly half a second, so every cut can sit on the music. */
export const BEAT = 60 / BPM;
/** X allows 140s without Premium; short loops get watched to the end, which is what gets them shown. */
export const MAX_SECONDS = 30;
/** The voice starts just after a scene lands, and the scene holds briefly after it. */
export const VOICE_LEAD = 0.3;
const VOICE_TAIL = 0.4;

export type SpokenLine = { text: string; voice: "female" | "male"; mood?: string; who?: string };
export type Station = { kind: "hook" | "beat" | "end"; label?: string; icon: string; voice: SpokenLine["voice"]; text: string; start: number; end: number; /** When the line is spoken (or, with no voice, read). */ say: { start: number; end: number } };

/** Beats a scene stays up when nobody speaks: time to read it on a phone. */
function beatsFor(text: string, kind: Station["kind"]) {
  const words = text.trim().split(/\s+/).length;
  const seconds = 1.1 + words * 0.3 + (kind === "end" ? 1.2 : 0);
  return Math.max(kind === "beat" ? 4 : 5, Math.ceil(seconds / BEAT));
}

/** Lays the script out on the beat grid: hook → scenes → punchline or takeaway. With a voice, scenes last as long as their line. */
export function timeline(spec: ReelSpec, spoken?: number[]): { stations: Station[]; seconds: number } {
  const raw = [
    { kind: "hook" as const, icon: spec.hookIcon, voice: spec.narrator, text: spec.hook },
    ...spec.scenes.map((s) => ({ kind: "beat" as const, label: s.label, icon: s.icon, voice: s.voice, text: s.text })),
    { kind: "end" as const, icon: spec.endIcon, voice: spec.endVoice, text: spec.end },
  ];
  let beat = 0;
  const stations = raw.map((r, i) => {
    const start = beat * BEAT;
    const line = spoken?.[i];
    const beats = line === undefined ? beatsFor(r.text, r.kind) : Math.max(3, Math.ceil((VOICE_LEAD + line + VOICE_TAIL + (r.kind === "end" ? 1.2 : 0)) / BEAT));
    beat += beats;
    const from = start + (line === undefined ? 0.1 : VOICE_LEAD);
    return { ...r, start, end: beat * BEAT, say: { start: from, end: from + (line ?? beats * BEAT * 0.6) } };
  });
  return { stations, seconds: beat * BEAT };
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
  return [spec.hook, ...spec.scenes.map((s) => (s.label ? `${s.label}: ${s.text}` : s.text)), spec.end].join("\n");
}

/** Problems with a script that need no LLM. */
export function reelProblems(spec: ReelSpec): string[] {
  const out: string[] = [];
  if (spec.hook.length > 70) out.push(`reel hook too long (${spec.hook.length}/70 characters)`);
  if (spec.scenes.length < 2) out.push("reel needs at least 2 scenes");
  spec.scenes.forEach((s, i) => {
    if (s.text.length > 90) out.push(`reel scene ${i + 1} too long (${s.text.length}/90 characters)`);
  });
  if (spec.end.length > 80) out.push(`reel ending too long (${spec.end.length}/80 characters)`);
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
export function stat(text: string): { before: string; value: number; decimals: number; after: string } | null {
  const m = text.match(/([₹$€£])\s?(\d[\d,]*(?:\.\d+)?)(?:\s?(lakh crore|lakh|crore|million|billion|trillion|k|cr|bn)\b)?|(\d[\d,]*(?:\.\d+)?)\s?(%|(?:lakh crore|lakh|crore|million|billion|trillion|x)\b)/i);
  if (!m) return null;
  const digits = (m[2] ?? m[4]).replace(/,/g, "");
  const unit = m[3] ?? m[5] ?? "";
  return { before: m[1] ?? "", value: Number(digits), decimals: digits.split(".")[1]?.length ?? 0, after: unit };
}
