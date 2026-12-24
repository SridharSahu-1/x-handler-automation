import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { crc32, deflateSync } from "node:zlib";
import ffmpegStatic from "ffmpeg-static";

// Characters and sets ship as WebP (a tenth of the size of PNG). The SVG renderer can't read that, so ffmpeg unpacks it.

export type Bitmap = { w: number; h: number; /** 3 or 4 bytes a pixel. */ data: Uint8Array };

export function ffmpegPath(): string {
  const bin = process.env.FFMPEG_PATH || ffmpegStatic;
  if (!bin) throw new Error("ffmpeg isn't available on this platform (set FFMPEG_PATH)");
  return bin;
}

/** Reads a WebP of a known size from lib/video. */
export async function readPicture(file: `cast/${string}` | `sets/${string}`, w: number, h: number, channels: 3 | 4): Promise<Bitmap> {
  const webp = await readFile(path.join(/* turbopackIgnore: true */ process.cwd(), "lib/video", file));
  const ff = spawn(ffmpegPath(), ["-loglevel", "error", "-f", "webp_pipe", "-i", "pipe:0", "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", channels === 4 ? "rgba" : "rgb24", "pipe:1"]);
  const chunks: Buffer[] = [];
  let stderr = "";
  ff.stdout.on("data", (d) => chunks.push(d));
  ff.stderr.on("data", (d) => (stderr += d));
  ff.stdin.on("error", () => {}); // ffmpeg died: the exit code says so
  ff.stdin.end(webp);
  await new Promise<void>((resolve, reject) => {
    ff.on("error", reject);
    ff.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`couldn't read ${file}: ${stderr.slice(-200)}`))));
  });
  const data = new Uint8Array(Buffer.concat(chunks));
  if (data.length !== w * h * channels) throw new Error(`${file} isn't ${w}×${h}`);
  return { w, h, data };
}

/** Cuts a piece out of an RGBA picture, as a PNG data URI. */
export function cutPng(from: Bitmap, x: number, y: number, w: number, h: number): string {
  const rows = Buffer.alloc((w * 4 + 1) * h);
  for (let r = 0; r < h; r++) rows.set(from.data.subarray(((y + r) * from.w + x) * 4, ((y + r) * from.w + x + w) * 4), r * (w * 4 + 1) + 1);
  const chunk = (type: string, body: Buffer) => {
    const out = Buffer.alloc(body.length + 12);
    out.writeUInt32BE(body.length, 0);
    out.write(type, 4, "latin1");
    body.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, body.length + 8)), body.length + 8);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 6, 0, 0, 0], 8);
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(rows, { level: 1 })), chunk("IEND", Buffer.alloc(0))]);
  return `data:image/png;base64,${png.toString("base64")}`;
}
