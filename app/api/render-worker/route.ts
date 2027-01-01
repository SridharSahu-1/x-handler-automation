import { createHash } from "node:crypto";
import { head } from "@vercel/blob";
import { generateClientTokenFromReadWriteToken } from "@vercel/blob/client";
import { z } from "zod";
import { claim, heartbeat, identify, pair, release } from "@/lib/render/queue";

const ticket = { id: z.number().int().positive(), lease: z.string().regex(/^[a-f0-9]{64}$/) };
const command = z.discriminatedUnion("action", [
  z.object({ action: z.literal("pair"), code: z.string().regex(/^[a-f0-9]{24}$/), name: z.string().trim().min(1).max(40).regex(/^[\p{L}\p{N} ._’-]+$/u), kind: z.enum(["mac", "browser"]) }),
  z.object({ action: z.literal("claim"), renderer: z.literal("desk-v1") }),
  z.object({ action: z.literal("progress"), ...ticket, percent: z.number().int().min(0).max(99) }),
  z.object({ action: z.literal("upload"), ...ticket }),
  z.object({ action: z.literal("finish"), ...ticket }),
  z.object({ action: z.literal("failed"), ...ticket }),
]);
const error = (status: number) => Response.json({ error: status }, { status });
const ok = (data: unknown) => Response.json(data, { headers: { "Cache-Control": "no-store" } });

// Worker credentials are independent of dashboard sessions. No arbitrary output URLs are accepted.
export async function POST(req: Request) {
  if (Number(req.headers.get("content-length")) > 2048) return error(413);
  const body = command.safeParse(await req.json().catch(() => null));
  if (!body.success) return error(400);
  const c = body.data;
  if (c.action === "pair") {
    const linked = await pair(c.code, c.name, c.kind);
    return linked ? ok(linked) : error(401);
  }
  const token = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.get("authorization") ?? "")?.[1];
  const d = token && await identify(token);
  if (!d) return error(401);
  if (c.action === "claim") return ok({ job: d.enabled ? await claim(d.id) : null, paused: !d.enabled });
  if (!d.enabled) return error(403);
  if (c.action === "failed") return await release(d.id, c) ? ok({}) : error(409);
  if (!await heartbeat(d.id, c, c.action === "progress" ? c.percent : 99)) return error(409);
  if (c.action === "progress") return ok({});
  const base = "renders/" + c.id + "-" + createHash("sha256").update(c.lease).digest("hex").slice(0, 32);
  const video = base + ".mp4", poster = base + ".png";
  if (c.action === "upload") {
    const grant = async (path: string, type: string, mb: number) => ({
      type, path, token: await generateClientTokenFromReadWriteToken({ pathname: path, allowedContentTypes: [type],
        maximumSizeInBytes: mb * 1048576, addRandomSuffix: false, validUntil: Date.now() + 600_000 }),
    });
    return ok({ video: await grant(video, "video/mp4", 100), poster: await grant(poster, "image/png", 6) });
  }
  const [v, p] = await Promise.all([head(video), head(poster)]);
  if (v.pathname !== video || p.pathname !== poster || v.contentType !== "video/mp4" || p.contentType !== "image/png" || !v.size || !p.size) return error(400);
  return await release(d.id, c, { videoUrl: v.url, assetUrl: p.url }) ? ok({}) : error(409);
}
