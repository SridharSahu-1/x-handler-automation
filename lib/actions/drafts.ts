import { and, isNull, desc, eq, inArray } from "drizzle-orm";
import { resumeHook } from "workflow/api";
import { FatalError } from "workflow";
import { db, schema } from "../db";
import { destinationsFor, mediaOf, publish, publishSide, copySide, notReady, unpublish, postUrl, crossPostToThreads, crossPostToInstagram } from "../publisher";
import { embedText } from "../llm";
import { fitsTweet } from "../content/length";
import { log } from "../log";
import { canReviewDraft } from "../draft-status";
import { draftParts, splitThread, joinThread } from "../content/thread";
import { getSettings } from "../settings";
import { type Brand, brandName, SERVICE_NAMES, type Service } from "../brands";

/** What the approval hook of a running daily-post workflow receives. Shared by Telegram + dashboard. */
export type Decision =
  | { action: "approve"; variant?: number; now?: boolean }
  | { action: "skip" }
  | { action: "regen"; reason?: string; note?: string };

export async function getDraft(id: number) {
  const [d] = await db().select().from(schema.drafts).where(eq(schema.drafts.id, id));
  return d ?? null;
}

type DraftRow = NonNullable<Awaited<ReturnType<typeof getDraft>>>;

export { draftParts, splitThread, joinThread };

export function draftText(d: Pick<DraftRow, "editedText" | "variants" | "chosen">) {
  return draftParts(d)[0] ?? "";
}

/** Sends a decision to the waiting workflow; drafts outside a workflow are handled directly. */
export async function decide(draftId: number, decision: Decision): Promise<string> {
  const d = await getDraft(draftId);
  if (!d) return "Draft not found.";
  if (!canReviewDraft(d.status)) return `Draft is already ${d.status}.`;
  if (decision.action === "approve" && (await getSettings()).paused) return "Posting is paused. Resume before approving.";
  const picked = d.variants[d.chosen];
  if (decision.action === "approve" && picked?.asset?.kind === "reel" && !picked.videoUrl) return "This reel's video didn't render. Tap a 🔁 button to make a new one.";
  if (decision.action === "approve") {
    const blocked = await notReady(d.brand, mediaOf(picked), d.destinations);
    if (blocked) return blocked;
  }
  if (decision.action === "approve" && decision.variant !== undefined) {
    if (!Number.isInteger(decision.variant) || !d.variants[decision.variant]) return "Variant not found.";
    await db().update(schema.drafts).set({ chosen: decision.variant, editedText: null, updatedAt: new Date() }).where(eq(schema.drafts.id, draftId));
  }
  if (decision.action === "regen" && (decision.note || decision.reason)) {
    await db().insert(schema.feedback).values({ draftId, reason: decision.note ?? decision.reason! });
  }
  if (d.hookToken && d.status !== "expired") {
    try {
      await resumeHook(d.hookToken, decision);
      return decision.action === "approve" ? (decision.now ? "Posting now." : "Approved. It'll go out at the slot.") : decision.action === "skip" ? "Skipped." : "Regenerating…";
    } catch (e) {
      await log("actions", `resumeHook failed for draft ${draftId}: ${e instanceof Error ? e.message : e}`, { level: "warn" });
      // Workflow is gone (expired/cancelled): fall through to direct handling.
    }
  }
  if (decision.action === "approve") {
    const postId = await publishDraft(draftId);
    if (postId) {
      const { announcePosted } = await import("../telegram/posts");
      await announcePosted(postId);
    }
    return postId ? "Posted." : "Nothing to post.";
  }
  if (decision.action === "skip") {
    await setDraftStatus(draftId, "skipped");
    return "Skipped.";
  }
  return "This draft has no running workflow. Use /new to generate a fresh one.";
}

export async function setDraftStatus(id: number, status: string, error?: string) {
  await db().update(schema.drafts).set({ status, error, updatedAt: new Date() }).where(eq(schema.drafts.id, id));
}

/** Your edit becomes the post text AND a voice example (draft -> your version). */
export async function editDraft(draftId: number, text: string): Promise<string> {
  const d = await getDraft(draftId);
  if (!d) return "Draft not found.";
  const parts = splitThread(text);
  if (!parts.length) return "That edit is empty.";
  const tooLong = parts.findIndex((p) => !fitsTweet(p));
  if (tooLong >= 0) return `${parts.length > 1 ? `Post ${tooLong + 1} is` : "That's"} over 280 characters (X weighted count). Trim it and send again.`;
  const original = d.variants[d.chosen]?.text ?? "";
  await db().update(schema.drafts).set({ editedText: text, updatedAt: new Date() }).where(eq(schema.drafts.id, draftId));
  if (original && original.trim() !== parts[0]) {
    await db().insert(schema.voiceSamples).values({ kind: "edit", prompt: original, text: parts[0] });
  }
  return "Saved your edit.";
}

/** Posts a draft to X (idempotent per draft) and records the post. Returns the post id. */
export async function publishDraft(draftId: number): Promise<number | null> {
  const d = await getDraft(draftId);
  if (!d) return null;
  const [existing] = await db().select().from(schema.posts).where(eq(schema.posts.draftId, draftId));
  if (existing) return existing.id;
  // Guard against double-posting if a previous attempt tweeted but crashed before recording it.
  if (d.status === "posting") {
    throw new FatalError(`Draft ${draftId} was mid-post when a previous attempt failed. Check X before retrying.`);
  }
  if (!canReviewDraft(d.status)) return null;
  const v = d.variants[d.chosen];
  const [text, ...thread] = draftParts(d);
  if (!text || ![text, ...thread].every(fitsTweet)) throw new Error("Every post must be non-empty and fit within 280 characters.");
  // A reel without its video is just a caption with no point.
  if (v?.asset?.kind === "reel" && !v.videoUrl) throw new Error("This reel's video didn't render. Tap a 🔁 button to make a new one.");
  const blocked = await notReady(d.brand, mediaOf(v), d.destinations);
  if (blocked) throw new Error(blocked);
  const [claimed] = await db().update(schema.drafts).set({ status: "posting", updatedAt: new Date() })
    .where(and(eq(schema.drafts.id, draftId), inArray(schema.drafts.status, ["pending", "approved", "expired"]), d.destinations ? eq(schema.drafts.destinations, d.destinations) : isNull(schema.drafts.destinations)))
    .returning({ id: schema.drafts.id });
  if (!claimed) return null;
  const content = { text, thread, imageUrl: v?.assetUrl ?? null, videoUrl: v?.videoUrl ?? null, selfReply: v?.selfReply ?? null };
  let result: Awaited<ReturnType<typeof publish>> & { link?: string | null; service?: Service | null };
  try {
    const useMain = d.brand === "tech" && (!d.destinations || d.destinations.includes("twitter"));
    result = useMain ? { ...await publish(content), service: "twitter" } : await publishSide(d.brand, content, d.destinations);
  } catch (e) {
    // The provider rejected it, so nothing was posted: safe to allow another attempt.
    await setDraftStatus(draftId, "pending", e instanceof Error ? e.message : String(e));
    throw e;
  }
  const embedding = await embedText(text);
  const [post] = await db()
    .insert(schema.posts)
    .values({
      draftId,
      brand: d.brand,
      link: result.link ?? null,
      provider: result.provider,
      tweetId: result.tweetId,
      replyTweetId: result.replyTweetId,
      externalId: result.externalId,
      text,
      pillar: d.pillar,
      format: d.format,
      hasMedia: !!v?.assetUrl,
      embedding,
    })
    .returning();
  await setDraftStatus(draftId, "posted");
  // Last, and best effort: the X post is already recorded, so a retry can't repeat it.
  if (d.brand !== "tech" || d.destinations) {
    const copies = await copySide(d.brand, content, result.service ?? null, d.destinations);
    if (copies.length) {
      const { notify } = await import("../telegram/send");
      const name = brandName(await getSettings(), d.brand);
      await notify(copies.map((c) => (c.error ? `⚠️ ${name} #${post.id}: ${SERVICE_NAMES[c.service]} failed: ${c.error.slice(0, 200)}` : `✅ ${name} #${post.id} also went to ${SERVICE_NAMES[c.service]}.`)).join("\n").replace(/[<>&]/g, ""));
    }
    return post.id;
  }
  const { crossPostThreads, crossPostInstagram } = await getSettings();
  if (crossPostInstagram && v?.videoUrl) {
    const r = await crossPostToInstagram({ text, videoUrl: v.videoUrl });
    if (r.status !== "skipped") {
      const { notify } = await import("../telegram/send");
      await notify(r.status === "posted" ? `📸 Reel #${post.id} also went to Instagram.` : `⚠️ Reel #${post.id} is on X, but Instagram failed: ${(r.why ?? "").slice(0, 200).replace(/[<>&]/g, "")}`);
    }
  }
  if (crossPostThreads) {
    const r = await crossPostToThreads({ text, thread, imageUrl: v?.assetUrl ?? null, videoUrl: v?.videoUrl ?? null });
    if (r.status !== "skipped") {
      const { notify } = await import("../telegram/send");
      await notify(r.status === "posted" ? `🧵 Post #${post.id} also went to Threads.` : `⚠️ Post #${post.id} is on X, but Threads failed: ${r.why.slice(0, 200).replace(/[<>&]/g, "")}`);
    }
  }
  return post.id;
}

/** Records the link of a post you published yourself (manual mode), so it shows up everywhere. */
export async function attachTweet(postId: number, tweetId: string) {
  await db().update(schema.posts).set({ tweetId, postedAt: new Date() }).where(eq(schema.posts.id, postId));
}

export async function deletePost(postId: number) {
  const [p] = await db().select().from(schema.posts).where(eq(schema.posts.id, postId));
  if (!p) return "Post not found.";
  const how = await unpublish(p);
  await db().update(schema.posts).set({ deleted: true }).where(eq(schema.posts.id, postId));
  if (how === "deleted") return p.brand === "tech" ? "Deleted from X." : "Deleted.";
  if (p.brand !== "tech") return `Marked as deleted here. Delete it yourself on each network it went to${p.link ? `: ${p.link}` : "."}`;
  const url = postUrl(p.tweetId);
  return url
    ? `Marked as deleted here. Delete it on X yourself: ${url} (⋯ → Delete). Only the paid X API can delete for you.`
    : "Marked as deleted here. If it's already on X, delete it from your profile (⋯ → Delete).";
}

export async function latestPendingDraft() {
  const [d] = await db().select().from(schema.drafts).where(eq(schema.drafts.status, "pending")).orderBy(desc(schema.drafts.id)).limit(1);
  return d ?? null;
}

export async function setDestinations(id: number, selected: Service[] | null) {
  const d = await getDraft(id);
  if (!d || !canReviewDraft(d.status)) return "This draft is closed.";
  const error = await notReady(d.brand, mediaOf(d.variants[d.chosen]), selected);
  if (error) return error;
  const [saved] = await db().update(schema.drafts).set({ destinations: selected, updatedAt: new Date() })
    .where(and(eq(schema.drafts.id, id), inArray(schema.drafts.status, ["pending", "approved", "expired"])))
    .returning();
  return saved ? "Destinations saved." : "This draft is closed.";
}

export async function destinationOptions(d: DraftRow) {
  return destinationsFor(d.brand, mediaOf(d.variants[d.chosen]));
}

export async function addContent(brand: Brand, input: string) {
  const text = input.trim();
  if (!text || !fitsTweet(text)) return "Enter a post of up to 280 characters.";
  const [draft] = await db().insert(schema.drafts).values({
    brand, status: "pending", kind: "manual", format: "post", variants: [{ text }],
  }).returning();
  const { sendDraftCard } = await import("../telegram/send");
  await sendDraftCard(draft);
  return `Draft #${draft.id} saved for ${brandName(await getSettings(), brand)}.`;
}
