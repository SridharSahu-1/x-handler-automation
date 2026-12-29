import { env, optionalEnv } from "../env";
import { getSettings, setSetting } from "../settings";
import { brandSettings, NO_CHANNEL, sideBrands, SERVICE_NAMES, SERVICES, type Brand, type Service } from "../brands";

/**
 * Buffer's GraphQL API (free plan: 1 key, ~1,000 requests per channel per 30 days).
 * Buffer holds the X connection, so posting costs us nothing. Media must be a public, stable URL.
 */
const API = "https://api.buffer.com";

type GqlResponse<T> = { data?: T; errors?: { message: string }[] };

/** The other accounts may live in a Buffer account of their own (its free plan holds 3 channels): BUFFER_API_KEY_COMEDY. */
const ownKey = (brand: Brand) => (brand === "tech" ? undefined : optionalEnv(`BUFFER_API_KEY_${brand.toUpperCase()}`));
export const hasBuffer = (brand: Brand = "tech") => !!(ownKey(brand) ?? optionalEnv("BUFFER_API_KEY"));

export async function bufferGql<T>(query: string, variables: Record<string, unknown> = {}, brand: Brand = "tech"): Promise<T> {
  const res = await fetch(API, {
    method: "POST",
    headers: { Authorization: `Bearer ${ownKey(brand) ?? env("BUFFER_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  if (res.status === 429) throw new Error("Buffer rate limit reached (free plan: ~1,000 requests/channel/30 days)");
  const json = (await res.json().catch(() => ({}))) as GqlResponse<T>;
  if (!res.ok || json.errors?.length || !json.data) {
    throw new Error(`Buffer API ${res.status}: ${json.errors?.map((e) => e.message).join("; ") || res.statusText}`);
  }
  return json.data;
}

export type BufferPost = {
  id: string;
  status: "draft" | "error" | "needs_approval" | "scheduled" | "sending" | "sent";
  externalLink: string | null;
  error: { message: string } | null;
  metrics?: { type: string; value: number }[] | null;
  metricsUpdatedAt?: string | null;
};

const POST_FIELDS = "id status externalLink error { message }";

export type BufferChannel = { id: string; name: string; service: Service };

/** Every channel connected on the Buffer account a brand uses, that this app can post to. */
export async function bufferChannels(brand: Brand = "tech"): Promise<BufferChannel[]> {
  const { account } = await bufferGql<{ account: { organizations: { id: string }[] } }>("{ account { organizations { id } } }", {}, brand);
  const out: BufferChannel[] = [];
  for (const org of account.organizations) {
    const { channels } = await bufferGql<{ channels: { id: string; name: string; displayName?: string | null; service: string; isDisconnected: boolean }[] }>(
      "query($org: OrganizationId!) { channels(input: { organizationId: $org }) { id name displayName service isDisconnected } }",
      { org: org.id },
      brand,
    );
    for (const c of channels) if (!c.isDisconnected && (SERVICES as readonly string[]).includes(c.service)) out.push({ id: c.id, name: c.name || c.displayName || c.id, service: c.service as Service });
  }
  return out;
}

const FIXED = { twitter: "BUFFER_CHANNEL_ID", threads: "BUFFER_THREADS_CHANNEL_ID", instagram: "BUFFER_INSTAGRAM_CHANNEL_ID" } as const;

/**
 * The main account's channel on a network, or null when there is none. Remembered once found: connecting
 * another account's channel later must never redirect the main one's posts. When there are several it
 * could be, it refuses to guess.
 */
export async function mainChannel(service: Service): Promise<string | null> {
  const fixed = optionalEnv(FIXED[service]);
  if (fixed) return fixed;
  const s = await getSettings();
  const kept = s.mainChannels[service];
  if (kept) return kept === NO_CHANNEL ? null : kept;
  const taken = sideBrands(s).map((b) => brandSettings(s, b).channels[service]);
  const mine = (await bufferChannels()).filter((c) => c.service === service && !taken.includes(c.id));
  if (mine.length > 1) throw new Error(`several ${SERVICE_NAMES[service]} channels: pick yours in Dashboard > Accounts`);
  if (!mine.length) return null;
  await setSetting("mainChannels", { ...s.mainChannels, [service]: mine[0].id });
  return mine[0].id;
}

/** Channels known to be the main account's: no other account may post there. */
export async function mainIds(): Promise<Set<string>> {
  const { mainChannels } = await getSettings();
  return new Set(SERVICES.flatMap((x) => [optionalEnv(FIXED[x]), mainChannels[x]].filter((id): id is string => !!id && id !== NO_CHANNEL)));
}

/**
 * Settles which channels are the main account's before another account picks from the rest.
 * Returns what's in the way: a network where it can't tell.
 */
export async function claimMain(): Promise<string | null> {
  const s = await getSettings();
  for (const x of ["twitter", ...(s.crossPostThreads ? ["threads"] : []), ...(s.crossPostInstagram ? ["instagram"] : [])] as Service[]) {
    try {
      await mainChannel(x);
    } catch (e) {
      return `First choose which channel is your main account's: ${e instanceof Error ? e.message : e}`;
    }
  }
  return null;
}

/** Your connected X channel. */
export async function bufferChannelId(): Promise<string> {
  const found = await mainChannel("twitter");
  if (found) return found;
  throw new Error("No connected X channel in Buffer. Connect your X account at buffer.com first.");
}

/** Your connected Threads channel; null if none. */
export const bufferThreadsChannelId = () => mainChannel("threads");

type Media = { imageUrl?: string | null; videoUrl?: string | null };

/**
 * Media by public URL. Buffer has deprecated `url` in favour of uploading first and passing the asset
 * id (needs an API key with the assets:write scope) and removes it on April 14, 2027.
 */
const bufferAssets = (p: Media) => (p.videoUrl ? [{ video: { url: p.videoUrl } }] : p.imageUrl ? [{ image: { url: p.imageUrl } }] : []);

/** Instagram has no threads: the follow-ups go into the caption. */
export const bufferInstagramInput = (channelId: string, p: Media & { text: string; thread?: string[] | null }) => ({ channelId, text: [p.text, ...(p.thread ?? [])].filter((t) => t.trim()).join("\n\n"), schedulingType: "automatic", mode: "shareNow", assets: bufferAssets(p), metadata: { instagram: { type: p.videoUrl ? "reel" : "post", shouldShareToFeed: true } } });

export async function bufferCreateInstagramReel(p: { text: string; videoUrl: string }): Promise<BufferPost> {
  const channelId = await mainChannel("instagram");
  if (!channelId) throw new Error("No Instagram channel connected in Buffer.");
  return createPost(bufferInstagramInput(channelId, p));
}

/** Threads (Meta) post input. A chain goes in metadata.threads.thread, root post included. */
export function bufferThreadsInput(channelId: string, p: Media & { text: string; thread?: string[] | null }) {
  const assets = bufferAssets(p);
  const rest = (p.thread ?? []).filter((t) => t.trim());
  return {
    channelId,
    text: p.text,
    schedulingType: "automatic",
    mode: "shareNow",
    assets,
    ...(rest.length ? { metadata: { threads: { thread: [{ text: p.text, assets }, ...rest.map((text) => ({ text, assets: [] }))] } } } : {}),
  };
}

export async function bufferCreateThreadsPost(p: Media & { text: string; thread?: string[] | null }): Promise<BufferPost> {
  const channelId = await bufferThreadsChannelId();
  if (!channelId) throw new Error("No Threads channel connected in Buffer.");
  return createPost(bufferThreadsInput(channelId, p));
}

/** Builds the createPost input. Thread follow-ups and the self-reply go out as the next items of an X thread. */
export function bufferPostInput(channelId: string, p: Media & { text: string; selfReply?: string | null; thread?: string[] | null }) {
  const assets = bufferAssets(p);
  const rest = [...(p.thread ?? []), ...(p.selfReply ? [p.selfReply] : [])].filter((t) => t.trim());
  return {
    channelId,
    text: p.text,
    schedulingType: "automatic",
    mode: "shareNow",
    assets,
    ...(rest.length
      ? { metadata: { twitter: { thread: [{ text: p.text, assets }, ...rest.map((text) => ({ text, assets: [] }))] } } }
      : {}),
  };
}

export async function bufferCreatePost(p: Media & { text: string; selfReply?: string | null; thread?: string[] | null }): Promise<BufferPost> {
  return createPost(bufferPostInput(await bufferChannelId(), p));
}

/** Posts for another account, to a channel it owns. */
export function bufferPostTo(brand: Brand, service: Service, channelId: string, p: Media & { text: string; thread?: string[] | null; selfReply?: string | null }): Promise<BufferPost> {
  const input = service === "instagram" ? bufferInstagramInput(channelId, p) : service === "threads" ? bufferThreadsInput(channelId, p) : bufferPostInput(channelId, p);
  return createPost(input, brand);
}

async function createPost(input: Record<string, unknown>, brand: Brand = "tech"): Promise<BufferPost> {
  const { createPost } = await bufferGql<{ createPost: { __typename: string; post?: BufferPost; message?: string } }>(
    `mutation($input: CreatePostInput!) { createPost(input: $input) { __typename ... on PostActionSuccess { post { ${POST_FIELDS} } } ... on MutationError { message } } }`,
    { input },
    brand,
  );
  if (!createPost.post) throw new Error(`Buffer rejected the post (${createPost.__typename}): ${createPost.message ?? "unknown error"}`);
  return createPost.post;
}

export async function bufferGetPost(id: string, withMetrics = false, brand: Brand = "tech"): Promise<BufferPost> {
  const { post } = await bufferGql<{ post: BufferPost }>(
    `query($id: PostId!) { post(input: { id: $id }) { ${POST_FIELDS}${withMetrics ? " metrics { type value } metricsUpdatedAt" : ""} } }`,
    { id },
    brand,
  );
  return post;
}

export async function bufferDeletePost(id: string, brand: Brand = "tech") {
  const { deletePost } = await bufferGql<{ deletePost: { __typename: string; message?: string } }>(
    "mutation($id: PostId!) { deletePost(input: { id: $id }) { __typename ... on MutationError { message } } }",
    { id },
    brand,
  );
  if (deletePost.__typename !== "DeletePostSuccess") throw new Error(deletePost.message ?? deletePost.__typename);
}

/** Pulls the tweet id out of the published post's link (x.com/<user>/status/<id>). */
export function tweetIdFromUrl(url: string | null | undefined): string | null {
  return url?.match(/(?:x|twitter)\.com\/[^/]+\/status(?:es)?\/(\d+)/)?.[1] ?? null;
}

/** Buffer's normalized metrics → our metric row. Bookmarks and profile clicks aren't exposed. */
export function bufferMetrics(list: { type: string; value: number }[]) {
  const get = (t: string) => Math.round(list.find((m) => m.type === t)?.value ?? 0);
  return {
    impressions: get("impressions") || get("views") || get("reach"),
    likes: get("reactions") || get("likes"),
    replies: get("comments"),
    reposts: get("reposts"),
    quotes: get("quotes"),
    bookmarks: get("saves"),
    profileClicks: 0,
  };
}
