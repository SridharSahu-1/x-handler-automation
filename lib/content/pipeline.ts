import { and, desc, eq, lt } from "drizzle-orm";
import { db, schema } from "../db";
import { getSettings, type Format } from "../settings";
import { isLight, isCoreFormat, pickExtraFormat, type ExtraFormat } from "../formats";
import { collectTrends, recentUnusedTrends, isHotSource } from "../trends";
import { chooseArm } from "./bandit";
import { buildSourcePack } from "./research";
import { writerContext } from "./voice";
import { writeVariants, rewriteVariant } from "./draft";
import { runGates, sourcesToText } from "./gates";
import { maxSimilarity, recentPostEmbeddings } from "./novelty";
import { renderAsset } from "../assets/render";
import { storePng } from "../assets/store";
import type { Variant, SourceRef, AssetSpec } from "../db/schema";
import { tweetLength, MAX_TWEET } from "./length";
import { log } from "../log";

export type TopicPlan = {
  pillar: string;
  format: Format;
  topic: string;
  trendId: number | null;
  url: string | null;
  /** Build a source pack from the web (default: when there's a trend or a link). */
  research?: boolean;
};

/** Everyday dev situations for memes and random thoughts when no news item fits. */
export const EVERYDAY_THEMES = [
  "estimates vs how long it actually took", "code review comments", "naming things", "flaky tests", "deploying on Friday",
  "legacy code nobody understands", "meetings that could have been a message", "documentation", "CSS centering and layout",
  "regex", "dependency upgrades", "the bug that only happens in prod", "AI coding agents confidently doing the wrong thing",
  "debugging at 2am", "TODO comments from years ago", "works on my machine", "merge conflicts", "a 'quick' refactor",
  "reading your own old code", "on-call alerts", "tabs vs spaces style arguments", "timezones and dates", "caching bugs",
] as const;

const pick = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)];

/**
 * Picks what to write about. With no format given, the mix in settings decides between a thread,
 * a trending take, a meme, a random thought, or (most days) a research post where the bandit picks
 * pillar × format among pillars with fresh material.
 */
export async function planTopic(opts: { forceTopic?: string; format?: Format } = {}): Promise<TopicPlan> {
  const s = await getSettings();
  const extra: ExtraFormat | null = opts.format
    ? (["thread", "trending", "meme", "random"].includes(opts.format) ? (opts.format as ExtraFormat) : null)
    : opts.forceTopic ? null : pickExtraFormat(s.mix);
  if (opts.forceTopic) {
    const { pillar, format } = chooseArm(s.bandit, s.pillars);
    const f = opts.format ?? format;
    const url = opts.forceTopic.match(/https?:\/\/[^\s)]+/)?.[0] ?? null;
    return { pillar, format: f, topic: opts.forceTopic, trendId: null, url, research: f !== "random" };
  }
  if (extra === "random") {
    return { pillar: pick(s.pillars), format: "random", topic: `Anything a sharp dev would think about today. One idea to start from if nothing better comes: ${pick(EVERYDAY_THEMES)}`, trendId: null, url: null };
  }
  let trends = await recentUnusedTrends(20);
  if (trends.length < 5) {
    await collectTrends(s.pillars);
    trends = await recentUnusedTrends(20);
  }
  const fromTrend = async (t: (typeof trends)[number], format: Format): Promise<TopicPlan> => {
    await db().update(schema.trends).set({ usedAt: new Date() }).where(eq(schema.trends.id, t.id));
    return { pillar: t.pillar ?? pick(s.pillars), format, topic: t.title, trendId: t.id, url: t.url };
  };
  if (extra === "trending") {
    // What's trending on X / in mainstream tech news first, else the hottest dev story.
    const hot = trends.find((t) => isHotSource(t.source)) ?? trends[0];
    if (hot) return fromTrend(hot, "trending");
  }
  if (extra === "thread") {
    // Threads need substance: the best-scored fresh story with a readable article.
    if (trends[0]) return fromTrend(trends[0], "thread");
    return { pillar: pick(s.pillars), format: "thread", topic: `A specific, currently debated ${pick(s.pillars)} topic developers are discussing this month`, trendId: null, url: null };
  }
  if (extra === "meme") {
    // Half the memes riff on today's news (topical humour travels further), half on timeless dev pain.
    if (trends[0] && Math.random() < 0.5) return fromTrend(trends[0], "meme");
    return { pillar: pick(s.pillars), format: "meme", topic: pick(EVERYDAY_THEMES), trendId: null, url: null };
  }
  const [last] = await db().select().from(schema.drafts).where(eq(schema.drafts.status, "posted")).orderBy(desc(schema.drafts.id)).limit(1);
  // Trending topics first: evergreen pillars only get a turn when nothing fresh fits any pillar.
  const available = new Set(trends.map((t) => t.pillar ?? "").filter((p) => s.pillars.includes(p)));
  if (!available.size) for (const p of s.pillars) available.add(p);
  const arm = chooseArm(s.bandit, s.pillars, { avoidFormat: last?.format, availablePillars: available });
  const pillar = arm.pillar;
  const format: Format = isCoreFormat(opts.format) ? opts.format : arm.format;
  const trend = trends.find((t) => t.pillar === pillar);
  if (trend) return fromTrend(trend, format);
  // Evergreen: the writer picks a concrete sub-topic from the author's own notes.
  return { pillar, format, topic: `A specific, currently debated ${pillar} topic developers are discussing this month`, trendId: null, url: null };
}

// Drafting is split into stages so each fits in one workflow step (Vercel caps a step at 5 min)
// and a free-tier rate limit only retries the stage that hit it.
const STALE_MS = 30 * 60_000;

async function loadDraft(id: number) {
  const [d] = await db().select().from(schema.drafts).where(eq(schema.drafts.id, id));
  if (!d) throw new Error(`draft ${id} not found`);
  return d;
}

async function draftContext(d: { sources: SourceRef[]; format: string | null; personal: boolean }) {
  const s = await getSettings();
  return { sourcesText: sourcesToText(d.sources), voice: await writerContext(d.personal), bannedPhrases: s.bannedPhrases, format: (d.format ?? "take") as Format, personal: d.personal };
}

/** Stage 1: research + 3 unreviewed variants. Returns the draft id and how many variants to review. */
export async function startDraft(plan: TopicPlan, kind: "daily" | "manual" | "intro" = "daily") {
  // Drafts whose run died mid-way never reach a failed state on their own.
  await db()
    .update(schema.drafts)
    .set({ status: "failed", error: "Interrupted before it finished.", updatedAt: new Date() })
    .where(and(eq(schema.drafts.status, "generating"), lt(schema.drafts.updatedAt, new Date(Date.now() - STALE_MS))));
  // Most posts are professional takes on the topic; only an occasional one may use the author's own work.
  const personal = !isLight(plan.format) && Math.random() < (await getSettings()).personalShare;
  const [draft] = await db()
    .insert(schema.drafts)
    .values({ kind, pillar: plan.pillar, format: plan.format, topic: plan.topic, trendId: plan.trendId, status: "generating", personal })
    .returning();
  try {
    const voice = await writerContext(personal);
    // Random thoughts need no research; trends always do, even when their link is an X search page.
    // The intro is about the author, from their own notes: nothing to search for.
    const research = kind !== "intro" && plan.format !== "random" && (plan.research ?? (plan.trendId !== null || !!plan.url));
    // A trend is about today: search the last 2 days so the story behind it comes first.
    const pack = research ? await buildSourcePack({ title: plan.topic, url: plan.url }, { days: plan.format === "trending" ? 2 : 7 }) : [];
    // Bodies are kept (already trimmed by buildSourcePack) so later stages can fact-check without re-fetching.
    const sources: SourceRef[] = pack.map(({ title, url, excerpt, body }) => ({ title, url, excerpt, body }));
    const recentTexts = (await db().select({ text: schema.posts.text }).from(schema.posts).orderBy(desc(schema.posts.id)).limit(10)).map((r) => r.text);
    const variants = await writeVariants({ voice, pillar: plan.pillar, format: plan.format, topic: plan.topic, sourcesText: sourcesToText(sources), avoid: recentTexts, personal });
    await db().update(schema.drafts).set({ variants, sources, updatedAt: new Date() }).where(eq(schema.drafts.id, draft.id));
    return { draftId: draft.id, count: variants.length };
  } catch (e) {
    await failDraft(draft.id, e);
    throw e;
  }
}

const BULLET = /^\s*(?:[-→•*]|->)\s/;

/**
 * Free models often overshoot 280 even after a rewrite. Structured posts can lose their last
 * bullet (or trailing line) without losing the point; the hook line always stays.
 */
export function fitToLength(text: string): string {
  let lines = text.split("\n");
  while (tweetLength(lines.join("\n").trim()) > MAX_TWEET) {
    const content = lines.map((l, i) => ({ l, i })).filter(({ l }) => l.trim());
    if (content.length <= 1) break;
    const bullets = content.filter(({ l, i }) => i > 0 && BULLET.test(l));
    const drop = bullets.length > 1 ? bullets[bullets.length - 1].i : content[content.length - 1].i;
    lines = lines.filter((_, i) => i !== drop);
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** Stage 2 (once per variant): quality gates with up to 2 rewrites, then the novelty check. */
export async function reviewVariant(draftId: number, index: number) {
  const d = await loadDraft(draftId);
  let v = d.variants[index];
  if (!v || v.scores || v.problems) return; // already reviewed (step replay)
  const ctx = await draftContext(d);
  // Rewrites are the expensive part on free tiers: at most 2, and none once the step's
  // time budget (Vercel stops a step at 5 min) is mostly used.
  const started = Date.now();
  let gate = await runGates(v, ctx);
  for (let attempt = 0; !gate.pass && attempt < 2 && Date.now() - started < 150_000; attempt++) {
    v = await rewriteVariant(v, gate.problems, ctx);
    gate = await runGates(v, ctx);
  }
  if (!gate.pass && gate.problems.every((p) => /^(post \d+: )?too long/.test(p))) {
    const fitted = { ...v, text: fitToLength(v.text), ...(v.thread ? { thread: v.thread.map(fitToLength) } : {}) };
    if (JSON.stringify(fitted) !== JSON.stringify(v)) {
      v = fitted;
      gate = await runGates(v, ctx);
    }
  }
  const novelty = await maxSimilarity(v.text, await recentPostEmbeddings());
  const problems = [...gate.problems];
  if (novelty.similarity > 0.9) problems.push(`too similar to a recent post (${novelty.similarity.toFixed(2)})`);
  const variants = [...(await loadDraft(draftId)).variants];
  variants[index] = { ...v, scores: gate.scores, problems };
  await db().update(schema.drafts).set({ variants, updatedAt: new Date() }).where(eq(schema.drafts.id, draftId));
}

const domainOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return undefined;
  }
};

/**
 * No post goes out as bare text: without a writer asset, the post itself becomes a headline card
 * (first line as the title, the next lines as points).
 */
export function fallbackAsset(text: string, kicker: string, sourceUrl?: string): AssetSpec {
  const lines = text.split("\n").map((l) => l.replace(/^[-→>•*]\s*/, "").trim()).filter(Boolean);
  const sentences = lines.length > 1 ? lines : text.split(/(?<=[.!?])\s+/).filter(Boolean);
  const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
  return {
    kind: "headline",
    kicker: clip(kicker, 40),
    title: clip(sentences[0] ?? text, 90),
    points: sentences.slice(1, 4).map((s) => clip(s, 70)),
    source: sourceUrl ? domainOf(sourceUrl) : undefined,
  };
}

/**
 * Adds the source link where the settings say (end of post when it fits in 280, else the first reply).
 * Threads keep the hook link-free (links cut reach): the link goes on the last post, or after it.
 */
export function withSourceLink(v: Variant, url: string | undefined, placement: "none" | "post" | "reply"): Variant {
  if (!url || placement === "none" || v.text.includes(url) || v.selfReply?.includes(url) || v.thread?.some((t) => t.includes(url))) return v;
  if (v.thread?.length) {
    const last = `${v.thread.at(-1)}\n\n${url}`;
    if (placement === "post" && tweetLength(last) <= MAX_TWEET) return { ...v, thread: [...v.thread.slice(0, -1), last] };
    return { ...v, selfReply: v.selfReply ? `${v.selfReply}\n\n${url}` : url };
  }
  const inPost = `${v.text}\n\n${url}`;
  if (placement === "post" && tweetLength(inPost) <= MAX_TWEET) return { ...v, text: inPost };
  return { ...v, selfReply: v.selfReply ? `${v.selfReply}\n\n${url}` : url };
}

/** Stage 3: best variant first, source link, images, hand over for approval. */
export async function finishDraft(draftId: number) {
  const d = await loadDraft(draftId);
  const s = await getSettings();
  // Best first: passing variants, then by critic score.
  const rank = (v: Variant) => (v.problems?.length ? 0 : 100) + (v.scores ? v.scores.human + v.scores.value + v.scores.specificity - v.scores.reportRisk : 0);
  // Jokes and one-liners don't cite sources: a link would kill the joke and the reach.
  const source = isLight(d.format) ? undefined : d.sources[0]?.url;
  const variants = [...d.variants].sort((a, b) => rank(b) - rank(a)).map((v) => {
    const linked = withSourceLink(v, source, s.linkPlacement);
    // With links off, a self-reply that is only there to carry a link goes too.
    if (s.linkPlacement === "none" && linked.selfReply && /https?:\/\//.test(linked.selfReply)) delete linked.selfReply;
    // Random thoughts go out as plain text on purpose; everything else gets an image.
    const asset = linked.asset ?? (d.format === "random" || d.format === "meme" ? null : fallbackAsset(v.text, d.pillar ?? "dev", source));
    if (asset?.kind === "headline" && !asset.source && source) asset.source = domainOf(source);
    return { ...linked, asset };
  });
  for (const v of variants) {
    if (!v.asset || v.assetUrl) continue;
    try {
      v.assetUrl = await storePng(await renderAsset(v.asset), `draft-${draftId}`);
    } catch (e) {
      await log("assets", `render failed: ${e instanceof Error ? e.message : e}`, { level: "warn" });
      v.assetUrl = null;
    }
  }
  await db()
    .update(schema.drafts)
    .set({ variants, chosen: 0, assetUrl: variants[0]?.assetUrl ?? null, status: "pending", updatedAt: new Date() })
    .where(eq(schema.drafts.id, draftId));
  return draftId;
}

export async function failDraft(draftId: number, e: unknown) {
  // Drizzle puts the whole query and its params in the message, and the real reason in `cause`.
  const msg = e instanceof Error ? (e.cause instanceof Error ? `${e.message.split("\nparams:")[0]}: ${e.cause.message}` : e.message) : String(e);
  await db().update(schema.drafts).set({ status: "failed", error: msg, updatedAt: new Date() }).where(eq(schema.drafts.id, draftId));
}

/** All stages in one go, for callers outside a workflow (scripts, tests). */
export async function buildDraft(plan: TopicPlan, kind: "daily" | "manual" | "intro" = "daily"): Promise<number> {
  const { draftId, count } = await startDraft(plan, kind);
  try {
    for (let i = 0; i < count; i++) await reviewVariant(draftId, i);
    return await finishDraft(draftId);
  } catch (e) {
    await failDraft(draftId, e);
    throw e;
  }
}
