// Shared by the image cards and the reels.
const FONT_BASE = "https://cdn.jsdelivr.net/fontsource/fonts";
let fontCache: { name: string; data: ArrayBuffer; weight: 400 | 600 | 700; style: "normal" }[] | null = null;

export async function fonts() {
  if (fontCache) return fontCache;
  const load = async (family: string, weight: 400 | 600 | 700) =>
    (await fetch(`${FONT_BASE}/${family}@latest/latin-${weight}-normal.ttf`)).arrayBuffer();
  const [mono, mono7, sans, sans7] = await Promise.all([
    load("jetbrains-mono", 400),
    load("jetbrains-mono", 700),
    load("inter", 600),
    load("inter", 700),
  ]);
  fontCache = [
    { name: "JetBrains Mono", data: mono, weight: 400, style: "normal" },
    { name: "JetBrains Mono", data: mono7, weight: 700, style: "normal" },
    { name: "Inter", data: sans, weight: 600, style: "normal" },
    { name: "Inter", data: sans7, weight: 700, style: "normal" },
  ];
  return fontCache;
}
