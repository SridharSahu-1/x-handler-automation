import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { renderAsync } from "@resvg/resvg-js";
import type { ReelSpec } from "../db/schema";
import { soundtrack, type Cue } from "./audio";
import type { Screen } from "./direction";
import { ffmpegPath } from "./pictures";
import { captionChunks, spokenLines, wordCues, type Station } from "./script";
import type { Film } from "./studio";
import { layout, type Block } from "./type";

// Turns the silent 3D film into a reel: captions that follow the voice, the part number, music, and the credit its characters ask for.

const W = 1080, H = 1920, FPS = 24;
const NO_FONTS = { font: { loadSystemFonts: false } } as const;
/** The characters are Blender Studio's, under CC-BY: this line has to be on every film. */
const CREDIT = "Rain Rig, Snow Rig (CC) Blender Foundation | studio.blender.org (modified)";

const draw = (b: Block, x: number, y: number, fill: string | ((word: number) => string), extra = "") =>
  b.words.map((w, i) => `<path transform="translate(${(x + w.x).toFixed(1)} ${(y + w.y).toFixed(1)}) scale(${b.size / 100})" d="${w.glyphs.d}" fill="${typeof fill === "string" ? fill : fill(i)}" ${extra}/>`).join("");
const fit = (text: string, width: number, lines: number, max: number, face: "bold" | "medium" = "bold") => layout(text, { width, lines, max, min: 18, face: () => face });
const png = async (svg: string) => (await renderAsync(svg, NO_FONTS)).asPng();

/** What the phone in the story shows: a chat, with the message that matters big. */
export async function phoneScreen(s: Screen): Promise<Uint8Array> {
  const parts = await Promise.all(s.lines.map((m, i) => fit(m, 440, 3, i ? 46 : 66, i ? "medium" : "bold")));
  let y = 190, out = `<rect width="600" height="140" fill="#1f6f5c"/><circle cx="76" cy="76" r="36" fill="#f2b632"/>${draw(await fit(s.app, 380, 1, 44), 310, 52, "#fff")}`;
  parts.forEach((p, i) => {
    const h = p.height + 76, mine = i > 0 && i % 2 === 1, x = mine ? 64 : 36;
    out += `<rect x="${x}" y="${y}" width="500" height="${h}" rx="30" fill="${mine ? "#d5f5c8" : "#fff"}"/>${draw(p, x + 250, y + 36, i ? "#22252b" : "#c3122f")}`;
    y += h + 34;
  });
  return png(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="1200"><rect width="600" height="1200" fill="#ece3d6"/>${out}</svg>`);
}

type Piece = { from: number; to: number; /** Moves for this long after it lands. */ moves: number; svg: (t: number) => string };

/** Everything written over the film, as pictures to show in turn: one per change, not one per frame. */
export async function overlays(spec: ReelSpec, film: Pick<Film, "lines" | "views" | "frames">): Promise<{ frame: number; svg: string }[]> {
  const total = film.frames / FPS, said = spokenLines(spec), stops = new Set([0]), pieces: Piece[] = [];
  const edge = `stroke="#0c0a12" stroke-width="17" stroke-linejoin="round" paint-order="stroke"`;
  const viewAt = (t: number) => film.views.findLast((v) => v[0] <= t + 0.15)?.[1];
  for (const [i, l] of said.entries()) {
    const [start, end] = film.lines[i];
    // Sentence by sentence, so a caption never holds the end of one and the start of the next.
    const chunks = l.text.trim().split(/(?<=[.!?])\s+/).flatMap(captionChunks), cues = wordCues(chunks.flat(), { start, end });
    let n = 0;
    for (const [c, chunk] of chunks.entries()) {
      const first = n;
      n += chunk.length;
      const b = await layout(chunk.join(" "), { width: 900, lines: 2, max: 92, min: 60 });
      const from = c ? cues[first] : start - 0.05, to = c + 1 < chunks.length ? cues[n] : Math.min(end + 0.2, (film.lines[i + 1]?.[0] ?? total) - 0.05);
      const y = viewAt(from) === "phone" ? 1660 : 1400; // below the phone when it fills the picture
      pieces.push({ from, to, moves: 0.16, svg: (t) => {
        const k = Math.min(1, Math.max(0, (t - from) / 0.14)), s = 0.86 + 0.14 * (1 - (1 - k) ** 3), on = chunk.findLastIndex((_, j) => t >= cues[first + j] - 0.04);
        return `<g transform="translate(540 ${y}) scale(${s.toFixed(3)}) translate(0 ${-b.height / 2})">${draw(b, 0, 0, "#0c0a12", edge)}${draw(b, 0, 0, (w) => (w === on ? (l.voice === "male" ? "#ffb454" : "#ff8fc0") : "#fff"))}</g>`;
      } });
      for (let j = 1; j < chunk.length; j++) stops.add(Math.round((cues[first + j] - 0.04) * FPS));
    }
  }
  const over = film.lines.at(-1)![1] + 0.25;
  const tag = async (text: string, from: number, to: number) => {
    const b = await fit(text, 700, 1, 44), w = Math.max(...b.words.map((x) => x.x + x.w)) * 2 + 76;
    pieces.push({ from, to, moves: 0, svg: () => `<rect x="${540 - w / 2}" y="150" width="${w}" height="${b.height + 44}" rx="${(b.height + 44) / 2}" fill="#0c0a12" fill-opacity="0.62"/>${draw(b, 540, 172, "#fff")}` });
  };
  if (spec.part) {
    await tag(`Part ${spec.part.n}`, 0, 2.6);
    await tag(spec.part.n < spec.part.of ? `Part ${spec.part.n + 1} next` : "The end", over, total);
  }
  const credit = await fit(CREDIT, 980, 1, 24, "medium");
  pieces.push({ from: over, to: total, moves: 0, svg: () => `<g opacity="0.85">${draw(credit, 540, 1800, "#0c0a12", `stroke="#0c0a12" stroke-width="22" stroke-linejoin="round"`)}${draw(credit, 540, 1800, "#fff")}</g>` });

  for (const p of pieces) {
    for (let f = Math.round(p.from * FPS); f <= Math.round((p.from + p.moves) * FPS); f++) stops.add(f);
    stops.add(Math.round(p.to * FPS));
  }
  return [...stops].filter((f) => f >= 0 && f < film.frames).sort((a, b) => a - b).map((frame) => ({
    frame,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${pieces.filter((p) => Math.round(p.from * FPS) <= frame && frame < Math.round(p.to * FPS)).map((p) => p.svg(Math.max(frame / FPS + 1e-6, p.from))).join("")}</svg>`,
  }));
}

/** The music's sections follow the lines; small sounds mark the phone, a knock at the door and the turn. */
function score(spec: ReelSpec, film: Pick<Film, "lines" | "views" | "frames">, knock: number | null, seed: number): Uint8Array {
  const total = film.frames / FPS, said = spokenLines(spec), last = said.length - 1;
  const stations: Station[] = said.map((l, i) => ({ kind: i ? (i === last ? "end" : "beat") : "hook", icon: "", voice: l.voice, text: l.text, start: Math.max(0, film.lines[i][0] - 0.12), end: i < last ? film.lines[i + 1][0] - 0.12 : total, say: { start: film.lines[i][0], end: film.lines[i][1] } }));
  const cues: Cue[] = film.views.filter((v) => v[1] === "phone").map((v) => ({ at: v[0], sound: "swipe" }));
  if (knock !== null) for (const k of [-0.42, -0.22, -0.02]) cues.push({ at: Math.max(0, knock + k), sound: "knock" });
  return soundtrack(stations, total, seed, cues);
}

const MIX = "[2:a]volume=0.55[m];[3:a]aresample=44100,asplit[say][key];[m][key]sidechaincompress=threshold=0.04:ratio=5:attack=20:release=300[duck];[say][duck]amix=inputs=2:normalize=0:duration=longest";

export async function finishFilm(spec: ReelSpec, film: Omit<Film, "cost" | "notes">, opts: { seed: number; /** When someone knocks, in seconds. */ knock?: number | null }): Promise<{ mp4: Uint8Array; poster: Uint8Array; seconds: number }> {
  const run = promisify(execFile), bin = ffmpegPath(), total = film.frames / FPS;
  const dir = await mkdtemp(path.join(tmpdir(), "film-")), at = (name: string) => path.join(dir, name);
  try {
    const words = await overlays(spec, film);
    let list = "ffconcat version 1.0\n";
    for (const [i, o] of words.entries()) {
      await writeFile(at(`${i}.png`), await png(o.svg));
      list += `file ${i}.png\nduration ${(((words[i + 1]?.frame ?? film.frames) - o.frame) / FPS).toFixed(5)}\n`;
    }
    await Promise.all([writeFile(at("words.txt"), list), writeFile(at("film.mp4"), film.video), writeFile(at("voice.wav"), film.voice), writeFile(at("music.wav"), score(spec, film, opts.knock ?? null, opts.seed))]);
    await run(bin, ["-y", "-loglevel", "error", "-i", at("film.mp4"), "-safe", "0", "-i", at("words.txt"), "-i", at("music.wav"), "-i", at("voice.wav"),
      "-filter_complex", `[0:v]scale=${W}:${H}:flags=lanczos[p];[p][1:v]overlay=format=auto:eof_action=repeat,format=yuv420p[v];${MIX},afade=t=out:st=${(total - 0.5).toFixed(2)}:d=0.5,loudnorm=I=-15:TP=-1.5,aresample=44100[a]`,
      "-map", "[v]", "-map", "[a]", "-t", total.toFixed(3), "-r", String(FPS), "-c:v", "libx264", "-crf", "19", "-preset", "veryfast", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", at("out.mp4")], { maxBuffer: 1 << 24 });
    // The poster is the opening once everyone has arrived and the first words are up.
    await run(bin, ["-y", "-loglevel", "error", "-ss", (film.lines[0][0] + (film.lines[0][1] - film.lines[0][0]) * 0.7).toFixed(2), "-i", at("out.mp4"), "-frames:v", "1", at("poster.png")]);
    return { mp4: await readFile(at("out.mp4")), poster: await readFile(at("poster.png")), seconds: total };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
