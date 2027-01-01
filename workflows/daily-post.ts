import { deviceRender } from "./device";
import { createHook, getWorkflowMetadata, sleep } from "workflow";
import type { Decision } from "@/lib/actions/drafts";
import type { Format, Look } from "@/lib/formats";
import type { Brand } from "@/lib/brands";
import type { Role } from "@/lib/growth/times";
import {
  isPausedStep,
  timingStep,
  planStep,
  researchDraftStep,
  writeDraftStep,
  reviewVariantStep,
  polishDraftStep,
  voiceDraftStep,
  directDraftStep,
  shootFilmStep,
  collectFilmStep,
  countShotsStep,
  startShotStep,
  checkShotStep,
  keepShotsStep,
  finishDraftStep,
  failDraftStep,
  presentStep,
  markStep,
  autoPostAllowedStep,
  publishStep,
  announcePostedStep,
  metricsStep,
  banditStep,
  publisherModeStep,
  draftBrandStep,
  resolveTweetStep,
  askRatingStep,
  commentsStep,
  liveWindowStep,
} from "./steps";

type Timeout = { action: "timeout" };
type Kind = "daily" | "manual" | "intro";

/** Has the 3D characters act a story out: about 10 minutes on the studio's machines, so it's asked about, not waited for. */
async function shoot(draftId: number) {
  try {
    const order = await shootFilmStep(draftId);
    for (let n = 0; order && n < 80; n++) {
      await sleep("30s");
      if (await collectFilmStep(draftId, order)) return;
    }
  } catch {
    // Without the film the story is told by AI shots or our own animation.
  }
}

/** Has a story's shots filmed. The free queue is often full: it's asked once a minute, and what never got in is animated by us instead. */
async function film(draftId: number) {
  try {
    const count = await countShotsStep(draftId);
    if (!count) return;
    let waits = 12;
    const shots: Promise<string | null>[] = [];
    for (let i = 0; i < count; i++) {
      let asked = await startShotStep(draftId, i);
      while (asked && "busy" in asked && waits-- > 0) {
        const frame: string = asked.busy;
        await sleep("1m");
        asked = await startShotStep(draftId, i, frame);
      }
      if (asked && "busy" in asked) break;
      shots.push(asked ? clip(asked.id) : Promise.resolve(null));
    }
    const urls = await Promise.all(shots);
    await keepShotsStep(draftId, Array.from({ length: count }, (_, i) => urls[i] ?? null));
  } catch {
    // A story without its shots is still a story.
  }
}
async function clip(id: string): Promise<string | null> {
  try {
    for (let n = 0; n < 24; n++) {
      await sleep("15s");
      const r = await checkShotStep(id);
      if (r.state === "done") return r.url;
      if (r.state === "failed") return null;
    }
  } catch { /* told by our own animation */ }
  return null;
}

/** Research, writing, then each variant's review, then images: one step each so none hits the step time limit. */
async function buildDraft(plan: Awaited<ReturnType<typeof planStep>>, kind: Kind) {
  const draftId = await researchDraftStep(plan, kind);
  try {
    const count = await writeDraftStep(draftId);
    for (let i = 0; i < count; i++) await reviewVariantStep(draftId, i);
    await polishDraftStep(draftId);
    await voiceDraftStep(draftId);
    await directDraftStep(draftId);
    await shoot(draftId);
    await film(draftId);
    const result = await deviceRender(draftId, false);
    return await finishDraftStep(draftId, result);
  } catch (e) {
    await failDraftStep(draftId, e instanceof Error ? e.message : String(e));
    throw e;
  }
}

/**
 * One post, end to end: plan → draft → Telegram/dashboard approval (with regen loop)
 * → post at the slot (or on timeout if quality clears the bar) → metrics (or your rating) → bandit update.
 * The day plan starts one of these per slot; `role` says what the slot is for.
 */
export async function dailyPost(
  opts: { manual?: boolean; forceTopic?: string; format?: Format; /** Reels: how it should look. */ look?: Look; /** Which account it is for; the main one when left out. */ brand?: Brand; kind?: "daily" | "manual" | "intro"; slot?: string; role?: Role; slotId?: number } = {},
) {
  "use workflow";
  const manual = !!opts.manual;
  const kind = opts.kind ?? (manual ? "manual" : "daily");
  if (!manual && (await isPausedStep())) return { status: "paused" };

  const { workflowRunId } = getWorkflowMetadata();
  const timing = await timingStep(manual, opts.slot);
  const token = `approval:${workflowRunId}`;
  const hook = createHook<Decision>({ token });
  const events = hook[Symbol.asyncIterator]();

  let plan = await planStep(opts.forceTopic, opts.format, opts.role, opts.brand);
  let draftId = await buildDraft({ ...plan, look: opts.look }, kind);
  await presentStep(draftId, workflowRunId, token, manual ? null : timing.slot, opts.slotId);

  const deadline: Promise<Timeout> = sleep(new Date(timing.deadline)).then(() => ({ action: "timeout" }) as const);
  let postNow = manual;
  let regens = 0;

  for (;;) {
    const ev = await Promise.race([events.next().then((r) => r.value as Decision), deadline]);
    if (ev.action === "timeout") {
      if (!manual && (await autoPostAllowedStep(draftId, timing.threshold))) {
        await markStep(draftId, "approved", `⏰ No response, and draft #${draftId} cleared the quality bar, so it's going out now.`);
        break;
      }
      await markStep(draftId, "expired", `⌛ Draft #${draftId} missed its approval window${manual ? "" : " and didn't clear the auto-post bar"}. Nothing posted. You can still approve it or tap Post now later.`);
      return { status: "expired", draftId };
    }
    if (ev.action === "skip") {
      await markStep(draftId, "skipped");
      return { status: "skipped", draftId };
    }
    if (ev.action === "regen") {
      if (++regens > 6) {
        await markStep(draftId, "skipped", "Too many regenerations for one slot. Skipping today; tell me what's off with /voice or in the dashboard.");
        return { status: "skipped", draftId };
      }
      await markStep(draftId, "skipped");
      const brand = (await draftBrandStep(draftId)) ?? opts.brand;
      if (ev.reason === "topic") plan = await planStep(undefined, opts.format, opts.role, brand);
      else plan = { ...plan, brand };
      draftId = await buildDraft({ ...plan, look: opts.look }, kind);
      await presentStep(draftId, workflowRunId, token, manual ? null : timing.slot, opts.slotId);
      continue;
    }
    // approve
    await markStep(draftId, "approved");
    if (ev.now) postNow = true;
    break;
  }

  // Approved for the slot: keep listening so "Post now" or "Skip" still work while we wait.
  if (!postNow) {
    const slot: Promise<Timeout> = sleep(new Date(timing.slot)).then(() => ({ action: "timeout" }) as const);
    for (;;) {
      const ev = await Promise.race([events.next().then((r) => r.value as Decision), slot]);
      if (ev.action === "timeout" || (ev.action === "approve" && ev.now)) break;
      if (ev.action === "skip") {
        await markStep(draftId, "skipped");
        return { status: "skipped", draftId };
      }
      // A plain re-approve or a regen request after approval: ignore and keep waiting.
    }
  }
  const postId = await publishStep(draftId);
  if (!postId) return { status: "not-posted", draftId };
  await announcePostedStep(postId);

  // Learning loop. Each provider exposes different data, at different speeds.
  const mode = await publisherModeStep(await draftBrandStep(draftId));
  if (mode === "xapi") {
    await liveWindowStep(postId);
    await sleep("15m");
    await commentsStep(postId);
    await sleep("15m");
    await commentsStep(postId);
    await sleep("30m");
    await metricsStep(postId, "1h");
    await commentsStep(postId);
    await sleep("5h");
    await metricsStep(postId, "6h");
    await commentsStep(postId);
    await sleep("18h");
    await metricsStep(postId, "24h");
    await banditStep(postId);
  } else if (mode === "buffer") {
    // Live likes/replies come from X's public embed data; Buffer adds impressions about once a day.
    await sleep("5m");
    await resolveTweetStep(postId);
    // The first ~2 hours decide a new account's reach: ping you to be around, and check for
    // comments often so you can answer them while the post is still being tested.
    await liveWindowStep(postId);
    await sleep("12m");
    await commentsStep(postId);
    await sleep("12m");
    await commentsStep(postId);
    await sleep("15m");
    await commentsStep(postId);
    await sleep("16m");
    await metricsStep(postId, "1h");
    await commentsStep(postId);
    await sleep("5h");
    await metricsStep(postId, "6h");
    await commentsStep(postId);
    await sleep("20h");
    await metricsStep(postId, "24h");
    await banditStep(postId);
    await sleep("46h");
    await metricsStep(postId, "72h");
  } else {
    // Manual: numbers appear once you've pasted the post's link; without it, a 1-tap rating teaches the bandit.
    await sleep("1h");
    await metricsStep(postId, "1h");
    await commentsStep(postId);
    await sleep("5h");
    await metricsStep(postId, "6h");
    await commentsStep(postId);
    await sleep("18h");
    const score = await metricsStep(postId, "24h");
    if (score === null) await askRatingStep(postId);
    else await banditStep(postId);
  }
  return { status: "posted", draftId, postId };
}
