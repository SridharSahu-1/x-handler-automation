import type { ReelSpec } from "../../db/schema";
import { amounts } from "./items";
import { stat } from "../script";
import { placeOf } from "./places";

// How a classic reel tells its story. The writer picks the shape the topic asks for, from those the account hasn't
// used lately, so two reels in a row are never built the same way.

export const SHAPES = {
  mystery: { name: "Mystery", tell: "open on something strange that really happened, give 2-3 clues one at a time, each making the obvious answer look wrong, reveal the cause in the second-last scene. Never hint at the answer early. Good pictures: `photo`, `map`, `screen`, `giant` for the reveal" },
  countdown: { name: "Countdown", tell: "a ranking of 3 or 4 real things, counted down to number 1 (\"Number 3...\"), the surprise is what takes number 1; `hook` promises the list. `title` of each scene is \"#3\", \"#2\", \"#1\" plus the name. Good pictures: `photo`, `bars`, `icon` with an amount in the line" },
  myth: { name: "Myth or truth", tell: "2 or 3 things everybody believes about the topic, each said the way people say it and at once answered with what is really true; the last one is the one nobody expects. Good pictures: `split` (the belief, the truth), `quote`, `checklist`" },
  timeline: { name: "Through time", tell: "how it got here: 3-5 moments in order, each with its year or time, small beginning, the turn that changed everything, today; the ending says what comes next. Good pictures: `timeline`, `photo`, `chart-up`, `giant` with a year" },
  comparison: { name: "Face-off", tell: "two real choices against each other over 3 rounds (price, trouble, result...), the lead changes hands, and `end` names the winner and for whom. Good pictures: `versus`, `bars`, `split`" },
  number: { name: "One big number", tell: "one astonishing number from the sources carries the reel: `hook` says it or teases it, then what it is in things people know (\"every person in Pune, twice\"), where it comes from, who pays or gains. Any sum you do must be right. Good pictures: `icon` with the amount in the line, `bars`, `giant`" },
  day: { name: "A day with someone", tell: "one ordinary person the topic touches (a delivery rider, a shopkeeper, a student, a nurse), followed through a day in clear moments (\"Subah 6 baje...\"), and the topic changes their day. Told in third person by one narrator; `presenter` is that person. An invented person gets a role, not a full name. Good pictures: `screen`, `alerts`, `photo`, `timeline`" },
  skit: { name: "Skit", tell: "a tiny scene between exactly 2 people, 3-5 lines of quick dialogue, each raising the stakes, to a twist in `end` nobody saw coming. `label` on every scene, `show` is `icon` with items []" },
} as const;
export type Shape = keyof typeof SHAPES;
export const isShape = (x: unknown): x is Shape => typeof x === "string" && Object.hasOwn(SHAPES, x);

export const FEELS = ["funny", "tense", "curious", "warm", "proud", "urgent"] as const;
export type Feel = (typeof FEELS)[number];

/** How many reels back a shape stays off the table: always leaves half of them to choose from. */
const REST = 4;
/** Reels looked back on, newest first. */
export const MEMORY = 20;

export function openShapes(recent: ReelSpec[]): Shape[] {
  // Reels from before shapes existed were all told as one of these two.
  const used = new Set(recent.slice(0, REST).map((r) => r.shape));
  return (Object.keys(SHAPES) as Shape[]).filter((s) => !used.has(s));
}

const words = (s: string) => new Set(s.toLowerCase().split(/[^\p{L}\p{N}₹%]+/u).filter((w) => w.length > 3));
const overlap = (a: Set<string>, b: Set<string>) => (a.size && b.size ? [...a].filter((x) => b.has(x)).length / Math.min(a.size, b.size) : 0);
const pictures = (r: ReelSpec) => new Set(r.scenes.map((s) => s.show?.type ?? "icon"));
const who = (r: ReelSpec) => (r.people?.length ? r.people.map((p) => p.label.toLowerCase()).sort().join("+") : r.presenter === "none" ? "" : r.style === "skit" ? r.scenes.map((s) => s.label ?? "").join("+") : (r.host ?? ""));
const lines = (r: ReelSpec) => words([r.hook, ...r.scenes.map((s) => s.text), r.end].join(" "));

/** 0..1: how much two reels would feel like the same one. What is said counts most, then how it is told, who by and with what pictures. */
export function likeness(a: ReelSpec, b: ReelSpec): number {
  const said = Math.max(overlap(words(a.hook), words(b.hook)), overlap(lines(a), lines(b)));
  const pa = pictures(a), pb = pictures(b);
  const seen = a.style === "skit" && b.style === "skit" ? 1 : overlap(pa as Set<string>, pb as Set<string>) * (Math.min(pa.size, pb.size) / Math.max(pa.size, pb.size));
  return 0.5 * said + 0.2 * Number((a.shape ?? a.style) === (b.shape ?? b.style)) + 0.15 * Number(!!who(a) && who(a) === who(b)) + 0.15 * seen;
}
const TOO_CLOSE = 0.55;

/** The recent reel this one repeats, if any. */
export function twinOf(spec: ReelSpec, recent: ReelSpec[]): ReelSpec | null {
  const [best] = recent.map((r) => ({ r, k: likeness(spec, r) })).sort((x, y) => y.k - x.k);
  return best && best.k >= TOO_CLOSE ? best.r : null;
}

/** What the writer is told about the account's last reels. */
export function memoryNote(recent: ReelSpec[]): string {
  if (!recent.length) return "";
  const rows = recent.map((r, i) => `- ${i < 8 ? `[${r.shape ?? r.style}; ${who(r) || "nobody"}; ${[...pictures(r)].join(", ")}] ` : ""}"${r.hook}"${i < 8 ? ` ... "${r.end}"` : ""}`);
  return `\n\nTHIS ACCOUNT'S LAST REELS, newest first [how told; who was in it; pictures]. Yours must feel like a different video: another way into the story, other people, other pictures, another kind of opening line and ending:\n${rows.join("\n")}`;
}

/** A quote on screen has to be somebody's real words. */
export function madeUpQuotes(spec: ReelSpec, sources: string): string[] {
  const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const all = plain(sources);
  return spec.scenes.flatMap((s) => (s.show?.type === "quote" && !all.includes(plain(s.show.items[0] ?? "")) ? [s.show.items[0]] : []));
}

/** Where a script says one shape and tells another, or asks for a picture that can't be drawn: small models do both. */
export function scriptProblems(spec: ReelSpec): string[] {
  const out: string[] = [];
  const has = (...types: string[]) => spec.scenes.some((s) => types.includes(s.show?.type ?? "icon"));
  const text = spec.scenes.map((s) => `${s.title ?? ""} ${s.text} ${s.show?.items.join(" ") ?? ""}`).join(" ");
  if (spec.shape === "myth" && !has("split")) out.push("shape myth: say what people believe, then the truth, with `split` for at least one of them");
  if (spec.shape === "countdown" && !/#\s?1\b/.test(text)) out.push('shape countdown: count down with titles "#3 ...", "#2 ...", "#1 ..."');
  if (spec.shape === "comparison" && !has("versus", "bars", "split")) out.push("shape comparison: show the two sides against each other with `versus`, `bars` or `split`");
  if (spec.shape === "timeline" && !has("timeline") && (text.match(/\b(1[5-9]|20)\d\d\b/g)?.length ?? 0) < 2) out.push("shape timeline: give each moment its year");
  if (spec.shape === "skit" && new Set(spec.scenes.map((s) => s.label)).size !== 2) out.push("shape skit: exactly 2 people talk to each other");
  // One plain icon is a breath; two are a slideshow. An amount in the line is drawn big instead, so it doesn't count.
  const plain = spec.scenes.filter((s) => (!s.show || s.show.type === "icon") && !stat(s.text)).length;
  if (spec.style !== "skit" && plain > 1) out.push(`${plain} scenes show only an icon: give all but one a picture that acts the line out`);
  spec.scenes.forEach((s, i) => {
    if (s.show?.type === "map") for (const p of s.show.items) if (!placeOf(p)) out.push(`scene ${i + 1}: "${p}" can't be found on the map: name a big Indian city or state, a world capital or a country, or show something else`);
    if (s.show?.type === "bars" && amounts(s.show.items).includes(null)) out.push(`scene ${i + 1}: bars need real amounts of the same kind, like "UPI: 85%"`);
  });
  return out;
}
