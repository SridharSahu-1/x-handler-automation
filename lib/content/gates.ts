import { z } from "zod";
import { llmObject } from "../llm";
import { slopViolations } from "./rules";
import { tweetLength, MAX_TWEET } from "./length";
import { codeProblems } from "./codecheck";
import type { GateScores, Variant, SourceRef } from "../db/schema";
import { isLight, isReel } from "../formats";
import { reelProblems, reelText } from "../video/script";

const criticSchema = z.object({
  human: z.number().min(0).max(10).describe("10 = indistinguishable from a sharp human dev; 0 = obvious AI"),
  originality: z.number().min(0).max(10).describe("10 = an angle or line nobody else posting about this would write; 0 = the generic take everyone posts"),
  specificity: z.number().min(0).max(10).describe("concrete names/numbers/versions vs vague"),
  value: z.number().min(0).max(10).describe("would a dev save, share or reply to this"),
  reportRisk: z.number().min(0).max(10).describe("chance it reads as rage-bait, punching down, or spam"),
  personal: z.number().min(0).max(10).describe("how much it reveals the author's PRIVATE life (family, health, relationships, employer, salary, job hunt, where they live); universal relatable moments ('me when the build passes', Indian Mummy/relatives jokes everyone shares) are 0"),
  humor: z.number().min(0).max(10).describe("how funny it is to its audience (Indian Twitter for memes, developers for dev jokes); 0 = not funny or not trying to be"),
  professional: z.number().min(0).max(10).describe("credibility: 10 = the author clearly knows their stuff and nothing here is careless, wrong or embarrassing; casual tone, slang, Hinglish and jokes do NOT lower this"),
  smug: z.number().min(0).max(10).describe("10 = reads like a know-it-all: lecturing, correcting people, 'everyone is wrong but me', always a counter-take; 0 = warm, humble or just fun"),
  fresh: z.number().min(0).max(10).describe("how current it feels: 10 = about something happening this week; 7 = a timeless everyday situation with a new twist; 3 = a joke format or observation everyone has seen many times; 0 = a dead meme or catchphrase from an earlier year"),
  notes: z.string().describe("the single most important fix, specific and short"),
});

export async function critique(text: string, format?: string | null, now?: string): Promise<GateScores> {
  const kind = format === "thread" ? "THREAD (posts separated by ---)" : format === "meme" ? "GENERAL INDIAN MEME POST, not a coding joke (judge it as humour for Indian Twitter)" : format === "random" ? "SHORT STANDALONE THOUGHT" : format === "series" ? "STORY VIDEO, one part of three: its caption, then every line said in it (judge it as a small drama for Indian Instagram: do you need to know what happens next? An open ending is right in parts 1 and 2)" : format === "reel" ? "SHORT VIDEO: its caption, then every line shown on screen (judge a skit as a funny scene for Indian Twitter, an explainer as clear news)" : "POST";
  return llmObject({
    prefer: "groq", // a different model family than the writer catches its tics
    schema: criticSchema,
    system:
      "You are a senior engineer who has spent 10 years on Indian and global dev Twitter, with zero patience for AI-written posts, LinkedIn-style thought leadership, generic takes and engagement bait. You like posts that sound like a real person: funny, warm, honest, sometimes excited, sometimes in Hinglish. Casual tone, lowercase, slang and Hinglish are normal for this audience and are NOT unprofessional. Score harshly; 7+ should be rare.",
    prompt: `${kind}:\n"""${text}"""\n\n${now ? `${now}\n\n` : ""}Score it.`,
    temperature: 0.2,
  });
}

const factSchema = z.object({
  unsupported: z.array(z.string()).describe("factual claims (names, numbers, versions, dates, features) NOT supported by the sources or author notes"),
});

export async function unsupportedClaims(text: string, sourcesText: string, voice: string, force = false): Promise<string[]> {
  if (!force && !/\d|v\d|released|launch|announc|ships?|added|supports?/i.test(text)) return [];
  const { unsupported } = await llmObject({
    prefer: "groq",
    schema: factSchema,
    system: "You are a strict fact checker. Opinions, jokes and obvious exaggeration are fine; flag factual claims (especially about real people: what they did, said or are accused of) that are not backed by the provided material.",
    prompt: `SOURCES:\n${sourcesText.slice(0, 8000)}\n\nAUTHOR NOTES:\n${voice.slice(0, 3000)}\n\nPOST:\n"""${text}"""`,
    temperature: 0,
  });
  return unsupported;
}

export type GateResult = { pass: boolean; problems: string[]; scores?: GateScores };

/** Every post that goes out for this variant: the main post, then thread follow-ups. */
export const variantPosts = (v: Variant) => [v.text, ...(v.thread ?? [])];

/** What's written on the card or in the reel. For memes and reels that IS the joke, so it's judged with the post. */
export function assetText(v: Variant): string {
  if (v.asset?.kind === "reel") return reelText(v.asset);
  if (v.asset?.kind === "meme") return [v.asset.title, ...v.asset.panels.map((p) => `${p.label}: ${p.text}`)].filter(Boolean).join("\n");
  return "";
}

/** Problems that need no LLM: length, slop, slang, links, structure, code. */
export function cheapProblems(v: Variant, ctx: { bannedPhrases: string[]; format?: string | null }): string[] {
  const problems: string[] = [];
  const posts = variantPosts(v);
  const label = (i: number) => (posts.length > 1 ? `post ${i + 1}: ` : "");
  posts.forEach((t, i) => {
    const len = tweetLength(t);
    if (len > MAX_TWEET) problems.push(`${label(i)}too long: ${len}/280`);
    if (!t.trim()) problems.push(`${label(i)}empty post`);
  });
  const all = [...posts, assetText(v)].filter(Boolean).join("\n\n");
  const slop = slopViolations(all, ctx.bannedPhrases);
  if (slop.length) problems.push(`AI-sounding: ${slop.join(", ")}`);
  // A natural "ngl" is human; a pile of slang is a teenager impression.
  const slang = all.match(/\b(af|lol|lmao|ngl|fr|tbh|bruh|fam)\b/gi) ?? [];
  if (slang.length > 2) problems.push(`too much slang (${slang.slice(0, 4).join(", ")}): one casual word is enough`);
  if (/https?:\/\//.test(all)) problems.push("link in the post (move it to selfReply)");
  // Structure is what makes a post readable on X; a long single block reads like a comment, not a post.
  if (!isLight(ctx.format) && !v.text.includes("\n") && v.text.length > 140) problems.push("one flat block: split into a hook line, 2-4 short lines, and a takeaway line");
  if (ctx.format === "thread" && (v.thread?.length ?? 0) < 2) problems.push("not a thread: add 3-6 follow-up posts");
  if (ctx.format === "meme" && v.asset?.kind !== "meme") problems.push("meme post needs a meme asset (approve, versus or dialogue)");
  if (isReel(ctx.format)) {
    if (v.asset?.kind !== "reel") problems.push("reel post needs a reel asset (skit or explainer)");
    else problems.push(...reelProblems(v.asset));
  }
  if (v.selfReply && tweetLength(v.selfReply) > MAX_TWEET) problems.push("selfReply too long");
  if (v.asset?.kind === "code") {
    const errs = codeProblems(v.asset.language, v.asset.code);
    if (errs.length) problems.push(`code snippet doesn't compile: ${errs.slice(0, 2).join("; ")}`);
    if (v.asset.code.split("\n").length > 16) problems.push("code snippet too long (max 16 lines)");
  }
  return problems;
}

/** All quality gates for one variant. Cheap deterministic checks run first. */
export async function runGates(
  v: Variant,
  ctx: { sourcesText: string; voice: string; bannedPhrases: string[]; personal?: boolean; format?: string | null; now?: string },
): Promise<GateResult> {
  const problems = cheapProblems(v, ctx);
  if (problems.length) return { pass: false, problems };

  const card = assetText(v);
  const all = variantPosts(v).join("\n---\n") + (card ? `\n\n[${v.asset?.kind === "reel" ? "THE VIDEO, scene by scene" : "TEXT ON THE MEME CARD"}]\n${card}` : "");
  // Jokes about a real moment (a CEO's scandal, a celebrity's remark) are where made-up "facts" hurt most:
  // always fact-check them against the news they came from.
  const topical = !!ctx.sourcesText.trim() && (ctx.format === "meme" || ctx.format === "trending" || isReel(ctx.format));
  const unsupported = await unsupportedClaims(all, ctx.sourcesText, ctx.voice, topical);
  if (unsupported.length) problems.push(`unsupported claims: ${unsupported.join("; ")}`);

  const scores = await critique(all, ctx.format, ctx.now);
  // A skit is a joke; an explainer is news and has to be specific.
  const skit = v.asset?.kind === "reel" && v.asset.style === "skit";
  const light = isLight(ctx.format) || skit || ctx.format === "series";
  if (scores.human < 7) problems.push(`sounds AI-written (${scores.human}/10): ${scores.notes}`);
  if ((scores.originality ?? 10) < 6) problems.push(`generic angle (${scores.originality}/10): ${scores.notes}`);
  // Jokes and one-liners aren't meant to carry versions and numbers; they have to be funny or sharp instead.
  if (!light && scores.specificity < 6) problems.push(`too vague (${scores.specificity}/10): ${scores.notes}`);
  if ((ctx.format === "meme" || skit) && (scores.humor ?? 0) < 5) problems.push(`not funny enough (${scores.humor ?? 0}/10): ${scores.notes}`);
  if ((light || ctx.format === "trending") && (scores.fresh ?? 10) < 5) problems.push(`stale joke (freshness ${scores.fresh}/10): people have seen this one. Tie it to something from RIGHT NOW or find a new twist`);
  if ((scores.professional ?? 10) < 5) problems.push(`careless or not credible (${scores.professional}/10): ${scores.notes}`);
  if ((scores.smug ?? 0) >= 6) problems.push(`sounds like a know-it-all (${scores.smug}/10): make it warmer, funnier or more curious, not a correction`);
  if (scores.reportRisk > 3) problems.push(`report risk ${scores.reportRisk}/10: ${scores.notes}`);
  if (!ctx.personal && (scores.personal ?? 0) >= 4) problems.push(`too personal (${scores.personal}/10): make it about the topic, not the author`);
  return { pass: problems.length === 0, problems, scores };
}

export function sourcesToText(sources: (SourceRef & { body?: string })[]) {
  return sources.map((s, i) => `[${i + 1}] ${s.title} (${s.url})\n${s.body ?? s.excerpt ?? ""}`).join("\n\n---\n\n");
}
