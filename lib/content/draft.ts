import { HOSTS } from "../video/cast";
import { z } from "zod";
import { llmObject } from "../llm";
import { WRITER_SYSTEM, FORMAT_GUIDES, PERSONAL_NOTE, SHAPE_NOTES, DESI_BRIEF, HINGLISH_NOTE } from "./prompts";
import type { Format } from "../settings";
import { isReel } from "../formats";
import { FEELS, isShape, type Shape } from "../video/classic/shapes";
import { CLASSIC_SHAPE_NOTE, classicGuide } from "./classic-guide";
import type { Variant, AssetSpec, ReelPerson, ReelShow, ReelSpec } from "../db/schema";
import { ICON_NAMES, pickIcon } from "../video/script";

// Strict JSON modes (Groq, Gemini) need every key required, closed objects and no tuples, so optional
// fields are nullable and table rows are objects; toVariant() maps them back to AssetSpec.
const act = z.enum(["show-phone", "accuse", "shrug", "plead", "shock", "knock"]).nullable().describe("story: the closest match for what the speaker does in the shot (knock: someone at the door, both turn to it); null when nothing fits and in every other style");
const reelSchema = z.strictObject({
    kind: z.literal("reel"),
    style: z.enum(["skit", "explainer", "story"]),
    hook: z.string().describe("first caption on screen, max 55 chars"),
    hookIcon: z.string().describe(`one icon name from this list, for every icon field: ${ICON_NAMES.join(", ")}`),
    host: z.enum(HOSTS).describe("the character that presents the reel: the thing the story is ABOUT"),
    hookEmphasis: z.string().describe("the 1-3 words of the hook to stress, copied exactly"),
    narrator: z.enum(["female", "male"]).describe("voice that reads the hook"),
    scenes: z.array(z.strictObject({ label: z.string().nullable().describe("who is speaking (skit); null for explainer"), icon: z.string().describe("icon name for what this line is about"), text: z.string(), voice: z.enum(["female", "male"]), mood: z.string().describe("how it is said, 2-6 words, e.g. 'shocked, voice rising'"), show: z.strictObject({ type: z.enum(["icon", "source", "photo", "cards", "flow", "chat", "terminal", "alerts", "versus", "chart-up", "chart-down"]), items: z.array(z.string()).describe("0-3 short on-screen texts, max 22 chars each; [] for icon; photo (only when asked for): one plain English search phrase"), tone: z.enum(["good", "bad", "neutral"]) }), title: z.string().nullable().describe("explainer: headline above the picture, 2-5 words, max 32 chars; null in a skit"), emphasis: z.string().nullable().describe("the 1-2 words of `title` to stress, copied exactly"), shot: z.string().nullable().describe("story: what we see happening, one action, in English; null in every other style"), act })).describe("skit: 3 to 5 scenes; story: 4 or 5; explainer: 4 to 6"),
    end: z.string().describe("the twist or takeaway, max 65 chars"),
    endIcon: z.string().describe("icon name"),
    endVoice: z.enum(["female", "male"]),
    endEmphasis: z.string().describe("the 1-3 words of the ending to stress, copied exactly"),
    hookShot: z.string().nullable().describe("story: what we see during the hook; null in every other style"),
    endShot: z.string().nullable().describe("story: what we see during the ending; null in every other style"),
    hookAct: act,
    endAct: act,
    endMood: z.string().describe("how the ending is said, 2-6 words"),
  });
const assetSchema = z.union([
  z.strictObject({ kind: z.literal("code"), language: z.string(), code: z.string(), title: z.string().nullable() }),
  z.strictObject({ kind: z.literal("list"), title: z.string(), items: z.array(z.string()).describe("3 to 8 items") }),
  z.strictObject({
    kind: z.literal("compare"),
    title: z.string(),
    left: z.string(),
    right: z.string(),
    rows: z.array(z.strictObject({ aspect: z.string(), left: z.string(), right: z.string() })).describe("2 to 7 rows"),
  }),
  z.strictObject({
    kind: z.literal("headline"),
    kicker: z.string().describe("2-4 word label, e.g. the benchmark, product or event name"),
    title: z.string().describe("the big stat or claim, max 60 chars"),
    points: z.array(z.string()).describe("2 or 3 key facts from the sources, max 50 chars each"),
  }),
  z.strictObject({
    kind: z.literal("meme"),
    layout: z.enum(["approve", "versus", "dialogue"]),
    title: z.string().nullable().describe("optional caption above the panels, max 50 chars"),
    panels: z.array(z.strictObject({ label: z.string(), text: z.string() })).describe("approve/versus: exactly 2 panels; dialogue: 3-5 lines"),
  }),
  reelSchema,
  z.null(), // inside the union: .nullable() would nest anyOf, which Groq rejects
]);

const variantSchema = z.object({
  text: z.string().describe("the post itself (a thread's first post), <= 250 chars, no links (the source link is added automatically)"),
  thread: z.array(z.string()).describe("threads only: the follow-up posts in order, each <= 260 chars; [] for every other format"),
  selfReply: z.string().nullable().describe("null unless one extra detail genuinely adds value; never a link"),
  asset: assetSchema.describe("image content, or null if the post is stronger as plain text"),
});

type RawVariant = z.infer<typeof variantSchema>;

/** What only the classic look asks for. Kept out of the other looks' schema: a small model fills in whatever it is shown. */
const classicSchema = (open: Shape[]) => {
  const scene = reelSchema.shape.scenes.element;
  const show = scene.shape.show;
  return variantSchema.extend({
    asset: reelSchema.extend({
      shape: z.enum(open as [Shape, ...Shape[]]).describe("how the story is told"),
      style: z.enum(["skit", "explainer"]),
      feel: z.enum(FEELS),
      presenter: z.enum(["person", "none"]),
      people: z.array(z.strictObject({
        label: z.string(), voice: z.enum(["female", "male"]), age: z.enum(["child", "young", "adult", "elder"]),
        hair: z.enum(["short", "spiky", "curly", "bald", "parted", "long", "bun", "ponytail"]),
        wears: z.enum(["tshirt", "shirt", "kurta", "saree", "suit", "uniform", "hoodie"]),
        extra: z.enum(["none", "glasses", "sunglasses", "moustache", "beard", "cap", "helmet", "turban", "headphones", "bindi"]),
      })).describe("0 to 2 people, as `presenter` says"),
      scenes: z.array(scene.extend({ show: show.extend({
        type: z.enum(["icon", "photo", "giant", "map", "timeline", "split", "screen", "quote", "bars", "checklist", "source", "cards", "flow", "chat", "terminal", "alerts", "versus", "chart-up", "chart-down"]),
        items: z.array(z.string()).describe("0-4 short on-screen texts, as the guide says for each type"),
      }) })).describe("skit: 3 to 5 scenes; every other shape: 4 to 6"),
    }),
  });
};
type RawClassic = z.infer<ReturnType<typeof classicSchema>>["asset"];

/** The classic look's own fields, when the writer filled them in. */
function classicParts(a: Partial<RawClassic>, voices: ReelSpec["scenes"]): Partial<ReelSpec> {
  if (!isShape(a.shape)) return {};
  let people: ReelPerson[] = (a.people ?? []).filter((p) => p.label.trim()).slice(0, 2).map((p) => ({ ...p, label: decode(p.label).trim().slice(0, 18) }));
  if (a.shape === "skit") {
    // Each speaks in the voice their lines have. Someone who has no line isn't in the scene.
    const same = (x?: string, y?: string) => x?.trim().toLowerCase() === y?.trim().toLowerCase();
    people = people.flatMap((p) => { const line = voices.find((s) => same(s.label, p.label)); return line ? [{ ...p, voice: line.voice }] : []; });
  } else people = a.presenter === "person" ? people.slice(0, 1) : [];
  const presenter = a.presenter === "person" && !people.length ? (a.shape === "skit" ? "person" : "none") : a.presenter;
  return { shape: a.shape, feel: a.feel, presenter, people };
}

/** Falls back to the plain icon when a picture lacks the words it needs. */
function toShow(show: ReelShow | undefined): { show?: ReelShow } {
  if (!show || show.type === "icon") return {};
  const items = show.items.map((t) => decode(t).trim()).filter(Boolean).slice(0, { flow: 4, timeline: 4, bars: 4, checklist: 4, screen: 4, map: 2, split: 2, quote: 2, giant: 1 }[show.type as string] ?? 3);
  const needs = { source: 0, photo: 1, cards: 2, flow: 2, chat: 2, terminal: 1, alerts: 1, versus: 2, "chart-up": 0, "chart-down": 0, giant: 1, map: 1, timeline: 2, split: 2, screen: 2, quote: 1, bars: 2, checklist: 2 }[show.type];
  return items.length < needs ? {} : { show: { type: show.type, items, tone: show.tone } };
}

function toAsset(a: RawVariant["asset"], format?: Format): AssetSpec | null {
  if (!a) return null;
  if (a.kind === "code") return { kind: "code", language: a.language, code: a.code, ...(a.title ? { title: a.title } : {}) };
  if (a.kind === "headline") return a.points.length ? { kind: "headline", kicker: a.kicker, title: a.title, points: a.points.slice(0, 3) } : null;
  if (a.kind === "list") return a.items.length >= 3 ? { kind: "list", title: a.title, items: a.items.slice(0, 8) } : null;
  if (a.kind === "reel") {
    // A story needs AI shots, so it is only ever made when it was asked for.
    const shape = (a as Partial<RawClassic>).shape;
    const style = format === "series" ? "story" : shape ? (shape === "skit" ? "skit" : "explainer") : a.style === "story" ? "skit" : a.style;
    const seen = (s?: string | null) => (style === "story" && s?.trim() ? decode(s).trim().slice(0, 300) : undefined);
    const scenes = a.scenes.filter((x) => x.text.trim()).slice(0, 6).map((x) => ({ ...(x.label?.trim() ? { label: decode(x.label).trim() } : {}), icon: pickIcon(x.icon, "chat-circle-dots"), text: decode(x.text).trim(), voice: x.voice, mood: x.mood.trim().slice(0, 80), ...toShow(x.show), ...(seen(x.shot) ? { shot: seen(x.shot) } : {}), ...(style === "story" && x.act ? { act: x.act } : {}), ...(style === "explainer" && x.title?.trim() ? { title: decode(x.title).trim(), ...(x.emphasis?.trim() ? { emphasis: decode(x.emphasis).trim() } : {}) } : {}) }));
    return { kind: "reel", style, ...classicParts(a as Partial<RawClassic>, scenes), ...(seen(a.hookShot) ? { hookShot: seen(a.hookShot) } : {}), ...(seen(a.endShot) ? { endShot: seen(a.endShot) } : {}), ...(style === "story" && a.hookAct ? { hookAct: a.hookAct } : {}), ...(style === "story" && a.endAct ? { endAct: a.endAct } : {}), hook: decode(a.hook).trim(), hookIcon: pickIcon(a.hookIcon, "sparkle"), host: a.host, hookEmphasis: decode(a.hookEmphasis).trim(), narrator: a.narrator, scenes, end: decode(a.end).trim(), endIcon: pickIcon(a.endIcon, "smiley-wink"), endVoice: a.endVoice, endMood: a.endMood.trim().slice(0, 80), endEmphasis: decode(a.endEmphasis).trim() };
  }
  if (a.kind === "meme") {
    const panels = a.panels.filter((p) => p.text.trim()).slice(0, a.layout === "dialogue" ? 5 : 2).map((p) => ({ label: decode(p.label).trim(), text: decode(p.text).trim() }));
    if (panels.length < 2) return null;
    return { kind: "meme", layout: a.layout, panels, ...(a.title ? { title: decode(a.title).trim() } : {}) };
  }
  if (a.rows.length < 2) return null;
  return { ...a, rows: a.rows.slice(0, 7).map((r) => [r.aspect, r.left, r.right] as [string, string, string]) };
}

// Models sometimes echo escaped text from web sources, even double-escaped ("-&amp;gt;").
const decodeOnce = (s: string) =>
  s.replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
const decode = (s: string) => decodeOnce(decodeOnce(s));

// Missing space after a comma ("springboot,express") copied from the author's casual samples; numbers like 1,000 stay.
const tidy = (s: string) => decode(s).replace(/,(?=[A-Za-z])/g, ", ").trim();

export function toVariant(v: Omit<RawVariant, "thread"> & { thread?: string[] }, format?: Format): Variant {
  // Only threads keep follow-ups: a stray one on a single post would never be published.
  const thread = format === "thread" ? (v.thread ?? []).map(tidy).filter(Boolean).slice(0, 7) : [];
  return {
    text: tidy(v.text),
    ...(thread.length ? { thread } : {}),
    ...(v.selfReply ? { selfReply: decode(v.selfReply).trim() } : {}),
    asset: format === "random" ? null : toAsset(v.asset, format),
  };
}

const guideOf = (format: Format, shapes?: Shape[]) => (shapes ? classicGuide(shapes) : FORMAT_GUIDES[format]);
const notesOf = (format: Format, shapes?: Shape[]) => (shapes ? CLASSIC_SHAPE_NOTE : SHAPE_NOTES[format]);

export const variantsSchema = z.object({ variants: z.array(variantSchema).describe("exactly the number of variants asked for") });

const ASSET_RULE =
  "Every variant needs an image asset, the one that fits best: code (tip-code, real snippet), list (cheat-sheets), compare (X vs Y), headline (the key stat/claim + 2-3 facts; the default for news and takes). Asset facts must come from the sources.";

const writerSystem = (hinglish?: boolean) => `${WRITER_SYSTEM}\n\n${DESI_BRIEF}${hinglish ? `\n\n${HINGLISH_NOTE}` : ""}`;

export async function writeVariants(input: {
  voice: string;
  pillar: string;
  format: Format;
  topic: string;
  sourcesText: string;
  avoid: string[];
  personal?: boolean;
  hinglish?: boolean;
  /** Today's date and what people are talking about (rightNow). */
  now?: string;
  /** Classic reels: the ways of telling a story this account hasn't used lately. */
  shapes?: Shape[];
}): Promise<Variant[]> {
  // Threads are 4-7 posts each: two variants keep the output inside free-tier token budgets.
  // Reels too: only one gets rendered, and so a third script would mostly burn free quota.
  const n = input.format === "thread" || isReel(input.format) ? 2 : 3;
  const { variants } = await llmObject({
    schema: input.shapes ? (z.object({ variants: z.array(classicSchema(input.shapes)).describe("exactly the number of variants asked for") }) as unknown as typeof variantsSchema) : variantsSchema,
    system: writerSystem(input.hinglish),
    temperature: 0.9,
    prompt: `${input.voice ? `${input.voice}\n` : ""}${input.personal ? `\n${PERSONAL_NOTE}\n` : ""}
PILLAR: ${input.pillar}
FORMAT: ${input.format} — ${guideOf(input.format, input.shapes)}
TOPIC: ${input.topic}
${input.now ? `\n${input.now}\n` : ""}
SOURCE PACK (only facts from here or the author notes):
${input.sourcesText.slice(0, 8000)}

RECENT POSTS (don't repeat these angles):
${input.avoid.map((a) => `- ${a}`).join("\n") || "- none yet"}

Write ${n} genuinely different variants (different hooks/angles, not rephrasings), each shaped as the FORMAT says. ${notesOf(input.format, input.shapes) ?? ASSET_RULE}`,
  });
  if (!variants.length) throw new Error("writer returned no variants");
  return variants.slice(0, n).map((v) => toVariant(v, input.format));
}

export async function rewriteVariant(v: Variant, problems: string[], ctx: { voice: string; sourcesText: string; format: Format; personal?: boolean; hinglish?: boolean; now?: string; shapes?: Shape[] }) {
  const had = v.asset?.kind === "reel" ? v.asset.shape : undefined;
  // A rewrite may keep its shape: only a new script has to pick a rested one.
  const shapes = ctx.shapes && [...new Set([...(isShape(had) ? [had] : []), ...ctx.shapes])];
  const { variant } = await llmObject({
    schema: shapes ? (z.object({ variant: classicSchema(shapes) }) as unknown as z.ZodObject<{ variant: typeof variantSchema }>) : z.object({ variant: variantSchema }),
    system: writerSystem(ctx.hinglish),
    temperature: 0.7,
    prompt: `${ctx.voice}

SOURCE PACK:
${ctx.sourcesText.slice(0, 8000)}

FORMAT: ${ctx.format} — ${guideOf(ctx.format, shapes)}
${ctx.personal ? `\n${PERSONAL_NOTE}\n` : ""}${ctx.now ? `\n${ctx.now}\n` : ""}
This draft failed review:
"""${v.text}"""
${v.thread?.length ? `Thread follow-ups:\n${v.thread.map((t, i) => `${i + 2}. ${t}`).join("\n")}` : ""}
${v.asset ? `Asset: ${JSON.stringify(v.asset)}` : ""}

Problems to fix:
${problems.map((p) => `- ${p}`).join("\n")}

Rewrite it so every problem is fixed while keeping the core idea${ctx.format === "thread" ? " and the thread shape" : ""}. ${notesOf(ctx.format, shapes) ?? ""} Return the rewritten variant.`,
  });
  return toVariant(variant, ctx.format);
}
