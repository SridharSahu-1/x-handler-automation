import { execFile, spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { availableParallelism, tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { renderAsync } from "@resvg/resvg-js";
import type { ReelSpec } from "../../db/schema";
import { voiceTrack } from "../audio";
import { ffmpegPath } from "../pictures";
import type { Station } from "../script";
import type { Voice } from "../voice";
import { FPS, kit, PX_H, PX_W, W } from "./art";
import { makeFilm, type Back, type Direction, type Film } from "./board";
import { backdrop } from "./places";
import { pixelSound } from "./sound";

// Draws the film 360 pixels wide and enlarges it three times without smoothing. The rooms, with all their light and blur,
// are drawn once and moved about as pictures; only people, words and what moves are drawn for every frame.

const NO_FONTS = { font: { loadSystemFonts: false } } as const;
type Raster = { w: number; h: number; px: Uint8Array };
type Rooms = Map<string, Promise<Raster>>;

function roomOf(rooms: Rooms, b: Back): Promise<Raster> {
  const key = `${b.place}|${b.night}|${b.soft}|${b.wide}`;
  let r = rooms.get(key);
  if (!r) {
    const K = kit();
    backdrop(K, b.place, b.night, b.soft, b.wide);
    // Sharp rooms are kept large, so the slow zoom picks clean pixels; blurred ones lose nothing small.
    r = renderAsync(K.svg(), { ...NO_FONTS, fitTo: { mode: "width", value: b.soft ? PX_W : W }, background: "#1d1420" }).then((x) => ({ w: x.width, h: x.height, px: new Uint8Array(x.pixels) }));
    rooms.set(key, r);
  }
  return r;
}

/** Puts the part of a room its camera sees into the picture. */
function film(out: Uint8Array, room: Raster, b: Back) {
  const k = room.w / W, step = (3 / b.z) * k, x0 = Math.round(b.x0 / 3), x1 = Math.round(b.x1 / 3), mid = (b.x0 + b.x1) / 2;
  for (let y = 0; y < PX_H; y++) {
    const v = Math.min(room.h - 1.001, Math.max(0, (b.cy + ((y + 0.5) * 3 - 960) / b.z) * k - 0.5)), vi = b.soft ? Math.floor(v) : Math.round(v), fy = b.soft ? v - vi : 0;
    let u = (b.cx + ((x0 + 0.5) * 3 - mid) / b.z) * k - 0.5;
    for (let x = x0, o = (y * PX_W + x0) * 3; x < x1; x++, o += 3, u += step) {
      const q = Math.min(room.w - 1.001, Math.max(0, u));
      if (!b.soft) { const i = (vi * room.w + Math.round(q)) * 4; out[o] = room.px[i]; out[o + 1] = room.px[i + 1]; out[o + 2] = room.px[i + 2]; continue; }
      const ui = Math.floor(q), fx = q - ui, i = (vi * room.w + ui) * 4, j = i + room.w * 4;
      for (let c = 0; c < 3; c++) { const a = room.px[i + c] + (room.px[i + 4 + c] - room.px[i + c]) * fx, d = room.px[j + c] + (room.px[j + 4 + c] - room.px[j + c]) * fx; out[o + c] = a + (d - a) * fy; }
    }
  }
}

async function frameOf(rooms: Rooms, drawn: ReturnType<Film["draw"]>): Promise<Uint8Array> {
  const [over, ...behind] = await Promise.all([renderAsync(drawn.svg, { ...NO_FONTS, fitTo: { mode: "width", value: PX_W } }), ...drawn.backs.map((b) => roomOf(rooms, b))]);
  const out = new Uint8Array(PX_W * PX_H * 3), p = over.pixels;
  drawn.backs.forEach((b, i) => film(out, behind[i], b));
  // The renderer's colours are already multiplied by their opacity.
  for (let i = 0, o = 0; o < out.length; i += 4, o += 3) {
    const a = p[i + 3];
    if (!a) continue;
    const under = 1 - a / 255;
    out[o] = p[i] + out[o] * under; out[o + 1] = p[i + 1] + out[o + 1] * under; out[o + 2] = p[i + 2] + out[o + 2] * under;
  }
  return out;
}

/** One picture of the film, for checking. */
export async function still(f: Film, frame: number): Promise<Uint8Array> {
  const lag = new Map(), first = Math.round(f.shots[f.shotAt(frame / FPS)].from * FPS);
  for (let k = Math.max(first, frame - 5); k < frame; k++) f.draw(k, lag);
  return frameOf(new Map(), f.draw(frame, lag));
}

/** Drawing should take no longer than this: the workflow step it runs in has 5 minutes. */
const BUDGET_MS = 190_000;

// Voices are warmed a little and put in the room; the music dips under them; loudness is what phones and feeds expect.
const FINISH = "loudnorm=I=-15:TP=-1.5:LRA=11,aresample=44100[a]";
const MIX = `[2:a]aresample=44100,highpass=f=70,acompressor=threshold=0.1:ratio=2.5:attack=8:release=120:makeup=1.6,equalizer=f=220:t=q:w=1:g=2,aecho=0.9:0.6:14|31|53:0.12|0.08|0.05,asplit[say][key];[1:a]volume=1.25[m];[m][key]sidechaincompress=threshold=0.03:ratio=4:attack=20:release=320[duck];[say][duck]amix=inputs=2:normalize=0:duration=longest,${FINISH}`;

/** Draws a story from its plan to an H.264/AAC MP4 (9:16, 1080×1920, 24 fps) plus a poster image. */
export async function renderPixels(spec: ReelSpec, d: Direction, voice: Voice | null, opts: { seed: number }): Promise<{ mp4: Uint8Array; poster: Uint8Array; seconds: number }> {
  const f = await makeFilm(spec, d, voice, opts), bin = ffmpegPath();
  const dir = await mkdtemp(path.join(tmpdir(), "pixel-")), at = (n: string) => path.join(dir, n);
  try {
    await writeFile(at("m.wav"), pixelSound(f, d, opts.seed));
    if (voice) await writeFile(at("s.wav"), voiceTrack(f.lines.map(([start, end]) => ({ say: { start, end } })) as Station[], f.seconds, voice));
    const ff = spawn(bin, ["-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${PX_W}x${PX_H}`, "-r", String(FPS), "-i", "pipe:0", "-i", at("m.wav"), ...(voice ? ["-i", at("s.wav")] : []),
      "-filter_complex", `[0:v]scale=${PX_W * 3}:${PX_H * 3}:flags=neighbor:out_color_matrix=bt709:out_range=tv,format=yuv420p[v];${voice ? MIX : `[1:a]${FINISH}`}`, "-map", "[v]", "-map", "[a]",
      "-c:v", "libx264", "-preset", "veryfast", "-tune", "animation", "-crf", "18", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
      "-c:a", "aac", "-b:a", "160k", "-t", f.seconds.toFixed(3), "-movflags", "+faststart", at("v.mp4")]);
    let stderr = "";
    ff.stderr.on("data", (x) => (stderr += x));
    const done = new Promise<void>((resolve, reject) => { ff.on("error", reject); ff.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${code}: ${stderr.slice(-400)}`)))); });
    done.catch(() => {}); // surfaced by the await below; this only stops an early exit being "unhandled"
    ff.stdin.on("error", () => {}); // a broken pipe means ffmpeg died: `done` carries the reason

    const rooms: Rooms = new Map(), began = Date.now(), width = Math.min(6, Math.max(2, availableParallelism()));
    let lag = new Map(), shot = -1;
    for (let k = 0; k < f.frames && ff.exitCode === null; k += width) {
      // On a slow machine, 12 drawings a second beats running out of time and having no video.
      const behind = k >= FPS * 2 && ((Date.now() - began) / k) * f.frames > BUDGET_MS, batch: Promise<Uint8Array>[] = [];
      for (let i = k; i < Math.min(f.frames, k + width); i++) {
        const s = f.shotAt(i / FPS);
        if (behind && batch.length && (i - k) % 2 && s === shot) { batch.push(batch[batch.length - 1]); continue; }
        if (s !== shot) { shot = s; lag = new Map(); } // hands don't trail across a cut
        batch.push(frameOf(rooms, f.draw(i, lag)));
      }
      for (const px of await Promise.all(batch)) if (!ff.stdin.write(px)) await Promise.race([new Promise((r) => ff.stdin.once("drain", r)), done]);
    }
    ff.stdin.end();
    await done;
    // The poster is the first good look at a face, with words up.
    const [a, z] = f.lines[0], face = f.shots.find((s) => s.kind !== "arrive" && s.to > a + 0.5), when = Math.min(z - 0.1, Math.max(a + (z - a) * 0.6, (face?.from ?? 0) + 0.45));
    await promisify(execFile)(bin, ["-y", "-loglevel", "error", "-ss", when.toFixed(2), "-i", at("v.mp4"), "-frames:v", "1", at("p.png")]);
    return { mp4: new Uint8Array(await readFile(at("v.mp4"))), poster: new Uint8Array(await readFile(at("p.png"))), seconds: Math.round(f.seconds * 10) / 10 };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
