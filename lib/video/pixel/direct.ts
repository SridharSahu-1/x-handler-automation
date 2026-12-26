import { z } from "zod";
import type { ReelSpec } from "../../db/schema";
import { llmObject } from "../../llm";
import { log } from "../../log";
import { hitOf } from "../direction";
import { spokenLines } from "../script";
import { ACTS, FEELS, type Act, type Feel } from "./acts";
import type { Direction, PixelBeat } from "./board";
import { castOne, person, type Who } from "./cast";
import { PLACE_NAMES, PLACES, type PlaceName } from "./places";

// Turns a script into a film plan: who plays it, where, what everyone does and feels on every line, and how it ends.
// A model chooses from what the drawings can really do; without one, the script's own words decide.

const schema = z.object({
  apart: z.boolean().describe("true only when the two are talking on the phone from different places"),
  night: z.boolean(),
  mood: z.enum(["warm", "funny", "tense"]).describe("the music"),
  walkIn: z.boolean().describe("the first speaker walks into the scene while saying the opening"),
  closing: z.enum(["hug", "laugh", "leave", "stare"]).describe("the picture after the last line: hug (warm reunion or making up), laugh (both), leave (whoever spoke last walks off), stare (a silent look at the camera, for a punchline that hurts)"),
  lines: z.array(z.strictObject({
    place: z.enum(PLACE_NAMES).describe("where the speaker is"),
    act: z.enum(ACTS), feel: z.enum(FEELS).describe("the speaker's face"), react: z.enum(FEELS).describe("the listener's face, once they get it"),
    stress: z.string().describe("the one word the gesture lands on, copied exactly from the line"),
    card: z.string().nullable().describe("only when time has passed or the place changes: a few words like 'Agle din' or 'Raat ko 2 baje', max 16 characters; else null"),
  })).describe("one per line, same order"),
  screen: z.strictObject({ app: z.string().describe("name at the top of the screen, max 16 characters"), lines: z.array(z.string()).describe("1-3 short messages, max 28 characters each; the first is the big one") }).nullable().describe("what is on the phone, when a line uses phone or show-phone; else null"),
});

const MOODS: [RegExp, Act, Feel, Feel][] = [
  [/shock|surpris|stun|gasp/i, "shock", "shock", "confused"], [/angr|furious|stern|annoy|explod/i, "accuse", "angry", "ohno"], [/panic|scared|nervous|worri|caught/i, "refuse", "panic", "sly"],
  [/plead|beg|request|desperate/i, "plead", "plead", "smug"], [/confus|puzzl|unsure/i, "shrug", "confused", "sly"], [/cry|tear|sob|emotional/i, "wipe", "cry", "warm"], [/sad|hurt|disappoint|quiet|soft/i, "tell", "sad", "warm"],
  [/smug|proud|victor/i, "me", "smug", "confused"], [/sly|sarcas|teas|suspicio|deadpan|flat/i, "point", "sly", "ohno"], [/laugh|amus|giggl/i, "tell", "laugh", "laugh"], [/bored|tired|sleepy/i, "facepalm", "bored", "confused"], [/happ|excit|joy|relie/i, "thumbs-up", "joy", "joy"], [/love|warm|kind|gentle/i, "heart", "warm", "warm"],
];
const WHERE: [RegExp, PlaceName][] = [
  [/office|boss|manager|meeting|\bhr\b|deadline|salary|appraisal|client|laptop|code|bug/i, "office"], [/chai|tea|samosa|stall|tapri|bhaiya|udhaar|udhar/i, "stall"], [/khana|cook|kitchen|adrak|daal|dal\b|roti|maggi|fridge/i, "kitchen"],
  [/auto|road|traffic|street|scooty|bike|petrol|dukaan|shop/i, "street"], [/sleep|raat|neend|2 baje|alarm|bed/i, "bedroom"],
];

/** The two people, by the names and voices in the script; the opening's voice stands on the left. Null when nobody in it has a face. */
export function castPair(spec: ReelSpec): { cast: [Who, Who]; who: (0 | 1)[] } | null {
  const lines = spokenLines(spec), named = spec.scenes.filter((s) => s.label?.trim());
  if (!named.length || named.some((s) => /^(ai|robot|chatgpt|gpt|claude|gemini|google|alexa|siri|bank|app|phone|laptop|server|computer|website|internet)$/i.test(s.label!.trim()))) return null;
  const keys = [...new Set(named.map((s) => s.label!.trim().toLowerCase()))].slice(0, 2), voiceOf = (k: string) => named.find((s) => s.label!.trim().toLowerCase() === k)!.voice;
  const one = castOne(keys[0], voiceOf(keys[0]));
  // Someone talking alone still needs a person to talk to.
  const two = keys[1] ? castOne(keys[1], voiceOf(keys[1]), one) : castOne("", voiceOf(keys[0]) === "female" ? "male" : "female", one);
  const byName = (label?: string) => keys.indexOf(label?.trim().toLowerCase() ?? "");
  const byVoice = (v: "female" | "male", near: number) => (keys[1] && voiceOf(keys[0]) === voiceOf(keys[1]) ? near : person(one).sex === v ? 0 : 1);
  const who = lines.map((l, i) => {
    const k = byName(l.who);
    if (k >= 0) return k as 0 | 1;
    // The opening and the ending name nobody: their voice says who it is, or it is the other one's turn.
    const next = i ? byName(lines[i - 1]?.who) : byName(lines[1]?.who);
    return byVoice(l.voice, next === 0 ? 1 : 0) as 0 | 1;
  });
  return who[0] ? { cast: [two, one], who: who.map((w) => (w ? 0 : 1)) } : { cast: [one, two], who };
}

/** What the script itself says, for when no model answers. */
function guess(spec: ReelSpec, who: (0 | 1)[]): Direction["beats"] {
  const lines = spokenLines(spec), all = lines.map((l) => l.text).join(" "), place = WHERE.find(([re]) => re.test(all))?.[1] ?? "home";
  return lines.map((l, i) => {
    const m = i ? MOODS.find(([re]) => re.test(l.mood ?? "")) : undefined;
    return { who: who[i], act: m?.[1] ?? (["tell", "point", "ask"] as const)[i % 3], feel: m?.[2] ?? "warm", react: m?.[3] ?? "confused", hit: 0.45, place };
  });
}

export async function directPixels(spec: ReelSpec): Promise<Direction | null> {
  const pair = castPair(spec);
  if (!pair) return null;
  const lines = spokenLines(spec), { cast, who } = pair, name = (w: 0 | 1) => person(cast[w]).name;
  const seen = [spec.hookShot, ...spec.scenes.map((s) => s.shot), spec.endShot];
  let beats = guess(spec, who), rest: Omit<Direction, "cast" | "beats"> = { apart: false, night: false, mood: "funny", walkIn: true, closing: "stare", screen: null };
  try {
    const r = await llmObject({
      schema, temperature: 0.5,
      system: "You direct short pixel-art story films for Indian viewers: big clear faces, one gesture per line on the word that matters, and a listener whose face is half the joke. You only ask for what the animators can draw.",
      prompt: `Two people: ${cast.map((w, i) => `${name(i as 0 | 1)} (${person(w).about})`).join(" and ")}. Direct every line.

PLACES: ${Object.entries(PLACES).map(([k, p]) => `${k} = ${p.about}`).join("; ")}. Choose where this story would really happen. Stay in one place unless the story moves on in time; at most 2 changes. When \`apart\`, each person keeps one place of their own, different from the other's.
ACTS (the speaker's hands): tell = open hand, plain talking; point = one finger up; me = hand on own chest; ask = palm out to the other; accuse = points at the other; refuse = waves "no" with both hands; chop = hand comes down hard, a final word; shrug = both palms up; plead = hands joined; shock = both hands on the cheeks; thumbs-up; heart = both hands on the heart; facepalm; think = finger on the chin; wave = hello or bye; wipe = wipes a tear; phone = reads their own phone, then speaks; show-phone = turns their phone to the other; call = phone at the ear (every line when \`apart\`, unless their hands do something more important); sip = drinks chai, then speaks (kitchen, home, stall); type = at a laptop (office, bedroom); knock = hears a knock and turns to it.
FACES: joy, laugh, warm (soft smile), panic, shock, confused, angry, sad (watery eyes), cry (tears run), plead (puppy eyes), sly (knowing half smile), smug, ohno (caught), bored.

Never the same act twice in a row, except call. One phone screen in the whole story at most, only when what is written there matters. The face shows what they feel, not what they say: a lie is "ohno", teasing is "sly". Let the feeling grow through the story and turn at the end. A hug only when they really make up or meet again.

LINES:
${lines.map((l, i) => `${i + 1}. ${name(who[i])}: "${l.text}"${l.mood && i ? ` (${l.mood})` : ""}${seen[i] ? ` [the writer imagines: ${seen[i]}]` : ""}`).join("\n")}

\`screen\` is in simple Hinglish, true to the script: never a real person's name, never a fact the script doesn't have.`,
    });
    if (r.lines.length !== lines.length) throw new Error(`${r.lines.length} directions for ${lines.length} lines`);
    beats = r.lines.map((b, i) => ({ who: who[i], act: b.act, feel: b.feel, react: b.react, hit: hitOf(lines[i].text, b.stress), place: b.place, ...(b.card?.trim() ? { card: b.card.trim().slice(0, 20) } : {}) }));
    const texts = r.screen?.lines.map((t) => t.trim().slice(0, 40)).filter(Boolean).slice(0, 3) ?? [];
    rest = { apart: r.apart, night: r.night, mood: r.mood, walkIn: r.walkIn, closing: r.closing, screen: r.screen && texts.length ? { app: r.screen.app.trim().slice(0, 18) || "Messages", lines: texts } : null };
  } catch (e) {
    await log("pixel", `directing from the script alone: ${(e instanceof Error ? e.message : String(e)).slice(0, 200)}`, { level: "warn" });
  }
  return tidy({ ...rest, cast, beats });
}

const SIP: PlaceName[] = ["kitchen", "home", "stall"], TYPE: PlaceName[] = ["office", "bedroom"];
/** Makes a plan the drawings can keep: no act twice in a row, props only where they belong, places that don't jump about. */
export function tidy(d: Direction): Direction {
  const own = ([0, 1] as const).map((w) => d.beats.find((b) => b.who === w)?.place);
  const apart = d.apart && !!own[0] && !!own[1] && own[0] !== own[1];
  let moves = 0, sips = 0, shown = false;
  const beats: PixelBeat[] = [];
  d.beats.forEach((b0, i) => {
    const b = { ...b0 }, prev = beats[i - 1];
    if (apart) { b.place = own[b.who]!; delete b.card; }
    else if (prev && b.place !== prev.place && ++moves > 2) { b.place = prev.place; delete b.card; }
    if (!i || prev?.place === b.place && !b.card) delete b.card;
    if (b.act === "sip" && (!SIP.includes(b.place) || sips++)) b.act = "tell";
    if (b.act === "type" && !TYPE.includes(b.place)) b.act = "tell";
    if (b.act === "call" && !apart) b.act = "phone";
    if ((b.act === "phone" || b.act === "show-phone")) { if (shown) b.act = "tell"; shown = true; }
    if (prev && b.act === prev.act && b.act !== "call") b.act = b.act === "tell" ? "point" : b.act === "point" ? "me" : "tell";
    beats.push(b);
  });
  const uses = beats.some((b) => b.act === "phone" || b.act === "show-phone");
  return { ...d, apart, beats, walkIn: d.walkIn && !apart, screen: uses ? d.screen : null };
}
