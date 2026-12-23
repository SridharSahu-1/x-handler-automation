import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { availableParallelism, tmpdir } from "node:os";
import path from "node:path";
import { renderAsync } from "@resvg/resvg-js";
import ffmpegStatic from "ffmpeg-static";
import { ImageResponse } from "next/og";
import type { ReelSpec } from "../db/schema";
import { fonts } from "../assets/fonts";
import { beatFrame, flight, samplePath, type Vec3 } from "./astra-motion.mjs";
import { soundtrack } from "./audio";
import { BPM, FPS, timeline, type Station } from "./script";

// Scenes are laid out on a 1080×1920 canvas and drawn at 720×1280, X's recommended portrait size.
// Full HD costs over twice the CPU, which gets close to Vercel's 5-minute step limit on a long reel.
const W = 1080;
const H = 1920;
const OUT_W = 720;
const OUT_H = 1280;
/** Distance between scenes in the tall world the camera travels down. */
const STEP = 1750;
const EMOJI = 430;
const CARD_W = 900;
/** Where things sit relative to a scene's centre. The top and bottom ~15% stay clear of the app's own buttons. */
const EMOJI_Y = -290;
const CARD_Y = -10;

// The accent belongs to one thing only: the orb you follow, and the ending it turns into.
const PALETTES = [
  { top: "#2b1a6b", bottom: "#5b2bd9", shape: "#7a4df0", accent: "#ffd23f" },
  { top: "#063b3a", bottom: "#0a7d6c", shape: "#12a18b", accent: "#ff9f5a" },
  { top: "#7a1239", bottom: "#d4315c", shape: "#ea5a7f", accent: "#ffe45e" },
  { top: "#0b2559", bottom: "#1c62d1", shape: "#3f83ee", accent: "#ffb02e" },
];

type Sprite = { uri: string; w: number; h: number };

async function sprite(el: React.ReactElement, w: number, h: number): Promise<Sprite> {
  const res = new ImageResponse(el, { width: w, height: h, fonts: await fonts(), emoji: "twemoji" });
  return { uri: `data:image/png;base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`, w, h };
}

const CARD_H = 640;

function Card({ s, index, style, accent, handle }: { s: Station; index: number; style: ReelSpec["style"]; accent: string; handle: string }) {
  const big = s.kind !== "beat";
  const n = s.text.length;
  const size = big ? (n > 50 ? 78 : n > 28 ? 92 : 112) : n > 60 ? 58 : n > 32 ? 68 : 80;
  const label = s.kind !== "beat" ? "" : style === "skit" ? (s.label ?? "") : s.label || `${index}`;
  const text = { display: "flex", textAlign: "center", justifyContent: "center", fontWeight: 700, lineHeight: 1.16, letterSpacing: -1.5 } as const;
  if (s.kind === "hook") {
    return <div style={{ width: CARD_W, height: CARD_H, display: "flex", justifyContent: "center", alignItems: "flex-start", fontFamily: "Inter", color: "#fff", fontSize: size }}><div style={text}>{s.text}</div></div>;
  }
  return (
    <div style={{ width: CARD_W, height: CARD_H, display: "flex", flexDirection: "column", alignItems: "center", fontFamily: "Inter" }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", maxWidth: CARD_W, minWidth: 420, background: s.kind === "end" ? accent : "#fff", color: "#15131f", borderRadius: 48, padding: "44px 56px 52px" }}>
        {label ? <div style={{ display: "flex", fontSize: 38, fontWeight: 700, color: "#6b6880", marginBottom: 18 }}>{label}</div> : null}
        <div style={{ ...text, fontSize: size }}>{s.text}</div>
      </div>
      {s.kind === "end" && handle ? <div style={{ display: "flex", marginTop: 44, fontSize: 44, fontWeight: 600, color: "#fff" }}>@{handle}</div> : null}
    </div>
  );
}

const clamp = (x: number) => Math.min(1, Math.max(0, x));
/** 0→1 with one small overshoot: things arrive with weight, then settle. */
const pop = (t: number, seconds = 0.45) => {
  const u = clamp(t / seconds);
  return u >= 1 ? 1 : 1 - Math.exp(-6 * u) * Math.cos(u * 8);
};

export type Scene = { stations: Station[]; seconds: number; frames: number; svgAt: (frame: number) => string };

/** Everything needed to draw any frame, in any order: each frame depends only on its own time. */
export async function buildScene(spec: ReelSpec, opts: { seed: number; handle?: string }): Promise<Scene> {
  const { stations, seconds } = timeline(spec);
  const pal = PALETTES[opts.seed % PALETTES.length];
  const cards = await Promise.all(stations.map((s, i) => sprite(<Card s={s} index={i} style={spec.style} accent={pal.accent} handle={opts.handle ?? ""} />, CARD_W, CARD_H)));
  const faces = await Promise.all(
    stations.map((s) => sprite(<div style={{ width: EMOJI, height: EMOJI, display: "flex", alignItems: "center", justifyContent: "center", fontSize: EMOJI * 0.86, lineHeight: 1 }}>{s.emoji}</div>, EMOJI, EMOJI)),
  );

  // Skits swap sides like a chat; everything else stays centred.
  const side = (i: number) => (spec.style === "skit" && stations[i].kind === "beat" ? (i % 2 ? -190 : 190) : 0);
  const home = (i: number): Vec3 => [W / 2 + side(i), i * STEP + EMOJI_Y, 0];
  // Snapped to the beat's exact frame, so picture and sound land together.
  const land = stations.map((s) => beatFrame(s.start / (60 / BPM), BPM, FPS) / FPS);

  // The camera never stops dead: it drifts through each scene and does its travelling between them.
  const camera = stations.flatMap((s, i) => {
    const keys = [{ t: land[i] + (i ? 0.12 : 0), p: [0, i * STEP - 22, 0] as Vec3 }];
    keys.push({ t: s.end - (i === stations.length - 1 ? 0 : 0.42), p: [0, i * STEP + 22, 0] });
    return keys;
  });
  const shapes = Array.from({ length: stations.length * 7 }, (_, i) => {
    const r = (k: number) => ((Math.imul(i * 7 + k + 1, 2654435761) >>> 0) % 1000) / 1000;
    const near = i % 5 === 0;
    return { x: r(1) * W, y: r(2) * (stations.length + 0.6) * STEP * (near ? 1.35 : 0.5) - H / 2, r: near ? 90 + r(3) * 110 : 24 + r(3) * 70, near };
  });

  const svgAt = (frame: number) => {
    const t = frame / FPS;
    const camY = samplePath(camera, t)[1];
    const y = (world: number, depth = 1) => world - camY * depth + H / 2;
    const out: string[] = [];
    const circles = (near: boolean, depth: number, opacity: number) => {
      for (const s of shapes) {
        const cy = y(s.y, depth);
        if (s.near === near && cy > -s.r && cy < H + s.r) out.push(`<circle cx="${s.x.toFixed(1)}" cy="${cy.toFixed(1)}" r="${s.r.toFixed(1)}" fill="${pal.shape}" opacity="${opacity}"/>`);
      }
    };
    // Text is always on top: shapes and the orb pass behind it.
    circles(false, 0.5, 0.35);
    circles(true, 1.35, 0.3);
    // The orb leaves one face and lands exactly on the next scene's beat.
    for (let i = 1; i < stations.length; i++) {
      const lead = 0.5;
      const u = (t - (land[i] - lead)) / lead;
      if (u < 0 || u >= 1) continue;
      for (let k = 4; k >= 0; k--) {
        const p = flight(clamp(u - k * 0.045), home(i - 1), home(i), { height: 60, side: i % 2 ? 250 : -250 });
        out.push(`<circle cx="${p[0].toFixed(1)}" cy="${y(p[1]).toFixed(1)}" r="${(46 - k * 7).toFixed(1)}" fill="${pal.accent}" opacity="${(1 - k * 0.2).toFixed(2)}"/>`);
      }
    }

    stations.forEach((s, i) => {
      const age = t - land[i];
      const cy = y(i * STEP);
      if (cy < -H || cy > 2 * H || (i && age < 0)) return;
      const settle = i ? pop(age) : 1;
      // A ring spreads from the landing, then the face pops out of it.
      if (i && age < 0.5) out.push(`<circle cx="${home(i)[0]}" cy="${y(home(i)[1]).toFixed(1)}" r="${(150 + age * 640).toFixed(1)}" fill="none" stroke="${pal.accent}" stroke-width="${(16 * (1 - age * 2)).toFixed(1)}"/>`);
      const bob = Math.sin(age * Math.PI * 2 * (BPM / 60 / 2)) * 9;
      const tilt = Math.sin(age * Math.PI * (BPM / 60 / 2)) * 5;
      const squash = i ? 1 + 0.22 * Math.exp(-age * 9) * Math.cos(age * 26) : 1;
      out.push(
        `<g transform="translate(${home(i)[0]} ${(y(home(i)[1]) + bob).toFixed(1)}) rotate(${tilt.toFixed(2)}) scale(${(settle * squash).toFixed(3)} ${(settle / squash).toFixed(3)})"><image href="${faces[i].uri}" x="${-EMOJI / 2}" y="${-EMOJI / 2}" width="${EMOJI}" height="${EMOJI}"/></g>`,
      );
      const show = i ? pop(age - 0.1, 0.4) : 1;
      if (show > 0) {
        out.push(`<g transform="translate(${W / 2} ${y(i * STEP + CARD_Y).toFixed(1)}) scale(${Math.max(0.01, show).toFixed(3)})" opacity="${clamp((age - 0.1) * 10 + (i ? 0 : 2)).toFixed(2)}"><image href="${cards[i].uri}" x="${-CARD_W / 2}" y="0" width="${CARD_W}" height="${CARD_H}"/></g>`);
      }
    });

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${OUT_W}" height="${OUT_H}" viewBox="0 0 ${W} ${H}"><defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pal.top}"/><stop offset="1" stop-color="${pal.bottom}"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#bg)"/>${out.join("")}</svg>`;
  };
  return { stations, seconds, frames: Math.round(seconds * FPS), svgAt };
}

const RESVG = { font: { loadSystemFonts: false } } as const;

export async function framePng(scene: Scene, frame: number): Promise<Uint8Array> {
  return new Uint8Array((await renderAsync(scene.svgAt(frame), RESVG)).asPng());
}

/** Renders a reel to an H.264/AAC MP4 (9:16, 720×1280, 30 fps) plus a poster image. */
export async function renderReel(spec: ReelSpec, opts: { seed: number; handle?: string }): Promise<{ mp4: Uint8Array; poster: Uint8Array; seconds: number }> {
  const scene = await buildScene(spec, opts);
  const bin = process.env.FFMPEG_PATH || ffmpegStatic;
  if (!bin) throw new Error("ffmpeg isn't available on this platform (set FFMPEG_PATH)");
  const dir = await mkdtemp(path.join(tmpdir(), "reel-"));
  try {
    const wav = path.join(dir, "a.wav");
    const mp4 = path.join(dir, "v.mp4");
    await writeFile(wav, soundtrack(scene.stations, scene.seconds, opts.seed));
    const ff = spawn(bin, [
      "-y", "-loglevel", "error",
      "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${OUT_W}x${OUT_H}`, "-r", String(FPS), "-i", "pipe:0", "-i", wav,
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "128k", "-t", String(scene.seconds), "-movflags", "+faststart", mp4,
    ]);
    let stderr = "";
    ff.stderr.on("data", (d) => (stderr += d));
    const done = new Promise<void>((resolve, reject) => {
      ff.on("error", reject);
      ff.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${code}: ${stderr.slice(-400)}`))));
    });
    done.catch(() => {}); // surfaced by the await below; this only stops an early exit being "unhandled"
    ff.stdin.on("error", () => {}); // a broken pipe means ffmpeg died: `done` carries the reason

    const width = Math.min(4, Math.max(2, availableParallelism()));
    for (let f = 0; f < scene.frames && ff.exitCode === null; f += width) {
      const batch = await Promise.all(Array.from({ length: Math.min(width, scene.frames - f) }, (_, k) => renderAsync(scene.svgAt(f + k), RESVG)));
      for (const img of batch) {
        if (!ff.stdin.write(img.pixels)) await Promise.race([new Promise((r) => ff.stdin.once("drain", r)), done]);
      }
    }
    ff.stdin.end();
    await done;
    return { mp4: new Uint8Array(await readFile(mp4)), poster: await framePng(scene, Math.round(FPS * 0.8)), seconds: scene.seconds };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
