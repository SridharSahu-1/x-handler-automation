import { gte, eq, and } from "drizzle-orm";
import { db, schema } from "../db";
import type { Settings } from "../settings";
import { sampleBeta } from "../content/bandit";
import { slotDate } from "../time";
import { brandSettings, isConnected, type Brand } from "../brands";

export type Role = "news" | "mix" | "reel";
export type WindowName = "morning" | "midday" | "evening";
type Candidate = { time: string; prior: number };

/**
 * Starting guesses for an Indian audience (IST), used until your own numbers take over: the morning
 * commute, lunch and the after-dinner scroll. Studies disagree with each other and none isolates
 * Indian developers, so these are deliberately weak: `prior` is a win rate worth PRIOR_WEIGHT posts.
 */
export const WINDOWS: Record<WindowName, Candidate[]> = {
  morning: [{ time: "08:30", prior: 0.5 }, { time: "09:30", prior: 0.58 }, { time: "10:30", prior: 0.5 }],
  midday: [{ time: "12:30", prior: 0.52 }, { time: "13:30", prior: 0.55 }, { time: "14:30", prior: 0.45 }],
  evening: [{ time: "18:30", prior: 0.52 }, { time: "19:30", prior: 0.55 }, { time: "20:30", prior: 0.6 }, { time: "21:30", prior: 0.52 }],
};
const PRIOR_WEIGHT = 6;

/** The ranker shows a second post from the same author less, so posts stay this far apart. */
export const MIN_GAP_MIN = 180;

export const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

const WINDOWS_FOR: Record<number, WindowName[]> = { 1: ["evening"], 2: ["morning", "evening"], 3: ["morning", "midday", "evening"] };

export type PostResult = { minute: number; format: string | null; score: number; impressions: number };
export type TimeStat = { window: WindowName; time: string; wins: number; posts: number; a: number; b: number; mean: number };

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return !s.length ? 0 : s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

/**
 * How each posting time is doing. A post counts as a win when it beat the median of its own format
 * (memes and threads get different numbers at any hour); with too few of that format, the overall median.
 * Reach is what timing changes, so views decide when known, and the engagement score otherwise.
 */
export function timeStats(results: PostResult[]): TimeStat[] {
  const seen = results.filter((r) => r.impressions > 0);
  /** 1 = beat the median, 0.5 = level with it (common while numbers are small), 0 = below. */
  const won = (r: PostResult) => {
    const byViews = r.impressions > 0 && seen.length >= 4;
    const pool = byViews ? seen : results;
    const value = (x: PostResult) => (byViews ? x.impressions : x.score);
    const same = pool.filter((x) => x.format === r.format);
    const mid = median((same.length >= 4 ? same : pool).map(value));
    return value(r) > mid ? 1 : value(r) === mid ? 0.5 : 0;
  };
  return (Object.entries(WINDOWS) as [WindowName, Candidate[]][]).flatMap(([window, times]) =>
    times.map(({ time, prior }) => {
      const mine = results.filter((r) => Math.abs(r.minute - minutes(time)) <= 30);
      const wins = mine.reduce((t, r) => t + won(r), 0);
      const a = prior * PRIOR_WEIGHT + wins;
      const b = (1 - prior) * PRIOR_WEIGHT + mine.length - wins;
      return { window, time, wins, posts: mine.length, a, b, mean: a / (a + b) };
    }),
  );
}

/** Posts from the last 90 days with their 24h numbers, by local minute of the day. */
export async function postResults(timezone: string, brand: Brand = "tech"): Promise<PostResult[]> {
  const rows = await db()
    .select({ at: schema.posts.postedAt, format: schema.posts.format, score: schema.metrics.score, impressions: schema.metrics.impressions })
    .from(schema.posts)
    .innerJoin(schema.metrics, and(eq(schema.metrics.postId, schema.posts.id), eq(schema.metrics.checkpoint, "24h")))
    .where(and(gte(schema.posts.postedAt, new Date(Date.now() - 90 * 864e5)), eq(schema.posts.deleted, false), eq(schema.posts.brand, brand)));
  const local = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return rows.map((r) => ({ minute: minutes(local.format(r.at)), format: r.format, score: r.score, impressions: r.impressions }));
}

/**
 * Today's times, one per window. Thompson sampling: mostly the best-known time, sometimes another
 * one, so it keeps learning. `sample` is injectable for tests.
 */
export function chooseTimes(stats: TimeStat[], count: number, sample: (a: number, b: number) => number = sampleBeta): string[] {
  const out: string[] = [];
  for (const window of WINDOWS_FOR[Math.min(3, Math.max(1, count))]) {
    const prev = out.length ? minutes(out[out.length - 1]) : -Infinity;
    const options = stats.filter((s) => s.window === window && minutes(s.time) - prev >= MIN_GAP_MIN);
    const best = options.map((s) => ({ time: s.time, v: sample(s.a, s.b) })).sort((x, y) => y.v - x.v)[0];
    if (best) out.push(best.time);
  }
  return out;
}

/** What each slot is for: the day's top story first, reels in the evening when people scroll with sound on. */
export function rolesFor(count: number, reels: number): Role[] {
  const roles: Role[] = Array.from({ length: count }, (_, i) => (i === 0 && count > 1 ? "news" : "mix"));
  for (let i = 0; i < Math.min(reels, count); i++) roles[count - 1 - i] = "reel";
  return roles;
}

export const dayKey = (tz: string, d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(d);

/** One account's slots, or everyone's. */
export const slotsForDay = (day: string, brand?: Brand) => db().select().from(schema.postSlots).where(and(eq(schema.postSlots.day, day), brand ? eq(schema.postSlots.brand, brand) : undefined)).orderBy(schema.postSlots.slotAt);

/** Accounts share the free AI models, so their drafts aren't started at the same time. */
const APART_MIN = 45;

/**
 * An account's plan for today, created once. Slots that are too close or already past are left out, so a
 * plan made late in the day only holds what can still be posted. The other accounts get
 * times the main one isn't using, and only once they are switched on and connected.
 */
export async function planDay(s: Settings, now = new Date(), brand: Brand = "tech") {
  const day = dayKey(s.timezone, now);
  const existing = await slotsForDay(day, brand);
  if (existing.length) return existing;
  let times: string[], roles: Role[];
  if (brand === "tech") {
    times = s.fixedSlots.length ? [...s.fixedSlots].sort() : chooseTimes(timeStats(await postResults(s.timezone)), s.postsPerDay);
    roles = rolesFor(times.length, s.reelsPerDay);
  } else {
    const b = brandSettings(s, brand);
    if (!b.on || !isConnected(b)) return [];
    const count = Math.min(3, b.postsPerDay + b.perDay);
    if (!count) return [];
    const taken = (await slotsForDay(day)).map((x) => x.slotAt.getTime());
    const stats = timeStats(await postResults(s.timezone, brand));
    const free = stats.filter((t) => taken.every((at) => Math.abs(slotDate(t.time, s.timezone, now).getTime() - at) >= APART_MIN * 6e4));
    // A busy main account can block an entire window. Keep the daily count by extending that window.
    for (const window of WINDOWS_FOR[count]) {
      if (free.some((t) => t.window === window)) continue;
      const candidate = stats.find((t) => t.window === window)!;
      const time = window === "morning" ? "07:30" : window === "midday" ? "15:30" : "22:30";
      free.push({ ...candidate, time });
    }
    times = b.times.length ? [...b.times].sort() : chooseTimes(free, count);
    roles = rolesFor(times.length, b.postsPerDay ? b.perDay : times.length);
  }
  const rows = times
    .map((t, idx) => ({ brand, day, idx, role: roles[idx], slotAt: slotDate(t, s.timezone, now) }))
    .filter((r) => r.slotAt.getTime() > now.getTime() + 20 * 6e4);
  if (rows.length) await db().insert(schema.postSlots).values(rows).onConflictDoNothing();
  return slotsForDay(day, brand);
}
