import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Resvg } from "@resvg/resvg-js";

// Latin plus ₹ (latin-ext), and Devanagari in case a line uses it. All open fonts (OFL).
const FONTS = [
  "plus-jakarta-sans@latest/latin-800-normal", "plus-jakarta-sans@latest/latin-ext-800-normal", "plus-jakarta-sans@latest/latin-500-normal",
  "instrument-serif@latest/latin-400-italic", "jetbrains-mono@latest/latin-500-normal", "noto-sans-devanagari@latest/devanagari-800-normal",
];
let files: Promise<string[]> | null = null;

function fontFiles() {
  files ??= Promise.all(
    FONTS.map(async (f, i) => {
      const res = await fetch(`https://cdn.jsdelivr.net/fontsource/fonts/${f}.ttf`);
      if (!res.ok) throw new Error(`font ${f}: HTTP ${res.status}`);
      const file = path.join(tmpdir(), `reel-font-${process.pid}-${i}.ttf`);
      await writeFile(file, new Uint8Array(await res.arrayBuffer()));
      return file;
    }),
  ).catch((e) => {
    files = null; // a failed download shouldn't stick to a warm instance
    throw e;
  });
  return files;
}

export type Face = "bold" | "medium" | "serif" | "mono";
const FACES: Record<Face, string> = {
  bold: `font-family="Plus Jakarta Sans" font-weight="800" letter-spacing="-2"`,
  medium: `font-family="Plus Jakarta Sans" font-weight="500" letter-spacing="-1"`,
  serif: `font-family="Instrument Serif" font-style="italic" letter-spacing="-1"`,
  mono: `font-family="JetBrains Mono" font-weight="500" letter-spacing="-2"`,
};
/** The serif is drawn small for its point size: this evens it out next to the sans. */
const GROW: Record<Face, number> = { bold: 1, medium: 1, serif: 1.2, mono: 1 };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export type Glyphs = { d: string; width: number };

/** Text as outlines at 100px with its left edge at 0 and baseline at 0, so frames need no fonts. */
export async function outline(text: string, face: Face = "bold"): Promise<Glyphs> {
  const fontFiles_ = await fontFiles();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="4000" height="300"><text x="0" y="0" font-size="${100 * GROW[face]}" ${FACES[face]}>${esc(text)}</text></svg>`;
  const r = new Resvg(svg, { font: { loadSystemFonts: false, fontFiles: fontFiles_, defaultFontFamily: "Plus Jakarta Sans" } });
  const d = [...r.toString().matchAll(/ d="([^"]+)"/g)].map((m) => m[1]).join(" ");
  const box = r.getBBox();
  return { d, width: box ? box.x + box.width : 0 };
}

export type Word = { glyphs: Glyphs; x: number; y: number; w: number; face: Face };
export type Block = { words: Word[]; size: number; height: number; rows: number };

/** Breaks words into centred lines and picks the largest size that fits. Positions are at `size`; y is the baseline. */
export async function layout(text: string, opts: { width: number; lines: number; max: number; min: number; face?: (word: number) => Face }): Promise<Block> {
  const clean = text.replace(/\p{Extended_Pictographic}|\u200d|\ufe0f/gu, "").trim().split(/\s+/).filter(Boolean);
  const glyphs = await Promise.all(clean.map(async (w, i) => { const face = opts.face?.(i) ?? "bold"; return { ...(await outline(w, face)), face }; }));
  type G = (typeof glyphs)[number];
  const SPACE = 26;
  for (let size = opts.max; ; size -= 4) {
    const k = size / 100;
    const wrap = (width: number) => {
      const rows: G[][] = [[]];
      let w = 0;
      for (const g of glyphs) {
        const need = g.width * k + (rows.at(-1)!.length ? SPACE * k : 0);
        if (rows.at(-1)!.length && w + need > width) { rows.push([g]); w = g.width * k; }
        else { rows.at(-1)!.push(g); w += need; }
      }
      return rows;
    };
    // Same number of lines, as narrow as they go: even lines instead of one word left at the end.
    let rows = wrap(opts.width);
    for (let width = opts.width - 30; width > opts.width * 0.3; width -= 30) {
      const tighter = wrap(width);
      if (tighter.length > rows.length || tighter.some((r) => r.length === 1 && r[0].width * k > width)) break;
      rows = tighter;
    }
    const rowWidth = (r: G[]) => r.reduce((s, g) => s + g.width * k, 0) + (r.length - 1) * SPACE * k;
    if (size > opts.min && (rows.length > opts.lines || Math.max(...rows.map(rowWidth)) > opts.width)) continue;
    const lead = size * 1.22;
    const words = rows.flatMap((r, i) => {
      let x = -rowWidth(r) / 2;
      return r.map((g) => {
        const word = { glyphs: g, x, y: i * lead + size * 0.8, w: g.width * k, face: g.face };
        x += (g.width + SPACE) * k;
        return word;
      });
    });
    return { words, size, height: rows.length * lead, rows: rows.length };
  }
}
