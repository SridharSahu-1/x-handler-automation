import { icon, f, easeOut, type Theme } from "../look";
import { ICONS } from "../icons";

const styles = [
  { name: "poster", main: "#eb382a", text: "#fff", glow: "#efac33", paper: "#fff1cf" },
  { name: "orbit", main: "#7253ec", text: "#fff", glow: "#126eca", paper: "#d9f3ff" },
  { name: "comic", main: "#ffcf20", text: "#161623", glow: "#b72273", paper: "#ffe3ef" },
  { name: "blueprint", main: "#08d6a3", text: "#082623", glow: "#007a78", paper: "#dcffef" },
] as const;

export type Art = (typeof styles)[number];
export const artFor = (seed: number) => styles[seed % styles.length];

/** The opening and closing use the subject itself as the artwork, with a different silhouette per treatment. */
export function cover(art: Art, subject: string, age: number, reaction: number) {
  const body = ICONS[subject] ?? ICONS.sparkle;
  const motion = Math.sin(age * 2);
  const size = 430 + 46 * reaction;
  const symbol = icon(body, 0, 0, size, art.text);
  const frame = {
    poster: `<rect x="-300" y="-300" width="600" height="600" fill="${art.main}"/>`,
    orbit: `<circle r="302" fill="${art.main}"/><ellipse rx="438" ry="94" fill="none" stroke="#a4f6ff" stroke-width="10" transform="rotate(-28)"/>`,
    comic: `<path d="${Array.from({ length: 32 }, (_, i) => {
      const a = i * Math.PI / 16;
      const r = i % 2 ? 300 : 390;
      return `${i ? "L" : "M"}${f(Math.cos(a) * r)} ${f(Math.sin(a) * r)}`;
    }).join("")}Z" fill="${art.main}" stroke="#17171b" stroke-width="12"/>`,
    blueprint: `<rect x="-310" y="-310" width="620" height="620" rx="80" fill="${art.main}"/><path d="M-340 -250v-90h90M250 -340h90v90M340 250v90h-90M-250 340h-90v-90" fill="none" stroke="#fff" stroke-width="8"/>`,
  };
  const tilt = art.name === "poster" ? -9 + motion * 2 : art.name === "comic" ? motion * 6 : 0;
  return `<g transform="rotate(${f(tilt)}) scale(${f(1 + 0.06 * reaction)})">${frame[art.name]}${symbol}</g>`;
}

/** The stage moves with the scene, then briefly expands when the picture makes its point. */
export function stage(art: Art, th: Theme, index: number, age: number, reaction: number, artFirst: boolean) {
  const color = th.name === "paper" ? art.main : art.paper;
  const side = index % 2 ? -1 : 1;
  const slide = side * (1 - easeOut(age / 0.6)) * 280;
  const y = artFirst ? 685 : 880;
  const at = `translate(${f(540 + slide)} ${y}) scale(${f(1 + reaction * 0.12)})`;
  switch (art.name) {
    case "poster":
      return `<g transform="${at} rotate(${side * 12})"><path d="M-900 -440H900V440H-900Z" fill="${art.glow}" opacity=".72"/><path d="M-900 -460H900M-900 460H900" stroke="${art.main}" stroke-width="26"/></g>`;
    case "orbit":
      return `<g transform="${at} rotate(${f(age * 9 + index * 40)})" fill="none" stroke="${color}" opacity=".46">${[420, 540, 670].map(r => `<ellipse rx="${r}" ry="${r * 0.62}" stroke-width="6" stroke-dasharray="260 42 12 42"/>`).join("")}</g>`;
    case "comic":
      return `<defs><pattern id="dots" width="32" height="32" patternUnits="userSpaceOnUse"><circle cx="16" cy="16" r="7" fill="${color}"/></pattern></defs><g transform="${at} rotate(${side * 8})"><rect x="-800" y="-480" width="1600" height="960" fill="url(#dots)" opacity=".36"/><path d="M-800 -480H800M-800 480H800" stroke="${th.ink}" stroke-width="10"/></g>`;
    case "blueprint":
      return `<defs><pattern id="grid" width="72" height="72" patternUnits="userSpaceOnUse"><path d="M0 72V0H72" fill="none" stroke="${color}" stroke-width="3"/></pattern></defs><rect width="1080" height="1920" fill="url(#grid)" opacity=".22"/><path d="M0 0H1080" transform="translate(0 ${f(380 + (age * 320) % 960)})" stroke="${color}" stroke-width="6" opacity=".6"/>`;
  }
}

export function marker(art: Art, x: number, y: number, w: number, h: number) {
  const radius = art.name === "orbit" ? h / 2 : art.name === "blueprint" ? 2 : 12;
  const tilt = art.name === "comic" ? -3 : 0;
  return `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(radius)}" fill="${art.main}" transform="rotate(${tilt} ${f(x + w / 2)} ${f(y + h / 2)})"/>`;
}
