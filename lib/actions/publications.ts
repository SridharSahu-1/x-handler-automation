import { and, eq, inArray } from "drizzle-orm";
import { MAIN, brandName, SERVICE_NAMES, type Brand, type Service } from "../brands";
import { draftParts } from "../content/thread";
import { db, schema } from "../db";
import type { PostStats } from "../db/schema";
import { isDryRun } from "../env";
import { log } from "../log";
import { mediaOf, targets, type PublishInput, type PublishResult } from "../publisher";
import { bufferDeletePost, bufferGetPost, bufferMetrics, bufferPostTo, type BufferPost } from "../publisher/buffer";
import { BufferRefused } from "../publisher/connections";
import { getSettings } from "../settings";

// A post has one record per network, so each can be followed, retried and measured on its own.

type Post = typeof schema.posts.$inferSelect;
export type Publication = typeof schema.publications.$inferSelect;
type DraftRow = typeof schema.drafts.$inferSelect;
const P = schema.publications;

export const publicationsOf = (postId: number) => db().select().from(P).where(eq(P.postId, postId)).orderBy(P.id);
const update = (id: number, set: Partial<Publication>) => db().update(P).set({ ...set, updatedAt: new Date() }).where(eq(P.id, id));

export function contentOf(d: DraftRow): PublishInput & { thread: string[] } {
  const v = d.variants[d.chosen];
  const [text, ...thread] = draftParts(d);
  return { text, thread, imageUrl: v?.assetUrl ?? null, videoUrl: v?.videoUrl ?? null, selfReply: v?.selfReply ?? null };
}

/** The first network, which is already out when the post is recorded. */
export async function recordFirst(postId: number, r: PublishResult & { link?: string | null; service?: Service | null }) {
  if (!r.service) return;
  const link = r.link ?? (r.tweetId && !r.tweetId.startsWith("dry-") ? `https://x.com/i/status/${r.tweetId}` : null);
  await db().insert(P).values({ postId, service: r.service, channelId: r.channelId, connection: r.connection, externalId: r.externalId, link, status: link || r.tweetId ? "sent" : "sending" }).onConflictDoNothing();
}

const stateOf = (post: BufferPost): Partial<Publication> =>
  post.status === "error" ? { status: "failed", error: post.error?.message ?? "Buffer reported an error" } : { status: post.status === "sent" ? "sent" : "sending", error: null, link: post.externalLink };

/** Sends to one more network and notes how it went. Never throws: the post is already out elsewhere. */
async function deliver(row: Publication, brand: Brand, p: PublishInput): Promise<Partial<Publication>> {
  let result: Partial<Publication>;
  try {
    const post = await bufferPostTo(brand, row.service, row.channelId!, p);
    result = { ...stateOf(post), externalId: post.id, connection: post.connection };
    await log("publish", `${brand} on ${SERVICE_NAMES[row.service]}: buffer post ${post.id} created (${post.status})`);
  } catch (e) {
    const error = (e instanceof Error ? e.message : String(e)).slice(0, 300);
    // Without an answer from Buffer (a timeout, a dropped connection) it may have gone out all the same.
    result = { status: e instanceof BufferRefused ? "failed" : "unsure", error };
    await log("publish", `${brand} on ${SERVICE_NAMES[row.service]} failed: ${error}`, { level: "warn" });
  }
  await update(row.id, result);
  return result;
}

/** Copies a post to its remaining networks. */
export async function sendCopies(post: Post, p: PublishInput, done: Service | null, selected?: Service[] | null): Promise<void> {
  if (isDryRun()) return;
  const lines: string[] = [];
  const name = brandName(await getSettings(), post.brand);
  try {
    for (const t of await targets(post.brand, mediaOf({ videoUrl: p.videoUrl, assetUrl: p.imageUrl }), selected)) {
      if (t.service === done) continue;
      const bad = "problem" in t ? t.problem : null;
      // Noted before it is sent: if this run dies on the way, the network is still listed.
      const [row] = await db().insert(P).values({ postId: post.id, service: t.service, ...("channelId" in t ? { channelId: t.channelId } : { status: "failed" as const, error: bad }) }).onConflictDoNothing().returning();
      if (!row) continue;
      const r = bad ? { status: "failed", error: bad } : await deliver(row, post.brand, p);
      lines.push(
        r.status === "failed" ? `⚠️ ${name} #${post.id}: ${SERVICE_NAMES[t.service]} failed: ${(r.error ?? "").slice(0, 200)}. Try again on the Posts page.`
        : r.status === "unsure" ? `⚠️ ${name} #${post.id}: no clear answer about ${SERVICE_NAMES[t.service]}. Check there before trying again.`
        : `✅ ${name} #${post.id} also went to ${SERVICE_NAMES[t.service]}.`,
      );
    }
  } catch (e) {
    await log("publish", `copies of post ${post.id} stopped: ${e instanceof Error ? e.message : e}`, { level: "error" });
  }
  if (!lines.length) return;
  const { notify } = await import("../telegram/send");
  await notify(lines.join("\n").replace(/[<>&]/g, ""));
}

/** Tries one network again, on your request only. */
export async function retryPublication(id: number): Promise<string> {
  const [row] = await db().select().from(P).where(eq(P.id, id));
  const [post] = row ? await db().select().from(schema.posts).where(eq(schema.posts.id, row.postId)) : [];
  const [d] = post?.draftId ? await db().select().from(schema.drafts).where(eq(schema.drafts.id, post.draftId)) : [];
  if (!row || !post || !d || post.deleted) return "This post can't be sent again.";
  if (isDryRun()) return "Dry run is on, so nothing is sent.";
  const p = contentOf(d);
  const t = (await targets(post.brand, mediaOf(d.variants[d.chosen]), [row.service])).find((x) => x.service === row.service);
  if (!t) return `${SERVICE_NAMES[row.service]} isn't connected for this account any more.`;
  if ("problem" in t) return t.problem;
  // Two taps, one post.
  const [claimed] = await db().update(P).set({ status: "sending", error: null, externalId: null, channelId: t.channelId, updatedAt: new Date() }).where(and(eq(P.id, id), inArray(P.status, ["failed", "unsure"]))).returning();
  if (!claimed) return "It's already being sent.";
  const r = await deliver(claimed, post.brand, p);
  return r.status === "failed" || r.status === "unsure" ? `${r.status === "unsure" ? "No clear answer" : "Failed again"}: ${r.error}` : `Sent to ${SERVICE_NAMES[row.service]}.`;
}

const LOST_MS = 10 * 60_000;

/** Asks Buffer about a post's copies: whether they are out, their links and, when wanted, their numbers. */
export async function followCopies(post: Pick<Post, "id" | "externalId" | "brand">, withStats: boolean): Promise<Publication[]> {
  const failed: Publication[] = [];
  for (const row of await publicationsOf(post.id)) {
    if (row.externalId && row.externalId === post.externalId) continue; // the first network is followed with the post itself
    if (row.status === "sending" && row.channelId && !row.externalId && Date.now() - row.updatedAt.getTime() > LOST_MS) {
      await update(row.id, { status: "unsure", error: "The app stopped while sending this." });
      continue;
    }
    if (!row.externalId || row.status === "failed" || (!withStats && row.status === "sent" && row.link)) continue;
    try {
      const b = await bufferGetPost(row.externalId, withStats, { connection: row.connection, brand: post.brand });
      const next = stateOf(b);
      await update(row.id, { ...next, ...(b.metrics?.length ? { stats: bufferMetrics(b.metrics) } : {}) });
      if (next.status === "failed") failed.push({ ...row, ...next } as Publication);
    } catch (e) {
      await log("publish", `couldn't ask Buffer about post ${post.id} on ${SERVICE_NAMES[row.service]}: ${e instanceof Error ? e.message : e}`, { level: "warn" });
    }
  }
  return failed;
}

/** Keeps the first network's record in step with the post. */
export async function noteFirst(post: Pick<Post, "id" | "externalId" | "brand">, set: { link?: string | null; stats?: PostStats; error?: string }) {
  const rows = await publicationsOf(post.id);
  const row = rows.find((r) => post.externalId && r.externalId === post.externalId) ?? (post.brand === MAIN ? rows.find((r) => r.service === "twitter") : undefined);
  if (row) await update(row.id, { ...(set.link ? { link: set.link, status: "sent", error: null } : {}), ...(set.stats ? { stats: set.stats } : {}), ...(set.error ? { status: "failed", error: set.error } : {}) });
}

/** Stops the copies that aren't out yet. Returns the ones you have to delete yourself. */
export async function withdrawCopies(post: Pick<Post, "id" | "externalId" | "brand">): Promise<Publication[]> {
  const left: Publication[] = [];
  for (const row of await publicationsOf(post.id)) {
    if ((row.externalId && row.externalId === post.externalId) || (post.brand === MAIN && row.service === "twitter") || row.status === "failed") continue;
    if (row.externalId && row.status === "sending" && !row.link) {
      const stopped = await bufferDeletePost(row.externalId, { connection: row.connection, brand: post.brand }).then(() => true, () => false);
      if (stopped) {
        await update(row.id, { status: "failed", error: "Deleted before it was sent." });
        continue;
      }
    }
    left.push(row);
  }
  return left;
}
