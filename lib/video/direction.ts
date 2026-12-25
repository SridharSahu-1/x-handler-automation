import { z } from "zod";
import type { ReelSpec } from "../db/schema";
import { llmObject } from "../llm";
import { log } from "../log";
import { spokenLines } from "./script";

// A story's script says who speaks and what happens. The 3D characters need more: what each of them does with
// their hands and face on every line, and on which word. tools/film/cast/direct.py plays these names.

export const ACTS = ["tell", "point", "me", "ask", "accuse", "refuse", "chop", "shrug", "plead", "shock", "thumbs-up", "heart", "show-phone", "knock"] as const;
export const FEELS = ["joy", "laugh", "warm", "panic", "shock", "confused", "angry", "sad", "plead", "sly", "smug", "ohno"] as const;
export type Act = (typeof ACTS)[number];
export type Feel = (typeof FEELS)[number];
/** The two bodies on set: every woman moves like "mummy", every man like "son". */
export type Side = "mummy" | "son";
export type Beat = { who: Side; act: Act; feel: Feel; /** The listener's face. */ react: Feel; /** Where in the line the stressed word falls, 0-1. */ hit: number };
export type Screen = { app: string; lines: string[] };
export type Direction = { cast: Record<Side, string>; beats: Beat[]; screens: Partial<Record<Side, Screen>> };

const WOMEN = ["riya", "naina", "simran"], MEN = ["aarav", "kabir", "dev"];
const pickOne = (names: string[], label: string) => names[[...label].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % names.length];

/** Who plays whom: always the same face for the same name, so a story keeps its people from part to part. Null when it isn't one woman and one man. */
export function castFilm(spec: ReelSpec): Record<Side, string> | null {
  const names = (voice: string) => [...new Set(spec.scenes.filter((s) => s.voice === voice).map((s) => s.label?.trim().toLowerCase() ?? ""))];
  const her = names("female"), him = names("male");
  if (her.length !== 1 || him.length !== 1 || !her[0] || !him[0] || [her[0], him[0]].some((n) => /\b(ai|robot|phone|bank|app|laptop|google|alexa|siri|chatgpt|papa|dad|father|dada|nana|dadaji|grandpa)\b/.test(n))) return null;
  const known = (all: string[], n: string) => all.find((x) => n.includes(x));
  return {
    mummy: /mummy|mumma|mom|maa\b|mother|aunt|dadi|nani|saas|\bma\b/.test(her[0]) ? "mummy_fair" : known(WOMEN, her[0]) ?? pickOne(WOMEN, her[0]),
    son: known(MEN, him[0]) ?? (/^(me|main|beta|son|bhai|brother)$/.test(him[0]) ? "aarav" : /dev|engineer|coder|tech|boss|manager|hr/.test(him[0]) ? "dev" : pickOne(MEN, him[0])),
  };
}

const schema = z.object({
  lines: z.array(z.strictObject({
    act: z.enum(ACTS), feel: z.enum(FEELS).describe("the speaker's face"), react: z.enum(FEELS).describe("the listener's face, once they get it"),
    stress: z.string().describe("the one word the gesture lands on, copied exactly from the line"),
  })).describe("one per line, same order"),
  screen: z.strictObject({ app: z.string().describe("name at the top of the screen, max 16 characters"), lines: z.array(z.string()).describe("1-3 short messages, max 28 characters each; the first is the big one") }).nullable().describe("what is on the phone, when someone shows one; else null"),
});

const plain = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}₹%]/gu, "");
/** How far into the line a word is said, by letters. */
export function hitOf(line: string, word: string): number {
  const words = line.trim().split(/\s+/), want = plain(word.trim().split(/\s+/)[0] ?? "");
  const at = want ? words.findIndex((w) => plain(w) === want) : -1;
  if (at < 0) return 0.45;
  const size = (ws: string[]) => ws.reduce((n, w) => n + plain(w).length + 1, 0);
  return Math.min(0.92, Math.max(0.1, size(words.slice(0, at)) / size(words)));
}

const GUESS: [RegExp, Act, Feel, Feel][] = [
  [/shock|surpris|stun|gasp/i, "shock", "shock", "confused"], [/angr|furious|stern|annoy|explod/i, "accuse", "angry", "ohno"], [/panic|scared|nervous|worri|caught/i, "refuse", "panic", "sly"],
  [/plead|beg|request|desperate/i, "plead", "plead", "smug"], [/confus|puzzl|unsure/i, "shrug", "confused", "sly"], [/sad|hurt|cry|disappoint/i, "tell", "sad", "sad"],
  [/smug|proud|victor/i, "me", "smug", "confused"], [/sly|sarcas|teas|suspicio/i, "point", "sly", "ohno"], [/laugh|amus|giggl/i, "tell", "laugh", "laugh"], [/happ|excit|joy|relie/i, "thumbs-up", "joy", "joy"],
];

/** What the script itself says, for when no model answers. */
function guess(mood: string | undefined, act: string | undefined, i: number): Omit<Beat, "who"> {
  const g = GUESS.find(([re]) => re.test(mood ?? ""));
  const own = ACTS.find((a) => a === act);
  return { act: own ?? g?.[1] ?? (["tell", "point", "ask"] as const)[i % 3], feel: g?.[2] ?? (own === "shock" || own === "knock" ? "shock" : own === "accuse" ? "angry" : "warm"), react: g?.[3] ?? "confused", hit: 0.45 };
}

/** Tells the characters what to do. Null when this story can't be cast; a model that doesn't answer only makes the acting plainer. */
export async function direct(spec: ReelSpec): Promise<Direction | null> {
  const cast = castFilm(spec);
  if (!cast) return null;
  const lines = spokenLines(spec), last = lines.length - 1;
  const name = (voice: string) => spec.scenes.find((s) => s.voice === voice)!.label!;
  const seen = [spec.hookShot, ...spec.scenes.map((s) => s.shot), spec.endShot], acts = [spec.hookAct, ...spec.scenes.map((s) => s.act), spec.endAct];
  let beats: Beat[] = lines.map((l, i) => ({ who: l.voice === "female" ? "mummy" : "son", ...guess(i ? l.mood : undefined, acts[i], i) }));
  let screen: Screen | null = null;
  try {
    const r = await llmObject({
      schema, temperature: 0.4,
      system: "You direct short 3D animated comedy scenes for Indian viewers, like a Pixar acting coach. Big clear faces, one gesture per line, on the word that matters. The listener always reacts.",
      prompt: `Two people stand next to each other in a living room: ${name("female")} (woman) and ${name("male")} (man). Direct every line.

ACTS (the speaker's hands): tell = open palm, plain talking; point = one finger up, "listen" or a clever remark; me = hand to own chest; ask = palm out, "give me" or a question; accuse = points at the other person; refuse = waves "no"; chop = hand comes down hard, a final word; shrug = both palms up, "no idea"; plead = both hands begging; shock = hand to the cheek; thumbs-up; heart = hand on heart, sincere; show-phone = holds up a phone, only when the line is about something on it, at most once in the scene; knock = someone is at the door and both turn to it, only when the line or the shot says so.
FACES: joy, laugh, warm (soft smile), panic, shock, confused, angry, sad, plead (puppy eyes), sly (knowing half smile), smug, ohno (caught, teeth showing).

Vary the acts: never the same one twice in a row. The face shows what they feel, not what they say: a lie is "ohno" or "panic", teasing is "sly". Let the feeling change through the scene, and let the listener's face be the joke when it can.

LINES:
${lines.map((l, i) => `${i + 1}. ${name(l.voice)}: "${l.text}"${l.mood && i ? ` (${l.mood})` : ""}${seen[i] ? ` [we see: ${seen[i]}]` : ""}`).join("\n")}

If someone shows a phone, \`screen\` is what is on it, in simple Hinglish, true to the script: never a real person's name, never a fact the script doesn't have.`,
    });
    if (r.lines.length !== lines.length) throw new Error(`${r.lines.length} directions for ${lines.length} lines`);
    beats = r.lines.map((b, i) => ({ who: beats[i].who, act: b.act, feel: b.feel, react: b.react, hit: hitOf(lines[i].text, b.stress) }));
    screen = r.screen;
  } catch (e) {
    await log("film", `directing from the script alone: ${(e instanceof Error ? e.message : String(e)).slice(0, 200)}`, { level: "warn" });
  }
  // One phone in the scene, and a knock only means something where the story stops or turns.
  let shown = false;
  beats = beats.map((b, i) => {
    const again = b.act === "show-phone" && shown;
    shown ||= b.act === "show-phone";
    return again || (b.act === "knock" && i < last - 1) || (i > 0 && b.act === beats[i - 1].act && b.act !== "tell") ? { ...b, act: b.act === "tell" ? "point" : "tell" } : b;
  });
  const holder = beats.find((b) => b.act === "show-phone")?.who;
  const texts = screen?.lines.map((t) => t.trim().slice(0, 40)).filter(Boolean).slice(0, 3) ?? [];
  return { cast, beats, screens: holder ? { [holder]: { app: screen?.app.trim().slice(0, 18) || "Messages", lines: texts.length ? texts : ["Yeh dekho!"] } } : {} };
}
