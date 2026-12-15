import { z } from "zod";
import { desc, gte, isNull, and } from "drizzle-orm";
import { ALL_SOURCES, HOT_SOURCES, type RawTrend } from "./sources";

export const isHotSource = (source: string) => HOT_SOURCES.has(source);

/**
 * Indian mainstream trends (cricket, a film, a festival sale, a viral moment) that aren't about tech
 * but can carry a light dev joke for the Indian audience. Only memes and trending posts use them.
 */
export const DESI_PILLAR = "Viral & desi life (light)";
import { llmObject } from "../llm";
import { db, schema } from "../db";
import { log } from "../log";

/** Points normalised per source, decayed by age (HN-style gravity). */
export function heat(t: RawTrend, maxPointsForSource: number) {
  const norm = maxPointsForSource > 0 ? t.points / maxPointsForSource : 0;
  return norm / Math.pow(1 + t.ageHours / 12, 1.2);
}

export async function collectTrends(pillars: string[]) {
  const settled = await Promise.allSettled(Object.entries(ALL_SOURCES).map(async ([name, fn]) => {
    const r = await fn();
    return { name, r };
  }));
  const raw: RawTrend[] = [];
  for (const s of settled) {
    if (s.status === "fulfilled") raw.push(...s.value.r);
    else await log("trends", `source failed: ${s.reason}`, { level: "warn" });
  }
  const maxBySource = new Map<string, number>();
  for (const t of raw) maxBySource.set(t.source, Math.max(maxBySource.get(t.source) ?? 0, t.points));
  const byHeat = raw
    .filter((t) => t.ageHours < 72)
    .map((t) => ({ ...t, heat: heat(t, maxBySource.get(t.source) ?? 1) }))
    .sort((a, b) => b.heat - a.heat);
  // Mainstream trend lists are mostly not about tech and always "fresh": they get their own slots
  // so they can't crowd out the dev stories.
  const ranked = [
    ...byHeat.filter((t) => !isHotSource(t.source)).slice(0, 30),
    ...byHeat.filter((t) => isHotSource(t.source) && t.source !== "memes").slice(0, 22),
    ...byHeat.filter((t) => t.source === "memes").slice(0, 18),
  ];
  if (!ranked.length) return [];

  // One LLM call scores niche fit for all candidates.
  const { items } = await llmObject({
    schema: z.object({
      items: z.array(z.object({ i: z.number().int(), pillar: z.string(), fit: z.number().min(0).max(10) })),
    }),
    system: "You classify developer news for a software developer's X account.",
    prompt: `Pillars:\n${[...pillars, DESI_PILLAR].map((p, i) => `${i + 1}. ${p}`).join("\n")}\n\nThe account's main audience is Indian developers. For each item give the best matching pillar (exact text, or "none") and fit 0-10: how likely developers on X would care, save, laugh or argue about it. Items marked "Trending on X" or "Trending on Google" are bare trend names: if the trend is about tech (a company, product, outage, AI model, launch), use the best tech pillar. If it's a non-tech trend Indian Twitter would joke about (cricket, a big film or OTT release, a festival, a sale, an exam result, weather, traffic, a viral moment), use "${DESI_PILLAR}" and score how good a light meme or joke about it would be for Indian Twitter. Items marked "Being memed right now" are news about a meme wave: use "${DESI_PILLAR}" for the moment being memed (an outage, a trailer, a CEO's scandal, a celebrity remark, a product launch, a cricket moment) and score how big and fun the meme wave is; a public figure's widely reported scandal is fine. Score 3 or less: generic meme listicles with no specific moment, and anything that only works by mocking ordinary private people. "none": politics and politicians, religion, communal or immigration topics, crime victims, deaths, disasters, unverified rumours. Favour substantive industry items: launches, releases, benchmarks, outages, security issues, funding/acquisitions of dev tools, and active debates. For the tech pillars, penalise personal blog stories, clickbait titles, beginner listicles, politics, drama, non-dev topics, and paywalled fluff (fit 3 or less).\n\n${ranked
      .map((t, i) => `${i}. [${t.source}] ${t.title}${t.summary ? ` — ${t.summary.slice(0, 160)}` : ""}`)
      .join("\n")}`,
  });

  const rows = items
    // Mainstream trends need a clearly tech story behind them to be worth a dev post.
    .filter((x) => ranked[x.i] && x.pillar !== "none" && x.fit >= (isHotSource(ranked[x.i].source) || x.pillar === DESI_PILLAR ? 7 : 5))
    .map((x) => {
      const t = ranked[x.i];
      return {
        source: t.source,
        title: t.title,
        url: t.url,
        summary: t.summary ?? null,
        pillar: x.pillar,
        score: Math.round((x.fit / 10) * 0.6 * 1000 + Math.min(t.heat, 1) * 0.4 * 1000) / 1000,
      };
    });
  if (rows.length) await db().insert(schema.trends).values(rows);
  await log("trends", `collected ${raw.length} raw, stored ${rows.length} relevant`);
  return rows;
}

export async function recentUnusedTrends(hours = 30) {
  return db()
    .select()
    .from(schema.trends)
    .where(and(gte(schema.trends.collectedAt, new Date(Date.now() - hours * 36e5)), isNull(schema.trends.usedAt)))
    .orderBy(desc(schema.trends.score))
    .limit(30);
}
