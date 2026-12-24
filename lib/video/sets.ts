import type { Character } from "./cast";
import { readPicture } from "./pictures";

// The places a reel happens in: 3D scenes drawn ahead of time by tools/sets, each with its depth and with the light its
// neon throws. Depth lets the camera really move: near things slide past far ones. The light takes the reel's colour.

export type SetName = "home" | "office" | "stage" | "night" | "day";
/** A camera move on the 1080-wide canvas: scale by `zoom` about (fx, fy), then slide by (dx, dy). `slide` moves everything alike. */
export type View = { fx: number; fy: number; zoom: number; dx: number; dy: number; slide: number; /** How bright the neon is, 1 is normal. */ pulse: number; /** Moves the whole place as one picture: a big move would tear near things from far ones. */ flat?: boolean };

const W = 864;
const H = 1536;
/** One number per pixel: light, blue, green, red from the top byte down. */
export type Place = { pixels: Uint32Array; depth: Uint8Array };
const places = new Map<SetName, Promise<Place>>();

export function loadSet(name: SetName): Promise<Place> {
  let p = places.get(name);
  if (!p) {
    p = (async () => {
      const { data } = await readPicture(`sets/${name}.webp`, W * 3, H, 3);
      const pixels = new Uint32Array(W * H), depth = new Uint8Array(W * H);
      const neon = name === "stage" || name === "night";
      for (let y = 0, o = 0; y < H; y++) {
        const row = y * W * 9;
        for (let x = 0; x < W; x++, o++) {
          const c = row + x * 3;
          pixels[o] = (data[c] | (data[c + 1] << 8) | (data[c + 2] << 16) | ((neon ? data[c + W * 6] : 0) << 24)) >>> 0;
          depth[o] = data[c + W * 3];
        }
      }
      return { pixels, depth };
    })();
    p.catch(() => places.delete(name));
    places.set(name, p);
  }
  return p;
}

/** Skits happen where their people would be. */
export const setOf = (cast: Character[]): SetName => (cast.some((c) => c === "boss" || c === "hr" || c === "client" || c === "laptop") ? "office" : "home");

/** Adds what the camera sees of a place to `sum`: RGB, `w`×`h`. Runs for every pixel of every frame, so it's all whole numbers. */
export function filmSet(sum: Float32Array | Uint8Array, place: Place, view: View, tint: number[], w: number, h: number) {
  const { pixels, depth } = place;
  const s = w / 1080, mx = (W - w) >> 1, my = (H - h) >> 1;
  const fx = view.fx * s, fy = view.fy * s;
  // Zoom and slide for each of the 256 depths, in 1/65536 (1/256 of a pixel, times 256). Depth 1 is where the characters stand; far walls barely move.
  const inv = new Float64Array(256), ox = new Float64Array(256), oy = new Float64Array(256);
  for (let d = 0; d < 256; d++) {
    const k = view.flat ? 0.62 : (d / 255) * 1.6;
    inv[d] = 256 / (1 + (view.zoom - 1) * k);
    ox[d] = (fx + mx) * 256 - (fx + (view.dx * k + view.slide) * s) * inv[d];
    oy[d] = (fy + my) * 256 - (fy + view.dy * k * s) * inv[d];
  }
  // What each level of neon light adds. Tubes are white-hot in the middle, coloured around.
  const [lr, lg, lb] = tint.map((c) => Uint16Array.from({ length: 256 }, (_, l) => l * (c / 255) * view.pulse + (l > 200 ? (l - 200) * 1.6 : 0)));
  const maxX = (W - 2) * 256, maxY = (H - 2) * 256;
  for (let y = 0, o = 0; y < h; y++) {
    const line = (y + my) * W + mx;
    for (let x = 0; x < w; x++, o += 3) {
      const d = depth[line + x];
      let sx = (x * inv[d] + ox[d]) | 0, sy = (y * inv[d] + oy[d]) | 0;
      // Past the edge the picture folds back on itself, which is hidden by the blur of a fast cut.
      if (sx < 0) sx = -sx;
      else if (sx > maxX) sx = 2 * maxX - sx;
      if (sx < 0) sx = 0;
      if (sy < 0) sy = 0;
      else if (sy > maxY) sy = maxY;
      const u = sx & 255, v = sy & 255, at = (sy >> 8) * W + (sx >> 8);
      const p11 = (u * v) >> 8, p10 = u - p11, p01 = v - p11, p00 = 256 - u - v + p11;
      const a = pixels[at], b = pixels[at + 1], c = pixels[at + W], e = pixels[at + W + 1];
      // Two colours at a time: they sit in separate halves of the number.
      const rb = ((Math.imul(a & 0xff00ff, p00) + Math.imul(b & 0xff00ff, p10) + Math.imul(c & 0xff00ff, p01) + Math.imul(e & 0xff00ff, p11)) >>> 8) & 0xff00ff;
      const gl = ((Math.imul((a >>> 8) & 0xff00ff, p00) + Math.imul((b >>> 8) & 0xff00ff, p10) + Math.imul((c >>> 8) & 0xff00ff, p01) + Math.imul((e >>> 8) & 0xff00ff, p11)) >>> 8) & 0xff00ff;
      let R = rb & 255, G = gl & 255, B = rb >>> 16;
      const l = gl >>> 16;
      if (l) { R += lr[l]; G += lg[l]; B += lb[l]; }
      sum[o] += R > 255 ? 255 : R;
      sum[o + 1] += G > 255 ? 255 : G;
      sum[o + 2] += B > 255 ? 255 : B;
    }
  }
}
export const beatPulse = (since: number) => 0.85 + 0.35 * Math.exp(-6 * since);
