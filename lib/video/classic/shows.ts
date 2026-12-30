import type { ReelShow } from "../../db/schema";
import { ICONS } from "../icons";
import { badge, BAD, card, clamp, easeInOut, easeOut, f, glyph, GOOD, icon, INK, PAPER, pop, type Accent, type Theme } from "../look";
import { PHOTO_H, PHOTO_W } from "./size";
import { amounts, halves } from "./items";
import { pickIcon, type Stat } from "../script";
import { isLand, placeOf } from "./places";
import { layout, outline, type Block, type Face, type Glyphs } from "../type";

// The pictures that act a line out. Each is drawn from its own clock, centred on (0,0), about 900 wide.

type Line = { words: { g: Glyphs; x: number }[]; size: number; width: number };
type Kind = ReelShow["type"] | "number";
export type PreparedShow = {
  type: Kind; tone: ReelShow["tone"]; icon: string; icons: string[]; lines: Line[]; blocks: Block[]; small: Line[];
  /** A JPEG as a data URI. */
  photo?: string;
  /** Drawn over the whole frame, from its top left, instead of as a picture under a headline. */
  full?: boolean;
  /** bars: how long each is, 0..1. */ values?: number[];
  /** map: where each place is. */ places?: [number, number][];
  stat?: Stat & { digits: Record<string, Glyphs>; unit: Glyphs | null };
};
export type Ctx = { age: number; /** Seconds until the line has been said. */ hold: number; th: Theme; accent: Accent; /** The colour behind everything. */ bg?: string };

/** One line of text, sized to fit. */
async function line(text: string, width: number, max: number, face: Face = "bold"): Promise<Line> {
  const gs = await Promise.all(text.split(/\s+/).map((w) => outline(w, face)));
  const gap = face === "mono" ? 56 : 26;
  const total = gs.reduce((s, g) => s + g.width, 0) + (gs.length - 1) * gap;
  const size = Math.min(max, (width / total) * 100);
  let x = 0;
  return { size, width: (total * size) / 100, words: gs.map((g) => { const w = { g, x: (x * size) / 100 }; x += g.width + gap; return w; }) };
}
const put = (l: Line, x: number, y: number, fill: string, opacity = 1) => l.words.map((w) => glyph(w.g.d, x + w.x, y, l.size, fill, opacity)).join("");
const putBlock = (b: Block, x: number, y: number, fill: string, opacity = 1) => b.words.map((w) => glyph(w.glyphs.d, x + w.x, y + w.y, b.size, fill, opacity)).join("");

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

const terminalH = (n: number) => 190 + Math.max(2, n) * 92;
const sourceH = (s: PreparedShow) => 330 + s.blocks[0].height;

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

/** Pictures that need the room the presenter would stand in. */
export const ALONE: readonly string[] = ["timeline", "checklist", "bars", "map", "screen"];

/** Where the presenter's round frame sits for each picture: at its lower right, like a news inset. */
export function perch(s: PreparedShow): { x: number; y: number; look: number } {
  switch (s.type) {
    case "icon": return { x: 300, y: 380, look: -1 };
    case "terminal": return { x: 330, y: terminalH(s.lines.length) / 2 + 110, look: -1 };
    case "source": return { x: 320, y: sourceH(s) / 2 + 100, look: -1 };
    case "chat": return { x: 300, y: chatH(s) / 2 + 90, look: -1 };
    case "photo": return { x: 300, y: PRINT_H / 2 + 60, look: -1 };
    case "number": return { x: 320, y: 400, look: -1 };
    case "flow": return { x: 340, y: 440, look: -1 };
    default: return { x: 330, y: 430, look: -1 };
  }
}

/**
 * When things happen in a picture, in seconds from its start: `at` for each part arriving, `pay` for the moment it
 * makes its point. The drawing, the camera, the host's reaction and the sound effects all follow this one clock.
 */
export function moments(s: PreparedShow, hold: number): { at: number[]; pay: number } {
  const n = Math.max(1, s.lines.length || s.blocks.length);
  const every = (from: number, step: number, count = n) => Array.from({ length: count }, (_, k) => from + k * step);
  const ending = (at: number[]) => ({ at, pay: at.at(-1)! });
  const list = (from: number) => ending(every(from, Math.max(0.35, (hold * 0.7) / n)));
  switch (s.type) {
    case "giant": return ending(every(0.05, Math.min(0.35, (hold * 0.6) / Math.max(1, s.blocks[0]?.words.length ?? 1)), Math.max(1, s.blocks[0]?.words.length ?? 1)));
    case "split": return ending([0.05, Math.max(0.6, hold * 0.45)]);
    case "quote": return { at: [0.1], pay: Math.max(0.6, hold * 0.6) };
    case "timeline": case "checklist": return list(0.2);
    case "bars": return { at: every(0.15, 0.18), pay: 1.2 };
    case "screen": return ending(every(0.35, Math.max(0.35, (hold * 0.7) / n)));
    case "map": return ending(every(0.5, Math.max(0.6, hold * 0.4)));
    case "terminal": return ending(every(0.3, Math.max(0.35, (hold * 0.75) / n)));
    case "alerts": return ending(every(0.1, Math.min(0.9, Math.max(0.3, (hold * 0.7) / n))));
    case "cards": return ending(every(0.12, Math.max(0.3, (hold * 0.75) / n)));
    case "flow": return ending([...every(0.1, Math.min(0.4, (hold * 0.35) / n), n - 1), Math.max(1.1, hold * 0.6)]);
    case "chat": return ending([0.3, Math.max(1, hold * 0.5)]);
    case "source": return { at: every(0.7, 0.35, s.blocks[0].rows), pay: 0.7 + s.blocks[0].rows * 0.35 };
    case "versus": return { at: [0, 0.14], pay: Math.max(0.5, hold * 0.45) };
    case "chart-up": case "chart-down": return { at: [0.25], pay: 0.25 + Math.max(0.9, hold * 0.8) };
    case "number": return { at: [0.25], pay: 1.2 };
    default: return { at: [0], pay: Math.max(0.5, hold * 0.5) };
  }
}

/** What the camera leans towards when the point is made. */
export function focus(s: PreparedShow): { x: number; y: number } {
  const n = s.lines.length;
  switch (s.type) {
    case "terminal": return { x: -120, y: terminalH(n) / 2 - 90 };
    case "alerts": return { x: 0, y: ((n - 1) / 2) * 178 };
    case "flow": return { x: 0, y: 255 };
    case "chat": return { x: -160, y: 60 };
    case "source": return { x: -60, y: -60 };
    case "versus": return { x: 200, y: 0 };
    case "chart-up": return { x: 240, y: -90 };
    case "chart-down": return { x: 240, y: 170 };
    default: return { x: 0, y: 0 };
  }
}

const chatH = (s: PreparedShow) => 214 + s.blocks.reduce((h, b) => h + b.height + 82, 0);

const toneColor = (s: PreparedShow, c: Ctx) => (s.tone === "bad" ? BAD : s.tone === "good" ? GOOD : c.accent.main);

export function drawShow(s: PreparedShow, c: Ctx): string {
  const draw = { icon: hero, number, terminal, alerts, versus, "chart-up": chart, "chart-down": chart, cards, flow, chat, source, photo, giant, quote, split, timeline, bars, checklist, screen, map }[s.type];
  // Bad news lands with a short shake once it has fully arrived.
  const hit = s.tone === "bad" ? c.age - moments(s, c.hold).pay : -1;
  const shake = hit > 0 && hit < 0.4 ? Math.sin(hit * 70) * 10 * (1 - hit / 0.4) : 0;
  return `<g transform="translate(${f(shake)} 0)">${draw(s, c)}</g>`;
}

const bar = (x: number, y: number, w: number, h: number, fill: string, opacity = 1) => (w <= 0 ? "" : `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${h}" rx="${h / 2}" fill="${fill}" opacity="${f(opacity)}"/>`);
const grow = (u: number, body: string, x = 0, y = 0, tilt = 0) => (u <= 0 ? "" : `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(tilt)}) scale(${f(Math.max(0.01, u))})">${body}</g>`);

/** The thing itself, large, on a disc of the reel's colour with a dial drawing itself round it. */
function hero(s: PreparedShow, c: Ctx) {
  const u = pop(c.age + 0.12), draw = easeInOut((c.age - 0.1) / Math.max(1, c.hold * 0.9));
  const ticks = Array.from({ length: 48 }, (_, k) => { const a = (k / 48) * Math.PI * 2 - Math.PI / 2, r = k % 4 ? 396 : 384; return `M${f(Math.cos(a) * r)} ${f(Math.sin(a) * r)}L${f(Math.cos(a) * 410)} ${f(Math.sin(a) * 410)}`; }).join("");
  const color = toneColor(s, c), arc = 2 * Math.PI * 350;
  return `<path d="${ticks}" stroke="${c.th.ink}" stroke-opacity="0.22" stroke-width="4" stroke-linecap="round" transform="rotate(${f(c.age * 4)})"/><circle r="350" fill="none" stroke="${c.th.ink}" stroke-opacity="0.1" stroke-width="10"/><circle r="350" fill="none" stroke="${color}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${f(arc * draw)} ${f(arc)}" transform="rotate(-90)"/>${grow(u, `<circle r="292" fill="${color}"/><path d="M-292 0A292 292 0 0 0 292 0Z" fill="#000" opacity="0.08"/>${icon(s.icon, 0, 0, 330, "#fff")}`)}`;
}

/** An amount that counts up; a percentage also fills a bar. */
function number(s: PreparedShow, c: Ctx) {
  const st = s.stat!;
  const u = easeOut((c.age - 0.25) / 1.1);
  if (s.full) return bigNumber(s, c, u);
  const shown = (st.value * u).toLocaleString(st.before === "₹" ? "en-IN" : "en-US", { minimumFractionDigits: st.decimals, maximumFractionDigits: st.decimals });
  const inline = /^(%|x|k)$/i.test(st.after);
  const chars = [...(st.before + shown)].map((ch) => st.digits[ch]).filter(Boolean);
  const all = inline && st.unit ? [...chars, st.unit] : chars;
  const width = all.reduce((a, g) => a + g.width + 3, 0);
  const size = Math.min(250, 66_000 / width);
  const below = (st.unit && !inline) || st.after === "%";
  let x = -(width * size) / 200;
  const base = size * 0.36 - (below ? 45 : 0);
  const out = [card(c.th, -400, -210, 800, 420, 60)];
  for (const g of all) { out.push(glyph(g.d, x, base, size, c.accent.main)); x += ((g.width + 3) * size) / 100; }
  if (st.unit && !inline) out.push(glyph(st.unit.d, -(st.unit.width * 70) / 200, 150, 70, c.th.ink));
  if (st.after === "%" && st.value <= 100) out.push(bar(-320, 128, 640, 26, c.th.line), bar(-320, 128, Math.max(26, (640 * st.value * u) / 100), 26, c.accent.main));
  return grow(pop(c.age), out.join(""));
}

/** An app window that types its lines; the last one is the result. */
function terminal(s: PreparedShow, c: Ctx) {
  const h = terminalH(s.lines.length);
  const y = -h / 2;
  const out = [card(INK, -440, y, 880, h, 40, "#131418"), `<path d="M-440 ${y + 78}H440" stroke="#fff" stroke-opacity="0.1" stroke-width="2"/>`];
  ["#ff5f57", "#febc2e", "#28c840"].forEach((color, k) => out.push(`<circle cx="${-392 + k * 36}" cy="${y + 39}" r="10" fill="${color}"/>`));
  out.push(put(s.small[0], -262, y + 49, "#8b8e99"));
  const { at: times } = moments(s, c.hold);
  s.lines.forEach((l, k) => {
    const at = times[k];
    if (c.age < at) return;
    const last = k === s.lines.length - 1;
    const base = y + 158 + k * 92;
    const color = last ? (s.tone === "bad" ? "#ff7485" : s.tone === "good" ? "#4fe0a0" : "#fff") : "#d6d8e2";
    if (last && s.tone !== "neutral") out.push(`<rect x="-412" y="${base - 58}" width="824" height="82" rx="18" fill="${color}" opacity="${f(0.15 * clamp((c.age - at) * 4))}"/>`);
    out.push(`<path d="M-384 ${base - 28}l14 13l-14 13" stroke="${c.accent.main}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`);
    let end = -340;
    l.words.forEach((w, n) => {
      if (c.age < at + 0.08 + n * 0.1) return;
      out.push(glyph(w.g.d, -340 + w.x, base, l.size, color));
      end = -340 + w.x + (w.g.width * l.size) / 100 + 12;
    });
    if ((last || c.age < times[k + 1]) && Math.floor(c.age * 3) % 2 === 0) out.push(`<rect x="${f(end)}" y="${base - 38}" width="20" height="46" rx="3" fill="${color}"/>`);
  });
  return grow(pop(c.age), out.join(""));
}

/** Phone notifications dropping in one after another. */
function alerts(s: PreparedShow, c: Ctx) {
  const n = s.lines.length;
  const { at: times } = moments(s, c.hold);
  // Rows already there slide apart to make room for each new one.
  const shown = 1 + Array.from({ length: n - 1 }, (_, j) => easeOut((c.age - times[j + 1]) / 0.35)).reduce((a, b) => a + b, 0);
  return s.lines.map((l, k) => {
    const t = c.age - times[k];
    if (t <= 0) return "";
    const u = pop(t);
    const color = k === n - 1 ? toneColor(s, c) : c.accent.main;
    const y = (k - (shown - 1) / 2) * 178;
    return grow(0.8 + 0.2 * u, `${card(c.th, -430, -76, 860, 152, 44, c.th.card, k === n - 1 && s.tone !== "neutral" ? color : undefined)}${badge(s.icons[k], -350, 0, 100, color)}${put(l, -264, 18, c.th.ink)}<circle cx="388" cy="-40" r="${f(9 + 4 * Math.exp(-t * 4) * Math.sin(t * 20))}" fill="${color}"/>`, 0, y - (1 - Math.min(1, u)) * 150);
  }).join("");
}

/** Up to three ideas as small cards, dealt like a hand. */
function cards(s: PreparedShow, c: Ctx) {
  const n = s.blocks.length;
  const { at: times } = moments(s, c.hold);
  return s.blocks.map((b, k) => {
    const t = c.age - times[k];
    const off = k - (n - 1) / 2;
    const u = easeOut(t / 0.6);
    const rows = [0.8, 0.95, 0.6].map((w, r) => bar(-112, 96 + r * 28, 224 * w * easeOut((t - 0.25 - r * 0.12) / 0.4), 12, r ? c.th.line : c.accent.main)).join("");
    return grow(pop(t), `${card(c.th, -142, -200, 284, 400, 40)}${badge(s.icons[k], -76, -132, 76, c.accent.main)}${b.words.map((w) => glyph(w.glyphs.d, -112 + (w.x - Math.min(...b.words.filter((z) => z.y === w.y).map((z) => z.x))), -72 + w.y, b.size, c.th.ink)).join("")}${rows}`, off * 304, Math.abs(off) * 14 + (1 - u) * 90 + Math.sin(c.age * 1.6 + k) * 5, off * 4);
  }).join("");
}

/** Things flowing down dotted lines into one result. */
function flow(s: PreparedShow, c: Ctx) {
  const from = s.blocks.slice(0, -1);
  const result = s.blocks.at(-1)!;
  const n = from.length;
  const out: string[] = [];
  const { at: times, pay } = moments(s, c.hold);
  from.forEach((b, k) => {
    const x = (k - (n - 1) / 2) * 290;
    const t = c.age - times[k];
    const drawn = easeInOut((t - 0.35) / 0.6);
    // The curve is walked point by point: the dots double as the line drawing itself.
    for (let q = 0; drawn > 0 && q <= 16 * drawn; q++) {
      const v = q / 16;
      out.push(`<circle cx="${f(x * (1 - easeInOut(v)))}" cy="${f(-90 + v * 260)}" r="4" fill="${c.th.dim}"/>`);
    }
    if (drawn >= 1) {
      const v = (c.age * 0.9 + k * 0.33) % 1;
      out.push(`<rect x="${f(x * (1 - easeInOut(v)) - 17)}" y="${f(-90 + v * 260 - 12)}" width="34" height="24" rx="7" fill="${c.accent.main}"/>`);
    }
    out.push(grow(pop(t), `${card(c.th, -126, -130, 252, 230, 36)}${badge(s.icons[k], 0, -64, 80, c.accent.main)}${putBlock(b, 0, -4 + (2 - b.rows) * 18, c.th.ink)}`, x, -200));
  });
  const u = pop(c.age - pay);
  out.push(grow(u, `${card(c.th, -330, -80, 660, 160, 44, "#131418", s.tone === "neutral" ? undefined : toneColor(s, c))}${badge(s.icon, -254, 0, 92, toneColor(s, c))}${putBlock(result, 44, -result.height / 2 + 2, "#fff")}`, 0, 255));
  return out.join("");
}

/** Asking an AI something: the question, the typing dots, the answer. */
function chat(s: PreparedShow, c: Ctx) {
  const [q, a] = s.blocks;
  const h = chatH(s);
  const top = -h / 2;
  const out = [card(c.th, -430, top, 860, h, 52), badge(ICONS.robot, -364, top + 60, 72, c.accent.main), bar(-308, top + 38, 190, 16, c.th.ink, 0.75), bar(-308, top + 66, 110, 12, c.th.line), `<path d="M-430 ${f(top + 116)}H430" stroke="${c.th.ink}" stroke-opacity="0.08" stroke-width="2"/>`];
  const bubble = (b: Block, side: number, y: number, t: number, bg: string, fg: string) => {
    const w = Math.max(...b.words.map((z) => z.x + z.w)) * 2 + 84;
    const h = b.height + 52;
    return { h, svg: grow(pop(t), `<rect x="${f(-w / 2)}" y="${f(-h / 2)}" width="${f(w)}" height="${f(h)}" rx="38" fill="${bg}"/>${putBlock(b, 0, -b.height / 2 + 2, fg)}`, side * (390 - w / 2), y + h / 2) };
  };
  const first = bubble(q, 1, top + 146, c.age - 0.3, c.accent.main, "#fff");
  out.push(first.svg);
  const answerAt = moments(s, c.hold).pay;
  if (a) {
    const y = top + 146 + first.h + 30;
    if (c.age > 0.75 && c.age < answerAt) {
      out.push(`<rect x="-390" y="${f(y)}" width="150" height="80" rx="38" fill="${c.th.soft}"/>`);
      for (let k = 0; k < 3; k++) out.push(`<circle cx="${-349 + k * 34}" cy="${f(y + 40 - 9 * Math.max(0, Math.sin(c.age * 9 - k)))}" r="9" fill="${c.th.dim}"/>`);
    }
    out.push(bubble(a, -1, y, c.age - answerAt, s.tone === "bad" ? BAD : c.th.soft, s.tone === "bad" ? "#fff" : c.th.ink).svg);
  }
  return grow(pop(c.age), out.join(""));
}

/** The real source in a browser window, its headline marked with a highlighter. Always on white, like a page. */
function source(s: PreparedShow, c: Ctx) {
  const b = s.blocks[0];
  const h = sourceH(s);
  const y = -h / 2;
  const out = [card({ ...PAPER, shadow: c.th.shadow }, -440, y, 880, h, 40), `<path d="M-440 ${y + 82}H440" stroke="#000" stroke-opacity="0.08" stroke-width="2"/>`];
  ["#ff5f57", "#febc2e", "#28c840"].forEach((color, k) => out.push(`<circle cx="${-392 + k * 36}" cy="${y + 41}" r="10" fill="${color}"/>`));
  out.push(`<rect x="-260" y="${y + 16}" width="560" height="50" rx="25" fill="${PAPER.soft}"/>`, icon(ICONS["lock-key"], -230, y + 41, 28, PAPER.dim), put(s.small[0], -204, y + 52, "#5c5b56"));
  const rows = [...new Set(b.words.map((w) => w.y))];
  const left = (row: number) => Math.min(...b.words.filter((w) => w.y === row).map((w) => w.x));
  const top = y + 130;
  // The marker runs along each line in turn while the headline is being talked about.
  rows.forEach((row, k) => {
    const words = b.words.filter((w) => w.y === row);
    const width = Math.max(...words.map((w) => w.x + w.w)) - left(row);
    const u = easeInOut((c.age - moments(s, c.hold).at[k]) / 0.45);
    if (u > 0) out.push(`<rect x="-388" y="${f(top + row - b.size * 0.78)}" width="${f((width + 16) * u)}" height="${f(b.size * 1.02)}" rx="8" fill="#ffe27a"/>`);
    words.forEach((w) => out.push(glyph(w.glyphs.d, -380 + w.x - left(row), top + row, b.size, PAPER.ink)));
  });
  [0.96, 1, 0.7].forEach((w, k) => out.push(bar(-380, top + b.height + 38 + k * 38, 760 * w, 14, PAPER.line)));
  return grow(pop(c.age), out.join(""));
}

const PRINT_H = PHOTO_H + 100;

/** A real photo, printed with a white border and its credit, slowly drifting closer. */
function photo(s: PreparedShow, c: Ctx) {
  if (s.full) return bigPhoto(s, c);
  const w = PHOTO_W + 40;
  const u = pop(c.age);
  const zoom = 1.02 + 0.09 * easeOut(c.age / Math.max(2, c.hold * 1.6));
  const x = -PHOTO_W / 2, y = -PRINT_H / 2 + 20;
  const inner = `<clipPath id="photo"><rect x="${x}" y="${y}" width="${PHOTO_W}" height="${PHOTO_H}" rx="22"/></clipPath>${card({ ...PAPER, shadow: c.th.shadow }, -w / 2, -PRINT_H / 2, w, PRINT_H, 36)}<g clip-path="url(#photo)"><image x="${f(-(PHOTO_W * zoom) / 2 - c.age * 3)}" y="${f(y + PHOTO_H / 2 - (PHOTO_H * zoom) / 2)}" width="${f(PHOTO_W * zoom)}" height="${f(PHOTO_H * zoom)}" style="image-rendering:smooth" href="${s.photo}"/></g>`;
  // Dropped on the table: it lands at an angle and settles.
  return grow(u, `${inner}${put(s.small[0], x + 6, PRINT_H / 2 - 28, "#5c5b56")}`, 0, 0, -1.5 - 5 * (1 - Math.min(1, u)));
}

/** Then and now: the first side dims and gets crossed out as the second lights up. */
function versus(s: PreparedShow, c: Ctx) {
  const turn = easeOut((c.age - moments(s, c.hold).pay) / 0.5);
  return s.blocks.slice(0, 2).map((b, k) => {
    const color = k ? (s.tone === "bad" ? BAD : GOOD) : BAD;
    const m = easeOut((turn - 0.2) / 0.8);
    const good = k === 1 && s.tone !== "bad";
    const body = `${card(c.th, -205, -240, 410, 480, 52, c.th.card, k && turn > 0.5 ? color : undefined)}${badge(s.icons[k], 0, -150, 96, k ? color : c.th.dim)}${putBlock(b, 0, 8 - b.height / 2, c.th.ink)}<circle cx="0" cy="162" r="44" fill="${color}" opacity="${f(m)}"/><path d="${good ? "M-19 163l13 14 26-30" : "M-15 147l30 30M15 147l-30 30"}" stroke="#fff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity="${f(m)}"/>`;
    return `<g opacity="${f(k ? 0.6 + 0.4 * turn : 1 - 0.5 * turn)}">${grow(pop(c.age - k * 0.14) * (k ? 0.95 + 0.09 * turn : 1 - 0.09 * turn), body, k ? 222 : -222, (k ? -1 : 1) * 10 * turn, (k ? 1 : -1) * 3 * (1 - turn))}</g>`;
  }).join("");
}

/** A line climbing or falling: a direction, not data, so it carries no axis numbers. */
function chart(s: PreparedShow, c: Ctx) {
  const up = s.type === "chart-up";
  const color = toneColor(s, c);
  const ys = [0.12, 0.2, 0.15, 0.34, 0.3, 0.52, 0.6, 0.95];
  const pts = ys.map((v, k) => [-360 + k * 103, 190 - (up ? v : 1.05 - v) * 290] as const);
  const u = easeOut(clamp((c.age - 0.25) / Math.max(0.9, c.hold * 0.8)) ** 1.3) * (pts.length - 1);
  const whole = Math.floor(u);
  const seen = pts.slice(0, whole + 1).map((p) => [...p]);
  if (whole < pts.length - 1) seen.push([0, 1].map((a) => pts[whole][a] + (pts[whole + 1][a] - pts[whole][a]) * (u - whole)));
  const path = seen.map((p, k) => `${k ? "L" : "M"}${f(p[0])} ${f(p[1])}`).join("");
  const [hx, hy] = seen.at(-1)!;
  const out = [card(c.th, -430, -270, 860, 540, 52)];
  for (let k = 0; k < 4; k++) out.push(`<path d="M-375 ${-80 + k * 96}H375" stroke="${c.th.ink}" stroke-opacity="0.08" stroke-width="2"/>`);
  out.push(`<path d="${path}L${f(hx)} 222L-360 222Z" fill="${color}" opacity="0.12"/><path d="${path}" stroke="${color}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`);
  out.push(`<circle cx="${f(hx)}" cy="${f(hy)}" r="${f(32 + 8 * Math.sin(c.age * 7))}" fill="${color}" opacity="0.22"/><circle cx="${f(hx)}" cy="${f(hy)}" r="15" fill="${color}"/>`);
  if (s.lines[0]) out.push(put(s.lines[0], -372, -178, c.th.ink, clamp((c.age - 0.3) * 4)));
  return grow(pop(c.age), out.join(""));
}

// Pictures that take the whole frame. (0,0) is its top left, 1080×1920; captions sit at 1480.
const W = 1080;
const CX = W / 2;

/** One thing said huge, a word at a time, on the reel's own colour. */
function giant(s: PreparedShow, c: Ctx) {
  const b = s.blocks[0];
  const { at } = moments(s, c.hold);
  const open = easeInOut((c.age + 0.05) / 0.35);
  const top = 830 - b.height / 2;
  const rows = [...new Set(b.words.map((w) => w.y))];
  const left = (y: number) => Math.min(...b.words.filter((w) => w.y === y).map((w) => w.x));
  const bg = s.tone === "bad" ? BAD : c.accent.main;
  return `<rect x="0" y="${f(960 - 960 * open)}" width="${W}" height="${f(1920 * open)}" fill="${bg}"/>${b.words.map((w, k) => {
    const u = pop(c.age - at[k], 0.35);
    if (u <= 0) return "";
    // Rows step to the right, so it reads as a poster rather than a caption.
    const x = 70 + w.x - left(w.y) + rows.indexOf(w.y) * 14, y = top + w.y;
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${f(1 + (1 - Math.min(1, u)) * 0.6)})">${glyph(w.glyphs.d, 0, 0, b.size, k % 2 && b.words.length > 1 ? "#17171b" : "#fff", clamp(u * 2))}</g>`;
  }).join("")}`;
}

/** Somebody's own words. */
function quote(s: PreparedShow, c: Ctx) {
  const b = s.blocks[0];
  const top = 800 - b.height / 2;
  const left = (y: number) => Math.min(...b.words.filter((w) => w.y === y).map((w) => w.x));
  const step = Math.min(0.12, (c.hold * 0.6) / b.words.length);
  const mark = pop(c.age);
  const by = easeOut((c.age - moments(s, c.hold).pay) / 0.4);
  return `<g transform="translate(110 ${f(top - 60)}) scale(${f(Math.max(0.01, mark) * 1.5)})" fill="${c.accent.main}"><path d="M0 0C0 -50 26 -84 70 -96L78 -78C54 -68 44 -52 44 -36H72V28H0ZM96 0C96 -50 122 -84 166 -96L174 -78C150 -68 140 -52 140 -36H168V28H96Z"/></g>${b.words.map((w, k) => { const u = easeOut((c.age - 0.15 - k * step) / 0.3); return glyph(w.glyphs.d, 110 + w.x - left(w.y), top + 60 + w.y + (1 - u) * 24, b.size, c.th.ink, u); }).join("")}${s.small[0] ? `<rect x="110" y="${f(top + b.height + 112)}" width="${f(70 * by)}" height="8" rx="4" fill="${c.accent.main}"/>${put(s.small[0], 204, top + b.height + 132, c.th.ink, by)}` : ""}`;
}

/** Two halves: what it was or what they say above, what it is below. */
function split(s: PreparedShow, c: Ctx) {
  const [a, b] = s.blocks;
  const { at } = moments(s, c.hold);
  const up = easeInOut(c.age / 0.35), down = easeInOut((c.age - at[1]) / 0.4);
  const color = s.tone === "bad" ? BAD : s.tone === "good" ? GOOD : c.accent.main;
  const half = (z: Block, y: number, ic: string, fill: string, tile: string, on: string, t: number) => grow(pop(t), `${badge(ic, 0, -z.height / 2 - 40, 140, tile, on)}${putBlock(z, 0, 60 - z.height / 2, fill)}`, CX, y);
  return `<rect x="0" y="0" width="${f(W * up)}" height="850" fill="${c.th.ink}" opacity="0.1"/>${half(a, 520, s.icons[0], c.th.ink, c.th.ink, c.th.card, c.age - 0.1)}${b && down > 0 ? `<rect x="${f(W * (1 - down))}" y="850" width="${W}" height="520" fill="${color}"/>${half(b, 1140, s.icons[1], "#fff", "#fff", color, c.age - at[1] - 0.1)}` : ""}${s.tone === "good" && b ? [...new Set(a.words.map((w) => w.y))].map((y, k) => { const row = a.words.filter((w) => w.y === y), x0 = Math.min(...row.map((w) => w.x)) - 14, x1 = Math.max(...row.map((w) => w.x + w.w)) + 14, u = easeOut((c.age - at[1] - 0.15 - k * 0.12) / 0.3); return u > 0 ? `<path d="M${f(CX + x0)} ${f(580 - a.height / 2 + y - a.size * 0.27)}H${f(CX + x0 + (x1 - x0) * u)}" stroke="${BAD}" stroke-width="11" stroke-linecap="round"/>` : ""; }).join("") : ""}`;
}

/** The amount across the whole width, with nothing beside it. */
function bigNumber(s: PreparedShow, c: Ctx, u: number) {
  const st = s.stat!;
  const shown = (st.value * u).toLocaleString(st.before === "₹" ? "en-IN" : "en-US", { minimumFractionDigits: st.decimals, maximumFractionDigits: st.decimals });
  const final = st.value.toLocaleString(st.before === "₹" ? "en-IN" : "en-US", { minimumFractionDigits: st.decimals, maximumFractionDigits: st.decimals });
  const inline = /^(%|x|k)$/i.test(st.after) && st.unit;
  const widthOf = (t: string) => [...(st.before + t)].reduce((a, ch) => a + (st.digits[ch]?.width ?? 0) + 3, inline ? st.unit!.width + 3 : 0);
  // Sized for the final amount, so it doesn't shrink while it counts.
  const size = Math.min(430, 94_000 / widthOf(final));
  const y = 800 + size * 0.36;
  let x = CX - (widthOf(shown) * size) / 200;
  const out: string[] = [];
  for (const g of [...[...(st.before + shown)].map((ch) => st.digits[ch]).filter(Boolean), ...(inline ? [st.unit!] : [])]) { out.push(glyph(g.d, x, y, size, c.accent.main)); x += ((g.width + 3) * size) / 100; }
  if (st.unit && !inline) out.push(glyph(st.unit.d, CX - (st.unit.width * 150) / 200, y + 190, 150, c.th.ink, clamp((c.age - 0.5) * 4)));
  if (st.after === "%" && st.value <= 100) for (let k = 0; k < 20; k++) out.push(`<circle cx="${100 + (k % 10) * 97.7}" cy="${f(y + 130 + Math.floor(k / 10) * 100)}" r="36" fill="${k < Math.round((st.value * u) / 5) ? c.accent.main : c.th.ink}" opacity="${k < Math.round((st.value * u) / 5) ? 1 : 0.12}"/>`);
  else out.push(...[0, 1, 2].map((k) => { const r = ((c.age * 0.5 + k / 3) % 1); return `<circle cx="${CX}" cy="800" r="${f(200 + r * 620)}" fill="none" stroke="${c.accent.main}" stroke-width="5" opacity="${f(0.22 * (1 - r))}"/>`; }));
  return out.join("");
}

/** The photo itself as the scene: edge to edge, fading into the background under the captions. */
function bigPhoto(s: PreparedShow, c: Ctx) {
  const zoom = 1.04 + 0.1 * easeOut(c.age / Math.max(2, c.hold * 1.6));
  const w = W * zoom, h = 1300 * zoom;
  const bg = c.bg ?? "#0b0b0d";
  return `<defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg}" stop-opacity="0"/><stop offset="1" stop-color="${bg}"/></linearGradient><linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0.72"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient></defs><g opacity="${f(clamp(c.age * 6 + 0.2))}"><svg x="0" y="0" width="${W}" height="1300" viewBox="0 0 ${W} 1300"><image x="${f((W - w) / 2 - c.age * 5)}" y="${f((1300 - h) / 2)}" width="${f(w)}" height="${f(h)}" preserveAspectRatio="xMidYMid slice" href="${s.photo}"/></svg><rect x="0" y="0" width="${W}" height="520" fill="url(#dusk)"/><rect x="0" y="900" width="${W}" height="402" fill="url(#fade)"/></g>${put(s.small[0], 60, 1340, c.th.dim)}`;
}

/** Moments down a line that draws itself. */
function timeline(s: PreparedShow, c: Ctx) {
  const n = s.blocks.length;
  const { at } = moments(s, c.hold);
  const gap = Math.min(250, 760 / Math.max(1, n - 1));
  const y0 = (-gap * (n - 1)) / 2 - 20;
  const reach = Math.max(0, ...at.map((t, k) => (k + easeInOut((c.age - t) / 0.35) - 1)));
  const out = [`<path d="M-150 ${f(y0)}V${f(y0 + gap * (n - 1))}" stroke="${c.th.ink}" stroke-opacity="0.14" stroke-width="8" stroke-linecap="round"/>`];
  if (reach > 0) out.push(`<path d="M-150 ${f(y0)}V${f(y0 + gap * reach)}" stroke="${c.accent.main}" stroke-width="8" stroke-linecap="round"/>`);
  s.blocks.forEach((b, k) => {
    const t = c.age - at[k];
    if (t <= 0) return;
    const y = y0 + k * gap, last = k === n - 1, color = last ? toneColor(s, c) : c.accent.main;
    const u = easeOut(t / 0.35), when = s.small[k];
    out.push(`<circle cx="-150" cy="${f(y)}" r="${f(24 * pop(t))}" fill="${color}"/><circle cx="-150" cy="${f(y)}" r="${f(10 * pop(t))}" fill="#fff"/>`, put(when, -200 - when.width - (1 - u) * 30, y + when.size * 0.35, color, u));
    const left = (row: number) => Math.min(...b.words.filter((w) => w.y === row).map((w) => w.x));
    b.words.forEach((w) => out.push(glyph(w.glyphs.d, -96 + w.x - left(w.y) + (1 - u) * 30, y - b.height / 2 + w.y, b.size, c.th.ink, u)));
  });
  return out.join("");
}

/** Real amounts side by side, drawn to scale. */
function bars(s: PreparedShow, c: Ctx) {
  const n = s.lines.length;
  const gap = Math.min(220, 800 / n);
  const best = s.values!.indexOf(Math.max(...s.values!));
  return s.lines.map((l, k) => {
    const t = c.age - moments(s, c.hold).at[k];
    if (t <= 0) return "";
    const y = (k - (n - 1) / 2) * gap - 20, u = easeOut(t / 1);
    const w = Math.max(24, 620 * s.values![k] * u), color = k === best ? toneColor(s, c) : c.th.ink;
    return `${put(l, -430, y - 34, c.th.ink, clamp(t * 4))}<rect x="-430" y="${f(y - 10)}" width="860" height="64" rx="18" fill="${c.th.ink}" opacity="0.07"/><rect x="-430" y="${f(y - 10)}" width="${f(w)}" height="64" rx="18" fill="${color}" opacity="${k === best ? 1 : 0.55}"/>${put(s.small[k], -430 + w + 22, y + 40, c.th.ink, clamp((t - 0.3) * 4))}`;
  }).join("");
}

/** Points ticked (or crossed) off one by one. */
function checklist(s: PreparedShow, c: Ctx) {
  const n = s.lines.length;
  const bad = s.tone === "bad", color = bad ? BAD : s.tone === "good" ? GOOD : c.accent.main;
  return s.lines.map((l, k) => {
    const t = c.age - moments(s, c.hold).at[k];
    if (t <= 0) return "";
    const y = (k - (n - 1) / 2) * (n < 4 ? 210 : 180) - 20, u = easeOut(t / 0.3), m = pop(t - 0.12);
    return `<g opacity="${f(u)}" transform="translate(${f((1 - u) * 60)} 0)"><path d="M-430 ${f(y + 84)}H430" stroke="${c.th.ink}" stroke-opacity="0.12" stroke-width="3"/>${grow(m, `<circle r="46" fill="${color}"/><path d="${bad ? "M-16 -16L16 16M16 -16L-16 16" : "M-20 2l14 14l27 -31"}" stroke="#fff" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`, -380, y)}${put(l, -296, y + l.size * 0.36, c.th.ink)}</g>`;
  }).join("");
}

/** An app on a phone: its name on top, then what happens on it. */
function screen(s: PreparedShow, c: Ctx) {
  const n = s.lines.length;
  const u = easeOut(c.age / 0.5);
  const { at } = moments(s, c.hold);
  const out = [card(c.th, -265, -440, 530, 880, 72, "#131418"), `<rect x="-243" y="-418" width="486" height="836" rx="52" fill="${c.th.card}"/><path d="M-243 -366a52 52 0 0 1 52 -52H191a52 52 0 0 1 52 52V-262H-243Z" fill="${c.accent.main}"/><rect x="-70" y="-406" width="140" height="30" rx="15" fill="#131418"/>`, put(s.small[0], -s.small[0].width / 2, -296, "#fff")];
  s.lines.forEach((l, k) => {
    const t = c.age - at[k], last = k === n - 1;
    if (t <= 0) return;
    const y = -160 + k * 150, color = last ? toneColor(s, c) : c.th.soft;
    out.push(grow(pop(t), `<rect x="-216" y="-56" width="432" height="112" rx="28" fill="${color}"/>${put(l, -l.width / 2, l.size * 0.36, last ? "#fff" : c.th.ink)}`, 0, y));
    // A finger's tap on the last one.
    if (last && t > 0.45 && t < 1.1) out.push(`<circle cx="120" cy="${f(y + 10)}" r="${f(20 + (t - 0.45) * 90)}" fill="none" stroke="#fff" stroke-width="7" opacity="${f(1 - (t - 0.45) / 0.65)}"/>`);
  });
  return `<g transform="translate(0 ${f((1 - u) * 260)}) rotate(${f((1 - u) * 6 - 1.5)})">${out.join("")}</g>`;
}

/** A dotted map that closes in on the places in the story. */
function map(s: PreparedShow, c: Ctx) {
  const at = s.places!;
  const times = moments(s, c.hold).at;
  const mid = [0, 1].map((k) => (Math.min(...at.map((p) => p[k])) + Math.max(...at.map((p) => p[k]))) / 2);
  const spread = Math.max(...[0, 1].map((k) => Math.max(...at.map((p) => p[k])) - Math.min(...at.map((p) => p[k]))));
  const span = Math.min(170, Math.max(34, spread * 1.5));
  const step = span > 110 ? 3 : span > 60 ? 2 : 1;
  const px = (880 / span) * (1 + 0.12 * easeOut(c.age / Math.max(1.5, c.hold)));
  const to = ([lat, lon]: number[]) => [(lon - mid[1]) * px, (mid[0] - lat) * px];
  const r = px * step * 0.36;
  const dots: string[] = [];
  const reach = Math.ceil(470 / px / step) * step;
  for (let a = -reach; a <= reach; a += step) for (let o = -reach; o <= reach; o += step) {
    const lat = Math.round(mid[0]) + a + 0.5, lon = Math.round(mid[1]) + o + 0.5;
    if (!isLand(lat, lon)) continue;
    const [x, y] = to([lat, lon]);
    if (Math.hypot(x, y) < 460) dots.push(`M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0`);
  }
  const out = [`<path d="${dots.join("")}" fill="${c.th.ink}" opacity="0.26"/>`];
  if (at.length > 1) {
    const [a, b] = [to(at[0]), to(at[1])], u = easeInOut((c.age - times[1] + 0.35) / 0.5);
    for (let k = 0; k <= 24 * u; k++) { const v = k / 24; out.push(`<circle cx="${f(a[0] + (b[0] - a[0]) * v)}" cy="${f(a[1] + (b[1] - a[1]) * v - Math.sin(Math.PI * v) * 120)}" r="6" fill="${c.accent.main}"/>`); }
  }
  at.forEach((p, k) => {
    const t = c.age - times[k], [x, y] = to(p), color = k === at.length - 1 ? toneColor(s, c) : c.accent.main;
    if (t <= 0) return;
    const w = s.lines[k].width + 56, lx = Math.min(430 - w / 2, Math.max(-430 + w / 2, x));
    const ring = (t * 0.9) % 1;
    out.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(16 + ring * 70)}" fill="none" stroke="${color}" stroke-width="6" opacity="${f(1 - ring)}"/>`, grow(pop(t), `<path d="M0 0C-14 -28 -42 -46 -42 -80a42 42 0 1 1 84 0C42 -46 14 -28 0 0Z" fill="${color}"/><circle cy="-80" r="16" fill="#fff"/>`, x, y), grow(pop(t - 0.12), `<rect x="${f(-w / 2)}" y="-44" width="${f(w)}" height="84" rx="42" fill="${c.th.card}" stroke="${color}" stroke-width="5"/>${put(s.lines[k], -s.lines[k].width / 2, 16, c.th.ink)}`, lx, y + 68));
  });
  return out.join("");
}
