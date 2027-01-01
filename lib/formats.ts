/** Research-backed single posts. The bandit learns which of these work per pillar. */
export const CORE_FORMATS = [
  "tip-code", // non-obvious tip with a code card
  "take", // contrarian but defensible opinion
  "story", // short war story with numbers
  "list", // curated list / cheat-sheet people bookmark
  "news", // reaction to fresh dev news
  "question", // open question to the audience
] as const;

/** Other kinds of post, mixed in at the rates in settings.mix (or asked for with /thread, /meme, ...). */
export const EXTRA_FORMATS = [
  "thread", // researched deep-dive, 4-7 connected posts
  "trending", // a take on what's trending on X / in tech news right now
  "meme", // relatable dev humour, with a meme-style card
  "random", // a short standalone thought, no research, no image
  "build", // build in public: what you built/learned, from your own /build notes
] as const;

/** Short vertical videos. They get their own slots in the day's plan, so they aren't part of the mix. */
export const REEL_FORMAT = "reel" as const;

/** A story told over several reels, in AI shots. Only made when asked for (/story). */
export const SERIES_FORMAT = "series" as const;
/** Parts in one story. */
export const PARTS = 3;

export const FORMATS = [...CORE_FORMATS, ...EXTRA_FORMATS, REEL_FORMAT, SERIES_FORMAT] as const;
export type Format = (typeof FORMATS)[number];
export type CoreFormat = (typeof CORE_FORMATS)[number];
export type ExtraFormat = (typeof EXTRA_FORMATS)[number];

export const isFormat = (f: unknown): f is Format => typeof f === "string" && (FORMATS as readonly string[]).includes(f);
export const isCoreFormat = (f: unknown): f is CoreFormat => typeof f === "string" && (CORE_FORMATS as readonly string[]).includes(f);

/** How a reel looks. All of them stay available: you pick one per reel, and settings has the one the daily plan uses. */
export const LOOKS = {
  classic: { name: "✨ Classic", about: "motion graphics and photos, about 5 min" },
  desk: { name: "💻 Cinematic Desk", about: "3D laptop and animated cards · paired device required" },
  sets: { name: "🧸 3D sets", about: "round 3D characters on 3D sets, about 5 min" },
  film: { name: "🎬 3D actors", about: "Mummy, Aarav, Riya and the others act it out, about 15 min" },
  pixel: { name: "👾 Pixel story", about: "a little drawn film: Mummy, Simran, Boss and others, about 5 min" },
} as const;
export type Look = keyof typeof LOOKS;
/** The looks a story in 3 parts can have; the first is used when none was picked. */
export const STORY_LOOKS = ["pixel", "film"] as const satisfies readonly Look[];
export const storyLook = (x: unknown): Look => (STORY_LOOKS.includes(x as (typeof STORY_LOOKS)[number]) ? (x as Look) : "pixel");
/** How long a reel takes, for the message that says it has started. */
export const takes = (format: string | undefined, look?: string): string => (format === SERIES_FORMAT ? (look === "pixel" ? "3-8" : "15-30") : format === REEL_FORMAT ? (look === "desk" ? "5-45" : look === "film" ? "15-30" : "3-8") : "1-3");
export const isLook = (x: unknown): x is Look => typeof x === "string" && Object.hasOwn(LOOKS, x);

/** Formats that come out as a video. */
export const isReel = (f: string | null | undefined) => f === REEL_FORMAT || f === SERIES_FORMAT;

/** Light formats are judged on humour/originality, not on facts and specificity, and skip research. */
export const isLight = (f: string | null | undefined) => f === "meme" || f === "random";

/** Share of daily posts for each extra format; the rest are core research posts. */
export type Mix = Record<ExtraFormat, number>;
export const DEFAULT_MIX: Mix = { thread: 0.1, trending: 0.18, meme: 0.18, random: 0.14, build: 0.08 };

/** Formats casual enough to be written in Hinglish. Tips, lists, threads and news stay in English so they travel globally. */
const HINGLISH_FORMATS = new Set(["meme", "random", "trending", "take", "question", "reel", "series"]);

/**
 * Whether a draft is written in Hinglish. Derived from the draft id (not Math.random) so the
 * rewrite after a failed gate uses the same language as the first attempt.
 */
export function usesHinglish(draftId: number, format: string | null | undefined, share: number): boolean {
  if (!format || !HINGLISH_FORMATS.has(format) || share <= 0) return false;
  const h = ((Math.imul(draftId, 2654435761) >>> 0) % 1000) / 1000;
  return h < share;
}

/** Picks today's format family: an extra format by its share, otherwise null (= core, chosen by the bandit). */
export function pickExtraFormat(mix: Partial<Mix>, r = Math.random()): ExtraFormat | null {
  let acc = 0;
  for (const f of EXTRA_FORMATS) {
    acc += Math.max(0, mix[f] ?? 0);
    if (r < acc) return f;
  }
  return null;
}
