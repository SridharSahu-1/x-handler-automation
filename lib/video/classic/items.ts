import { stat as statOf } from "../script";

/** The part before and after the first colon: "2016: UPI starts". */
export const halves = (t: string): [string, string] => { const k = t.indexOf(":"); return k < 0 ? ["", t.trim()] : [t.slice(0, k).trim(), t.slice(k + 1).trim()]; };
const UNITS: Record<string, number> = { k: 1e3, lakh: 1e5, million: 1e6, crore: 1e7, cr: 1e7, billion: 1e9, bn: 1e9, trillion: 1e12, "lakh crore": 1e12 };
/** What each bar stands for as a plain number; null when an item has none, or they aren't in the same kind of unit. */
export function amounts(items: string[]): (number | null)[] {
  const parsed = items.map((t) => { const v = halves(t)[1]; const s = statOf(v); const m = v.match(/\d[\d,]*(?:\.\d+)?/); return s ? { v: s.value * (UNITS[s.after.toLowerCase()] ?? 1), of: s.before || (s.after === "%" ? "%" : "") } : m ? { v: Number(m[0].replace(/,/g, "")), of: v.replace(m[0], "").trim().toLowerCase() } : null; });
  return parsed.map((p) => (p && p.v > 0 && p.of === parsed[0]?.of ? p.v : null));
}
