import { spawn } from "node:child_process";
import { renderAsync } from "@resvg/resvg-js";
import { loadCharacters, mascot, type Pose } from "./mascot";
import { ffmpegPath } from "./pictures";
import { filmSet, loadSet, type SetName } from "./sets";

const W = 720;
const H = 1280;

/** One clean picture of our characters in a set, with no words on it: what an AI shot starts from. JPEG, 720×1280. */
export async function still(set: SetName, people: (Pick<Pose, "who" | "x" | "scale"> & Partial<Pose>)[], tint = [255, 106, 31]): Promise<Uint8Array> {
  await loadCharacters(people.map((p) => p.who));
  const rgb = new Uint8Array(W * H * 3);
  filmSet(rgb, await loadSet(set), { fx: 540, fy: 1000, zoom: 1.08, dx: 0, dy: 0, slide: 0, pulse: 1 }, tint, W, H);
  const drawing = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 1080 1920">${people.map((p) => mascot({ y: 1330, t: 1.2, talk: 0, mood: "neutral", ...p })).join("")}</svg>`;
  const over = (await renderAsync(drawing, { font: { loadSystemFonts: false } })).pixels;
  for (let i = 0, o = 0; o < rgb.length; i += 4, o += 3) {
    const under = 1 - over[i + 3] / 255;
    for (let c = 0; c < 3; c++) rgb[o + c] = Math.min(255, over[i + c] + rgb[o + c] * under + 0.5);
  }
  const ff = spawn(ffmpegPath(), ["-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${W}x${H}`, "-i", "pipe:0", "-frames:v", "1", "-q:v", "2", "-f", "mjpeg", "pipe:1"]);
  const out: Buffer[] = [];
  ff.stdout.on("data", (d) => out.push(d));
  ff.stdin.on("error", () => {}); // the exit code says what went wrong
  ff.stdin.end(rgb);
  await new Promise<void>((resolve, reject) => {
    ff.on("error", reject);
    ff.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${code}`))));
  });
  return new Uint8Array(Buffer.concat(out));
}
