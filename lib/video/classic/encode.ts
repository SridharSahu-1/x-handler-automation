import { execFile, spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { availableParallelism, tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { renderAsync } from "@resvg/resvg-js";
import ffmpegStatic from "ffmpeg-static";
import type { ReelSpec } from "../../db/schema";
import { soundtrack, voiceTrack } from "../audio";
import { trackOf } from "../tracks";
import type { Voice } from "../voice";
import { FPS } from "../script";
import { OUT_W, OUT_H, GLOW_W, GLOW_H, type Scene } from "./frames";

const RESVG = { font: { loadSystemFonts: false } } as const;

// The music dips under the voice, and the result sits at the loudness phones and feeds expect.
const FINISH = "loudnorm=I=-15:TP=-1.5:LRA=11,aresample=44100[a]";
const MIX = `[2:a]aresample=44100,highpass=f=70,acompressor=threshold=0.1:ratio=2.5:attack=8:release=120:makeup=1.6,asplit[say][key];[1:a]volume=0.55[m];[m][key]sidechaincompress=threshold=0.03:ratio=5:attack=20:release=350[duck];[say][duck]amix=inputs=2:normalize=0,${FINISH}`;

/** Renders a reel to an H.264/AAC MP4 (9:16, 720×1280, 30 fps) plus a poster image. */
export async function encode(scene: Scene, spec: ReelSpec, opts: { seed: number; handle?: string; voice?: Voice | null; progress?: (percent: number) => void }): Promise<{ mp4: Uint8Array; poster: Uint8Array; seconds: number }> {
  const bin = process.env.FFMPEG_PATH || ffmpegStatic;
  if (!bin) throw new Error("ffmpeg isn't available on this platform (set FFMPEG_PATH)");
  const dir = await mkdtemp(path.join(tmpdir(), "reel-"));
  try {
    const music = path.join(dir, "m.wav");
    const speech = path.join(dir, "s.wav");
    const glow = path.join(dir, "glow.rgb");
    const mp4 = path.join(dir, "v.mp4");
    const png = path.join(dir, "p.png");
    await writeFile(glow, Buffer.concat(Array.from({ length: scene.frames }, (_, f) => scene.glowAt(f))));
    await writeFile(music, soundtrack(scene.stations, scene.seconds, opts.seed, scene.cues, trackOf(spec.design?.track)));
    if (opts.voice) await writeFile(speech, voiceTrack(scene.stations, scene.seconds, opts.voice));
    const ff = spawn(bin, [
      "-y", "-loglevel", "error",
      "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${OUT_W}x${OUT_H}`, "-r", String(FPS), "-i", "pipe:0", "-i", music, ...(opts.voice ? ["-i", speech] : []),
      "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${GLOW_W}x${GLOW_H}`, "-r", String(FPS), "-i", glow,
      // (overlay must be format=rgb: its gbrp mode darkens every colour by 16.)
      // A little film grain: smooth dark gradients show ugly bands without it.
      "-filter_complex", `[${opts.voice ? 3 : 2}:v]scale=${OUT_W}:${OUT_H}:flags=bicubic,format=gbrp[bg];[bg][0:v]overlay=format=rgb:alpha=premultiplied,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,noise=alls=3:allf=t[v];${opts.voice ? MIX : `[1:a]${FINISH}`}`,
      "-map", "[v]", "-map", "[a]",
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
      "-c:a", "aac", "-b:a", "160k", "-t", String(scene.seconds), "-movflags", "+faststart", mp4,
    ]);
    let stderr = "";
    ff.stderr.on("data", (d) => (stderr += d));
    const done = new Promise<void>((resolve, reject) => {
      ff.on("error", reject);
      ff.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${code}: ${stderr.slice(-400)}`))));
    });
    done.catch(() => {}); // surfaced by the await below; this only stops an early exit being "unhandled"
    ff.stdin.on("error", () => {}); // a broken pipe means ffmpeg died: `done` carries the reason

    try {
      const width = Math.min(4, Math.max(2, availableParallelism()));
      for (let f = 0; f < scene.frames && ff.exitCode === null; f += width) {
        opts.progress?.(Math.floor(95 * f / scene.frames));
        const batch = await Promise.all(Array.from({ length: Math.min(width, scene.frames - f) }, (_, k) => renderAsync(scene.svgAt(f + k), RESVG)));
        for (const img of batch) {
          if (!ff.stdin.write(img.pixels)) await Promise.race([new Promise((r) => ff.stdin.once("drain", r)), done]);
        }
      }
      ff.stdin.end();
    } catch (error) {
      ff.kill();
      await done.catch(() => {});
      throw error;
    }
    await done;
    await promisify(execFile)(bin, ["-y", "-loglevel", "error", "-ss", scene.cover.toFixed(2), "-i", mp4, "-frames:v", "1", png]);
    return { mp4: new Uint8Array(await readFile(mp4)), poster: new Uint8Array(await readFile(png)), seconds: scene.seconds };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
