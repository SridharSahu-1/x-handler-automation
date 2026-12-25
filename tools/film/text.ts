/** Everything written on the film: the two phone screens, the captions, the fact card, and the music. npx tsx tools/film/text.ts <folder> */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Resvg } from "@resvg/resvg-js";
import { type Cue, soundtrack } from "../../lib/video/audio";
import { captionChunks, wordCues } from "../../lib/video/script";
import { type Block, type Face, layout } from "../../lib/video/type";

type Line = { who: string; cap: string; start: number; end: number; shot?: string; mid?: { at: number; shot?: string }[] };
type Plan = { fps: number; frames: number; lines: Line[]; chat: string[]; news: string[]; card?: { line: number; title: string; note: string } };
const dir = path.resolve(process.argv[2]);
const plan: Plan = JSON.parse(readFileSync(path.join(dir, "plan.json"), "utf8"));
const save = (name: string, svg: string) => writeFileSync(path.join(dir, name), new Resvg(svg).render().asPng());
const draw = (b: Block, x: number, y: number, fill: string | ((word: number) => string), extra = "") =>
  b.words.map((w, i) => `<path transform="translate(${x + w.x} ${y + w.y}) scale(${b.size / 100})" d="${w.glyphs.d}" fill="${typeof fill === "string" ? fill : fill(i)}" ${extra}/>`).join("");
const fit = (text: string, width: number, lines: number, max: number, face: Face = "bold") => layout(text, { width, lines, max, min: 18, face: () => face });

async function screens() {
  const W = 600, H = 1200;
  const page = (inner: string, bg: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="${bg}"/>${inner}</svg>`;
  // A family group: one long forwarded message, and the usual replies.
  const [tag, ...msg] = plan.chat;
  let y = 190, chat = `<rect width="${W}" height="140" fill="#1f6f5c"/><circle cx="76" cy="76" r="36" fill="#f2b632"/>${draw(await fit("Family Group", 380, 1, 44), 300, 52, "#fff")}`;
  const parts = await Promise.all(msg.map((m, i) => fit(m, 440, 3, i === 0 ? 66 : 46, i === 0 ? "bold" : "medium")));
  const tall = 90 + parts.reduce((s, p) => s + p.height + 30, 0);
  chat += `<rect x="36" y="${y}" width="520" height="${tall}" rx="30" fill="#fff"/>${draw(await fit(tag, 420, 1, 28, "medium"), 250, y + 28, "#8a8f98")}`;
  y += 84;
  parts.forEach((p, i) => { chat += draw(p, 296, y, i === 0 ? "#c3122f" : "#22252b"); y += p.height + 30; });
  y += 60;
  for (const [t, x] of [["Hey bhagwan!", 380], ["Ab cash hi chalega", 340]] as const) {
    const b = await fit(t, 380, 1, 40, "medium");
    chat += `<rect x="${x - 210}" y="${y}" width="420" height="92" rx="28" fill="#d5f5c8"/>${draw(b, x, y + 26, "#22252b")}`;
    y += 116;
  }
  save("chat.png", page(chat, "#ece3d6"));
  const [top, big, note] = plan.news;
  save("news.png", page(
    `<rect width="${W}" height="140" fill="#15233f"/>${draw(await fit("Khabar", 400, 1, 50), 300, 48, "#fff")}
     <rect x="36" y="200" width="528" height="640" rx="34" fill="#fff"/>${draw(await fit(top, 460, 1, 64), 300, 262, "#22252b")}
     <rect x="76" y="390" width="448" height="190" rx="30" fill="#138a5b"/>${draw(await fit(big, 400, 1, 100), 300, 446, "#fff")}
     ${draw(await fit(note, 440, 2, 46, "medium"), 300, 640, "#454b57")}
     ${[900, 960, 1020].map((v, i) => `<rect x="60" y="${v}" width="${[480, 440, 300][i]}" height="24" rx="12" fill="#cfd5df"/>`).join("")}`, "#eef1f6"));
}

/** Pictures laid over the film, as a list ffmpeg can play: one per change, not one per frame. */
async function overlays() {
  mkdirSync(path.join(dir, "text"), { recursive: true });
  const total = plan.frames / plan.fps;
  type Piece = { from: number; to: number; svg: (t: number) => string; /** Moves for this long after it lands. */ moves: number };
  const pieces: Piece[] = [];
  const shadow = `stroke="#0c0a12" stroke-width="17" stroke-linejoin="round" paint-order="stroke"`;
  for (const [i, l] of plan.lines.entries()) {
    // Sentence by sentence, so a caption never holds the end of one and the start of the next.
    const chunks = l.cap.split(/(?<=[.!?])\s+/).flatMap(captionChunks), words = l.cap.split(/\s+/), cues = wordCues(words, { start: l.start, end: l.end });
    let n = 0;
    for (const [c, chunk] of chunks.entries()) {
      const first = n; n += chunk.length;
      const b = await layout(chunk.join(" "), { width: 900, lines: 2, max: 92, min: 60 });
      const from = c === 0 ? l.start - 0.05 : cues[first], to = c + 1 < chunks.length ? cues[n] : Math.min(l.end + 0.2, (plan.lines[i + 1]?.start ?? total) - 0.05);
      // Over a phone close-up they go below the phone.
      const low = l.mid?.some((m, j) => m.shot === "phone" && from >= l.start + m.at * (l.end - l.start) - 0.3 && !l.mid?.slice(j + 1).some((x) => x.shot)) ?? false;
      pieces.push({ from, to, moves: 0.16, svg: (t) => {
        const k = Math.min(1, Math.max(0, (t - from) / 0.14)), s = 0.86 + 0.14 * (1 - (1 - k) ** 3);
        const on = chunk.findLastIndex((_, j) => t >= cues[first + j] - 0.04);
        return `<g transform="translate(540 ${low ? 1660 : 1400}) scale(${s.toFixed(3)}) translate(0 ${-b.height / 2})">${draw(b, 0, 0, "#0c0a12", shadow)}${draw(b, 0, 0, (w) => (w === on ? (l.who === "son" ? "#ffb454" : "#ff8fc0") : "#fff"))}</g>`;
      } });
      for (let j = 1; j < chunk.length; j++) stops.add(Math.round((cues[first + j] - 0.04) * plan.fps));
    }
  }
  if (plan.card) {
    const l = plan.lines[plan.card.line], title = await fit(plan.card.title, 800, 1, 70), note = await fit(plan.card.note, 800, 2, 40, "medium");
    const from = l.start + 0.25, to = l.end + 0.15, h = title.height + note.height + 90;
    pieces.push({ from, to, moves: 0.35, svg: (t) => {
      const k = 1 - (1 - Math.min(1, (t - from) / 0.32)) ** 3;
      return `<g transform="translate(540 ${190 - 60 * (1 - k)})" opacity="${k.toFixed(2)}"><rect x="-450" y="0" width="900" height="${h}" rx="44" fill="#fffaf0"/><rect x="-450" y="0" width="900" height="${h}" rx="44" fill="none" stroke="#138a5b" stroke-width="7"/>${draw(title, 0, 34, "#138a5b")}${draw(note, 0, 52 + title.height, "#2b2f38")}</g>`;
    } });
  }
  for (const p of pieces) for (let f = Math.round(p.from * plan.fps); f <= Math.round((p.from + p.moves) * plan.fps); f++) stops.add(f);
  for (const p of pieces) stops.add(Math.round(p.to * plan.fps));
  const at = [...stops].filter((f) => f >= 0 && f < plan.frames).sort((a, b) => a - b);
  let list = "ffconcat version 1.0\n";
  at.forEach((f, i) => {
    const t = f / plan.fps + 1e-6, name = `text/${String(i).padStart(3, "0")}.png`;
    const inner = pieces.filter((p) => Math.round(p.from * plan.fps) <= f && f < Math.round(p.to * plan.fps)).map((p) => p.svg(Math.max(t, p.from))).join("");
    save(name, `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920">${inner}</svg>`);
    list += `file ${name}\nduration ${(((at[i + 1] ?? plan.frames) - f) / plan.fps).toFixed(5)}\n`;
  });
  writeFileSync(path.join(dir, "text.txt"), list);
}
const stops = new Set<number>([0]);

function music() {
  const total = plan.frames / plan.fps, L = plan.lines;
  const cuts = L.map((l, i) => ({ kind: i === 0 ? "hook" : i === L.length - 1 ? "end" : "beat", icon: "", voice: "female", text: l.cap, start: Math.max(0, l.start - 0.12), end: L[i + 1] ? L[i + 1].start - 0.12 : total, say: { start: l.start, end: l.end } }));
  const cues: Cue[] = [];
  for (const l of L) for (const m of l.mid ?? []) if (m.shot) cues.push({ at: l.start + m.at * (l.end - l.start), sound: m.shot === "punch" ? "bad" : "swipe" });
  if (plan.card) cues.push({ at: L[plan.card.line].start + 0.25, sound: "ding" });
  writeFileSync(path.join(dir, "music.wav"), soundtrack(cuts as Parameters<typeof soundtrack>[0], total, 3, cues));
}

(async () => { await screens(); await overlays(); music(); })();
