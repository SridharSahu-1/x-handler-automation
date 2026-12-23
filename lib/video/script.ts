import type { ReelSpec } from "../db/schema";

export const FPS = 30;
export const BPM = 120;
/** At 120 BPM a beat is exactly half a second, so every cut can sit on the music. */
export const BEAT = 60 / BPM;
/** X allows 140s without Premium; short loops get watched to the end, which is what gets them shown. */
export const MAX_SECONDS = 30;

export type Station = { kind: "hook" | "beat" | "end"; label?: string; emoji: string; text: string; start: number; end: number };

/** Beats a scene stays up: time to read it on a phone, plus the hero's flight in. */
function beatsFor(text: string, kind: Station["kind"]) {
  const words = text.trim().split(/\s+/).length;
  const seconds = 1.1 + words * 0.3 + (kind === "end" ? 1.2 : 0);
  return Math.max(kind === "beat" ? 4 : 5, Math.ceil(seconds / BEAT));
}

/** Lays the script out on the beat grid: hook → scenes → punchline or takeaway. */
export function timeline(spec: ReelSpec): { stations: Station[]; seconds: number } {
  const raw = [
    { kind: "hook" as const, emoji: spec.hookEmoji, text: spec.hook },
    ...spec.scenes.map((s) => ({ kind: "beat" as const, ...s })),
    { kind: "end" as const, emoji: spec.endEmoji, text: spec.end },
  ];
  let beat = 0;
  const stations = raw.map((r) => {
    const start = beat * BEAT;
    beat += beatsFor(r.text, r.kind);
    return { ...r, start, end: beat * BEAT };
  });
  return { stations, seconds: beat * BEAT };
}

/** Everything the viewer reads, for the critic and the fact-checker. */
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

/** The first emoji in the string (models sometimes send two, or a word). */
export function firstEmoji(s: string, fallback: string): string {
  for (const { segment } of new Intl.Segmenter("en", { granularity: "grapheme" }).segment(s)) if (/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(segment)) return segment;
  return fallback;
}
