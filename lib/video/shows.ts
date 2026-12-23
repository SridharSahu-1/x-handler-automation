import type { ReelShow } from "../db/schema";
import { layout, outline, type Glyphs } from "./type";

// The little scenes an explainer acts its lines out with. Each is drawn from its own clock, centred on (0,0).

type Text = Awaited<ReturnType<typeof layout>>;
export type PreparedShow = { type: ReelShow["type"]; tone: ReelShow["tone"]; lines: { words: { g: Glyphs; x: number }[]; size: number }[]; blocks: Text[]; mark: Glyphs };
type Ctx = { x: number; y: number; age: number; /** Seconds until the line has been said. */ hold: number; icon: string; accent: string[]; level: number };

const BAD = "#ff5d73";
const GOOD = "#4be3a0";
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const easeOut = (x: number) => 1 - (1 - clamp(x)) ** 4;
const pop = (t: number, seconds = 0.5) => {
  const u = clamp(t / seconds);
  return u >= 1 ? 1 : 1 - Math.exp(-6.5 * u) * Math.cos(u * 7);
};
const f = (x: number) => x.toFixed(2);
const path = (g: Glyphs, x: number, y: number, size: number, fill: string, opacity = 1) =>
  `<path transform="translate(${f(x)} ${f(y)}) scale(${(size / 100).toFixed(3)})" d="${g.d}" fill="${fill}" opacity="${f(opacity)}"/>`;
const glass = (x: number, y: number, w: number, h: number, r: number, stroke = "url(#edge)", dark = 0.45) =>
  `<rect x="${x + 8}" y="${y + 24}" width="${w - 16}" height="${h}" rx="${r}" fill="#000" opacity="0.3"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="#05060f" opacity="${dark}"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="url(#glass)" stroke="${stroke}" stroke-width="3"/>`;

export async function prepareShow(show: ReelShow): Promise<PreparedShow> {
  const width = show.type === "alerts" ? 610 : show.type === "terminal" ? 700 : 620;
  const lines = await Promise.all(show.items.map(async (item) => {
    const gs = await Promise.all(item.split(/\s+/).map(outline));
    const total = gs.reduce((s, g) => s + g.width, 0) + (gs.length - 1) * 26;
    const size = Math.min(show.type === "terminal" ? 60 : 56, (width / total) * 100);
    let x = 0;
    return { size, words: gs.map((g) => { const w = { g, x: (x * size) / 100 }; x += g.width + 26; return w; }) };
  }));
  return { type: show.type, tone: show.tone, lines, blocks: show.type === "versus" ? await Promise.all(show.items.map((t) => layout(t, { width: 330, lines: 3, max: 72, min: 40 }))) : [], mark: await outline("›") };
}

export function drawShow(s: PreparedShow, c: Ctx): string {
  const body = { terminal, alerts, versus, "chart-up": chart, "chart-down": chart, icon: () => "" }[s.type](s, c);
  // Bad news lands with a short shake once it has fully arrived.
  const hit = s.tone === "bad" ? c.age - Math.max(0.6, c.hold * 0.7) : -1;
  const shake = hit > 0 && hit < 0.45 ? Math.sin(hit * 70) * 12 * (1 - hit / 0.45) : 0;
  return `<g transform="translate(${f(c.x + shake)} ${f(c.y)})">${body}</g>`;
}

const toneColor = (s: PreparedShow, c: Ctx) => (s.tone === "bad" ? BAD : s.tone === "good" ? GOOD : c.accent[0]);

/** An app window that types its lines; the last one is the result. */
function terminal(s: PreparedShow, c: Ctx) {
  const h = 190 + s.lines.length * 104;
  const y = -h / 2;
  const open = pop(c.age);
  const out = [`<g transform="scale(${f(open)} ${f(Math.max(0.02, open))})">`, glass(-430, y, 860, h, 48, "url(#edge)", 0.7), `<path d="M-430 ${y + 84}H430" stroke="#fff" stroke-opacity="0.12" stroke-width="2"/>`];
  ["#ff5f57", "#febc2e", "#28c840"].forEach((color, k) => out.push(`<circle cx="${-376 + k * 40}" cy="${y + 43}" r="12" fill="${color}"/>`));
  const step = Math.max(0.35, (c.hold * 0.75) / s.lines.length);
  s.lines.forEach((l, k) => {
    const at = 0.3 + k * step;
    if (c.age < at) return;
    const last = k === s.lines.length - 1;
    const base = y + 168 + k * 104;
    const color = last ? toneColor(s, c) : "#e8ecff";
    if (last && s.tone !== "neutral") out.push(`<rect x="-404" y="${base - 66}" width="808" height="92" rx="24" fill="${color}" opacity="${f(0.16 * clamp((c.age - at) * 4))}"/>`);
    out.push(path(s.mark, -376, base, 60, c.accent[1]));
    let end = -330;
    l.words.forEach((w, n) => {
      if (c.age < at + 0.1 + n * 0.11) return;
      out.push(path(w.g, -330 + w.x, base, l.size, color));
      end = -330 + w.x + (w.g.width * l.size) / 100 + 14;
    });
    if ((last || c.age < at + step) && Math.floor(c.age * 3) % 2 === 0) out.push(`<rect x="${f(end)}" y="${base - 46}" width="22" height="54" rx="4" fill="${color}"/>`);
  });
  return `${out.join("")}</g>`;
}

/** Phone notifications dropping in one after another. */
function alerts(s: PreparedShow, c: Ctx) {
  const n = s.lines.length;
  const step = Math.min(0.9, Math.max(0.3, (c.hold * 0.7) / n));
  const out: string[] = [];
  s.lines.forEach((l, k) => {
    const t = c.age - 0.1 - k * step;
    if (t < 0) return;
    const u = pop(t, 0.5);
    // Rows already there slide apart to make room for each new one.
    const shown = 1 + Array.from({ length: n - 1 }, (_, j) => easeOut((c.age - 0.1 - (j + 1) * step) / 0.35)).reduce((a, b) => a + b, 0);
    const y = (k - (shown - 1) / 2) * 196;
    const last = k === n - 1;
    const color = last ? toneColor(s, c) : c.accent[0];
    out.push(`<g transform="translate(0 ${f(y - (1 - Math.min(1, u)) * 160)}) scale(${f(0.8 + 0.2 * u)})" opacity="${f(clamp(t * 8))}">`, glass(-430, -82, 860, 164, 52, last ? color : "url(#edge)"));
    out.push(`<rect x="-400" y="-54" width="108" height="108" rx="32" fill="${color}" opacity="0.18"/><g transform="translate(-385 -39) scale(0.305)" fill="${color}">${c.icon}</g>`);
    l.words.forEach((w) => out.push(path(w.g, -258 + w.x, 20, l.size, "#fff")));
    out.push(`<circle cx="394" cy="-46" r="${f(9 + 4 * Math.exp(-t * 4) * Math.sin(t * 20))}" fill="${color}"/></g>`);
  });
  return out.join("");
}

/** Then and now: the first side dims and gets crossed out as the second lights up. */
function versus(s: PreparedShow, c: Ctx) {
  const turn = easeOut((c.age - Math.max(0.5, c.hold * 0.45)) / 0.5);
  return s.blocks.slice(0, 2).map((b, k) => {
    const u = pop(c.age - k * 0.14);
    const color = k ? (s.tone === "bad" ? BAD : GOOD) : "#ffffff";
    const z = u * (k ? 0.94 + 0.12 * turn : 1 - 0.1 * turn);
    const out = [`<g transform="translate(${k ? 228 : -228} ${f((k ? -1 : 1) * 12 * turn)}) rotate(${f((k ? 1 : -1) * 3 * (1 - turn))}) scale(${f(Math.max(0.01, z))})" opacity="${f(k ? 0.55 + 0.45 * turn : 1 - 0.55 * turn)}">`, glass(-210, -235, 420, 470, 60, k && turn > 0.5 ? color : "url(#edge)")];
    b.words.forEach((w) => out.push(path(w.glyphs, w.x, -40 - b.height / 2 + w.y, b.size, "#fff")));
    const m = easeOut((turn - 0.2) / 0.8);
    out.push(`<circle cx="0" cy="150" r="46" fill="${k ? color : BAD}" opacity="${f(0.2 * m)}"/>`);
    const good = k === 1 && s.tone !== "bad";
    out.push(`<path d="${good ? "M-20 151l14 15 27-31" : "M-17 133l34 34M17 133l-34 34"}" stroke="${k ? color : BAD}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity="${f(m)}"/></g>`);
    return out.join("");
  }).join("");
}

/** A line climbing or falling: a direction, not data, so it carries no axis numbers. */
function chart(s: PreparedShow, c: Ctx) {
  const up = s.type === "chart-up";
  const color = s.tone === "neutral" ? c.accent[0] : toneColor(s, c);
  const ys = [0.12, 0.2, 0.15, 0.34, 0.3, 0.52, 0.6, 0.95];
  const pts = ys.map((v, k) => [-370 + k * 105, 150 - (up ? v : 1.05 - v) * 320] as const);
  const u = easeOut(clamp((c.age - 0.25) / Math.max(0.9, c.hold * 0.8)) ** 1.3) * (pts.length - 1);
  const whole = Math.floor(u);
  const seen = pts.slice(0, whole + 1).map((p) => [...p]);
  if (whole < pts.length - 1) seen.push([0, 1].map((a) => pts[whole][a] + (pts[whole + 1][a] - pts[whole][a]) * (u - whole)));
  const line = seen.map((p, k) => `${k ? "L" : "M"}${f(p[0])} ${f(p[1])}`).join("");
  const [hx, hy] = seen.at(-1)!;
  const open = pop(c.age);
  const out = [`<g transform="scale(${f(Math.max(0.02, open))})">`, glass(-430, -290, 860, 580, 56)];
  for (let k = 0; k < 4; k++) out.push(`<path d="M-385 ${-170 + k * 106}H385" stroke="#fff" stroke-opacity="0.09" stroke-width="2"/>`);
  out.push(`<path d="${line}L${f(hx)} 200L-370 200Z" fill="${color}" opacity="0.13"/><path d="${line}" stroke="${color}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`);
  out.push(`<circle cx="${f(hx)}" cy="${f(hy)}" r="${f(34 + 10 * Math.sin(c.age * 7) + c.level * 12)}" fill="${color}" opacity="0.25"/><circle cx="${f(hx)}" cy="${f(hy)}" r="16" fill="#fff"/>`);
  const [label] = s.lines;
  if (label) label.words.forEach((w) => out.push(path(w.g, -376 + w.x, up ? -216 : 254, label.size, "#fff", clamp((c.age - 0.3) * 4))));
  return `${out.join("")}</g>`;
}
