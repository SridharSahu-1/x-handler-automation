import { takeBudget } from "../usage";
import { account, accounts } from "../api-accounts";
import { log } from "../log";

/**
 * Monid (monid.ai): one key for many data tools. Only its FREE X tools are used here (provider
 * "sft"): search, replies to a post, and profiles. They read public data; nothing logs in to or
 * posts from your account. Free tools share a daily limit per workspace, so every caller must
 * cope with null (limit hit, nothing found, or no key).
 */
const API = "https://api.monid.ai/v1";
/** Monid's free X tools allow 50 calls/hour and 200/day; stay a little under both. */
const MONID_LIMITS = { hour: 45, day: 185 };
const TERMINAL = new Set(["COMPLETED", "FAILED", "BLOCKED", "STOPPED", "TIMED_OUT"]);

export const hasMonid = () => !!accounts("monid").length;

type Run = { runId?: string; status?: string; output?: unknown; providerResponse?: { httpStatus?: number }; message?: string; reason?: string };

/** Runs a free tool and waits for it (most finish in a few seconds). Null when there's no result. */
export async function monidFree<T>(endpoint: string, input: Record<string, unknown>, opts: { waitMs?: number } = {}): Promise<T | null> {
  const key = account("monid")?.key;
  if (!key) return null;
  if (!(await takeBudget("monid", MONID_LIMITS))) {
    await log("monid", `skipped ${endpoint}: free-tier budget for this hour/day is used up`, { level: "warn" });
    return null;
  }
  const headers = { authorization: `Bearer ${key}`, "content-type": "application/json" };
  const res = await fetch(`${API}/run`, { method: "POST", headers, body: JSON.stringify({ provider: "sft", endpoint, input }) });
  // The tool's own "not found" comes back as a 404: that's an empty result, not an error.
  if (res.status === 404) return null;
  let run = (await res.json().catch(() => ({}))) as Run;
  if (!res.ok && res.status !== 202) throw new Error(`monid ${endpoint} ${res.status}: ${run.message ?? "request failed"}`);
  const deadline = Date.now() + (opts.waitMs ?? 45_000);
  while (run.runId && !TERMINAL.has(run.status ?? "") && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 2000));
    run = (await (await fetch(`${API}/runs/${run.runId}`, { headers })).json()) as Run;
  }
  if (run.status !== "COMPLETED") {
    await log("monid", `${endpoint} ended ${run.status ?? "unknown"}${run.reason ? `: ${run.reason}` : ""}`, { level: "warn" });
    return null;
  }
  if ((run.providerResponse?.httpStatus ?? 200) >= 400) return null;
  return (run.output as T) ?? null;
}

const decode = (t: string) =>
  t.replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&");

export type XPost = { id: string; url: string; handle: string; text: string; likes: number; replies: number; reposts: number; views: number; postedAt: Date | null };

type RawPost = {
  id?: string; url?: string; author?: { handle?: string }; text?: string;
  likes?: number; comments?: number; reposts?: number; views?: number; postedAt?: string;
};

function toPost(p: RawPost): XPost | null {
  if (!p.id || !p.url) return null;
  return {
    id: String(p.id),
    url: p.url,
    handle: p.author?.handle ?? p.url.match(/x\.com\/([^/]+)\//)?.[1] ?? "",
    text: decode(p.text ?? "").trim(),
    likes: p.likes ?? 0,
    replies: p.comments ?? 0,
    reposts: p.reposts ?? 0,
    views: p.views ?? 0,
    postedAt: p.postedAt ? new Date(p.postedAt) : null,
  };
}

/**
 * Up to 10 public X posts for a keyword query, via Google (not X's own search, so recent posts can
 * be missing). Restricted to posts from `days` ago onward with Google's after: operator.
 */
export async function xSearch(query: string, opts: { days?: number } = {}): Promise<XPost[]> {
  const after = new Date(Date.now() - (opts.days ?? 1) * 864e5).toISOString().slice(0, 10);
  const out = await monidFree<{ posts?: RawPost[] }>("/free/x/search", { query: `${query} after:${after}`, limit: 10 });
  return (out?.posts ?? []).map(toPost).filter((p): p is XPost => p !== null);
}

/** Direct replies to a post (up to 50). [] when it has none. */
export async function xReplies(post: string): Promise<XPost[]> {
  const out = await monidFree<{ replies?: RawPost[]; posts?: RawPost[] }>("/free/x/replies", { post, limit: 50 });
  return (out?.replies ?? out?.posts ?? []).map(toPost).filter((p): p is XPost => p !== null);
}

export type XProfile = { handle: string; displayName: string; bio: string; followers: number; following: number; posts: number };

export async function xProfile(handle: string): Promise<XProfile | null> {
  return monidFree<XProfile>("/free/x/profile", { handle });
}
