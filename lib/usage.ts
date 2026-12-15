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
