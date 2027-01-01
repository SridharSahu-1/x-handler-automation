import { createHash } from "node:crypto";
import type { Result } from "../render/protocol";
import { and, desc, eq, gte, inArray, isNull, lt } from "drizzle-orm";
import { db, schema } from "../db";
import { getSettings, type Format, type Settings } from "../settings";
import { isLight, isReel, PARTS, isCoreFormat, pickExtraFormat, storyLook, usesHinglish, type ExtraFormat, type Look } from "../formats";
import { recentUnusedTrends, ensureFreshTrends, topStory, cultureNow, isHotSource, DESI_PILLAR, MUST_COVER } from "../trends";
import { sameStory } from "../trends/stories";
import type { Role } from "../growth/times";
import { LOOK_NOTES, rightNow } from "./prompts";
import { chooseArm } from "./bandit";
import { buildSourcePack } from "./research";
import { writerContext } from "./voice";
import { writeVariants, rewriteVariant } from "./draft";
import { runGates, sourcesToText } from "./gates";
import { madeUpQuotes, MEMORY, memoryNote, openShapes, scriptProblems, twinOf } from "../video/classic/shapes";
import { maxSimilarity, recentPostEmbeddings } from "./novelty";
import { renderAsset } from "../assets/render";
import { storePng, storeFile } from "../assets/store";
import { reelText } from "../video/script";
import { isMock } from "../llm/mock";
import { llmText } from "../llm";
import { doctorReel } from "./reel-doctor";
import type { Variant, SourceRef, AssetSpec, ReelSpec } from "../db/schema";
import { tweetLength, MAX_TWEET } from "./length";
import { log } from "../log";
import { brandNote, brandSettings, handleOf, MAIN, sideBrands, themesOf, type Brand } from "../brands";
import { clip } from "../text";

export type TopicPlan = {
  /** The account it is for; the main one when left out. */
  brand?: Brand;
  pillar: string;
  format: Format;
  topic: string;
  trendId: number | null;
  url: string | null;
  /** Build a source pack from the web (default: when there's a trend or a link). */
  research?: boolean;
  /** Reels: how it should look; left out, settings decide. */
  look?: Look;
};

/** Everyday dev situations for memes and random thoughts when no news item fits. */
export const EVERYDAY_THEMES = [
  "estimates vs how long it actually took", "code review comments", "naming things", "flaky tests", "deploying on Friday",
  "legacy code nobody understands", "meetings that could have been a message", "documentation", "CSS centering and layout",
  "regex", "dependency upgrades", "the bug that only happens in prod", "AI coding agents confidently doing the wrong thing",
  "debugging at 2am", "TODO comments from years ago", "works on my machine", "merge conflicts", "a 'quick' refactor",
  "reading your own old code", "on-call alerts", "tabs vs spaces style arguments", "timezones and dates", "caching bugs",
] as const;

/** Everyday Indian life, not about tech: what memes are about. */
export const INDIAN_MEME_THEMES = [
  "Mummy's reaction when you say you're not hungry", "relatives at a wedding asking 'shaadi kab?'", "Sharma ji ka beta",
  "board exam results day", "Monday morning vs Friday evening", "salary credited and gone in 3 days (EMI, rent, Swiggy)",
  "monsoon: Instagram vs real roads", "auto driver: 'meter se nahi jaayega'", "Delhi winter and pollution", "Mumbai local at 9am",
  "Bengaluru traffic: 'just 5 km, 1 hour'", "chai vs coffee people", "cricket: India needs 12 off the last over", "Bollywood sequel nobody asked for",
  "gym joined on 1 January, last visit 3 January", "Diwali cleaning with Mummy", "the steel box full of sewing kit instead of biscuits",
  "Indian dad and the AC temperature", "group trip plan that never happens", "online sale: 'original price ₹9,999'", "fixing everything with Dettol/Vicks/haldi",
  "'5 minute mein aa raha hoon'", "the WhatsApp family group good morning messages", "hostel/PG life and Maggi at 2am", "train tatkal booking at 10:00:01",
  "wedding season: 7 functions, 1 kurta", "Swiggy delivery guy is 'arriving in 2 mins' for 20 mins", "power cut during the match", "UPI 'payment pending' panic",
] as const;

/** Indian dev life: what the main audience relates to. Used for about half the memes and random posts. */
export const DESI_THEMES = [
  "90-day notice period", "appraisal season and the 4% hike", "CTC vs in-hand salary", "service company bench and training",
  "campus placements and the dream company", "leetcode grind before interviews", "late-night calls with US clients",
  "\"do the needful\" / \"kindly revert\" emails", "\"small change only\" from the client", "Bengaluru traffic on Outer Ring Road",
  "chai break that turns into a design discussion", "relatives asking about salary and 'government job'", "WFH vs return to office",
  "startup that calls itself a family", "manager says 'quick call?'", "Swiggy order at 1am during a release", "office Wi-Fi vs Jio hotspot",
  "festival sale sites crashing on launch day", "UPI working faster than your own backend", "cricket match during sprint review",
  "Monday standup after a long weekend", "Diwali/Holi leave approval", "interviewer asking DSA for a CRUD job", "'fresher with 3 years experience' job posts",
] as const;

const pick = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)];

/** A theme that hasn't been used in the last 45 days, so evergreen jokes don't come round again. */
async function freshTheme(themes: readonly string[]): Promise<string> {
  const used = await db().select({ topic: schema.drafts.topic }).from(schema.drafts).where(gte(schema.drafts.createdAt, new Date(Date.now() - 45 * 864e5)));
  const left = themes.filter((t) => !used.some((u) => u.topic?.includes(t)));
  return pick(left.length ? left : themes);
}

/** Saves a /build note. `used` when it's being drafted right away. */
export async function saveBuildNote(text: string, used: boolean) {
  await db().insert(schema.voiceSamples).values({ kind: "build", text, prompt: used ? "used" : null });
}

/** The newest /build note from the last 5 days that hasn't become a post yet (marked used). */
async function unusedBuildNote(): Promise<string | null> {
  const [n] = await db()
    .select()
    .from(schema.voiceSamples)
    .where(and(eq(schema.voiceSamples.kind, "build"), isNull(schema.voiceSamples.prompt), gte(schema.voiceSamples.createdAt, new Date(Date.now() - 5 * 864e5))))
    .orderBy(desc(schema.voiceSamples.id))
    .limit(1);
  if (!n) return null;
  await db().update(schema.voiceSamples).set({ prompt: "used" }).where(eq(schema.voiceSamples.id, n.id));
  return n.text;
}

/** Every subject trends are sorted by: the main account's and each information account's. */
export const allTopics = (s: Settings): string[] => [...new Set([...s.pillars, ...sideBrands(s).map((b) => brandSettings(s, b)).filter((x) => x.on && x.kind === "info").flatMap((x) => x.topics)])];

/** Fresh stories nobody has covered yet, on any account: each account posts something different. */
async function uncovered() {
  const covered = await db().select({ topic: schema.drafts.topic }).from(schema.drafts).where(and(gte(schema.drafts.createdAt, new Date(Date.now() - 4 * 864e5)), inArray(schema.drafts.status, ["posted", "approved", "pending", "generating"])));
  return (await recentUnusedTrends(20)).filter((t) => !covered.some((d) => d.topic && sameStory(d.topic, t.title)));
}
type Trend = Awaited<ReturnType<typeof uncovered>>[number];
const claimTrend = (t: Trend) => db().update(schema.trends).set({ usedAt: new Date() }).where(eq(schema.trends.id, t.id));

/** A timeless question worth answering when the news has nothing on an account's topics. Concrete, so it can be researched. */
async function freshQuestion(topic: string, about: string, brand: Brand): Promise<string> {
  const before = await db().select({ topic: schema.drafts.topic }).from(schema.drafts).where(eq(schema.drafts.brand, brand)).orderBy(desc(schema.drafts.id)).limit(30);
  const asked = await llmText({
    system: "You choose what a popular explainer page covers next. You like concrete questions with a surprising, well-documented answer.",
    prompt: `The page is about: ${about}\nTODAY'S SUBJECT: ${topic}\n\nALREADY COVERED:\n${before.map((d) => `- ${d.topic}`).join("\n") || "- nothing yet"}\n\nGive one specific "why" or "how" question about today's subject that many people have wondered about. Not covered already, answerable from public sources, no politics, religion or medical advice. Output only the question, max 15 words.`,
    temperature: 1,
  }).catch(() => "");
  const line = asked.trim().split("\n")[0]?.replace(/^["'\s-]+|["'\s]+$/g, "") ?? "";
  return line ? clip(line, 160) : `Why something surprising happens in: ${topic}`;
}

/** What another account posts next. Information comes from the news on its topics, or a question about one; fiction from its situations. */
async function planSide(s: Settings, brand: Brand, opts: { forceTopic?: string; format?: Format; role?: Role }): Promise<TopicPlan> {
  const x = brandSettings(s, brand);
  if (x.kind === "fiction") {
    const format = opts.format === "series" ? "series" : opts.format === "meme" || (!opts.format && opts.role && opts.role !== "reel") ? "meme" : "reel";
    return { brand, pillar: x.name, format, topic: opts.forceTopic ?? (await freshTheme(themesOf(x))), trendId: null, url: null, research: false };
  }
  const [last] = await db().select({ format: schema.drafts.format }).from(schema.drafts).where(and(eq(schema.drafts.status, "posted"), eq(schema.drafts.brand, brand))).orderBy(desc(schema.drafts.id)).limit(1);
  const formats = x.formats.length ? x.formats : (["news"] as const);
  const others = formats.filter((f) => f !== last?.format);
  const format: Format = opts.format ?? (opts.role === "reel" ? "reel" : opts.role === "news" && formats.some((f) => f === "news") ? "news" : pick(others.length ? others : formats));
  const topics = x.topics.length ? x.topics : [x.about || x.name];
  if (opts.forceTopic) return { brand, pillar: pick(topics), format, topic: opts.forceTopic, trendId: null, url: opts.forceTopic.match(/https?:\/\/[^\s)]+/)?.[0] ?? null, research: true };
  await ensureFreshTrends(allTopics(s));
  const trends = await uncovered();
  const desi = format === "meme" || format === "trending" ? trends.find((t) => t.pillar === DESI_PILLAR) : undefined;
  if (format === "meme" && !desi) return { brand, pillar: DESI_PILLAR, format, topic: await freshTheme(INDIAN_MEME_THEMES), trendId: null, url: null };
  const own = trends.filter((t) => t.pillar && x.topics.includes(t.pillar));
  const tech = x.techNews ? trends.filter((t) => t.pillar !== DESI_PILLAR) : [];
  const story = desi ?? topStory(own) ?? own[0] ?? topStory(tech);
  // Its topics are wider than the news: one in three of its other posts answers a question instead.
  if (story && (opts.role === "news" || format === "news" || desi || Math.random() < 2 / 3)) {
    await claimTrend(story);
    return { brand, pillar: story.pillar ?? pick(topics), format, topic: story.title, trendId: story.id, url: story.url };
  }
  const pillar = pick(topics);
  // With no news there is nothing to report: the same subject, told as an explanation.
  return { brand, pillar, format: format === "news" || format === "trending" ? "story" : format, topic: await freshQuestion(pillar, x.about, brand), trendId: null, url: null, research: true };
}

/**
 * Picks what to write about. With no format given, the mix in settings decides between a thread,
 * a trending take, a meme, a random thought, or (most days) a research post where the bandit picks
 * pillar × format among pillars with fresh material.
 */
export async function planTopic(opts: { forceTopic?: string; format?: Format; role?: Role; brand?: Brand } = {}): Promise<TopicPlan> {
  const s = await getSettings();
  if (opts.brand && opts.brand !== MAIN) return planSide(s, opts.brand, opts);
  const extra: ExtraFormat | null = opts.format
    ? (["thread", "trending", "meme", "random", "build"].includes(opts.format) ? (opts.format as ExtraFormat) : null)
    : opts.forceTopic ? null : opts.role === "news" || opts.role === "reel" ? null : pickExtraFormat(s.mix);
  if (opts.forceTopic) {
    const { pillar, format } = chooseArm(s.bandit, s.pillars);
    const f = opts.format ?? format;
    const url = opts.forceTopic.match(/https?:\/\/[^\s)]+/)?.[0] ?? null;
    return { pillar, format: f, topic: opts.forceTopic, trendId: null, url, research: f !== "random" && f !== "build" };
  }
  if (extra === "build") {
    // Only when you've sent a /build note recently; otherwise today is a normal post.
    const note = await unusedBuildNote();
    if (note) return { pillar: pick(s.pillars), format: "build", topic: note, trendId: null, url: null, research: false };
  }
  if (extra === "random") {
    // Like a real person's timeline: half everyday life, half work.
    const r = Math.random();
    const seed = await freshTheme(r < 0.5 ? INDIAN_MEME_THEMES : r < 0.75 ? DESI_THEMES : EVERYDAY_THEMES);
    return { pillar: r < 0.5 ? DESI_PILLAR : pick(s.pillars), format: "random", topic: `Anything a real person would tweet today, everyday life or work. One idea to start from if nothing better comes: ${seed}`, trendId: null, url: null };
  }
  await ensureFreshTrends(allTopics(s));
  // Subjects that only another account covers stay with it. One that shares the tech news shares it both ways.
  const theirs = new Set(sideBrands(s).map((b) => brandSettings(s, b)).filter((x) => !x.techNews).flatMap((x) => x.topics));
  // Stories already covered (even from another outlet, or by another account) don't come back as a second post.
  const trends = (await uncovered()).filter((t) => !t.pillar || s.pillars.includes(t.pillar) || !theirs.has(t.pillar));
  const fromTrend = async (t: (typeof trends)[number], format: Format): Promise<TopicPlan> => {
    await claimTrend(t);
    return { pillar: t.pillar ?? pick(s.pillars), format, topic: t.title, trendId: t.id, url: t.url };
  };
  if (isReel(opts.format) || opts.role === "reel") {
    const format = opts.format === "series" ? "series" : "reel";
    // The biggest story when there is one, else what India is laughing about, else a timeless situation.
    const big = topStory(trends, MUST_COVER);
    const viral = trends.find((t) => t.pillar === DESI_PILLAR);
    const story = big && (!viral || Math.random() < 0.5) ? big : viral;
    if (story) return fromTrend(story, format);
    return { pillar: DESI_PILLAR, format, topic: await freshTheme(Math.random() < 0.5 ? INDIAN_MEME_THEMES : DESI_THEMES), trendId: null, url: null };
  }
  if (extra === "trending") {
    // What's trending on X / in mainstream tech news first, else the hottest dev story.
    const hot = trends.find((t) => isHotSource(t.source)) ?? trends[0];
    if (hot) return fromTrend(hot, "trending");
  }
  if (extra === "thread") {
    // Threads need substance: the best-scored fresh story with a readable article.
    const deep = trends.find((t) => t.pillar !== DESI_PILLAR);
    if (deep) return fromTrend(deep, "thread");
    return { pillar: pick(s.pillars), format: "thread", topic: `A specific, currently debated ${pick(s.pillars)} topic developers are discussing this month`, trendId: null, url: null };
  }
  if (extra === "meme") {
    // Memes are general Indian humour, not dev jokes: whatever the internet is memeing today
    // (an outage, a trailer, a CEO scandal, a cricket moment), otherwise a timeless desi-life situation.
    // A meme wave that's still rising is worth far more than an evergreen joke: use it most of the time.
    const viral = trends.find((t) => t.pillar === DESI_PILLAR && t.source === "memes") ?? trends.find((t) => t.pillar === DESI_PILLAR);
    if (viral && Math.random() < 0.75) return fromTrend(viral, "meme");
    return { pillar: DESI_PILLAR, format: "meme", topic: await freshTheme(INDIAN_MEME_THEMES), trendId: null, url: null };
  }
  const [last] = await db().select().from(schema.drafts).where(and(eq(schema.drafts.status, "posted"), eq(schema.drafts.brand, MAIN))).orderBy(desc(schema.drafts.id)).limit(1);
  // The day's most important story comes before the learner's favourite topic: choosing the topic first
  // is how big news used to get missed. The news slot always takes it; other slots only if it's huge.
  const top = topStory(trends, opts.role === "news" ? 0 : MUST_COVER);
  if (top && !isCoreFormat(opts.format)) {
    const pillar = s.pillars.includes(top.pillar ?? "") ? top.pillar! : pick(s.pillars);
    // News first; the learner still chooses how to tell it when yesterday's post was news too.
    return fromTrend(top, last?.format === "news" ? chooseArm(s.bandit, s.pillars, { avoidFormat: "news", availablePillars: new Set([pillar]) }).format : "news");
  }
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

async function nowNote() {
  const s = await getSettings();
  return rightNow(await cultureNow(), s.timezone);
}

/** The parts of this draft's story that came before it, oldest first. The same topic asked for again is the next part. */
async function earlierParts(d: { id: number; brand: Brand; topic: string | null; format: string | null }): Promise<ReelSpec[]> {
  if (d.format !== "series" || !d.topic) return [];
  const rows = await db().select({ variants: schema.drafts.variants, chosen: schema.drafts.chosen }).from(schema.drafts)
    .where(and(eq(schema.drafts.format, "series"), eq(schema.drafts.topic, d.topic), eq(schema.drafts.brand, d.brand), lt(schema.drafts.id, d.id), inArray(schema.drafts.status, KEPT))).orderBy(desc(schema.drafts.id)).limit(PARTS);
  const parts: ReelSpec[] = [];
  for (const r of rows) {
    const asset = r.variants[r.chosen]?.asset;
    if (asset?.kind !== "reel" || !asset.part) break;
    if (!parts.length && asset.part.n >= asset.part.of) break; // that story is over: this starts a new one
    parts.unshift(asset);
    if (asset.part.n === 1) break;
  }
  return parts;
}
const KEPT = ["pending", "approved", "posted"];

/** The story that still has parts to come, if the latest one does. */
export async function unfinishedStory(): Promise<{ topic: string; next: number; look: Look; brand: Brand } | null> {
  const [r] = await db().select({ topic: schema.drafts.topic, brand: schema.drafts.brand, look: schema.drafts.look, variants: schema.drafts.variants, chosen: schema.drafts.chosen }).from(schema.drafts)
    .where(and(eq(schema.drafts.format, "series"), inArray(schema.drafts.status, KEPT))).orderBy(desc(schema.drafts.id)).limit(1);
  const asset = r?.variants[r.chosen]?.asset;
  const part = asset?.kind === "reel" ? asset.part : undefined;
  return r?.topic && part && part.n < part.of ? { topic: r.topic, next: part.n + 1, look: storyLook(r.look), brand: r.brand } : null;
}

async function storyNote(d: { id: number; brand: Brand; topic: string | null; format: string | null }) {
  if (d.format !== "series") return "";
  const before = await earlierParts(d);
  return `\n\nTHIS IS PART ${before.length + 1} OF ${PARTS}.${before.length ? ` STORY SO FAR (same two characters with the same labels and voices, carry on from the last line, don't repeat it):\n${before.map((p, i) => `Part ${i + 1}:\n${reelText(p)}`).join("\n\n")}` : ""}`;
}

/** The account's reels before this one, newest first, whether or not they went out: you saw them all. */
async function recentReels(d: { id: number; brand: Brand }): Promise<ReelSpec[]> {
  const rows = await db().select({ variants: schema.drafts.variants, chosen: schema.drafts.chosen }).from(schema.drafts)
    .where(and(eq(schema.drafts.brand, d.brand), eq(schema.drafts.format, "reel"), lt(schema.drafts.id, d.id), inArray(schema.drafts.status, ["pending", "approved", "posted", "skipped", "expired"])))
    .orderBy(desc(schema.drafts.id)).limit(MEMORY);
  return rows.flatMap((r) => { const a = r.variants[r.chosen]?.asset; return a?.kind === "reel" ? [a] : []; });
}
const isClassic = (d: { format: string | null; look: Look | null }) => d.format === "reel" && d.look === "classic";

async function draftContext(d: { id: number; brand: Brand; topic: string | null; look: Look | null; sources: SourceRef[]; format: string | null; personal: boolean }) {
  const s = await getSettings();
  const format = (d.format ?? "take") as Format;
  const side = d.brand === MAIN ? null : brandSettings(s, d.brand);
  const recent = isClassic(d) ? await recentReels(d) : [];
  return { recent, shapes: isClassic(d) ? openShapes(recent) : undefined, sourcesText: sourcesToText(d.sources), voice: await writerContext(d.personal, d.brand), bannedPhrases: s.bannedPhrases, format, personal: d.personal, now: (await nowNote()) + (await storyNote(d)) + memoryNote(recent) + (d.format === "reel" || d.look === "pixel" ? LOOK_NOTES[d.look ?? "sets"] : "") + (side ? `\n\n${brandNote(side, d.brand, isReel(format))}` : ""), acted: d.look === "film" || d.look === "pixel", hinglish: side && side.language !== "mix" ? side.language === "hinglish" : usesHinglish(d.id, format, s.hinglishShare) };
}

/** Stage 1: opens the draft and gathers its sources. Returns the draft id. */
export async function researchDraft(plan: TopicPlan, kind: "daily" | "manual" | "intro" = "daily") {
  // Drafts whose run died mid-way never reach a failed state on their own.
  await db()
    .update(schema.drafts)
    .set({ status: "failed", error: "Interrupted before it finished.", updatedAt: new Date() })
    .where(and(eq(schema.drafts.status, "generating"), lt(schema.drafts.updatedAt, new Date(Date.now() - STALE_MS))));
  // Most posts are professional takes on the topic; only an occasional one may use the author's own work.
  const brand = plan.brand ?? MAIN, s = await getSettings();
  const personal = brand === MAIN && (plan.format === "build" || (!isLight(plan.format) && !isReel(plan.format) && Math.random() < s.personalShare));
  const usual = brand === MAIN ? s.reelLook : brandSettings(s, brand).look;
  const [draft] = await db()
    .insert(schema.drafts)
    .values({ brand, kind, pillar: plan.pillar, format: plan.format, topic: plan.topic, trendId: plan.trendId, status: "generating", personal, look: plan.format === "series" ? storyLook(plan.look) : plan.format === "reel" ? (plan.look ?? usual) : null })
    .returning();
  try {
    // Random thoughts need no research; trends always do, even when their link is an X search page.
    // The intro is about the author, from their own notes: nothing to search for.
    const research = kind !== "intro" && plan.format !== "random" && (plan.research ?? (plan.trendId !== null || !!plan.url));
    // A trend is about today: search the last 2 days so the story behind it comes first.
    const pack = research ? await buildSourcePack({ title: plan.topic, url: plan.url }, { days: plan.format === "trending" || plan.format === "meme" || isReel(plan.format) ? 2 : 7 }) : [];
    // Bodies are kept (already trimmed by buildSourcePack) so later stages can fact-check without re-fetching.
    const sources: SourceRef[] = pack.map(({ title, url, excerpt, body }) => ({ title, url, excerpt, body }));
    await db().update(schema.drafts).set({ sources, updatedAt: new Date() }).where(eq(schema.drafts.id, draft.id));
    return draft.id;
  } catch (e) {
    await failDraft(draft.id, e);
    throw e;
  }
}

/** Stage 2: writes the unreviewed variants from the saved sources, so a retry never repeats the research. The caller marks the draft failed once retries run out. */
export async function writeDraft(draftId: number): Promise<number> {
  const d = await loadDraft(draftId);
  if (d.variants.length) return d.variants.length; // already written (step replay)
  const ctx = await draftContext(d);
  const avoid = (await db().select({ text: schema.posts.text }).from(schema.posts).where(eq(schema.posts.brand, d.brand)).orderBy(desc(schema.posts.id)).limit(10)).map((r) => r.text);
  const variants = await writeVariants({ ...ctx, pillar: d.pillar ?? "", topic: d.topic ?? "", avoid });
  await db().update(schema.drafts).set({ variants, updatedAt: new Date() }).where(eq(schema.drafts.id, draftId));
  return variants.length;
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

/** Stage 3 (once per variant): quality gates with up to 2 rewrites, then the novelty check. */
export async function reviewVariant(draftId: number, index: number) {
  const d = await loadDraft(draftId);
  let v = d.variants[index];
  if (!v || v.scores || v.problems) return; // already reviewed (step replay)
  const ctx = await draftContext(d);
  // Rewrites are the expensive part on free tiers: at most 2, and none once the step's
  // time budget (Vercel stops a step at 5 min) is mostly used.
  const started = Date.now();
  const check = async (x: Variant) => {
    const g = await runGates(x, ctx);
    if (!isClassic(d) || x.asset?.kind !== "reel") return g;
    const twin = twinOf(x.asset, ctx.recent);
    const more = [
      ...scriptProblems(x.asset),
      ...madeUpQuotes(x.asset, ctx.sourcesText).map((q) => `the quote "${q}" is not in the sources word for word: copy a real one or show something else`),
      ...(twin ? [`too close to this account's reel "${twin.hook}": change the way into the story, the people, the pictures and the ending`] : []),
    ];
    return more.length ? { ...g, pass: false, problems: [...g.problems, ...more] } : g;
  };
  let gate = await check(v);
  for (let attempt = 0; !gate.pass && attempt < 2 && Date.now() - started < 150_000; attempt++) {
    v = await rewriteVariant(v, gate.problems, ctx);
    gate = await check(v);
  }
  if (!gate.pass && gate.problems.every((p) => /^(post \d+: )?too long/.test(p))) {
    const fitted = { ...v, text: fitToLength(v.text), ...(v.thread ? { thread: v.thread.map(fitToLength) } : {}) };
    if (JSON.stringify(fitted) !== JSON.stringify(v)) {
      v = fitted;
      gate = await check(v);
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

/** Best first: passing variants, then by critic score. */
const rank = (v: Variant) => (v.problems?.length ? 0 : 100) + (v.scores ? v.scores.human + v.scores.value + v.scores.specificity - v.scores.reportRisk : 0);

/** Stage 4, reels only: tries other openings and endings on the script that will be rendered. Never fails a draft. */
export async function polishDraft(draftId: number) {
  const d = await loadDraft(draftId);
  if (d.format !== "reel" || d.variants.some((v) => v.polished)) return;
  const best = [...d.variants].sort((a, b) => rank(b) - rank(a))[0];
  if (best?.asset?.kind !== "reel") return;
  try {
    const asset = await doctorReel(best, await draftContext(d));
    const variants = d.variants.map((v) => (v === best ? { ...v, asset, polished: true } : v));
    await db().update(schema.drafts).set({ variants, updatedAt: new Date() }).where(eq(schema.drafts.id, draftId));
  } catch (e) {
    await log("reel", `script doctor skipped for draft ${draftId}: ${(e instanceof Error ? e.message : String(e)).slice(0, 300)}`, { level: "warn" });
  }
}

/** Stage 5, reels only: records the voice. Its own step, because takes are slow and so is drawing the video. Never fails a draft. */
export async function voiceDraft(draftId: number) {
  const d = await loadDraft(draftId);
  const best = [...d.variants].sort((a, b) => rank(b) - rank(a))[0];
  if (best?.asset?.kind !== "reel" || best.voice !== undefined) return;
  // Colours, layouts, music and voices are settled before the voice is recorded: it is one of them.
  if (isClassic(d) && !best.asset.design) {
    const { editorialDesign } = await import("../video/classic/design");
    best.asset.design = editorialDesign(best.asset, await recentReels(d), d.id);
  }
  let voice: Variant["voice"] = null;
  try {
    const { speak, packVoice } = await import("../video/voice");
    const said = await speak(best.asset);
    if (said) {
      const { bytes, lengths } = packVoice(said);
      voice = { url: await storeFile(bytes, `reel-${draftId}.wav`, "audio/wav"), rate: said.rate, lengths, said: said.said };
    }
  } catch (e) {
    await log("voice", `no voice for draft ${draftId}: ${(e instanceof Error ? e.message : String(e)).slice(0, 300)}`, { level: "warn" });
  }
  const variants = d.variants.map((v) => (v === best ? { ...v, voice } : v));
  await db().update(schema.drafts).set({ variants, updatedAt: new Date() }).where(eq(schema.drafts.id, draftId));
}

async function recordedVoice(v: Variant) {
  if (!v.voice) return null;
  const res = await fetch(v.voice.url, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`voice file: HTTP ${res.status}`);
  const { unpackVoice } = await import("../video/voice");
  return unpackVoice(new Uint8Array(await res.arrayBuffer()), v.voice.lengths);
}

/** Stage 5, pixel stories: decides who plays it, where, and what they do on every line. Never fails a draft. */
export async function directDraft(draftId: number) {
  const d = await loadDraft(draftId);
  const best = [...d.variants].sort((a, b) => rank(b) - rank(a))[0];
  if (d.look !== "pixel" || best?.asset?.kind !== "reel" || best.pixel !== undefined) return;
  const { directPixels } = await import("../video/pixel/direct");
  const pixel = await directPixels(best.asset);
  await log("pixel", pixel ? `draft ${draftId}: ${pixel.cast.join(" and ")}, ${[...new Set(pixel.beats.map((b) => b.place))].join(" → ")}${pixel.apart ? " (on the phone)" : ""}, ends with ${pixel.closing} (${pixel.beats.map((b) => `${b.act}/${b.feel}`).join(", ")})` : `draft ${draftId} not drawn as a pixel story: it has nobody to draw`, pixel ? {} : { level: "warn" });
  const variants = d.variants.map((v) => (v === best ? { ...v, pixel } : v));
  await db().update(schema.drafts).set({ variants, updatedAt: new Date() }).where(eq(schema.drafts.id, draftId));
}

/** The story whose shots are to be filmed, or null when this draft has none to film. */
async function toFilm(draftId: number) {
  const d = await loadDraft(draftId);
  const best = [...d.variants].sort((a, b) => rank(b) - rank(a))[0];
  return best?.asset?.kind === "reel" && !best.shots && !best.film ? { d, best, spec: best.asset } : null;
}
async function shotsOf(best: Variant, spec: ReelSpec) {
  const { shotList } = await import("../video/shots");
  return shotList(spec, best.voice?.lengths.map((n) => n / best.voice!.rate));
}

const keepFilm = async (d: { id: number; variants: Variant[] }, best: Variant, film: Variant["film"]) => {
  await db().update(schema.drafts).set({ variants: d.variants.map((v) => (v === best ? { ...v, film } : v)), updatedAt: new Date() }).where(eq(schema.drafts.id, d.id));
};

/** What this month's films cost, in dollars of the studio's free credit. */
async function filmSpend(): Promise<number> {
  const now = new Date();
  const rows = await db().select({ variants: schema.drafts.variants }).from(schema.drafts).where(and(eq(schema.drafts.look, "film"), gte(schema.drafts.createdAt, new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)))));
  return rows.reduce((n, r) => n + r.variants.reduce((m, v) => m + (v.film?.cost ?? 0), 0), 0);
}

/** Stage 5a, for the 3D actors: has the 3D characters act it out. Returns the order to pick up, or null when this story is told another way. */
export async function shootFilm(draftId: number): Promise<FilmOrder | null> {
  const { canShoot, startFilm, FILM_COST } = await import("../video/studio");
  const order = canShoot() && !isMock() ? await toFilm(draftId) : null;
  if (!order || order.d.look !== "film" || order.best.film === null) return null;
  try {
    const budget = Number(process.env.FILM_BUDGET || 15), spent = await filmSpend();
    if (spent + FILM_COST > budget) {
      await log("film", `draft ${draftId} not filmed in 3D: $${spent.toFixed(2)} of this month's $${budget} is used`, { level: "warn" });
      return null;
    }
    const { direct } = await import("../video/direction");
    const direction = await direct(order.spec);
    if (!direction) {
      await log("film", `draft ${draftId} not filmed in 3D: it needs one woman and one man`, { level: "warn" });
      return null;
    }
    const { phoneScreen } = await import("../video/film");
    const { forTheEar } = await import("../video/voice");
    const { wav } = await import("../video/audio");
    const { spokenLines } = await import("../video/script");
    const voice = await recordedVoice(order.best);
    const said = order.best.voice?.said ?? (await forTheEar(spokenLines(order.spec).map((l) => l.text)));
    const pictures: Record<string, Uint8Array> = {};
    for (const [who, screen] of Object.entries(direction.screens)) pictures[who] = await phoneScreen(screen);
    const id = await startFilm({ direction, seed: draftId, said, pictures, ...(voice ? { wavs: voice.lines.map((l) => wav(l, voice.rate)) } : {}) });
    const knock = direction.beats.findIndex((b) => b.act === "knock");
    await log("film", `draft ${draftId}: filming with ${direction.cast.mummy} and ${direction.cast.son} (${direction.beats.map((b) => `${b.act}/${b.feel}`).join(", ")})`);
    return { id, knock: knock < 0 ? null : { line: knock, hit: direction.beats[knock].hit } };
  } catch (e) {
    await log("film", `draft ${draftId} not filmed in 3D: ${(e instanceof Error ? e.message : String(e)).slice(0, 300)}`, { level: "warn" });
    return null;
  }
}
export type FilmOrder = { id: string; /** Where in the script someone knocks. */ knock: { line: number; hit: number } | null };

/** Picks the film up. True once there is nothing more to wait for, whether or not it worked out. */
export async function collectFilm(draftId: number, order: FilmOrder): Promise<boolean> {
  const { checkFilm } = await import("../video/studio");
  const r = await checkFilm(order.id);
  if (r.state === "pending") return false;
  const target = await toFilm(draftId);
  if (!target) return true;
  if (r.state === "failed") {
    await log("film", `film for draft ${draftId} failed: ${r.why}`, { level: "error" });
    await keepFilm(target.d, target.best, null);
    return true;
  }
  const { video, voice, lines, views, frames, cost, notes } = r.film;
  const [videoUrl, voiceUrl] = await Promise.all([storeFile(video, `film-${draftId}.mp4`, "video/mp4"), storeFile(voice, `film-${draftId}.wav`, "audio/wav")]);
  const line = order.knock && lines[order.knock.line];
  await keepFilm(target.d, target.best, { videoUrl, voiceUrl, lines, views, frames, cost, knock: line ? line[0] + order.knock!.hit * (line[1] - line[0]) : null });
  await log("film", `film for draft ${draftId}: ${(frames / 24).toFixed(1)}s, about $${cost.toFixed(2)} of credit (${notes.filter((n) => /touch|calmed/.test(n)).join("; ")})`);
  return true;
}

/** The pixel story, or null when it couldn't be drawn: the reel is then made as 3D sets. */
async function pixelReel(v: Variant, spec: ReelSpec, seed: number, voice: Awaited<ReturnType<typeof recordedVoice>>) {
  if (!v.pixel) return null;
  try {
    const { renderPixels } = await import("../video/pixel/render");
    return await renderPixels(spec, v.pixel, voice, { seed });
  } catch (e) {
    await log("pixel", `draft ${seed} not drawn as a pixel story: ${(e instanceof Error ? e.message : String(e)).slice(0, 300)}`, { level: "error" });
    v.pixel = null;
    return null;
  }
}

/** The look the app had first: flat motion graphics, with real photos in explainers. */
async function classicReel(spec: ReelSpec, opts: { seed: number; handle?: string; voice: Awaited<ReturnType<typeof recordedVoice>> }) {
  const [{ findPhotos }, { renderReel }] = await Promise.all([import("../video/classic/photos"), import("../video/classic/render")]);
  return renderReel(spec, { ...opts, photos: await findPhotos(spec) });
}

async function filmedReel(film: NonNullable<Variant["film"]>, spec: ReelSpec, seed: number) {
  const get = async (url: string) => {
    const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
    if (!res.ok) throw new Error(`film file: HTTP ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  };
  const { finishFilm } = await import("../video/film");
  const [video, voice] = await Promise.all([get(film.videoUrl), get(film.voiceUrl)]);
  return finishFilm(spec, { ...film, video, voice }, { seed, knock: film.knock });
}

/** Stage 5b, stories only: how many AI shots to ask for. None without a key: our own animation tells it then. */
export async function countShots(draftId: number): Promise<number> {
  const { canFilm } = await import("../video/agnes");
  const film = canFilm() && !isMock() ? await toFilm(draftId) : null;
  return film?.spec.style === "story" && film.d.look !== "desk" && film.d.look !== "pixel" ? (await shotsOf(film.best, film.spec)).length : 0;
}

/** Asks for one shot. `busy` means ask again later (with its first frame, so that isn't drawn again), null that this one won't happen. */
export async function startShot(draftId: number, i: number, drawn = ""): Promise<{ id: string } | { busy: string } | null> {
  const film = await toFilm(draftId);
  if (film?.spec.style !== "story") return null;
  try {
    const { firstFrame } = await import("../video/shots");
    const { startClip } = await import("../video/agnes");
    const shot = (await shotsOf(film.best, film.spec))[i];
    let frame = drawn;
    if (!frame) {
      const jpg = await firstFrame(film.spec, shot);
      const stored = await storeFile(jpg, `shot-${draftId}-${i}.jpg`, "image/jpeg");
      // Their docs want a public address; a local one is no use to them.
      frame = stored.startsWith("https://") ? stored : `data:image/jpeg;base64,${Buffer.from(jpg).toString("base64")}`;
    }
    const id = await startClip({ prompt: shot.prompt, seconds: shot.seconds, frame });
    return id ? { id } : { busy: frame };
  } catch (e) {
    await log("video", `shot ${i + 1} of draft ${draftId} not filmed: ${(e instanceof Error ? e.message : String(e)).slice(0, 300)}`, { level: "warn" });
    return null;
  }
}

export async function keepShots(draftId: number, shots: (string | null)[]) {
  const film = await toFilm(draftId);
  if (film?.spec.style !== "story") return;
  const variants = film.d.variants.map((v) => (v === film.best ? { ...v, shots } : v));
  await db().update(schema.drafts).set({ variants, updatedAt: new Date() }).where(eq(schema.drafts.id, draftId));
  await log("video", `story draft ${draftId}: ${shots.filter(Boolean).length} of ${shots.length} shots filmed`);
}

/** The clips themselves. One that can't be fetched is told by our own animation instead. */
async function fetchClips(v: Variant): Promise<(Uint8Array | null)[] | undefined> {
  return v.shots && Promise.all(v.shots.map(async (url) => {
    if (!url) return null;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return new Uint8Array(await res.arrayBuffer());
    } catch (e) {
      await log("video", `shot not fetched: ${e instanceof Error ? e.message : e}`, { level: "warn" });
      return null;
    }
  }));
}

type Remote = Result & { fingerprint: string };
type LoadedDraft = Awaited<ReturnType<typeof loadDraft>>;

async function prepareSource(d: LoadedDraft, asset: ReelSpec) {
  // `source` shows the article itself: its real site and headline, never the model's retelling.
  const cited = d.sources[0];
  for (const sc of asset.scenes) {
    if (sc.show?.type !== "source") continue;
    if (cited) sc.show.items = [domainOf(cited.url) ?? "source", clip(cited.title, 90)];
    else delete sc.show;
  }
  if (asset.style === "story") asset.part = { n: (await earlierParts(d)).length + 1, of: PARTS };
}

async function applyEdition(d: LoadedDraft, asset: ReelSpec, edition: number) {
    const { editorialDesign, editions } = await import("../video/classic/design");
    if (!isClassic(d) || !editions[edition] || !["pending", "expired"].includes(d.status)) return false;
    const design = asset.design;
    asset.design = { ...editorialDesign(asset, [], d.id, edition), ...(design && { voices: design.voices, track: design.track }) };
    return true;
}

function fingerprint(d: LoadedDraft, v: Variant, handle: string) {
  return createHash("sha256").update(JSON.stringify([d.id, d.brand, handle, v.asset, v.voice])).digest("hex");
}

export async function queueDesk(request: string, draftId: number, redraw: boolean) {
  const d = await loadDraft(draftId);
  if (d.look !== "desk" || d.format !== "reel") return null;
  const v = redraw ? d.variants[d.chosen] : [...d.variants].sort((a, b) => rank(b) - rank(a))[0];
  if (v?.asset?.kind !== "reel" || (!redraw && v.assetUrl)) return null;
  const { enqueue } = await import("../render/queue");
  if (!process.env.BLOB_READ_WRITE_TOKEN) throw new Error("Cinematic Desk needs the configured public Blob store before rendering.");
  const handle = handleOf(await getSettings(), d.brand);
  if (!redraw) await prepareSource(d, v.asset);
  const { timeline } = await import("../video/script");
  const voice = v.voice;
  const { stations, seconds } = timeline(v.asset, voice?.lengths.map(n => n / voice.rate));
  const plan: import("../render/protocol").Plan = {
    style: "desk", spec: v.asset, seed: draftId, handle, stations, seconds,
    cues: [{ at: 0.18, sound: "swipe" }, ...[1.6, 1.75, 1.9, 2.08].map(at => ({ at, sound: "key" as const })),
      ...stations.slice(1).map(s => ({ at: s.start, sound: s.kind === "end" ? "good" as const : "pop" as const }))],
  };
  return enqueue(request, draftId, fingerprint(d, v, handle), { plan, ...(voice && { voice: { url: voice.url, lengths: voice.lengths } }) });
}

/** Draws the reel into its variant: the video, its cover, and the name it ends with. Throws when it can't. */
async function drawReel(d: Awaited<ReturnType<typeof loadDraft>>, v: Variant, spec: ReelSpec, handle: string, remote?: Remote) {
  if (d.look === "desk") {
    if (!remote || remote.fingerprint !== fingerprint(d, v, handle)) {
      throw new Error("Cinematic Desk needs a paired worker. Check /devices and Blob storage, then retry this reel.");
    }
    if (v.problems) v.problems = v.problems.filter(p => !p.startsWith("video failed to render:"));
    Object.assign(v, { videoUrl: remote.videoUrl, assetUrl: remote.assetUrl, handle, voiceless: !v.voice });
    return;
  }
  const { renderReel } = await import("../video/render");
  const voice = v.film ? null : await recordedVoice(v);
  v.voiceless = !v.film && !voice;
  const acted = v.film ? await filmedReel(v.film, spec, d.id) : await pixelReel(v, spec, d.id, voice);
  const r = acted ?? (d.look === "classic" ? await classicReel(spec, { seed: d.id, handle, voice }) : await renderReel(spec, { seed: d.id, handle, voice, clips: await fetchClips(v) }));
  v.assetUrl = await storePng(r.poster, `reel-${d.id}`);
  v.videoUrl = await storeFile(r.mp4, `reel-${d.id}.mp4`, "video/mp4");
  // Films and pixel stories don't show a name, so they suit any account.
  if (acted) delete v.handle;
  else v.handle = handle;
  await log("video", `reel for draft ${d.id}: ${r.seconds}s, ${(r.mp4.length / 1e6).toFixed(1)} MB, ${v.voiceless ? "music only" : "with voice"}`);
}

/** Whether a draft's video ends with another name than its account's, or is missing. */
export function needsRedraw(d: { look: Look | null }, v: Variant | undefined, handle: string): boolean {
  if (v?.asset?.kind !== "reel") return false;
  if (!v.videoUrl) return true;
  return !v.film && !(d.look === "pixel" && v.pixel) && v.handle !== handle;
}

/**
 * Draws a draft's reel again with its account's name on it. False when the draft was closed or moved
 * again meanwhile: whoever moved it has asked for its own.
 */
export async function redrawReel(draftId: number, edition?: number, remote?: Remote): Promise<boolean> {
  const d = await loadDraft(draftId);
  const v = d.variants[d.chosen];
  if (v?.asset?.kind !== "reel") return false;
  const original = structuredClone(d.variants);
  if (edition !== undefined) {
    if (!await applyEdition(d, v.asset, edition)) return false;
  }
  await drawReel(d, v, v.asset, handleOf(await getSettings(), d.brand), remote);
  const [saved] = await db().update(schema.drafts).set({ variants: d.variants, assetUrl: v.assetUrl ?? null, updatedAt: new Date() })
    .where(and(eq(schema.drafts.id, draftId), eq(schema.drafts.brand, d.brand), eq(schema.drafts.chosen, d.chosen),
      eq(schema.drafts.variants, original), inArray(schema.drafts.status, edition === undefined ? ["pending", "approved", "expired"] : ["pending", "expired"]))).returning({ id: schema.drafts.id });
  return !!saved;
}

/** Stage 6: best variant first, source link, images, hand over for approval. */
export async function finishDraft(draftId: number, remote?: Remote) {
  const d = await loadDraft(draftId);
  const s = await getSettings();
  const handle = handleOf(s, d.brand);
  // Jokes and one-liners don't cite sources: a link would kill the joke and the reach.
  const source = isLight(d.format) || isReel(d.format) ? undefined : d.sources[0]?.url;
  const ranked = [...d.variants].sort((a, b) => rank(b) - rank(a));
  // Rendering a video takes about a minute of server time, so only the best script becomes one.
  const variants = (isReel(d.format) ? ranked.slice(0, 1) : ranked).map((v) => {
    const linked = withSourceLink(v, source, s.linkPlacement);
    // With links off, a self-reply that is only there to carry a link goes too.
    if (s.linkPlacement === "none" && linked.selfReply && /https?:\/\//.test(linked.selfReply)) delete linked.selfReply;
    // Random thoughts go out as plain text on purpose; everything else gets an image.
    const asset = linked.asset ?? (d.format === "random" || d.format === "meme" || isReel(d.format) ? null : fallbackAsset(v.text, d.pillar ?? "dev", source));
    if (asset?.kind === "headline" && !asset.source && source) asset.source = domainOf(source);
    return { ...linked, asset };
  });
  for (const v of variants) {
    if (!v.asset || v.assetUrl) continue;
    if (v.asset.kind === "reel") {
      try {
        await prepareSource(d, v.asset);
        await drawReel(d, v, v.asset, handle, remote);
      } catch (e) {
        const why = e instanceof Error ? e.message : String(e);
        await log("video", `reel render failed: ${why}`, { level: "error" });
        // A listed problem stops it from auto-posting as a bare caption.
        v.problems = [...(v.problems ?? []), `video failed to render: ${why.slice(0, 160)}`];
      }
      continue;
    }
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
  const draftId = await researchDraft(plan, kind);
  try {
    const count = await writeDraft(draftId);
    for (let i = 0; i < count; i++) await reviewVariant(draftId, i);
    await polishDraft(draftId);
    await voiceDraft(draftId);
    await directDraft(draftId);
    return await finishDraft(draftId);
  } catch (e) {
    await failDraft(draftId, e);
    throw e;
  }
}
