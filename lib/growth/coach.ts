import { InlineKeyboard } from "grammy";
import { and, desc, eq, gte, inArray, lt } from "drizzle-orm";
import { db, schema } from "../db";
import { getSettings } from "../settings";
import { latestMetrics } from "../queries";
import { notify } from "../telegram/send";
import { hasMonid, xProfile, type XProfile } from "../research/monid";
import { myHandle } from "../actions/comments";
import { followSuggestions, regulars } from "./accounts";
import { RADAR_RUNS } from "../actions/replies";
import { slotDate } from "../time";
import { dayKey } from "./times";
import { todaysPlan, ROLE_LABELS } from "./plan";

const esc = (t: string) => t.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);

/** Daily targets for growing from zero. Replies are the lever; follows build the mutual graph. */
export const GOALS = { replies: 20, follows: 15, followingCap: 400, regulars: 15 };

/** Facts from X's published ranking code, turned into things to do. One a day. */
export const TIPS = [
  "A reply from someone who follows you back is weighted 4× a normal reply on your posts. Mutuals are the whole game early on.",
  "Likes barely move ranking (0.7). A reply is 5, a quote 7, someone copying your link to share it 20. Write things people want to answer or send to a friend.",
  "New accounts get a trial: posts under 2 hours old with under 200 views get shown to some strangers. Be online for the first hour to reply to every comment.",
  "Your 2nd post in someone's feed counts half, the 3rd a quarter. That's why your 3 posts are spread at least 3 hours apart.",
  "Posts older than 48 hours never appear in For You again. Replying on a 2-day-old post is wasted effort; aim for posts under 6 hours old.",
  "\"Not interested\" (-62) and mutes (-59) hurt far more than likes help. Stay in your lane: Indian dev life, tech, and memes your audience gets.",
  "Engagement bait (\"reply YES if…\", \"follow for follow\") gets labelled by Grok and loses its reply and share points. Ask real questions instead.",
  "Reply to small and mid accounts (1k-50k followers). They read their replies, reply back, and follow back. Mega accounts bury you.",
  "Pick 15-20 regulars and show up in their replies almost daily. In 2-3 weeks they know your name; that's where follow-backs come from.",
  "People follow a person, not a feed. Build-in-public posts (what you built, what broke) convert profile visits into follows.",
  "Your bio decides the follow. Say who you are and what they'll get: \"full-stack dev in Bengaluru · building AI agents · dev memes\".",
  "Your post's language matters: the new-author trial only shows it to people who read that language. Keep Hinglish posts easy for English readers too.",
  "Time spent reading counts, and X now favours posts people read all the way through. Short, punchy lines beat dense paragraphs.",
  "Join 2-3 X Communities for Indian devs. Community posts reach members even when you have no followers.",
];

export function tipOfDay(now = new Date()) {
  return TIPS[Math.floor(now.getTime() / 864e5) % TIPS.length];
}

const localMidnight = (tz: string, now = new Date()) => slotDate("00:00", tz, now);

/** Your profile right now, saved as today's snapshot. Null without Monid or a known handle. */
export async function snapshot(): Promise<XProfile | null> {
  if (!hasMonid()) return null;
  const s = await getSettings();
  const handle = await myHandle().catch(() => "");
  if (!handle) return null;
  const p = await xProfile(handle).catch(() => null);
  if (!p) return null;
  const day = dayKey(s.timezone);
  await db()
    .insert(schema.growthSnapshots)
    .values({ day, followers: p.followers, following: p.following, posts: p.posts })
    .onConflictDoUpdate({ target: schema.growthSnapshots.day, set: { followers: p.followers, following: p.following, posts: p.posts, takenAt: new Date() } });
  return p;
}

/** Follower change versus the latest snapshot from `days` ago or earlier (null before there's history). */
async function followerDelta(now: number, days: number, tz: string): Promise<number | null> {
  const rows = await db().select().from(schema.growthSnapshots).where(lt(schema.growthSnapshots.day, dayKey(tz))).orderBy(desc(schema.growthSnapshots.day)).limit(10);
  if (!rows.length) return null;
  const before = dayKey(tz, new Date(Date.now() - days * 864e5));
  const ref = rows.find((r) => r.day <= before) ?? rows.at(-1)!;
  return now - ref.followers;
}

const signed = (n: number | null) => (n === null ? "" : n > 0 ? `+${n}` : `${n}`);

async function repliesDone(since: Date) {
  const rows = await db()
    .select({ mode: schema.replySuggestions.mode })
    .from(schema.replySuggestions)
    .where(and(eq(schema.replySuggestions.status, "used"), gte(schema.replySuggestions.createdAt, since)));
  return rows;
}

/** Problems with the profile that cost follows, each with what to do. */
export function profileFixes(p: XProfile | null, hasIntro: boolean): string[] {
  const out: string[] = [];
  if (p) {
    const bio = (p.bio ?? "").trim();
    if (bio.length < 40 || /trying to learn everything/i.test(bio))
      out.push(`🪪 <b>Fix your bio</b>: it should say who you are and why to follow. e.g. <code>Full-stack dev in Bengaluru · building AI agents · sharing what I learn + dev memes 😭</code> (or /profile for options)`);
  }
  if (!hasIntro) out.push("📌 <b>Pin an intro post</b>: people check it before following. Send /intro and I'll draft one.");
  return out;
}

export async function morningBriefing() {
  const s = await getSettings();
  const p = await snapshot();
  const yesterday = new Date(localMidnight(s.timezone).getTime() - 864e5);
  const doneYesterday = (await repliesDone(yesterday)).length;
  const regs = await regulars();
  const following = p?.following ?? 0;
  const follows = following < GOALS.followingCap ? await followSuggestions(8, s.xHandle) : [];
  const [intro] = await db().select({ id: schema.drafts.id }).from(schema.drafts).where(and(eq(schema.drafts.kind, "intro"), eq(schema.drafts.status, "posted"))).limit(1);
  const fixes = profileFixes(p, !!intro);
  const perRun = Math.ceil(s.replySuggestionsPerDay / RADAR_RUNS);

  const lines: string[] = ["🌅 <b>Today's plan</b>"];
  if (p) {
    const d1 = await followerDelta(p.followers, 1, s.timezone);
    const d7 = await followerDelta(p.followers, 7, s.timezone);
    lines.push(`📈 <b>${p.followers}</b> followers${d1 !== null ? ` (${signed(d1)} since yesterday${d7 !== null ? `, ${signed(d7)} this week` : ""})` : ""} · following ${p.following}`);
  }
  lines.push("");
  let n = 1;
  lines.push(`${n++}. 💬 <b>Reply to ${GOALS.replies} posts</b> (yesterday: ${doneYesterday}). ~${perRun} ideas arrive at 9:00, 13:00, 16:30 and 21:00. Funny, kind or useful, never "actually…".`);
  if (follows.length) lines.push(`${n++}. 👥 <b>Follow up to ${GOALS.follows} people</b>: the ${follows.length} below post in your niche (you got reply ideas on their posts), plus anyone whose reply you enjoyed today.`);
  else if (following < GOALS.followingCap) lines.push(`${n++}. 👥 <b>Follow ${GOALS.follows} Indian devs</b> (1k-50k followers) whose posts you'd reply to.`);
  if (regs.length) lines.push(`${n++}. ⭐ <b>Check your regulars</b> and reply to anything new (buttons below).`);
  else lines.push(`${n++}. ⭐ <b>Pick your regulars</b>: tap ⭐ on reply ideas, or /regular handle. Aim for ${GOALS.regulars} people you reply to most days.`);
  const clock = (d: Date) => d.toLocaleTimeString("en-GB", { timeZone: s.timezone, hour: "2-digit", minute: "2-digit" });
  const plan = await todaysPlan(s);
  if (plan.length) lines.push(`${n++}. 📝 <b>Your posts today</b>: ${plan.map((x) => `${clock(x.at)} ${ROLE_LABELS[x.role]}`).join(" · ")}. Drafts arrive ~2h before each. Be online for ~45 min after each one to reply to every comment.`);
  else lines.push(`${n++}. 📝 <b>No posts planned today</b>. /new, /reel or /meme makes one now.`);
  for (const f of fixes) lines.push(`${n++}. ${f}`);
  lines.push("", `💡 ${tipOfDay()}`);

  const kb = new InlineKeyboard();
  follows.forEach((a, i) => {
    kb.url(`➕ @${a.displayHandle}${a.followers ? ` · ${compact(a.followers)}` : ""}`, `https://x.com/${a.displayHandle}`);
    if (i % 2) kb.row();
  });
  if (follows.length % 2) kb.row();
  regs.slice(0, 6).forEach((a, i) => {
    kb.url(`⭐ @${a.displayHandle}`, `https://x.com/${a.displayHandle}`);
    if (i % 3 === 2) kb.row();
  });
  kb.row();
  if (s.replySuggestionsPerDay < 12) kb.text("⚙️ Send me 20 reply ideas a day", "cfg:radar20");
  await notify(lines.join("\n"), kb);
}

export async function eveningRecap() {
  const s = await getSettings();
  const p = await snapshot();
  const today = localMidnight(s.timezone);
  const done = await repliesDone(today);
  const week = await repliesDone(new Date(Date.now() - 7 * 864e5));
  const posts = await db().select().from(schema.posts).where(and(gte(schema.posts.postedAt, today), eq(schema.posts.deleted, false))).orderBy(schema.posts.id);
  const numbers = posts.length ? latestMetrics(await db().select().from(schema.metrics).where(inArray(schema.metrics.postId, posts.map((x) => x.id)))) : new Map<number, typeof schema.metrics.$inferSelect>();
  const all = [...numbers.values()];
  const total = (k: "likes" | "replies") => (all.length ? all.reduce((t, x) => t + x[k], 0) : null);

  const lines = ["🌙 <b>How today went</b>"];
  lines.push(`💬 Replies: <b>${done.length}/${GOALS.replies}</b>${done.length >= GOALS.replies ? " 🔥" : ""}`);
  if (p) {
    const d1 = await followerDelta(p.followers, 1, s.timezone);
    lines.push(`📈 Followers: <b>${p.followers}</b>${d1 !== null ? ` (${signed(d1)} today)` : ""}`);
  }
  for (const post of posts) {
    const m = numbers.get(post.id);
    lines.push(`📝 ${esc((post.format ?? "post"))} #${post.id}: ${m ? `👁 ${m.impressions} · ❤️ ${m.likes} · 💬 ${m.replies}` : "no numbers yet"}`);
  }
  lines.push("", ...suggestions({ repliesToday: done.length, repliesWeek: week.length, followersDelta7: p ? await followerDelta(p.followers, 7, s.timezone) : null, postLikes: total("likes"), postReplies: total("replies"), regulars: (await regulars()).length }));
  lines.push("", "🛠 What did you build or learn today? Send <code>/build one line about it</code> and I'll turn it into a build-in-public post.");
  await notify(lines.join("\n"));
}

/** Rule-based next steps from today's numbers. */
export function suggestions(d: { repliesToday: number; repliesWeek: number; followersDelta7: number | null; postLikes: number | null; postReplies: number | null; regulars: number }): string[] {
  const out: string[] = [];
  if (d.repliesToday === 0) out.push("👉 No replies marked today. Replies are ~80% of growth right now: do 5 before bed (fresh ideas are coming). Tap ✅ Done on each so I can track it.");
  else if (d.repliesToday < GOALS.replies / 2) out.push(`👉 ${GOALS.replies - d.repliesToday} replies short. Even 5 more tonight helps: night posts in India get a second wave.`);
  else if (d.repliesToday >= GOALS.replies) out.push("👉 Goal hit. Tomorrow, reply to the same regulars again: repetition is what turns into follow-backs.");
  if (d.regulars < 5) out.push("👉 Add regulars: tap ⭐ on a reply idea when the author feels like your kind of person.");
  if (d.followersDelta7 !== null && d.followersDelta7 <= 0 && d.repliesWeek >= 50) out.push("👉 Replies but no new followers this week: check your bio and pinned post. Profile visitors need a reason to follow.");
  if (d.postReplies) out.push("👉 Your posts got comments: reply to each one (each back-and-forth counts as a reply for X's ranking).");
  else if (d.postLikes === 0) out.push("👉 No likes today. Normal at this size: posts start working once you have mutuals. Keep replying.");
  return out;
}

const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10_000 ? 0 : 1)}k` : String(n));

/** Lines for the Monday digest: growth over the week and how you replied. */
export async function weeklyGrowthLines(): Promise<string[]> {
  const s = await getSettings();
  const week = await repliesDone(new Date(Date.now() - 7 * 864e5));
  const byMode = new Map<string, number>();
  for (const r of week) byMode.set(r.mode ?? "other", (byMode.get(r.mode ?? "other") ?? 0) + 1);
  const p = await snapshot();
  const d7 = p ? await followerDelta(p.followers, 7, s.timezone) : null;
  return [
    p ? `📈 ${p.followers} followers (${d7 === null ? "first week tracked" : `${signed(d7)} this week`}) · following ${p.following}` : "",
    `💬 ${week.length} replies this week (goal ${GOALS.replies * 7})${byMode.size ? `: ${esc([...byMode].map(([k, v]) => `${k} ${v}`).join(", "))}` : ""}`,
    `⭐ ${(await regulars()).length} regulars`,
  ].filter(Boolean);
}
