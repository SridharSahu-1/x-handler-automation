import { describe, expect, it } from "vitest";
import { toVariant } from "@/lib/content/draft";
import { soundtrack } from "@/lib/video/audio";
import { designFor, FIRST, PALETTES, rested } from "@/lib/video/classic/design";
import { dress, portrait } from "@/lib/video/classic/people";
import { isLand, placeNames, placeOf } from "@/lib/video/classic/places";
import { likeness, madeUpQuotes, memoryNote, openShapes, scriptProblems, SHAPES, twinOf, type Shape } from "@/lib/video/classic/shapes";
import { amounts } from "@/lib/video/classic/items";
import { FPS, reelProblems, timeline } from "@/lib/video/script";
import { TRACKS, trackOf } from "@/lib/video/tracks";
import type { ReelSpec } from "@/lib/db/schema";

const reel = (over: Partial<ReelSpec> = {}): ReelSpec => ({
  kind: "reel", style: "explainer", shape: "mystery", feel: "tense", presenter: "none", people: [], hook: "Poora sheher andhere mein kyun tha", hookIcon: "moon-stars", narrator: "female",
  scenes: [
    { icon: "map-pin", text: "Mumbai se signal aaya", voice: "female", show: { type: "map", items: ["Mumbai"], tone: "neutral" } },
    { icon: "lightning", text: "Grid ek jhatke mein baith gaya", voice: "female", show: { type: "giant", items: ["Grid fail"], tone: "bad" } },
  ],
  end: "Aur fan bhi ruk gaya", endIcon: "fire", endVoice: "female", ...over,
});
const other = reel({ shape: "countdown", hook: "Duniya ka sabse mehnga aam", scenes: [{ icon: "crown", text: "Japan mein lakhon ka bikta hai", voice: "female", show: { type: "photo", items: ["mango"], tone: "neutral" } }, { icon: "coins", text: "Kisaan ne camera lagaya", voice: "female" }], end: "Chor bhi ab connoisseur hai" });

describe("classic reels don't repeat", () => {
  it("rests the last four shapes and always leaves enough to choose from", () => {
    const names = Object.keys(SHAPES) as Shape[];
    const open = openShapes(names.map((shape) => reel({ shape })));
    expect(open).toEqual(names.slice(4));
    expect(openShapes([])).toHaveLength(names.length);
    expect(openShapes([reel({ shape: undefined })])).toHaveLength(names.length);
  });
  it("spots a reel that repeats another, and lets a different one through", () => {
    expect(twinOf(reel({ hook: "Poora sheher andhere mein kyun gaya" }), [other, reel()])?.hook).toBe(reel().hook);
    expect(twinOf(other, [reel()])).toBeNull();
    expect(likeness(reel(), reel())).toBeGreaterThan(likeness(reel(), other));
  });
  it("tells the writer what the last reels were", () => {
    expect(memoryNote([])).toBe("");
    expect(memoryNote([reel()])).toContain("[mystery; nobody; map, giant]");
  });
  it("gives twelve reels in a row twelve different designs, never the same twice running", () => {
    const made: ReelSpec[] = [];
    for (let i = 0; i < 12; i++) made.unshift(reel({ design: designFor(reel(), made, i) }));
    expect(new Set(made.map((r) => JSON.stringify(r.design))).size).toBe(12);
    made.slice(1).forEach((r, i) => {
      for (const k of ["palette", "backdrop", "captions", "titles", "opening", "track"] as const) expect(r.design![k], k).not.toBe(made[i].design![k]);
      expect(r.design!.opening).not.toBe(r.design!.ending);
    });
    expect(made.every((r) => PALETTES[r.design!.palette])).toBe(true);
  });
  it("picks what has rested longest", () => {
    expect(rested(["a", "b", "c"], ["a", "b", "c"], 1)).toBe("c");
    expect(rested(["a", "b", "c"], ["a", "c"], 1)).toBe("b");
  });
});

describe("classic pictures stay true", () => {
  it("only maps places it knows, and puts every one of them on or near land", () => {
    expect(placeOf("Bangalore")).toEqual(placeOf("Bengaluru"));
    expect(placeOf("Wakanda")).toBeNull();
    expect(placeOf("constructor")).toBeNull();
    for (const name of placeNames()) {
      if (name === "maldives") continue; // islands smaller than a dot
      const [lat, lon] = placeOf(name)!;
      const near = [-1, 0, 1].some((a) => [-1, 0, 1].some((b) => isLand(lat + a, lon + b)));
      expect(near, name).toBe(true);
    }
  });
  it("draws bars only from amounts of the same kind", () => {
    expect(amounts(["UPI: 85%", "Cards: 9%"])).toEqual([85, 9]);
    expect(amounts(["A: ₹2 crore", "B: ₹50 lakh"])).toEqual([2e7, 5e6]);
    expect(amounts(["A: 40%", "B: ₹50"])).toContain(null);
    expect(amounts(["A: lots", "B: 5%"])).toContain(null);
  });
  it("refuses a quote nobody said", () => {
    const quoting = (q: string) => reel({ scenes: [{ icon: "chats", text: "Usne kaha", voice: "male", show: { type: "quote", items: [q, "CEO"], tone: "neutral" } }] });
    expect(madeUpQuotes(quoting("We forgot to pay"), "He said: “We forgot to pay.”")).toEqual([]);
    expect(madeUpQuotes(quoting("We are sorry"), "He said: “We forgot to pay.”")).toEqual(["We are sorry"]);
  });
  it("sends back scripts that ignore their shape or ask for pictures that can't be drawn", () => {
    expect(scriptProblems(reel())).toEqual([]);
    expect(scriptProblems(reel({ shape: "myth" })).join()).toContain("split");
    expect(scriptProblems(reel({ shape: "countdown" })).join()).toContain("#1");
    const showing = (type: "map" | "bars", items: string[]) => scriptProblems(reel({ scenes: [{ icon: "moon-stars", text: "Yahan utra", voice: "male", show: { type, items, tone: "neutral" } }] })).join();
    expect(showing("map", ["Moon South Pole"])).toContain("can't be found on the map");
    expect(showing("bars", ["Continuous call", "No contact"])).toContain("amounts");
  });
  it("allows longer words only where they fit", () => {
    const with_ = (type: "timeline" | "cards", item: string) => reelProblems(reel({ scenes: [reel().scenes[0], { icon: "clock", text: "Dekho", voice: "male", show: { type, items: [item, item], tone: "neutral" } }] })).join();
    expect(with_("timeline", "2016: UPI is launched in India")).toBe("");
    expect(with_("cards", "2016: UPI is launched in India")).toContain("too long");
  });
});

describe("classic scripts and sound", () => {
  const person = { label: "Dadi", voice: "male" as const, age: "elder" as const, hair: "bun" as const, wears: "saree" as const, extra: "glasses" as const };
  const raw = (over: object) => ({ text: "c", selfReply: null, asset: { ...reel(), hookShot: null, endShot: null, hookAct: null, endAct: null, hookEmphasis: "", endEmphasis: "", endMood: "", scenes: [{ label: "Dadi", icon: "phone", text: "Kaun bola?", voice: "female", mood: "sharp", show: { type: "icon", items: [], tone: "neutral" }, title: null, emphasis: null, shot: null, act: null }], ...over } }) as unknown as Parameters<typeof toVariant>[0];
  const spec = (over: object) => toVariant(raw(over), "reel").asset as ReelSpec;
  it("casts only people who speak, in the voice of their lines", () => {
    expect(spec({ shape: "skit", presenter: "person", people: [person, { ...person, label: "Nobody" }] })).toMatchObject({ style: "skit", people: [{ label: "Dadi", voice: "female" }] });
  });
  it("shows nobody when a presenter wasn't described", () => {
    expect(spec({ shape: "day", presenter: "person", people: [] })).toMatchObject({ style: "explainer", presenter: "none", people: [] });
  });
  it("sends back a slideshow of icons", () => {
    const scene = { icon: "phone", text: "Bas aise hi", voice: "male" as const };
    expect(scriptProblems(reel({ scenes: [scene, scene, scene] })).join()).toContain("3 scenes show only an icon");
    expect(scriptProblems(reel({ scenes: [scene, { ...scene, text: "Poore ₹2,000 gaye" }] }))).toEqual([]);
  });
  it("draws every kind of person, and never two alike in one reel", () => {
    for (const hair of ["short", "spiky", "curly", "bald", "parted", "long", "bun", "ponytail"] as const) for (const wears of ["tshirt", "shirt", "kurta", "saree", "suit", "uniform", "hoodie"] as const) for (const extra of ["none", "glasses", "sunglasses", "moustache", "beard", "cap", "helmet", "turban", "headphones", "bindi"] as const) {
      const svg = portrait(dress({ ...person, hair, wears, extra }, 3), { x: 0, y: 0, scale: 1, t: 1, talk: 0.5, mood: "bad", gesture: 1 });
      expect(svg).not.toMatch(/NaN|undefined/);
    }
    for (let seed = 0; seed < 20; seed++) {
      const [a, b] = [0, 1].map((k) => dress(person, seed, k));
      expect([a.skin, a.cloth]).not.toEqual([b.skin, b.cloth]);
      expect(a.cloth).not.toBe(b.cloth);
    }
  });
  it("cuts on a whole frame in every track, and fills the reel exactly", () => {
    for (const track of Object.keys(TRACKS)) {
      const { stations, seconds, beat } = timeline(reel({ design: { ...FIRST, track } }));
      expect(beat * FPS, track).toBeCloseTo(Math.round(beat * FPS));
      for (const s of stations) expect(s.start / beat, track).toBeCloseTo(Math.round(s.start / beat));
      expect(soundtrack(stations, seconds, 3, [], trackOf(track)).length, track).toBe(44 + Math.ceil(seconds * 44_100) * 2);
    }
  });
});
