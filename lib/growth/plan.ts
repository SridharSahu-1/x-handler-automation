import { inArray } from "drizzle-orm";
import { db, schema } from "../db";
import type { Settings } from "../settings";
import { slotDate } from "../time";
import { brandName, MAIN, type Brand } from "../brands";
import { dayKey, postResults, slotsForDay, timeStats, WINDOWS, rolesFor, chooseTimes, type Role, type WindowName } from "./times";

export const ROLE_LABELS: Record<Role, string> = { news: "📰 Today's top story", mix: "🎲 Post from your mix", reel: "🎬 Reel" };

/** The slot's label, with the account when it isn't the main one. */
export const slotLabel = (s: Pick<Settings, "brands">, r: { role: Role; brand: Brand }) => (r.brand === MAIN ? ROLE_LABELS[r.role] : `${brandName(s, r.brand)} ${r.role === "reel" ? "reel" : "post"}`);

export type PlanRow = { brand: Brand; at: Date; role: Role; state: string; text: string | null };

/** Today's slots, every account's, with what became of each one. */
export async function todaysPlan(s: Settings): Promise<PlanRow[]> {
  const slots = await slotsForDay(dayKey(s.timezone));
  const ids = slots.flatMap((x) => (x.draftId ? [x.draftId] : []));
  const drafts = ids.length ? await db().select().from(schema.drafts).where(inArray(schema.drafts.id, ids)) : [];
  return slots.map((x) => {
    const d = drafts.find((y) => y.id === x.draftId);
    const state = d ? d.status : x.status === "started" ? "drafting" : x.slotAt < new Date() ? "missed" : "planned";
    return { brand: x.brand, at: x.slotAt, role: x.role as Role, state, text: d ? (d.editedText ?? d.variants[d.chosen]?.text ?? d.topic) : null };
  });
}

/** The next posting time: today's plan, else tomorrow's most likely first slot. */
export async function nextSlot(s: Settings): Promise<Date> {
  const next = (await slotsForDay(dayKey(s.timezone))).find((x) => x.slotAt > new Date() && x.status !== "cancelled");
  if (next) return next.slotAt;
  const [first] = await usualTimes(s);
  return slotDate(first, s.timezone, new Date(), true);
}

/** The times the app would pick today without its random exploring. */
export async function usualTimes(s: Settings): Promise<string[]> {
  if (s.fixedSlots.length) return [...s.fixedSlots].sort();
  return chooseTimes(timeStats(await postResults(s.timezone)), s.postsPerDay, (a, b) => a / (a + b));
}

export const usualRoles = (s: Settings, count: number) => rolesFor(count, s.reelsPerDay);

/** "09:30 58% (4 posts)" per window, best first. */
export async function bestTimes(s: Settings) {
  const stats = timeStats(await postResults(s.timezone));
  return (Object.keys(WINDOWS) as WindowName[]).map((w) => ({ window: w, times: stats.filter((t) => t.window === w).sort((a, b) => b.mean - a.mean) }));
}
