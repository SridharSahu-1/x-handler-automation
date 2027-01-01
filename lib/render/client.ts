import { put } from "@vercel/blob/client";
import type { Grants, Payload, Work } from "./protocol";
import { unpackVoice } from "../video/wave";

export class WorkerError extends Error {
  constructor(public status: number) {
    super(status === 401 ? "Pairing expired or device removed. Pair again." : status === 409 ? "Job reassigned or expired." : "Worker request failed (" + status + ")");
  }
}

export function client(origin: string, token?: string) {
  return async function request<T>(action: string, data: object = {}): Promise<T> {
    const res = await fetch(origin + "/api/render-worker", {
      method: "POST", headers: { "Content-Type": "application/json", ...(token && { Authorization: "Bearer " + token }) },
      body: JSON.stringify({ action, ...data }), signal: AbortSignal.timeout(30000), redirect: "error", credentials: "omit",
    });
    if (!res.ok) throw new WorkerError(res.status);
    return res.json();
  };
}

export async function loadVoice(payload: Payload) {
  if (!payload.voice) return null;
  const url = new URL(payload.voice.url);
  if (url.protocol !== "https:" || !url.hostname.endsWith(".public.blob.vercel-storage.com")) throw new Error("Unsupported voice file host.");
  const res = await fetch(url, { redirect: "error", credentials: "omit", signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error("Could not load narration.");
  return unpackVoice(new Uint8Array(await res.arrayBuffer()), payload.voice.lengths);
}

export type Encode = (payload: Payload, progress: (n: number) => void) => Promise<{ video: Blob; poster: Blob }>;

export async function runOne(request: ReturnType<typeof client>, encode: Encode, status: (text: string) => void) {
  const { job, paused } = await request<{ job: Work | null; paused: boolean }>("claim", { renderer: "desk-v1" });
  if (!job) {
    status(paused ? "Paused in Telegram" : "Waiting for a Cinematic Desk reel");
    return false;
  }
  const ticket = { id: job.id, lease: job.lease };
  let percent = 0, lost = false;
  const timer = setInterval(() => {
    request("progress", { ...ticket, percent }).catch(e => {
      if (e instanceof WorkerError && [401, 403, 409].includes(e.status)) lost = true;
    });
  }, 20000);
  try {
    status("Preparing draft #" + job.draftId);
    const media = await encode(job.payload, n => {
      if (lost) throw new WorkerError(409);
      if (percent !== n) status("Draft #" + job.draftId + " · " + n + "%");
      percent = n;
    });
    percent = 99;
    status("Uploading draft #" + job.draftId);
    const grants = await request<Grants>("upload", ticket);
    for (const part of ["poster", "video"] as const) {
      const { path, token, type } = grants[part];
      await put(path, media[part], { token, access: "public", contentType: type, multipart: media[part].size > 12 * 1048576 });
    }
    await request("finish", ticket);
    status("Draft #" + job.draftId + " rendered");
    return true;
  } catch (e) {
    await request("failed", ticket).catch(() => {});
    throw e;
  } finally {
    clearInterval(timer);
  }
}
