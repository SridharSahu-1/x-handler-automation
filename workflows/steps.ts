import { meterDraft } from "@/lib/llm/meter";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { InlineKeyboard } from "grammy";
import { db, schema } from "@/lib/db";
import { accountName, getSettings } from "@/lib/settings";
import type { Format } from "@/lib/formats";
import { getStepMetadata, RetryableError } from "workflow";
import { start } from "workflow/api";
import { planTopic, researchDraft, writeDraft, reviewVariant, polishDraft, voiceDraft, directDraft, shootFilm, collectFilm, countShots, startShot, keepShots, queueDesk, finishDraft, failDraft, type FilmOrder, type TopicPlan } from "@/lib/content/pipeline";
import { retryDelay } from "@/lib/llm";
import { checkClip } from "@/lib/video/agnes";
import { publishDraft, getDraft, setDraftStatus, draftParts } from "@/lib/actions/drafts";
import { sendDraftCard, notify } from "@/lib/telegram/send";
import { mediaOf, notReady, publisherMode, fetchMetrics, resolveTweetId, postUrl } from "@/lib/publisher";
import { engagementScore, armTrials } from "@/lib/content/bandit";
import { updateBanditFor } from "@/lib/actions/learning";
import { announcePosted } from "@/lib/telegram/posts";
import { planDay, slotsForDay, dayKey, type Role } from "@/lib/growth/times";
import { fmtLocal } from "@/lib/time";
import { isDryRun } from "@/lib/env";
import { log } from "@/lib/log";
import { brandSettings, SERVICE_NAMES, sideBrands, type Brand } from "@/lib/brands";
import { followCopies, noteFirst } from "@/lib/actions/publications";

/** Time to research, draft and review a post before it goes out. */
const DRAFT_LEAD_MS = 2 * 36e5;

export async function planDayStep() {
  "use step";
  const s = await getSettings();
  if (s.paused) return [];
  const slots = await planDay(s);
  // After the main account's, so the others keep clear of its times. One going wrong must not cost the day.
  for (const b of sideBrands(s)) {
    try {
      slots.push(...(await planDay(s, new Date(), b)));
    } catch (e) {
      await log("plan", `no plan for ${b}: ${e instanceof Error ? e.message : e}`, { level: "error" });
    }
  }
  slots.sort((x, y) => x.slotAt.getTime() - y.slotAt.getTime());
  return slots.filter((x) => x.status === "planned").map((x) => ({ id: x.id, draftAt: new Date(x.slotAt.getTime() - DRAFT_LEAD_MS).toISOString() }));
}

/** Starts a slot's post. Claimed first, so a retry or a second planner can't start it twice. */
export async function startSlotStep(slotId: number) {
  "use step";
  const s = await getSettings();
  if (s.paused) return null;
  const [slot] = await db().update(schema.postSlots).set({ status: "started" }).where(and(eq(schema.postSlots.id, slotId), eq(schema.postSlots.status, "planned"))).returning();
  if (!slot) return null;
  if (slot.brand !== "tech" && !brandSettings(s, slot.brand).on) return null; // switched off since the morning
  // Imported here: daily-post imports these steps.
  const { dailyPost } = await import("./daily-post");
  const run = await start(dailyPost, [{ slot: slot.slotAt.toISOString(), role: slot.role as Role, slotId: slot.id, ...(slot.brand === "tech" ? {} : { brand: slot.brand }) }]);
  await db().update(schema.postSlots).set({ runId: run.runId }).where(eq(schema.postSlots.id, slotId));
  return run.runId;
}

export async function isPausedStep() {
  "use step";
  return (await getSettings()).paused;
}

export async function timingStep(manual: boolean, slotIso?: string) {
  "use step";
  const s = await getSettings();
  const now = Date.now();
  if (manual) {
    const deadline = new Date(now + s.approvalTimeoutMinutes * 6e4);
    return { slot: new Date(now).toISOString(), deadline: deadline.toISOString(), threshold: s.autoPostThreshold, tz: s.timezone };
  }
  const jitter = Math.round((Math.random() * 2 - 1) * s.jitterMinutes * 6e4);
  let slot = (slotIso ? new Date(slotIso).getTime() : now) + jitter;
  // Drafting started late (or the slot is too close): give yourself at least 20 min to review.
  if (slot < now + 20 * 6e4) slot = now + 20 * 6e4;
  return { slot: new Date(slot).toISOString(), deadline: new Date(slot).toISOString(), threshold: s.autoPostThreshold, tz: s.timezone };
}

export async function planStep(forceTopic?: string, format?: Format, role?: Role, brand?: Brand): Promise<TopicPlan> {
  "use step";
  return planTopic({ forceTopic, format, role, brand });
}

/** Free-tier limits clear within minutes: wait them out instead of burning retries back to back. */
async function waitOutLimits<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const pause = retryDelay(msg, getStepMetadata().attempt);
    if (pause) throw new RetryableError(msg, { retryAfter: pause });
    throw e;
  }
}

export async function researchDraftStep(plan: TopicPlan, kind: "daily" | "manual" | "intro") {
  "use step";
  return waitOutLimits(() => researchDraft(plan, kind));
}
researchDraftStep.maxRetries = 4;

export async function writeDraftStep(draftId: number) {
  "use step";
  return waitOutLimits(() => meterDraft(draftId, () => writeDraft(draftId)));
}
writeDraftStep.maxRetries = 4;

export async function reviewVariantStep(draftId: number, index: number) {
  "use step";
  return waitOutLimits(() => meterDraft(draftId, () => reviewVariant(draftId, index)));
}
reviewVariantStep.maxRetries = 5;

export async function polishDraftStep(draftId: number) {
  "use step";
  await meterDraft(draftId, () => polishDraft(draftId));
}
// An extra: if it's cut short, the reel goes ahead with the script it has.
polishDraftStep.maxRetries = 1;

export async function voiceDraftStep(draftId: number) {
  "use step";
  await meterDraft(draftId, () => voiceDraft(draftId));
}
voiceDraftStep.maxRetries = 1;

export async function directDraftStep(draftId: number) {
  "use step";
  await meterDraft(draftId, () => directDraft(draftId));
}
directDraftStep.maxRetries = 1;

export async function shootFilmStep(draftId: number) {
  "use step";
  return meterDraft(draftId, () => shootFilm(draftId));
}
// Asked twice, it would be filmed (and paid for) twice.
shootFilmStep.maxRetries = 0;
export async function collectFilmStep(draftId: number, order: FilmOrder) {
  "use step";
  return collectFilm(draftId, order);
}

// Filming a story: asking and checking are quick steps, the waiting in between is the workflow's.
export async function countShotsStep(draftId: number) {
  "use step";
  return countShots(draftId);
}
export async function startShotStep(draftId: number, i: number, frame?: string) {
  "use step";
  return meterDraft(draftId, () => startShot(draftId, i, frame));
}
// Asked twice, it would be filmed twice.
startShotStep.maxRetries = 0;
export async function checkShotStep(id: string) {
  "use step";
  return checkClip(id);
}
export async function keepShotsStep(draftId: number, shots: (string | null)[]) {
  "use step";
  await keepShots(draftId, shots);
}

export async function deviceStep(draftId: number, redraw: boolean) {
  "use step";
  try {
    return await meterDraft(draftId, () => queueDesk(getStepMetadata().stepId, draftId, redraw));
  } catch {
    console.warn("Device preparation failed for draft", draftId);
    return null;
  }
}

export async function deviceResultStep(id: number) {
  "use step";
  const { poll } = await import("@/lib/render/queue");
  return poll(id);
}

export async function finishDraftStep(draftId: number, remote?: import("@/lib/render/protocol").Result & { fingerprint: string }) {
  "use step";
  return meterDraft(draftId, () => finishDraft(draftId, remote));
}
// Rendering a reel can be cut short by a busy instance; one more try is worth it.
finishDraftStep.maxRetries = 2;

export async function failDraftStep(draftId: number, message: string) {
  "use step";
  await failDraft(draftId, message);
  await notify(`❌ Draft #${draftId} failed: ${message.slice(0, 300)}\nTry /new again in a few minutes.`);
}

export async function presentStep(draftId: number, runId: string, token: string, slotIso: string | null, slotId?: number) {
  "use step";
  await db()
    .update(schema.drafts)
    .set({ runId, hookToken: token, scheduledFor: slotIso ? new Date(slotIso) : null, updatedAt: new Date() })
    .where(eq(schema.drafts.id, draftId));
  if (slotId) await db().update(schema.postSlots).set({ draftId }).where(eq(schema.postSlots.id, slotId));
  const d = (await getDraft(draftId))!;
  const msgId = await sendDraftCard(d);
  if (msgId) await db().update(schema.drafts).set({ telegramMessageId: msgId }).where(eq(schema.drafts.id, draftId));
}

export async function markStep(draftId: number, status: string, message?: string) {
  "use step";
  await setDraftStatus(draftId, status);
  if (message) await notify(message);
}

/** On approval timeout: post only if the chosen variant passed every gate and clears the bar. */
export async function autoPostAllowedStep(draftId: number, threshold: number) {
  "use step";
  const d = await getDraft(draftId);
  if (!d || d.status !== "pending") return false;
  const v = d.variants[d.chosen];
  if (v?.asset?.kind === "reel" && !v.videoUrl) return false;
  if (await notReady(d.brand, mediaOf(v), d.destinations)) return false;
  if (d.editedText) return true; // you already touched it
  return !!v && !v.problems?.length && (v.scores?.human ?? 0) >= threshold && (v.scores?.reportRisk ?? 10) <= 3;
}

export async function publishStep(draftId: number) {
  "use step";
  if ((await getSettings()).paused) {
    await setDraftStatus(draftId, "skipped");
    await notify(`⏸ Paused, so draft #${draftId} was not posted.`);
    return null;
  }
  return publishDraft(draftId);
}

/** Which account a draft belongs to now: you may have moved it since it was made. */
export async function draftBrandStep(draftId: number): Promise<Brand | undefined> {
  "use step";
  return (await getDraft(draftId))?.brand;
}

export async function publisherModeStep(brand?: Brand) {
  "use step";
  if (brand && brand !== "tech") return "buffer" as const;
  return publisherMode();
}

export async function announcePostedStep(postId: number) {
  "use step";
  await announcePosted(postId);
}

/** Buffer: if the post was still sending when announced, fetch the real link once it's out. */
export async function resolveTweetStep(postId: number) {
  "use step";
  const [p] = await db().select().from(schema.posts).where(eq(schema.posts.id, postId));
  if (!p || p.deleted || isDryRun()) return;
  for (const c of await followCopies(p, false)) await notify(`⚠️ Post #${postId} didn't go out on ${SERVICE_NAMES[c.service]}: ${esc(c.error ?? "")}. Try again on the Posts page.`);
  if (p.provider !== "buffer" || p.tweetId || p.link || !p.externalId) return;
  const r = await resolveTweetId(p.externalId, p);
  if (r.tweetId || r.link || r.failed) await noteFirst(p, { link: r.link ?? postUrl(r.tweetId), error: r.failed });
  if (r.tweetId) {
    await db().update(schema.posts).set({ tweetId: r.tweetId }).where(eq(schema.posts.id, postId));
    await notify(`🔗 Post #${postId} is live: ${postUrl(r.tweetId)}`);
  } else if (r.link && p.brand !== "tech") {
    await db().update(schema.posts).set({ link: r.link }).where(eq(schema.posts.id, postId));
    await notify(`🔗 ${await accountName(p.brand)} #${postId} is live: ${r.link}`);
  } else if (r.failed) {
    await notify(`⚠️ Buffer couldn't publish post #${postId}: ${r.failed}`);
  }
}

export async function metricsStep(postId: number, checkpoint: "1h" | "6h" | "24h" | "72h") {
  "use step";
  const [p] = await db().select().from(schema.posts).where(eq(schema.posts.id, postId));
  if (!p || p.deleted) return null;
  // The other networks' numbers come from Buffer, which refreshes them about once a day.
  if ((checkpoint === "24h" || checkpoint === "72h") && !isDryRun()) await followCopies(p, true);
  const m = await fetchMetrics(p, await ownReplyCount(p.draftId), checkpoint === "1h" || checkpoint === "6h");
  if (!m) {
    if (p.provider === "manual" && !p.tweetId && checkpoint === "1h" && !isDryRun()) {
      await notify(`🔗 Paste the link to post #${postId} here so I can track its likes and replies.`);
    } else if (!isDryRun()) {
      await log("metrics", `no metrics yet for post ${postId} at ${checkpoint}`, { level: "warn" });
    }
    return null;
  }
  const score = engagementScore(m);
  await db().insert(schema.metrics).values({ postId, checkpoint, ...m, score });
  await noteFirst(p, { stats: m });
  const full = p.provider === "xapi";
  const parts = [
    m.impressions || full ? `👁 ${m.impressions}` : "",
    `❤️ ${m.likes}`,
    `💬 ${m.replies}`,
    m.reposts || full ? `🔁 ${m.reposts}` : "",
    full ? `🗨 ${m.quotes} · 🔖 ${m.bookmarks} · 👤 ${m.profileClicks}` : "",
  ].filter(Boolean);
  await notify(
    `📊 <b>${checkpoint}</b> · ${p.brand === "tech" ? "" : `${await accountName(p.brand)} · `}post #${postId}\n${parts.join(" · ")}\nscore ${score.toFixed(4)}${m.replies ? "\n→ go reply to the comments" : ""}`,
    checkpoint === "1h" ? new InlineKeyboard().text("🗑 Delete", `del:${postId}`) : undefined,
  );
  return score;
}

/** How many replies under the post are your own: thread follow-ups plus the source-link reply. */
async function ownReplyCount(draftId: number | null) {
  const d = draftId ? await getDraft(draftId) : null;
  if (!d) return 0;
  return draftParts(d).length - 1 + (d.variants[d.chosen]?.selfReply ? 1 : 0);
}

/** Manual mode has no metrics feed, so you rate the post in one tap; that trains the bandit. */
export async function askRatingStep(postId: number) {
  "use step";
  const [p] = await db().select().from(schema.posts).where(eq(schema.posts.id, postId));
  if (!p || p.deleted || isDryRun()) return;
  const kb = new InlineKeyboard().text("💀", `rt:${postId}:1`).text("😐", `rt:${postId}:2`).text("👍", `rt:${postId}:3`).text("🔥", `rt:${postId}:4`);
  await notify(`📊 How did post #${postId} do after a day?${p.tweetId ? `\n${postUrl(p.tweetId)}` : ""}\n💀 flopped · 😐 meh · 👍 decent · 🔥 popped off`, kb);
}

/** Right after a post goes live: what to do in the window that decides its reach. */
export async function liveWindowStep(postId: number) {
  "use step";
  const [p] = await db().select().from(schema.posts).where(eq(schema.posts.id, postId));
  // The advice is about X; the other accounts may not even be there.
  if (!p || p.deleted || p.brand !== "tech" || isDryRun()) return;
  const kb = new InlineKeyboard();
  const url = postUrl(p.tweetId);
  const { timezone } = await getSettings();
  const next = (await slotsForDay(dayKey(timezone), "tech")).find((x) => x.slotAt.getTime() > Date.now() + 30 * 6e4);
  if (url) kb.url("👀 Open your post", url);
  await notify(
    [
      `🟢 <b>Post #${postId} is live: stay around for ~45 min</b>`,
      "X tests new posts from small accounts on strangers for the first 2 hours. What you do now matters most:",
      "1. Reply to every comment within minutes (I'll check for new ones every ~12 min).",
      "2. Do 3-5 replies on other fresh posts now: people who see your replies click through to your profile and find this post.",
      `3. Don't post anything extra${next ? `: your next one is planned for ${fmtLocal(next.slotAt, timezone)}` : " today"}. Posts too close together compete with each other.`,
    ].join("\n"),
    kb,
  );
}

/** New comments on this post, with drafted replies (free, via Monid). */
export async function commentsStep(postId: number) {
  "use step";
  const { checkComments } = await import("@/lib/actions/comments");
  return checkComments({ postIds: [postId] });
}

export async function banditStep(postId: number) {
  "use step";
  await updateBanditFor(postId);
}

const esc = (t: string) => t.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);

export async function weeklyDigestStep() {
  "use step";
  const since = new Date(Date.now() - 7 * 864e5);
  const posts = await db().select().from(schema.posts).where(isNotNull(schema.posts.id)).orderBy(desc(schema.posts.id)).limit(20);
  const recent = posts.filter((p) => p.postedAt >= since && !p.deleted);
  const ms = await db().select().from(schema.metrics).where(eq(schema.metrics.checkpoint, "24h"));
  const rows = recent.map((p) => ({ p, m: ms.find((x) => x.postId === p.id) })).sort((a, b) => (b.m?.score ?? 0) - (a.m?.score ?? 0));
  const s = await getSettings();
  const arms = Object.entries(s.bandit)
    .map(([k, v]) => ({ k, mean: v.a / (v.a + v.b), n: armTrials(v) }))
    .filter((a) => a.n > 0)
    .sort((a, b) => b.mean - a.mean)
    .slice(0, 3);
  const totalImpr = rows.reduce((t, r) => t + (r.m?.impressions ?? 0), 0);
  const { hasMonid, xProfile } = await import("@/lib/research/monid");
  const { myHandle } = await import("@/lib/actions/comments");
  const handle = hasMonid() ? await myHandle().catch(() => "") : "";
  const profile = handle ? await xProfile(handle).catch(() => null) : null;
  const { weeklyGrowthLines } = await import("@/lib/growth/coach");
  const growth = await weeklyGrowthLines().catch(() => [] as string[]);
  await notify(
    [
      `🗓 <b>Weekly digest</b>: ${recent.length} posts, ${totalImpr} impressions${profile && !growth.length ? `, ${profile.followers} followers` : ""}`,
      ...growth,
      rows[0] ? `🏆 Best: "${esc(rows[0].p.text.slice(0, 120))}" (${rows[0].m?.impressions ?? 0} impr)` : "",
      rows.length > 1 ? `📉 Weakest: "${esc(rows.at(-1)!.p.text.slice(0, 80))}"` : "",
      arms.length ? `What's working: ${esc(arms.map((a) => `${a.k} (${Math.round(a.mean * 100)}%)`).join(", "))}` : "Not enough data yet; still exploring formats.",
    ].filter(Boolean).join("\n"),
  );
}
