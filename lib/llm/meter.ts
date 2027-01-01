import { draftContext as draft, metric } from "../api-accounts";
import { db, schema } from "../db";
import { sql } from "drizzle-orm";
import type { ProviderName } from "./providers";



/** Isolate concurrent workflow steps, including model calls nested inside them. */
export function meterDraft<T>(id: number, fn: () => Promise<T>): Promise<T> {
  return draft.run(id, fn);
}

/** One row per provider, direction, draft and UTC hour. No prompts or API keys. */
export async function recordTokens(provider: ProviderName, usage?: { inputTokens?: number; outputTokens?: number }, slot = 1) {
  try {
    const t = schema.apiUsage;
    const hour = new Date().toISOString().slice(0, 13);
    const rows = (["input", "output"] as const).flatMap(direction => {
      const count = usage?.[`${direction}Tokens`];
      if (count == null || !Number.isSafeInteger(count) || count < 0) return [];
      return [{ api: `${metric(provider, slot)}/${direction}/${draft.getStore() ?? "shared"}`, hour, count }];
    });
    if (!rows.length) return;
    await db().insert(t).values(rows).onConflictDoUpdate({
      target: [t.api, t.hour], set: { count: sql`${t.count} + excluded.count` },
    });
  } catch { /* A failed usage write must never trigger provider fallback. */ }
}
