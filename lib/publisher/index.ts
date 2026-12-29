import { optionalEnv, isDryRun } from "../env";
import { log } from "../log";
import { brandName, brandSettings, SERVICES, SERVICE_NAMES, type Brand, type Service, type SideBrand } from "../brands";
import { getSettings } from "../settings";
import { bufferPostTo, mainChannel, mainIds, hasBuffer, bufferCreatePost, bufferCreateThreadsPost, bufferThreadsChannelId, bufferGetPost, bufferDeletePost, bufferMetrics, tweetIdFromUrl } from "./buffer";
import { publicCounts } from "./syndication";

/**
 * How posts reach X:
 * - "xapi":   official X API with your own keys (pay-per-use, ~$0.015/post). Full automation incl. profile.
 * - "buffer": Buffer's free API posts for you ($0). Metrics refresh daily; profile changes are manual.
 * - "manual": $0, no accounts. Telegram hands you the finished post + image; you tap to post it.
 * Picked automatically from which keys exist; PUBLISHER overrides.
 */
export type PublisherMode = "xapi" | "buffer" | "manual";

export function publisherMode(): PublisherMode {
  const forced = optionalEnv("PUBLISHER");
  if (forced === "xapi" || forced === "buffer" || forced === "manual") return forced;
  if (optionalEnv("X_API_KEY") && optionalEnv("X_API_SECRET") && optionalEnv("X_ACCESS_TOKEN") && optionalEnv("X_ACCESS_SECRET")) return "xapi";
  if (optionalEnv("BUFFER_API_KEY")) return "buffer";
  return "manual";
}

/** Whether the app can change your X profile itself (only the official API allows it). */
export const canEditProfile = () => publisherMode() === "xapi";

/** videoUrl wins over imageUrl, which is then only the video's poster. */
export type PublishInput = { text: string; imageUrl?: string | null; videoUrl?: string | null; selfReply?: string | null; thread?: string[] | null };
export type PublishResult = {
  provider: PublisherMode;
  /** Known right away for xapi; for buffer once X confirms; for manual when you send the link. */
  tweetId: string | null;
  replyTweetId: string | null;
  externalId: string | null;
  /** True when you still have to post it yourself (manual mode). */
  handoff: boolean;
};

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function publish(p: PublishInput): Promise<PublishResult> {
  const provider = publisherMode();
  if (isDryRun()) {
    await log("x", `DRY_RUN (${provider}): would post "${p.text.slice(0, 80)}..."`);
    return { provider, tweetId: `dry-${Date.now()}`, replyTweetId: p.selfReply ? `dry-reply-${Date.now()}` : null, externalId: null, handoff: false };
  }
  if (provider === "xapi") {
    const { postTweet } = await import("../x/client");
    const load = async (url: string) => new Uint8Array(await (await fetch(url)).arrayBuffer());
    const mp4 = p.videoUrl ? await load(p.videoUrl) : null;
    const png = !mp4 && p.imageUrl ? await load(p.imageUrl) : null;
    const r = await postTweet({ text: p.text, png, mp4, selfReply: p.selfReply, thread: p.thread });
    return { provider, ...r, externalId: null, handoff: false };
  }
  if (provider === "buffer") {
    let post = await bufferCreatePost(p);
    await log("x", `buffer post ${post.id} created (${post.status})`);
    // shareNow usually lands within seconds; poll briefly so the announcement can carry the real link.
    for (let i = 0; i < 6 && (post.status === "sending" || post.status === "scheduled"); i++) {
      await wait(5000);
      post = await bufferGetPost(post.id).catch(() => post);
    }
    if (post.status === "error") throw new Error(`Buffer failed to publish: ${post.error?.message ?? "unknown error"}`);
    return { provider, tweetId: tweetIdFromUrl(post.externalLink), replyTweetId: null, externalId: post.id, handoff: false };
  }
  return { provider, tweetId: null, replyTweetId: null, externalId: null, handoff: true };
}

/** The networks another account posts to, in order. Instagram only takes videos. */
export async function sideTargets(brand: SideBrand, video: boolean): Promise<{ service: Service; channelId: string }[]> {
  const { channels } = brandSettings(await getSettings(), brand);
  const main = await mainIds();
  return SERVICES.flatMap((service) => (channels[service] && !main.has(channels[service]!) && (service !== "instagram" || video) ? [{ service, channelId: channels[service]! }] : []));
}

export async function destinationsFor(brand: Brand, video: boolean): Promise<Service[]> {
  if (brand !== "tech") return hasBuffer(brand) ? (await sideTargets(brand, video)).map(t => t.service) : [];
  const services: Service[] = ["twitter"];
  if (hasBuffer()) {
    for (const service of ["threads", "instagram"] as const) {
      if (service === "instagram" && !video) continue;
      if (await mainChannel(service).catch(() => null)) services.push(service);
    }
  }
  return services;
}

export async function notReady(brand: Brand, video: boolean, selected?: Service[] | null): Promise<string | null> {
  if (selected) {
    const available = await destinationsFor(brand, video);
    if (!selected.length || selected.some(service => !available.includes(service))) {
      return "Choose connected channels for this draft. Instagram requires a video.";
    }
    return null;
  }
  if (brand === "tech" || isDryRun()) return null;
  if (hasBuffer(brand) && (await sideTargets(brand, video)).length) return null;
  return `${brandName(brand)} isn't connected yet, so this can't be posted. Connect it in Dashboard > Accounts first.`;
}

async function targets(brand: Brand, video: boolean, selected?: Service[] | null) {
  if (brand !== "tech") return (await sideTargets(brand, video)).filter(t => !selected || selected.includes(t.service));
  const list = [];
  for (const service of SERVICES) {
    if (!selected?.includes(service) || service === "twitter" || (service === "instagram" && !video)) continue;
    const channelId = await mainChannel(service);
    if (channelId) list.push({ service, channelId });
  }
  return list;
}

export async function publishSide(brand: Brand, p: PublishInput, selected?: Service[] | null): Promise<PublishResult & { link: string | null; service: Service | null }> {
  const base = { provider: "buffer" as const, replyTweetId: null, handoff: false };
  const [first] = await targets(brand, !!p.videoUrl, selected);
  if (isDryRun()) {
    await log("publish", `DRY_RUN (${brand}): would post "${p.text.slice(0, 80)}..."`);
    return { ...base, tweetId: `dry-${Date.now()}`, externalId: null, link: null, service: first?.service ?? null };
  }
  if (!first) throw new Error((await notReady(brand, !!p.videoUrl)) ?? "No channel to post to.");
  let post = await bufferPostTo(brand, first.service, first.channelId, p);
  await log("publish", `${brand} on ${SERVICE_NAMES[first.service]}: buffer post ${post.id} created (${post.status})`);
  for (let i = 0; i < 6 && (post.status === "sending" || post.status === "scheduled"); i++) {
    await wait(5000);
    post = await bufferGetPost(post.id, false, brand).catch(() => post);
  }
  if (post.status === "error") throw new Error(`Buffer failed to publish: ${post.error?.message ?? "unknown error"}`);
  return { ...base, tweetId: tweetIdFromUrl(post.externalLink), externalId: post.id, link: post.externalLink, service: first.service };
}

/** Copies another account's post to its remaining networks. Never throws. */
export async function copySide(brand: Brand, p: PublishInput, done: Service | null, selected?: Service[] | null): Promise<{ service: Service; error?: string }[]> {
  if (isDryRun()) return [];
  const out: { service: Service; error?: string }[] = [];
  for (const { service, channelId } of await targets(brand, !!p.videoUrl, selected).catch(() => [])) {
    if (service === done) continue;
    try {
      const post = await bufferPostTo(brand, service, channelId, p);
      out.push(post.status === "error" ? { service, error: post.error?.message ?? "Buffer reported an error" } : { service });
      await log("publish", `${brand} on ${SERVICE_NAMES[service]}: buffer post ${post.id} created (${post.status})`);
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      await log("publish", `${brand} on ${SERVICE_NAMES[service]} failed: ${error}`, { level: "warn" });
      out.push({ service, error });
    }
  }
  return out;
}

/**
 * Copies a post (or thread) to Meta Threads through Buffer. Runs after the X post is out and never
 * throws: a Threads problem must not make the X post look failed (that could double-post on X).
 */
export async function crossPostToThreads(p: { text: string; imageUrl?: string | null; videoUrl?: string | null; thread?: string[] | null }): Promise<
  { status: "posted"; id: string } | { status: "skipped"; why: string } | { status: "failed"; why: string }
> {
  if (!optionalEnv("BUFFER_API_KEY")) return { status: "skipped", why: "no Buffer key" };
  if (isDryRun()) {
    await log("threads", `DRY_RUN: would cross-post "${p.text.slice(0, 80)}..."`);
    return { status: "skipped", why: "dry run" };
  }
  try {
    if (!(await bufferThreadsChannelId())) return { status: "skipped", why: "no Threads channel in Buffer" };
    const post = await bufferCreateThreadsPost(p);
    if (post.status === "error") return { status: "failed", why: post.error?.message ?? "Buffer reported an error" };
    await log("threads", `buffer post ${post.id} created (${post.status})`);
    return { status: "posted", id: post.id };
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    await log("threads", `cross-post failed: ${why}`, { level: "warn" });
    return { status: "failed", why };
  }
}

/** Sends a reel to Instagram through Buffer. Like Threads: after the X post, and never throws. */
export async function crossPostToInstagram(p: { text: string; videoUrl: string }): Promise<{ status: "posted" | "skipped" | "failed"; why?: string }> {
  if (!optionalEnv("BUFFER_API_KEY")) return { status: "skipped" };
  if (isDryRun()) {
    await log("instagram", `DRY_RUN: would post reel "${p.text.slice(0, 80)}"`);
    return { status: "skipped" };
  }
  try {
    const { bufferCreateInstagramReel } = await import("./buffer");
    const post = await bufferCreateInstagramReel(p);
    if (post.status === "error") return { status: "failed", why: post.error?.message ?? "Buffer reported an error" };
    return { status: "posted" };
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    await log("instagram", `reel failed: ${why}`, { level: "warn" });
    return { status: "failed", why };
  }
}

/** Fills in the tweet id for a Buffer post that was still sending when we announced it. */
export async function resolveTweetId(externalId: string, brand: Brand = "tech"): Promise<{ tweetId: string | null; link?: string | null; failed?: string }> {
  const post = await bufferGetPost(externalId, false, brand);
  if (post.status === "error") return { tweetId: null, failed: post.error?.message ?? "Buffer reported an error" };
  return { tweetId: tweetIdFromUrl(post.externalLink), link: post.externalLink };
}

export type PostMetrics = {
  impressions: number; likes: number; replies: number; reposts: number; quotes: number; bookmarks: number; profileClicks: number;
};

/**
 * Latest numbers for a post, or null when nothing is available yet.
 * - xapi: everything, from the API.
 * - buffer: impressions/reposts from Buffer (refreshed ~daily) + live likes/replies from X's public embed data.
 * - manual: live likes/replies from the embed data, once you've sent the post's link.
 */
export async function fetchMetrics(post: { brand?: Brand; provider: string; tweetId: string | null; externalId: string | null }, ownReplies = 0, early = false): Promise<PostMetrics | null> {
  if (post.tweetId?.startsWith("dry-")) return null;
  if (post.provider === "xapi" && post.tweetId) {
    const { tweetMetrics } = await import("../x/client");
    return tweetMetrics(post.tweetId);
  }
  const counted = post.tweetId ? await publicCounts(post.tweetId).catch(() => null) : null;
  // The embed's reply count includes your own thread posts and source-link reply: those aren't engagement.
  const live = counted ? { ...counted, replies: Math.max(0, counted.replies - ownReplies) } : null;
  // Buffer refreshes about once a day, so early checks only ask it when the live data is missing:
  // at 3 posts a day the free plan's monthly request limit is close.
  const buffered = post.provider === "buffer" && post.externalId && !(early && live) ? await bufferGetPost(post.externalId, true, post.brand).catch(() => null) : null;
  const fromBuffer = buffered?.metrics?.length ? bufferMetrics(buffered.metrics) : null;
  if (!live && !fromBuffer) return null;
  const base = fromBuffer ?? { impressions: 0, likes: 0, replies: 0, reposts: 0, quotes: 0, bookmarks: 0, profileClicks: 0 };
  // Buffer lags by up to a day, the embed data is live: take the fresher (larger) count.
  const bufferReplies = Math.max(0, base.replies - ownReplies);
  return { ...base, likes: Math.max(base.likes, live?.likes ?? 0), replies: Math.max(bufferReplies, live?.replies ?? 0) };
}

/**
 * Removes a post from X when the provider allows it. Buffer can't delete a tweet that's already out,
 * so then you get the link to delete it yourself.
 */
export async function unpublish(post: { brand?: Brand; provider: string; tweetId: string | null; replyTweetId: string | null; externalId: string | null; link?: string | null }): Promise<"deleted" | "manual"> {
  if (post.tweetId?.startsWith("dry-")) return "deleted";
  if (post.provider === "xapi" && post.tweetId) {
    const { deleteTweet } = await import("../x/client");
    if (post.replyTweetId) await deleteTweet(post.replyTweetId).catch(() => {});
    await deleteTweet(post.tweetId);
    return "deleted";
  }
  if (post.provider === "buffer" && post.externalId && !post.tweetId && !post.link) {
    // Still queued/sending in Buffer: deleting there stops it.
    try {
      await bufferDeletePost(post.externalId, post.brand);
      return "deleted";
    } catch {
      return "manual";
    }
  }
  return "manual";
}

export function postUrl(tweetId: string | null | undefined) {
  return tweetId && !tweetId.startsWith("dry-") ? `https://x.com/i/status/${tweetId}` : null;
}

/** X's composer with the text pre-filled. Images can't be pre-attached, so you add the saved image. */
export function composeIntentUrl(text: string) {
  return `https://x.com/intent/post?text=${encodeURIComponent(text)}`;
}
