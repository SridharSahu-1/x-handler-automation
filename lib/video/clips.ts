import { spawn } from "node:child_process";
import { ffmpegPath } from "./pictures";

export type Clip = { /** Frame `k`, for growing `k`. Past the end, the last one stays. */ frame: (k: number) => Promise<Uint8Array>; close: () => void };

/** Reads a video frame by frame, cropped to fill the size asked for. Decodes only as fast as it's read. */
export function openClip(file: string, w: number, h: number, fps: number): Clip {
  const ff = spawn(ffmpegPath(), ["-loglevel", "error", "-i", file, "-an", "-vf", `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},fps=${fps}`, "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"], { stdio: ["ignore", "pipe", "ignore"] });
  let failed: Error | null = null;
  ff.on("error", (e) => (failed = e));
  const size = w * h * 3;
  const chunks = ff.stdout[Symbol.asyncIterator]() as AsyncIterator<Buffer>;
  let rest: Buffer | null = null;
  let last: Uint8Array | null = null;
  let at = -1;
  async function next(): Promise<Uint8Array | null> {
    const out = new Uint8Array(size);
    let n = 0;
    while (n < size) {
      if (!rest) {
        const got = await chunks.next();
        if (got.done) return null;
        rest = got.value;
      }
      const part: Buffer = rest!.subarray(0, size - n);
      out.set(part, n);
      n += part.length;
      rest = part.length < rest!.length ? rest!.subarray(part.length) : null;
    }
    return out;
  }
  let ended = false;
  return {
    async frame(k) {
      while (at < k && !ended) {
        const got = await next();
        if (got) { last = got; at++; } else ended = true;
      }
      if (!last) throw failed ?? new Error("a clip has no pictures in it");
      return last;
    },
    close: () => void ff.kill(),
  };
}
