import type { ReelDesign, ReelSpec } from "../../db/schema";
import { INK, PAPER, type Accent, type Theme } from "../look";
import type { TRACKS } from "../tracks";
import type { Feel } from "./shapes";

// Everything about a classic reel that isn't its script. Chosen to suit the story, avoiding what the account used last.

export type Palette = { light: string; dark: string; accent: Accent; paper: Theme; ink: Theme };
const palette = (light: string, dark: string, main: string, glow: string, ink = "#17171b", card = "#ffffff", darkCard = "#1a1b20"): Palette => ({
  light, dark, accent: { main, text: "#ffffff", glow },
  paper: { ...PAPER, ink, card },
  ink: { ...INK, card: darkCard },
});
export const PALETTES: Record<string, Palette> = {
  paper: palette("#ecebe5", "#0b0b0d", "#ff6a1f", "#2a2f8f"),
  marigold: palette("#ffd166", "#2b1206", "#d9421c", "#8a3a0a", "#2b1206", "#fff8e6", "#43210f"),
  mint: palette("#cdeedd", "#04231b", "#0a8a5a", "#0f6b52", "#06281e", "#f7fffb", "#0d3a2d"),
  sky: palette("#cfe3ff", "#071533", "#1f5eff", "#1a49a8", "#0a1836", "#f8fbff", "#122550"),
  rose: palette("#ffd3da", "#2d0716", "#d9254f", "#8f1f4b", "#320a19", "#fff7f8", "#471127"),
  grape: palette("#ddd2ff", "#150932", "#6a3df0", "#5a2ab0", "#1b0d3d", "#faf8ff", "#26154f"),
  press: palette("#ffffff", "#101010", "#e0182d", "#3a3a3a", "#0c0c0c", "#f4f4f4", "#222222"),
  clay: palette("#f0d9c4", "#24140d", "#b4481f", "#7a3a1c", "#2a1710", "#fffaf4", "#3a231a"),
  lagoon: palette("#b9ecec", "#032428", "#d6436e", "#0e6f78", "#04282c", "#f5fefe", "#0b3a40"),
};

const OPTIONS = {
  backdrop: ["grid", "dots", "rays", "stripes", "plain"],
  captions: ["marker", "plain", "underline", "pill"],
  titles: ["centre", "left", "tag"],
  opening: ["stage", "poster", "banner"],
  ending: ["stage", "poster", "banner"],
  staging: ["duo", "close", "call", "text"],
  numbers: ["card", "full"],
  photos: ["full", "print"],
  cuts: ["lift", "slide", "push", "zoom"],
} as const;

type TrackName = keyof typeof TRACKS;
const SOUND: Record<Feel, TrackName[]> = {
  funny: ["bazaar", "sneaky", "party", "bounce"], tense: ["suspense", "chase", "sneaky"], curious: ["sneaky", "suspense", "bounce", "bazaar"],
  warm: ["warm", "bazaar", "bounce"], proud: ["proud", "party", "warm"], urgent: ["chase", "suspense", "proud"],
};
const COLOURS: Record<Feel, string[]> = {
  funny: ["marigold", "rose", "sky", "lagoon", "mint", "paper"], tense: ["press", "grape", "clay", "rose", "paper"], curious: ["sky", "grape", "lagoon", "paper", "mint", "marigold"],
  warm: ["clay", "marigold", "rose", "mint", "lagoon"], proud: ["marigold", "mint", "sky", "press", "clay"], urgent: ["press", "rose", "marigold", "grape", "sky"],
};
// Gemini's own voices, by how they come across.
const VOICES: Record<Feel, { female: string[]; male: string[] }> = {
  funny: { female: ["Laomedeia", "Leda", "Sulafat", "Zephyr"], male: ["Puck", "Sadachbia", "Achird", "Zubenelgenubi"] },
  tense: { female: ["Kore", "Gacrux", "Despina"], male: ["Algenib", "Charon", "Orus"] },
  curious: { female: ["Aoede", "Sulafat", "Autonoe", "Leda"], male: ["Achird", "Iapetus", "Zubenelgenubi", "Umbriel"] },
  warm: { female: ["Sulafat", "Vindemiatrix", "Achernar"], male: ["Achird", "Algieba", "Enceladus"] },
  proud: { female: ["Zephyr", "Kore", "Aoede"], male: ["Orus", "Sadaltager", "Alnilam"] },
  urgent: { female: ["Kore", "Zephyr", "Laomedeia"], male: ["Fenrir", "Charon", "Alnilam"] },
};

/** What reels made before designs existed looked like. The accent still came from the draft's number. */
export const FIRST: ReelDesign = { palette: "first", backdrop: "grid", captions: "marker", titles: "centre", opening: "stage", ending: "stage", staging: "duo", numbers: "card", photos: "print", cuts: "lift", track: "bounce", voices: { female: "Sulafat", male: "Achird" } };

/** One of the options that has rested longest; the seed only settles ties. `used` is newest first. */
export function rested<T extends string>(options: readonly T[], used: (string | undefined)[], seed: number): T {
  const ago = (o: T) => { const i = used.indexOf(o); return i < 0 ? Infinity : i; };
  const longest = Math.max(...options.map(ago));
  const best = options.filter((o) => ago(o) === longest);
  return best[(Math.imul(seed + 1, 2654435761) >>> 0) % best.length];
}

/** The design for a new reel. `recent` are the account's last reels, newest first. */
export function designFor(spec: ReelSpec, recent: ReelSpec[], seed: number): ReelDesign {
  const feel = (spec.feel ?? "curious") as Feel;
  const past = recent.map((r) => r.design ?? FIRST);
  const pick = <K extends keyof typeof OPTIONS>(k: K, salt: number, from: readonly string[] = OPTIONS[k]) => rested(from, past.map((d) => d[k]), seed * 7 + salt);
  const opening = pick("opening", 1);
  // Only skits have a staging: a reel that isn't one mustn't use up a turn.
  const skits = recent.filter((r) => r.style === "skit").map((r) => (r.design ?? FIRST).staging);
  return {
    palette: rested(COLOURS[feel] ?? COLOURS.curious, past.map((d) => d.palette), seed),
    backdrop: pick("backdrop", 2), captions: pick("captions", 3), titles: pick("titles", 4),
    opening, ending: pick("ending", 5, OPTIONS.ending.filter((e) => e !== opening)),
    staging: rested(OPTIONS.staging, skits, seed), numbers: spec.shape === "number" ? "full" : pick("numbers", 6), photos: pick("photos", 7), cuts: pick("cuts", 8),
    track: rested(SOUND[feel] ?? SOUND.curious, past.map((d) => d.track), seed),
    voices: {
      female: rested((VOICES[feel] ?? VOICES.curious).female, past.map((d) => d.voices.female), seed),
      male: rested((VOICES[feel] ?? VOICES.curious).male, past.map((d) => d.voices.male), seed),
    },
  };
}

// Four editorial layouts, each with four colour treatments.
const layouts = [
  { opening: "poster", ending: "banner", titles: "left", captions: "underline", backdrop: "plain", cuts: "slide" },
  { opening: "banner", ending: "stage", titles: "tag", captions: "pill", backdrop: "grid", cuts: "push" },
  { opening: "stage", ending: "poster", titles: "centre", captions: "plain", backdrop: "dots", cuts: "lift" },
  { opening: "poster", ending: "stage", titles: "left", captions: "marker", backdrop: "stripes", cuts: "zoom" },
];
export const editions = ["press", "sky", "mint", "clay"].flatMap((_, row) =>
  layouts.map((layout, column) => ({
    ...layout, palette: ["press", "sky", "mint", "clay"][(row + column) % 4],
  }))
);

export function editorialDesign(spec: ReelSpec, recent: ReelSpec[], seed: number, index?: number): ReelDesign {
  const last = recent[0]?.design;
  const previous = editions.findIndex(e => e.palette === last?.palette && e.backdrop === last.backdrop);
  const next = index ?? (previous < 0 ? seed : previous + 1) % editions.length;
  return { ...designFor(spec, recent, seed), ...editions[next], staging: "graphics" };
}
