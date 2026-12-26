// The drawing kit of the pixel stories: every shape is an SVG path with an ink line, drawn small and scaled up.

export const W = 1080, H = 1920, FPS = 24;
/** Drawn this wide, then enlarged three times without smoothing: that is what makes it pixel art. */
export const PX_W = 360, PX_H = 640;
export const INK = "#2a2130";

type Paint = { /** No ink line. */ flat?: boolean; ink?: string; /** Width of the ink line. */ w?: number; op?: number };
export type Kit = {
  /** Seconds into the film. */ now: number;
  /** Colour of the light on people's hair. */ rim: string;
  /** Where each wrist was a frame ago, so it can trail behind the arm. Starts empty at every cut. */ lag: Map<string, { x: number; y: number; t: number; l: number }>;
  raw(s: string): void;
  p(d: string, fill: string, o?: Paint): void;
  l(d: string, color: string, w: number, o?: { cap?: string; op?: number }): void;
  g(transform: string, fn: () => void): void;
  clip(d: string, fn: () => void): void;
  blur(sd: number, fn: () => void): void;
  glow(x: number, y: number, r: number, c: string, o: number): void;
  /** Darkens everything further than r0 from a point. */ dim(x: number, y: number, r0: number, r1: number, c: string, o: number): void;
  svg(): string;
};

export const n1 = (v: number) => Math.round(v * 10) / 10;
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const cl = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
/** Eases in and out. */
export const ez = (x: number) => { const k = cl(x); return k * k * (3 - 2 * k); };
/** Goes a little too far and settles, like anything with weight. */
export const back = (x: number) => { const k = cl(x) - 1; return 1 + 2.1 * k ** 3 + 1.1 * k ** 2; };

export function kit(now = 0, lag: Kit["lag"] = new Map()): Kit {
  const out: string[] = [];
  let n = 0;
  const op = (o?: number) => (o === undefined ? "" : ` opacity="${Math.round(o * 1000) / 1000}"`);
  const K: Kit = {
    now, lag, rim: "#8f86a8",
    raw: (s) => void out.push(s),
    p: (d, fill, o = {}) => void out.push(`<path d="${d}" fill="${fill}"${o.flat ? "" : ` stroke="${o.ink ?? INK}" stroke-width="${o.w ?? 6}" stroke-linejoin="round"`}${op(o.op)}/>`),
    l: (d, c, w, o = {}) => void out.push(`<path d="${d}" fill="none" stroke="${c}" stroke-width="${n1(w)}" stroke-linecap="${o.cap ?? "round"}" stroke-linejoin="round"${op(o.op)}/>`),
    g: (t, fn) => { out.push(`<g transform="${t}">`); fn(); out.push("</g>"); },
    clip: (d, fn) => { const id = `c${++n}`; out.push(`<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">`); fn(); out.push("</g>"); },
    blur: (sd, fn) => { const id = `b${++n}`; out.push(`<filter id="${id}" x="-40" y="-40" width="1160" height="2000" filterUnits="userSpaceOnUse"><feGaussianBlur stdDeviation="${sd}"/></filter><g filter="url(#${id})">`); fn(); out.push("</g>"); },
    glow: (x, y, r, c, o) => { const id = `r${++n}`; out.push(`<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${x}" cy="${y}" r="${r}"><stop offset="0" stop-color="${c}" stop-opacity="${o}"/><stop offset=".45" stop-color="${c}" stop-opacity="${o * 0.45}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient><rect x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" fill="url(#${id})"/>`); },
    dim: (x, y, r0, r1, c, o) => { const id = `v${++n}`; out.push(`<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${x}" cy="${y}" r="${r1}"><stop offset="${r0 / r1}" stop-color="${c}" stop-opacity="0"/><stop offset="1" stop-color="${c}" stop-opacity="${o}"/></radialGradient><rect x="-400" y="-400" width="1900" height="2800" fill="url(#${id})"/>`); },
    svg: () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges">${out.join("")}</svg>`,
  };
  return K;
}

/** An ellipse. */
export const el = (x: number, y: number, a: number, b = a) => `M${n1(x - a)} ${n1(y)}a${n1(a)} ${n1(b)} 0 1 0 ${n1(2 * a)} 0a${n1(a)} ${n1(b)} 0 1 0 ${n1(-2 * a)} 0Z`;
export const box = (x: number, y: number, w: number, h: number, r = 0) => {
  const [X, Y] = [n1(x), n1(y)];
  return r ? `M${n1(x + r)} ${Y}h${n1(w - 2 * r)}q${r} 0 ${r} ${r}v${n1(h - 2 * r)}q0 ${r} ${-r} ${r}h${n1(-(w - 2 * r))}q${-r} 0 ${-r} ${-r}v${n1(-(h - 2 * r))}q0 ${-r} ${r} ${-r}Z` : `M${X} ${Y}h${n1(w)}v${n1(h)}h${n1(-w)}Z`;
};
/** The same numbers every time, for things that should look scattered. */
export const scatter = (seed: number) => { let a = (seed * 7919 + 13) % 2147483647; return () => (a = (a * 16807) % 2147483647) / 2147483647; };

export function steam(K: Kit, x: number, y: number, t: number, s: number) {
  for (let i = 0; i < 3; i++) {
    const q = (t * 0.45 + i / 3) % 1, a = x + (i - 1) * 62 * s + Math.sin(t * 1.6 + i * 2) * 16 * s, b = y - q * 210 * s;
    K.l(`M${n1(a)} ${n1(b)}q${n1(-34 * s)} ${n1(-40 * s)} 0 ${n1(-80 * s)}t0 ${n1(-80 * s)}`, "#f3ead6", 16 * s, { op: Math.sin(q * 3.14) * 0.55 });
  }
}
/** Bits of light in the air. */
export function dust(K: Kit, t: number) {
  for (let i = 0; i < 14; i++) K.p(box((i * 173 + t * (9 + (i % 5) * 4)) % W, (i * 311 - t * (12 + (i % 4) * 5) + 6000) % 1500, 8, 8), "#ffe9bd", { flat: true, op: 0.35 + 0.3 * Math.sin(t * 2 + i) });
}
export const HEART = "M0 40q-64 -54 -30 -84q24 -14 30 14q6 -28 30 -14q34 30 -30 84Z";
