import { and, eq, like, sql } from "drizzle-orm";
import { db, schema } from "./db";

const hourKey = (d = new Date()) => d.toISOString().slice(0, 13); // YYYY-MM-DDTHH (UTC)

/**
 * Counts one call against a free API's hourly and daily caps. Returns false (and counts nothing)
 * when either cap is reached. Never throws: if the counter itself fails, the call goes ahead.
 */
export async function takeBudget(api: string, limits: { hour: number; day: number }): Promise<boolean> {
  try {
    const hour = hourKey();
    const rows = await db()
      .select({ hour: schema.apiUsage.hour, count: schema.apiUsage.count })
      .from(schema.apiUsage)
      .where(and(eq(schema.apiUsage.api, api), like(schema.apiUsage.hour, `${hour.slice(0, 10)}%`)));
    const thisHour = rows.find((r) => r.hour === hour)?.count ?? 0;
    const today = rows.reduce((t, r) => t + r.count, 0);
    if (thisHour >= limits.hour || today >= limits.day) return false;
    await db()
      .insert(schema.apiUsage)
      .values({ api, hour, count: 1 })
      .onConflictDoUpdate({ target: [schema.apiUsage.api, schema.apiUsage.hour], set: { count: sql`${schema.apiUsage.count} + 1` } });
    return true;
  } catch {
    return true;
  }
}

/** Calls left today, for the coach's status line. */
export async function budgetLeft(api: string, dayLimit: number): Promise<number> {
  try {
    const rows = await db()
      .select({ count: schema.apiUsage.count })
      .from(schema.apiUsage)
      .where(and(eq(schema.apiUsage.api, api), like(schema.apiUsage.hour, `${hourKey().slice(0, 10)}%`)));
    return Math.max(0, dayLimit - rows.reduce((t, r) => t + r.count, 0));
  } catch {
    return dayLimit;
  }
}

/** Count HTTP attempts including retries. Never store URLs, payloads or credentials. */
export function trackedFetch(api: string): typeof fetch {
  return async (input, init) => {
    let failed = true;
    try {
      const response = await fetch(input, init);
      failed = !response.ok;
      return response;
    } finally {
      try {
        const hour = hourKey();
        const t = schema.apiUsage;
        await db().insert(t).values((failed ? [api, api + "/failed"] : [api]).map(api => ({ api, hour, count: 1 })))
          .onConflictDoUpdate({ target: [t.api, t.hour], set: { count: sql`${t.count} + 1` } });
      } catch { /* Telemetry must not change the request outcome. */ }
    }
  };
}

export function summarizeUsage(rows: { api: string; hour: string; count: number }[], now: Date) {
  const current = hourKey(now);
  const totals = new Map<string, { api: string; hour: number; today: number; failed: number; week: number; input?: number; output?: number }>();
  for (const row of rows) {
    const [api, metric] = row.api.split("/");
    const entry = totals.get(api) ?? { api, hour: 0, today: 0, failed: 0, week: 0 };
    const today = row.hour.startsWith(current.slice(0, 10));
    if (metric === "input" || metric === "output") {
      if (today) entry[metric] = (entry[metric] ?? 0) + row.count;
    } else if (metric === "failed") {
      if (today) entry.failed += row.count;
    } else {
      entry.week += row.count;
      if (today) entry.today += row.count;
      if (row.hour === current) entry.hour += row.count;
    }
    totals.set(api, entry);
  }
  return [...totals.values()].sort((a,b) => b.today - a.today || b.week - a.week);
}

export async function usageReport(now = new Date()) {
  const from = hourKey(new Date(now.getTime() - 6 * 86400000)).slice(0,10);
  const t = schema.apiUsage;
  return summarizeUsage(await db().select().from(t).where(sql`${t.hour} >= ${from} and ${t.hour} <= ${hourKey(now)}`), now);
}

export async function draftTokenReport(id: number) {
  const t = schema.apiUsage;
  const rows = await db().select({api: t.api, count: t.count}).from(t).where(like(t.api, `%/%/${id}`));
  let input = 0, output = 0;
  for (const row of rows) {
    const metric = row.api.split("/")[1];
    if (metric === "input") input += row.count;
    if (metric === "output") output += row.count;
  }
  return rows.length ? {input, output} : null;
}

export const usageNote = "UTC · #2 and #3 mark additional key slots. HTTP attempts include retries. Tokens are provider-reported for successful language model calls. Speech synthesis, embeddings and billing are excluded. Monid counts tool runs only.";
