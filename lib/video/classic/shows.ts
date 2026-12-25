import type { ReelShow } from "../../db/schema";
import { ICONS } from "../icons";
import { badge, BAD, card, clamp, easeInOut, easeOut, f, glyph, GOOD, icon, INK, PAPER, pop, type Accent, type Theme } from "../look";
import { PHOTO_H, PHOTO_W } from "./size";
import { pickIcon, type Stat } from "../script";
import { layout, outline, type Block, type Face, type Glyphs } from "../type";

// The pictures that act a line out. Each is drawn from its own clock, centred on (0,0), about 900 wide.

type Line = { words: { g: Glyphs; x: number }[]; size: number; width: number };
type Kind = ReelShow["type"] | "number";
export type PreparedShow = {
  type: Kind; tone: ReelShow["tone"]; icon: string; icons: string[]; lines: Line[]; blocks: Block[]; small: Line[];
  /** A JPEG as a data URI. */
  photo?: string;
  stat?: Stat & { digits: Record<string, Glyphs>; unit: Glyphs | null };
};
export type Ctx = { age: number; /** Seconds until the line has been said. */ hold: number; th: Theme; accent: Accent };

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

export async function prepareShow(show: ReelShow | undefined, iconName: string, stat: Stat | null, photo?: Uint8Array): Promise<PreparedShow> {
  const type: Kind = !show || show.type === "icon" || (show.type === "photo" && !photo) ? (stat ? "number" : "icon") : show.type;
  const items = show?.items ?? [];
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
    type, tone: show?.tone ?? "neutral", icon: ICONS[iconName] ?? ICONS.sparkle, icons: items.map((t) => ICONS[pickIcon(t, iconName)] ?? ICONS.sparkle), lines, blocks, small,
    ...(type === "photo" && photo ? { photo: `data:image/jpeg;base64,${Buffer.from(photo).toString("base64")}` } : {}),
    ...(type === "number" && stat ? { stat: { ...stat, unit: stat.after ? await outline(stat.after) : null, digits: Object.fromEntries(await Promise.all([..."0123456789.,₹$€£"].map(async (c) => [c, await outline(c)] as const))) } } : {}),
  };
}

const terminalH = (n: number) => 190 + Math.max(2, n) * 92;
const sourceH = (s: PreparedShow) => 330 + s.blocks[0].height;

/** Where the mascot stands for each picture: on top of it, or on the ground below, looking up. */
export function perch(s: PreparedShow): { x: number; y: number; look: number } {
  switch (s.type) {
    case "icon": return { x: 0, y: -122, look: 0 };
    case "terminal": return { x: 310, y: -terminalH(s.lines.length) / 2, look: -1 };
    case "source": return { x: 320, y: sourceH(s) / 2 + 100, look: -1 };
    case "chat": return { x: 300, y: chatH(s) / 2 + 90, look: -1 };
    case "photo": return { x: 300, y: PRINT_H / 2 + 60, look: -1 };
    case "number": return { x: 250, y: -210, look: -1 };
    case "flow": return { x: 215, y: 175, look: -1 };
    default: return { x: 0, y: 440, look: 0 };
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
  switch (s.type) {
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
  const draw = { icon: hero, number, terminal, alerts, versus, "chart-up": chart, "chart-down": chart, cards, flow, chat, source, photo }[s.type];
  // Bad news lands with a short shake once it has fully arrived.
  const hit = s.tone === "bad" ? c.age - moments(s, c.hold).pay : -1;
  const shake = hit > 0 && hit < 0.4 ? Math.sin(hit * 70) * 10 * (1 - hit / 0.4) : 0;
  return `<g transform="translate(${f(shake)} 0)">${draw(s, c)}</g>`;
}

const bar = (x: number, y: number, w: number, h: number, fill: string, opacity = 1) => (w <= 0 ? "" : `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${h}" rx="${h / 2}" fill="${fill}" opacity="${f(opacity)}"/>`);
const grow = (u: number, body: string, x = 0, y = 0, tilt = 0) => (u <= 0 ? "" : `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(tilt)}) scale(${f(Math.max(0.01, u))})">${body}</g>`);

/** The thing itself on a small stage, with a light running round it. */
function hero(s: PreparedShow, c: Ctx) {
  const u = pop(c.age + 0.12);
  const ring = [];
  for (let k = 0; k < 3; k++) {
    const a = c.age * 1.3 + (k * Math.PI * 2) / 3;
    ring.push(`<circle cx="${f(Math.cos(a) * 400)}" cy="${f(150 + Math.sin(a) * 74)}" r="${k ? 7 : 12}" fill="${c.accent.main}" opacity="${f(0.45 + 0.55 * Math.sin(a) ** 2)}"/>`);
  }
  return `<ellipse cx="0" cy="150" rx="400" ry="74" fill="none" stroke="${c.th.ink}" stroke-opacity="0.35" stroke-width="3"/><ellipse cx="0" cy="150" rx="300" ry="52" fill="${c.th.ink}" opacity="0.05"/>${ring.join("")}${grow(u, `${card(c.th, -140, -120, 280, 280, 56)}${badge(s.icon, 0, 20, 180, c.accent.main)}`)}`;
}

/** An amount that counts up; a percentage also fills a bar. */
function number(s: PreparedShow, c: Ctx) {
  const st = s.stat!;
  const u = easeOut((c.age - 0.25) / 1.1);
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
