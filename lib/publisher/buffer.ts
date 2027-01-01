import { accounts, metric } from "../api-accounts";
import { trackedFetch } from "../usage";
import { optionalEnv } from "../env";
import { log } from "../log";
import { getSettings, setSetting } from "../settings";
import { brandSettings, MAIN, NO_CHANNEL, sideBrands, SERVICE_NAMES, SERVICES, type Brand, type Service } from "../brands";
import { BufferRefused, connections, keyFor, refFor, type Connection } from "./connections";

/**
 * Buffer's GraphQL API (free plan: ~1,000 requests per channel per 30 days, shared by all keys of a Buffer account).
 * Buffer holds the network connections, so posting costs us nothing. Media must be a public, stable URL.
 */
const API = "https://api.buffer.com";
const UPLOADS = "https://uploads.buffer.com/uploads/url";

type GqlResponse<T> = { data?: T; errors?: { message: string }[] };

export async function bufferGql<T>(key: string, query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const res = await trackedFetch(metric("buffer", accounts("buffer").find(a => a.key === key)?.slot))(API, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  if (res.status === 429) throw new BufferRefused("Buffer rate limit reached (free plan: ~1,000 requests/channel/30 days)");
  const json = (await res.json().catch(() => ({}))) as GqlResponse<T>;
  if (!res.ok || json.errors?.length || !json.data) {
    const why = `Buffer API ${res.status}: ${json.errors?.map((e) => e.message).join("; ") || res.statusText}`;
    throw res.status >= 400 && res.status < 500 ? new BufferRefused(why) : new Error(why);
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

export type BufferChannel = { id: string; name: string; service: Service; /** Its organisation, and the Buffer account it is in. */ org: string; ref: string; via: string };

/** What a key gives access to. */
export async function lookInside(key: string): Promise<{ orgs: string[]; channels: Pick<BufferChannel, "id" | "name" | "service" | "org">[] }> {
  const { account } = await bufferGql<{ account: { organizations: { id: string }[] } }>(key, "{ account { organizations { id } } }");
  const channels: Pick<BufferChannel, "id" | "name" | "service" | "org">[] = [];
  for (const org of account.organizations) {
    const found = await bufferGql<{ channels: { id: string; name: string; displayName?: string | null; service: string; isDisconnected: boolean }[] }>(
      key,
      "query($org: OrganizationId!) { channels(input: { organizationId: $org }) { id name displayName service isDisconnected } }",
      { org: org.id },
    );
    for (const c of found.channels) if (!c.isDisconnected && (SERVICES as readonly string[]).includes(c.service)) channels.push({ id: c.id, name: c.name || c.displayName || c.id, service: c.service as Service, org: org.id });
  }
  return { orgs: account.organizations.map((o) => o.id), channels };
}

export type Inside = { connection: Omit<Connection, "key">; orgs: string[]; channels: BufferChannel[]; problem?: string };

/** Every Buffer account with its channels. One that doesn't answer is reported, and never hides the others. */
export async function lookAround(only?: string): Promise<Inside[]> {
  const all = (await connections()).filter((c) => !only || c.ref === only);
  return Promise.all(all.map(async ({ key, ...connection }): Promise<Inside> => {
    try {
      const { orgs, channels } = await lookInside(key ?? (await keyFor(connection.ref)));
      return { connection, orgs, channels: channels.map((c) => ({ ...c, ref: connection.ref, via: connection.name })) };
    } catch (e) {
      return { connection, orgs: [], channels: [], problem: (e instanceof Error ? e.message : String(e)).slice(0, 200) };
    }
  }));
}

/** Notes where channels live, so posting to them finds the right key. */
export async function rememberHomes(channels: Pick<BufferChannel, "id" | "org" | "ref">[]): Promise<void> {
  if (!channels.length) return;
  const { channelHome } = await getSettings();
  await setSetting("channelHome", { ...channelHome, ...Object.fromEntries(channels.map((c) => [c.id, { ref: c.ref, org: c.org }])) });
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
  // Only looked for in the first Buffer account when it is set as an env var: adding another one must not make this unclear.
  const inside = await lookAround(optionalEnv("BUFFER_API_KEY") ? "env" : undefined);
  const down = inside.find((x) => x.problem);
  if (down) throw new Error(down.problem);
  const mine = inside.flatMap((x) => x.channels).filter((c) => c.service === service && !taken.includes(c.id));
  if (mine.length > 1) throw new Error(`several ${SERVICE_NAMES[service]} channels: pick yours in Dashboard > Accounts`);
  if (!mine.length) return null;
  await rememberHomes(mine);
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

type Media = { imageUrl?: string | null; videoUrl?: string | null; /** The picture or video once it is in Buffer's own library. */ assetId?: string | null };
export type Outgoing = Media & { text: string; selfReply?: string | null; thread?: string[] | null };

const bufferAssets = (p: Media) => {
  const url = p.videoUrl || p.imageUrl;
  return url ? [{ [p.videoUrl ? "video" : "image"]: p.assetId ? { id: p.assetId } : { url } }] : [];
};

/** Instagram has no threads: the follow-ups go into the caption. */
export const bufferInstagramInput = (channelId: string, p: Outgoing) => ({ channelId, text: [p.text, ...(p.thread ?? [])].filter((t) => t.trim()).join("\n\n"), schedulingType: "automatic", mode: "shareNow", assets: bufferAssets(p), metadata: { instagram: { type: p.videoUrl ? "reel" : "post", shouldShareToFeed: true } } });

/** Threads (Meta) post input. A chain goes in metadata.threads.thread, root post included. */
export function bufferThreadsInput(channelId: string, p: Outgoing) {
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

/** Builds the createPost input. Thread follow-ups and the self-reply go out as the next items of an X thread. */
export function bufferPostInput(channelId: string, p: Outgoing) {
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

const INPUTS = { twitter: bufferPostInput, threads: bufferThreadsInput, instagram: bufferInstagramInput } as const satisfies Record<Service, unknown>;

/** Files already handed to Buffer, by organisation: a post for three channels uploads its video once. */
const uploads = new Map<string, Promise<string | null>>();

/**
 * Puts a file in Buffer's library and returns its id. Null when that doesn't work, and the post then carries the
 * file's address instead, which Buffer accepts until April 14, 2027. Keys made before December 3, 2026 can't upload.
 */
function upload(key: string, org: string, url: string): Promise<string | null> {
  const id = `${org} ${url}`;
  const known = uploads.get(id);
  if (known) return known;
  const run = (async () => {
    try {
      const filename = decodeURIComponent(new URL(url).pathname.split("/").pop() || "file");
      const res = await trackedFetch(metric("buffer", accounts("buffer").find(a => a.key === key)?.slot))(UPLOADS, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "wait=30" },
        body: JSON.stringify({ url, metadata: { filename, organizationId: org } }),
        signal: AbortSignal.timeout(45_000),
      });
      const body = (await res.json().catch(() => ({}))) as { id?: string; status?: string; error?: string };
      if (body.error === "insufficient_scope") throw new Error("this key can't upload files. Before April 14, 2027, make a new Buffer key with assets:read and assets:write and replace it");
      if (!res.ok || !body.id) throw new Error(`HTTP ${res.status} ${body.error ?? ""}`);
      let status = body.status;
      for (const wait of [5, 10, 20]) {
        if (status !== "processing") break;
        await new Promise((r) => setTimeout(r, wait * 1000));
        const { assets } = await bufferGql<{ assets: { edges: { node: { id: string; status: string } }[] } }>(key, "query($org: OrganizationId!, $ids: [AssetId!]!) { assets(input: { organizationId: $org, ids: $ids }) { edges { node { id status } } } }", { org, ids: [body.id] });
        status = assets.edges.find((x) => x.node.id === body.id)?.node.status;
      }
      if (status !== "ready") throw new Error(`the file is ${status ?? "gone"}`);
      return body.id;
    } catch (e) {
      uploads.delete(id);
      await log("publish", `Buffer upload skipped, sending the file's address instead: ${(e instanceof Error ? e.message : String(e)).slice(0, 300)}`, { level: "warn" });
      return null;
    }
  })();
  if (uploads.size > 50) uploads.clear();
  uploads.set(id, run);
  return run;
}

/** The organisation a channel is in. Looked up once for channels chosen before this was recorded. */
async function orgOf(key: string, channelId: string, ref: string): Promise<string | null> {
  if (!optionalEnv("DATABASE_URL")) return null;
  try {
    const known = (await getSettings()).channelHome[channelId]?.org;
    if (known) return known;
    const { channel } = await bufferGql<{ channel: { organizationId: string } }>(key, "query($id: ChannelId!) { channel(input: { id: $id }) { organizationId } }", { id: channelId });
    await rememberHomes([{ id: channelId, org: channel.organizationId, ref }]);
    return channel.organizationId;
  } catch {
    return null; // the file's address does the job without it
  }
}

/** Posts to a channel, through whichever Buffer account it is in. */
export async function bufferPostTo(brand: Brand, service: Service, channelId: string, p: Outgoing): Promise<BufferPost & { connection: string }> {
  const connection = await refFor(channelId, brand);
  const key = await keyFor(connection);
  const file = p.videoUrl || p.imageUrl;
  const org = file ? await orgOf(key, channelId, connection) : null;
  const assetId = file && org ? await upload(key, org, file) : null;
  const make = (withId: string | null) => createPost(key, INPUTS[service](channelId, { ...p, assetId: withId }));
  try {
    return { ...(await make(assetId)), connection };
  } catch (e) {
    // Refused because of the uploaded file: nothing went out, so the address can still be tried.
    if (assetId && e instanceof BufferRefused && /\basset\b/i.test(e.message)) return { ...(await make(null)), connection };
    throw e;
  }
}

async function createPost(key: string, input: Record<string, unknown>): Promise<BufferPost> {
  const { createPost } = await bufferGql<{ createPost: { __typename: string; post?: BufferPost; message?: string } }>(
    key,
    `mutation($input: CreatePostInput!) { createPost(input: $input) { __typename ... on PostActionSuccess { post { ${POST_FIELDS} } } ... on MutationError { message } } }`,
    { input },
  );
  if (!createPost.post) throw new BufferRefused(`Buffer rejected the post (${createPost.__typename}): ${createPost.message ?? "unknown error"}`);
  return createPost.post;
}

/** Where to ask about a post: the Buffer account it went through, or for older posts the one its account uses. */
export type Via = { connection?: string | null; brand?: Brand };
const keyOf = async (via: Via) => keyFor(via.connection ?? (await refFor(null, via.brand ?? MAIN)));

export async function bufferGetPost(id: string, withMetrics = false, via: Via = {}): Promise<BufferPost> {
  const { post } = await bufferGql<{ post: BufferPost }>(
    await keyOf(via),
    `query($id: PostId!) { post(input: { id: $id }) { ${POST_FIELDS}${withMetrics ? " metrics { type value } metricsUpdatedAt" : ""} } }`,
    { id },
  );
  return post;
}

export async function bufferDeletePost(id: string, via: Via = {}) {
  const { deletePost } = await bufferGql<{ deletePost: { __typename: string; message?: string } }>(
    await keyOf(via),
    "mutation($id: PostId!) { deletePost(input: { id: $id }) { __typename ... on MutationError { message } } }",
    { id },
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
