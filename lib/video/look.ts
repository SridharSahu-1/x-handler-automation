// The reels' visual language: a paper and an ink theme, one accent per reel, and the drawing helpers both use.

export type Theme = { name: "paper" | "ink"; ink: string; dim: string; card: string; soft: string; line: string; edge: number; shadow: number };
export const PAPER: Theme = { name: "paper", ink: "#17171b", dim: "#96958e", card: "#ffffff", soft: "#f1f0ea", line: "#dddbd3", edge: 0.07, shadow: 0.05 };
export const INK: Theme = { name: "ink", ink: "#ffffff", dim: "#777a86", card: "#1a1b20", soft: "#26272e", line: "#383a43", edge: 0.14, shadow: 0.16 };

export type Accent = { main: string; text: string; glow: string };
export const ACCENTS: Accent[] = [
  { main: "#ff6a1f", text: "#ffffff", glow: "#2a2f8f" },
  { main: "#6d4dff", text: "#ffffff", glow: "#5a2a8f" },
  { main: "#0ea66b", text: "#ffffff", glow: "#0f5a6e" },
  { main: "#f03e5f", text: "#ffffff", glow: "#6b2360" },
];
/** The size of a photo on the 1080-wide canvas. */
export const PHOTO_W = 840;
export const PHOTO_H = 660;
export const BAD = "#f0384f";
export const GOOD = "#12a866";

export const clamp = (x: number) => Math.min(1, Math.max(0, x));
export const easeOut = (x: number) => 1 - (1 - clamp(x)) ** 4;
export const easeInOut = (x: number) => ((x = clamp(x)), x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
/** 0→1 with one small overshoot: things arrive with weight, then settle. */
export const pop = (t: number, seconds = 0.5) => {
  const u = clamp(t / seconds);
  return t <= 0 ? 0 : u >= 1 ? 1 : 1 - Math.exp(-6.5 * u) * Math.cos(u * 7);
};
export const f = (x: number) => x.toFixed(2);

export const glyph = (d: string, x: number, y: number, size: number, fill: string, opacity = 1) =>
  opacity <= 0.01 ? "" : `<path transform="translate(${f(x)} ${f(y)}) scale(${(size / 100).toFixed(3)})" d="${d}" fill="${fill}"${opacity < 1 ? ` opacity="${f(opacity)}"` : ""}/>`;

/** A card with a soft shadow. Stacked translucent shapes stand in for a blur, which would cost far more to draw. */
export function card(th: Theme, x: number, y: number, w: number, h: number, r: number, fill = th.card, stroke?: string) {
  const shade = [34, 22, 12, 5].map((g, k) => `<rect x="${f(x - g + 6)}" y="${f(y - g + 26)}" width="${f(w + 2 * g - 12)}" height="${f(h + 2 * g - 10)}" rx="${r + g}" fill="#000" opacity="${f(th.shadow * (0.6 + k * 0.25))}"/>`).join("");
  return `${shade}<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${r}" fill="${fill}" stroke="${stroke ?? th.ink}" stroke-opacity="${stroke ? 1 : th.edge}" stroke-width="${stroke ? 4 : 2}"/>`;
}

export const icon = (body: string, x: number, y: number, size: number, fill: string) =>
  `<g transform="translate(${f(x - size / 2)} ${f(y - size / 2)}) scale(${(size / 256).toFixed(4)})" fill="${fill}">${body}</g>`;

/** A rounded square with an icon, like an app's. */
export const badge = (body: string, x: number, y: number, size: number, bg: string, fg = "#fff") =>
  `<rect x="${f(x - size / 2)}" y="${f(y - size / 2)}" width="${size}" height="${size}" rx="${f(size * 0.28)}" fill="${bg}"/>${icon(body, x, y, size * 0.64, fg)}`;
