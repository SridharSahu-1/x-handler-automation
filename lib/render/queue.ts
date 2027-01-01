import { createHash, randomBytes } from "node:crypto";
import { and, asc, eq, gt, isNotNull, isNull, lt, lte, or, sql } from "drizzle-orm";
import { db, schema } from "../db";
import { getSetting, setSetting } from "../settings";
import type { Payload, Result, Ticket } from "./protocol";

const { renderDevices: devices, renderJobs: jobs } = schema;
const secret = () => randomBytes(32).toString("hex");
const hash = (v: string) => createHash("sha256").update(v).digest("hex");
const expires = () => new Date(Date.now() + 120_000);
const online = () => new Date(Date.now() - 95_000);
const open = () => and(isNotNull(jobs.payload), gt(jobs.deadline, new Date()));
const available = () => and(open(), lt(jobs.attempts, 3), or(isNull(jobs.until), lte(jobs.until, new Date())));
export const renderMode = async () => (await getSetting("renderMode")) ?? "auto";

export async function pairingCode() {
  const code = randomBytes(12).toString("hex");
  await db().delete(devices).where(lt(devices.pairUntil, new Date()));
  await db().insert(devices).values({ name: "", kind: "", credential: hash(code), pairUntil: new Date(Date.now() + 600_000) });
  return code;
}

export async function pair(code: string, name: string, kind: "mac" | "browser") {
  const token = secret();
  const [row] = await db().update(devices).set({ name, kind, credential: hash(token), pairUntil: null, seen: new Date() })
    .where(and(eq(devices.credential, hash(code)), gt(devices.pairUntil, new Date()))).returning({ id: devices.id });
  return row ? { id: row.id, token } : null;
}

export async function identify(token: string) {
  const [d] = await db().update(devices).set({ seen: new Date() })
    .where(and(eq(devices.credential, hash(token)), isNull(devices.pairUntil)))
    .returning({ id: devices.id, enabled: devices.enabled });
  return d;
}

export async function deviceAction(id: number, action: "enable" | "disable" | "remove") {
  const where = and(eq(devices.id, id), isNull(devices.pairUntil));
  if (action === "remove") await db().delete(devices).where(where);
  else await db().update(devices).set({ enabled: action === "enable" }).where(where);
  if (action !== "enable") {
    await db().update(jobs).set({ lease: null, until: null, device: null, percent: 0 }).where(and(eq(jobs.device, id), isNotNull(jobs.payload)));
    if (await renderMode() === id) await setSetting("renderMode", "auto");
  }
}

export async function deviceReport() {
  const list = await db().select({ id: devices.id, name: devices.name, kind: devices.kind, enabled: devices.enabled, seen: devices.seen })
    .from(devices).where(isNull(devices.pairUntil)).orderBy(asc(devices.id));
  const active = await db().select({ device: jobs.device, percent: jobs.percent, draft: jobs.draftId, until: jobs.until }).from(jobs).where(open());
  const done = await db().select({ device: jobs.device, total: sql<number>`count(*)::int` }).from(jobs)
    .where(gt(jobs.finished, new Date(Date.now() - 86400000))).groupBy(jobs.device);
  return { mode: await renderMode(), queued: active.filter(j => !j.until || j.until <= new Date()).length,
    devices: list.map(d => ({ ...d, online: !!d.seen && d.seen > online(),
      work: active.find(j => j.device === d.id && j.until && j.until > new Date()),
      count: done.find(j => j.device === d.id)?.total ?? 0 })) };
}

export async function devicesReady() {
  const mode = await renderMode();
  if (mode === "server" || !process.env.BLOB_READ_WRITE_TOKEN) return false;
  if (mode !== "auto") return true;
  const [ready] = await db().select({ id: devices.id }).from(devices)
    .where(and(eq(devices.enabled, true), gt(devices.seen, online()))).limit(1);
  return !!ready;
}

export async function enqueue(request: string, draftId: number, fingerprint: string, payload: Payload) {
  await db().insert(jobs).values({ request, draftId, fingerprint, payload, deadline: new Date(Date.now() + 24 * 60 * 60_000) })
    .onConflictDoNothing({ target: jobs.request });
  const [job] = await db().select({ id: jobs.id }).from(jobs).where(eq(jobs.request, request));
  return job.id;
}

// The availability predicate is checked again by UPDATE after any competing writer commits.
export async function claim(device: number) {
  const mode = await renderMode();
  if (mode !== "auto" && mode !== device) return null;
  const [next] = await db().select({ id: jobs.id }).from(jobs).where(available()).orderBy(asc(jobs.id)).limit(1);
  if (!next) return null;
  const [work] = await db().update(jobs).set({ device, lease: secret(), until: expires(), percent: 0, attempts: sql`${jobs.attempts} + 1` })
    .where(and(eq(jobs.id, next.id), available(), sql`exists (select 1 from ${devices} where ${devices.id} = ${device} and ${devices.enabled})`))
    .returning({ id: jobs.id, draftId: jobs.draftId, lease: jobs.lease, payload: jobs.payload });
  return work?.lease && work.payload ? { ...work, lease: work.lease, payload: work.payload } : null;
}

function owned(device: number, t: Ticket) {
  return and(eq(jobs.id, t.id), eq(jobs.device, device), eq(jobs.lease, t.lease), gt(jobs.until, new Date()), open());
}
export async function heartbeat(device: number, t: Ticket, percent: number) {
  const [row] = await db().update(jobs).set({ until: expires(), percent }).where(owned(device, t)).returning({ id: jobs.id });
  return !!row;
}

export async function release(device: number, t: Ticket, result?: Result) {
  const [row] = await db().update(jobs).set({ lease: null, until: null,
    ...(result ? { result, percent: 100, payload: null, finished: new Date() } : { device: null, percent: 0 }) })
    .where(owned(device, t)).returning({ id: jobs.id });
  return !!row;
}

export async function poll(id: number) {
  const [job] = await db().select({ result: jobs.result, fingerprint: jobs.fingerprint, deadline: jobs.deadline,
    attempts: jobs.attempts, until: jobs.until, active: sql<boolean>`${jobs.payload} is not null` }).from(jobs).where(eq(jobs.id, id));
  if (!job) return null;
  if (job.result) return { ...job.result, fingerprint: job.fingerprint };
  if (!job.active) return null;
  const now = new Date();
  if (job.deadline > now) return "waiting" as const;
  const [closed] = await db().update(jobs).set({ payload: null, lease: null, until: null })
    .where(and(eq(jobs.id, id), isNotNull(jobs.payload), or(lte(jobs.deadline, now), isNull(jobs.until), lte(jobs.until, now))))
    .returning({ id: jobs.id });
  return closed ? null : "waiting" as const;
}
