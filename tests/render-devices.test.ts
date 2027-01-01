import { beforeAll, expect, it, vi } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { claim, deviceAction, deviceReport, enqueue, heartbeat, identify, pair, pairingCode, poll, release } from "@/lib/render/queue";
import { setSetting } from "@/lib/settings";
import type { Payload } from "@/lib/render/protocol";
import { POST } from "@/app/api/render-worker/route";

beforeAll(async () => {
  vi.stubEnv("DATABASE_URL", "pglite:");
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "test-only");
  await migrate(db() as never, { migrationsFolder: "./drizzle" });
}, 60000);

const job = async (request: string) => {
  const [d] = await db().insert(schema.drafts).values({ format: "reel", look: "classic" }).returning();
  return enqueue(request, d.id, "stamp", { plan: {} } as Payload);
};
const result = { videoUrl: "https://example.org/movie.mp4", assetUrl: "https://example.org/cover.png" };

it("requires a one-time invitation, stores a digest and rejects revoked devices", async () => {
  const code = await pairingCode();
  const call = async (body: object, token = "") => POST(new Request("https://example.org/api/render-worker", {
    method: "POST", body: JSON.stringify(body), headers: { authorization: "Bearer " + token },
  }));
  expect((await call({ action: "claim", renderer: "desk-v1" })).status).toBe(401);
  const body = { action: "pair", name: "My phone", kind: "browser", code };
  const { token, id } = await (await call(body)).json();
  expect((await call(body)).status).toBe(401);
  const [saved] = await db().select().from(schema.renderDevices).where(eq(schema.renderDevices.id, id));
  expect(saved.credential).not.toBe(token);
  expect((await call({ action: "claim", renderer: "desk-v1" }, token)).status).toBe(200);
  await deviceAction(id, "remove");
  expect(await identify(token)).toBeUndefined();
});

it("assigns each reel once, recovers a lost lease and refuses stale completion", async () => {
  const a = (await pair(await pairingCode(), "Mac", "mac"))!;
  const b = (await pair(await pairingCode(), "Phone", "browser"))!;
  await setSetting("renderMode", "paused");
  const id = await job("first");
  expect(await claim(a.id)).toBeNull();
  await setSetting("renderMode", "auto");
  const picks = await Promise.all([claim(a.id), claim(b.id)]);
  expect(picks.filter(Boolean)).toHaveLength(1);
  const first = picks.find(Boolean)!;
  const [owner, other] = picks[0] ? [a, b] : [b, a];
  expect(await heartbeat(other.id, first, 25)).toBe(false);
  expect(await heartbeat(owner.id, first, 25)).toBe(true);
  expect(await poll(id)).toBe("waiting");
  await db().update(schema.renderJobs).set({ until: new Date(0) }).where(eq(schema.renderJobs.id, id));
  const next = await claim(other.id);
  expect(next?.lease).not.toEqual(first.lease);
  expect(await release(owner.id, first, result)).toBe(false);
  expect(await release(other.id, next!, result)).toBe(true);
  expect(await poll(id)).toEqual({ ...result, fingerprint: "stamp" });
  expect(await claim(a.id)).toBeNull();
  expect((await deviceReport()).devices.find(d => d.id === other.id)?.count).toBe(1);
});

it("respects manual selection, pause and server fallback", async () => {
  const a = (await pair(await pairingCode(), "Laptop", "mac"))!;
  const b = (await pair(await pairingCode(), "Mac Mini", "mac"))!;
  const id = await job("target");
  await setSetting("renderMode", a.id);
  expect(await claim(b.id)).toBeNull();
  const work = await claim(a.id);
  expect(work?.id).toBe(id);
  await deviceAction(a.id, "disable");
  expect(await release(a.id, work!, result)).toBe(false);
  await setSetting("renderMode", "paused");
  expect(await claim(b.id)).toBeNull();
  await setSetting("renderMode", "server");
  expect(await claim(b.id)).toBeNull();
  expect(await poll(id)).toBe("waiting");
  await setSetting("renderMode", "auto");
  const fallback = await claim(b.id);
  expect(fallback).not.toBeNull();
  expect(await release(b.id, fallback!, result)).toBe(true);
});

it("returns a Cinematic Desk job to draft review and leaves Classic on the server", async () => {
  const { queueDesk, finishDraft, redrawReel } = await import("@/lib/content/pipeline");

  const worker = (await pair(await pairingCode(), "Studio", "mac"))!;
  await setSetting("renderMode", worker.id);
  const [draft] = await db().insert(schema.drafts).values({
    format: "reel", look: "classic",
    variants: [{ text: "A laptop", voice: null, asset: {
      kind: "reel", style: "explainer", hook: "One laptop", hookIcon: "laptop", narrator: "male",
      scenes: [{ text: "Tap to render", icon: "phone", voice: "male" }],
      end: "Ready to share", endIcon: "check", endVoice: "male",
    } }],
  }).returning();
  expect(await queueDesk("classic", draft.id, false)).toBeNull();
  await db().update(schema.drafts).set({ look: "desk" }).where(eq(schema.drafts.id, draft.id));
  for (const redraw of [false, true]) {
    const id = await queueDesk("check-" + redraw, draft.id, redraw);
    const task = (await claim(worker.id))!;
    expect(task.id).toBe(id);
    expect(task.payload.plan.style).toBe("desk");
    expect(task.payload.plan.stations[1].text).toBe("Tap to render");
    const media = { ...result, videoUrl: result.videoUrl + "?redraw=" + redraw };
    expect(await release(worker.id, task, media)).toBe(true);
    const completed = await poll(task.id);
    if (!completed || completed === "waiting") throw new Error("Missing worker output");
    if (!redraw) await finishDraft(draft.id, completed);
    else expect(await redrawReel(draft.id, undefined, completed)).toBe(true);
    const [saved] = await db().select().from(schema.drafts).where(eq(schema.drafts.id, draft.id));
    expect(saved.status).toBe("pending");
    expect(saved.variants[0]).toMatchObject(media);
  }
}, 60000);
