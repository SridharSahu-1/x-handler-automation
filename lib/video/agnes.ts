import { account, accounts, jobOwner, jobRef, metric, type Account } from "../api-accounts";
import { trackedFetch } from "../usage";

// Agnes Video 2.5 Flash: turns a still of our own characters into a few seconds of them moving. Free for now, and
// its queue is often full, so every caller has to be able to go on without it.

const API = "https://apihub.agnes-ai.com";
const MODEL = "agnes-video-2.5-flash";

export type ClipState = { state: "pending" } | { state: "done"; url: string } | { state: "failed"; why: string };

async function call(a: Account, path: string, body?: unknown): Promise<{ status: number; data: Record<string, unknown>; text: string }> {
  const res = await trackedFetch(metric("agnes", a.slot))(`${API}${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${a.key}`, "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(60_000),
  });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try { data = JSON.parse(text) ?? {}; } catch { /* an error page: the status says enough */ }
  return { status: res.status, data, text: text.slice(0, 300) };
}

export const canFilm = () => !!accounts("agnes").length;

/** Asks for a clip that starts on `frame` (an https or data URL). Null when the service is too busy: ask again later. */
export async function startClip(input: { prompt: string; seconds: number; frame: string }): Promise<string | null> {
  // No aspect_ratio: this mode refuses it and follows the picture.
  const a = account("agnes");
  if (!a) return null;
  const { status, data, text } = await call(a, "/v1/videos", { model: MODEL, mode: "keyframe", size: "720P", prompt: input.prompt, seconds: String(Math.min(12, Math.max(4, Math.ceil(input.seconds)))), first_frame: input.frame });
  if (status === 429 || status >= 500) return null;
  const id = data.video_id;
  if (status !== 200 || typeof id !== "string") throw new Error(`Agnes: HTTP ${status} ${text}`);
  return jobRef(a.slot, id);
}

export async function checkClip(id: string): Promise<ClipState> {
  const job = jobOwner("agnes", id);
  const { status, data, text } = await call(job.owner!, `/agnesapi?video_id=${encodeURIComponent(job.id)}&model_name=${MODEL}`);
  if (status === 429 || status >= 500) return { state: "pending" };
  if (status !== 200) return { state: "failed", why: `HTTP ${status} ${text}` };
  if (data.status === "completed") return typeof data.url === "string" && data.url.startsWith("https://") ? { state: "done", url: data.url } : { state: "failed", why: "finished without a video" };
  if (data.status === "failed") return { state: "failed", why: JSON.stringify(data.error ?? "no reason given").slice(0, 200) };
  return { state: "pending" };
}
