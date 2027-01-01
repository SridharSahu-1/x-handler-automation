import type { ReelShow } from "../../db/schema";
import { ICONS } from "../icons";
import { amounts, halves } from "./items";
import { pickIcon, type Stat } from "../script";
import { placeOf } from "./places";
import { layout, outline, type Face, type Glyphs } from "../type";
type Line = { words: { g: Glyphs; x: number }[]; size: number; width: number };
type Kind = ReelShow["type"] | "number";
import type { PreparedShow } from "./shows";
/** One line of text, sized to fit. */
async function line(text: string, width: number, max: number, face: Face = "bold"): Promise<Line> {
  const gs = await Promise.all(text.split(/\s+/).map((w) => outline(w, face)));
  const gap = face === "mono" ? 56 : 26;
  const total = gs.reduce((s, g) => s + g.width, 0) + (gs.length - 1) * gap;
  const size = Math.min(max, (width / total) * 100);
  let x = 0;
  return { size, width: (total * size) / 100, words: gs.map((g) => { const w = { g, x: (x * size) / 100 }; x += g.width + gap; return w; }) };
}
export async function prepareShow(show: ReelShow | undefined, iconName: string, stat: Stat | null, photo?: Uint8Array, look: { numbers?: string; photos?: string } = {}): Promise<PreparedShow> {
  const places = show?.type === "map" ? show.items.map(placeOf) : [];
  // A picture that can't be drawn truthfully (an unknown place, bars without amounts) gives way to the icon.
  const wanted = show?.type === "map" && (!places.length || places.includes(null)) ? "icon" : show?.type === "bars" && amounts(show.items).some((v) => v === null) ? "icon" : show?.type;
  const type: Kind = !wanted || wanted === "icon" || (wanted === "photo" && !photo) ? (stat ? "number" : "icon") : wanted;
  const items = show?.items ?? [];
  const extra = await prepareMore(type, items, look, places as [number, number][]);
  const n = items.length;
  const widths: Partial<Record<Kind, [number, number, Face?]>> = { terminal: [720, 46, "mono"], alerts: [600, 52], "chart-up": [700, 54], "chart-down": [700, 54] };
  const [w, max, face] = widths[type] ?? [0, 0];
  const lines = w ? await Promise.all(items.map((t) => line(t, w, max, face))) : [];
  const blocks =
    type === "versus" ? await Promise.all(items.map((t) => layout(t, { width: 330, lines: 3, max: 56, min: 34 })))
    : type === "cards" ? await Promise.all(items.map((t) => layout(t, { width: 224, lines: 3, max: 44, min: 20 })))
    : type === "flow" ? await Promise.all(items.map((t, k) => layout(t, k === n - 1 ? { width: 420, lines: 1, max: 56, min: 34 } : { width: 200, lines: 2, max: 36, min: 26 })))
    : type === "chat" ? await Promise.all(items.map((t) => layout(t, { width: 520, lines: 3, max: 48, min: 36 })))
    : type === "source" ? [await layout(items[1] ?? "", { width: 760, lines: 4, max: 66, min: 40 })]
    : [];
  const small = type === "photo" ? [await line(show?.photo?.credit ?? "Photo", 780, 28, "medium")] : type === "source" ? [await line(items[0] ?? "", 460, 32, "mono")] : type === "terminal" ? [await line("app", 100, 30, "mono")] : [];
  return {
    type, tone: show?.tone ?? "neutral", icon: ICONS[iconName] ?? ICONS.sparkle, icons: items.map((t) => ICONS[pickIcon(t, iconName)] ?? ICONS.sparkle), lines, blocks, small, ...extra,
    ...(type === "photo" && photo ? { photo: `data:image/jpeg;base64,${Buffer.from(photo).toString("base64")}` } : {}),
    ...(type === "number" && stat ? { stat: { ...stat, unit: stat.after ? await outline(stat.after) : null, digits: Object.fromEntries(await Promise.all([..."0123456789.,₹$€£"].map(async (c) => [c, await outline(c)] as const))) } } : {}),
  };
}
/** What the pictures that came later need, on top of the common parts. */
async function prepareMore(type: Kind, items: string[], look: { numbers?: string; photos?: string }, places: [number, number][]): Promise<Partial<PreparedShow>> {
  const pairs = items.map(halves);
  switch (type) {
    case "photo": return look.photos === "full" ? { full: true } : {};
    case "number": return look.numbers === "full" ? { full: true } : {};
    case "giant": return { full: true, blocks: [await layout(items[0] ?? "", { width: 940, lines: 3, max: 280, min: 110 })] };
    case "quote": return { full: true, blocks: [await layout(items[0] ?? "", { width: 860, lines: 6, max: 124, min: 64, face: () => "serif" })], small: items[1] ? [await line(items[1], 700, 48)] : [] };
    case "split": return { full: true, blocks: await Promise.all(items.slice(0, 2).map((t) => layout(t, { width: 880, lines: 2, max: 112, min: 64 }))) };
    case "timeline": return { small: await Promise.all(pairs.map(([when]) => line(when || "•", 230, 62))), blocks: await Promise.all(pairs.map(([, what]) => layout(what, { width: 520, lines: 2, max: 54, min: 36 }))) };
    case "bars": { const v = amounts(items) as number[]; const top = Math.max(...v); return { values: v.map((x) => x / top), lines: await Promise.all(pairs.map(([name]) => line(name, 520, 46))), small: await Promise.all(pairs.map(([, amount]) => line(amount, 260, 52))) }; }
    case "checklist": return { lines: await Promise.all(items.map((t) => line(t, 690, 58))) };
    case "screen": return { small: [await line(items[0] ?? "", 380, 42)], lines: await Promise.all(items.slice(1).map((t) => line(t, 400, 40))) };
    case "map": return { places, lines: await Promise.all(items.map((t) => line(t, 420, 52))) };
    default: return {};
  }
}
