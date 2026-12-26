import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReelSpec, Variant } from "@/lib/db/schema";
import type { Direction } from "@/lib/video/pixel/board";

const llmObject = vi.fn();
vi.mock("@/lib/llm", async (real) => ({ ...(await real<object>()), llmObject: (...a: unknown[]) => llmObject(...a) }));
vi.mock("@/lib/assets/store", () => ({ storeFile: vi.fn(async (_: Uint8Array, name: string) => `https://blob/${name}`), storePng: vi.fn(async (_: Uint8Array, name: string) => `https://blob/${name}.png`) }));

const scene = (label: string, voice: "female" | "male", text: string, mood = "calm") => ({ label, voice, text, mood, icon: "x" });
const spec: ReelSpec = {
  kind: "reel", style: "skit", hook: "Sir, main resign kar rahi hoon.", hookIcon: "x", narrator: "female",
  scenes: [scene("Boss", "male", "Kya?! Kyun? Paise kam hain?", "shocked"), scene("Simran", "female", "Nahi sir... yahan ki chai buri hai.", "sad"), scene("Boss", "male", "Bas itni si baat? Chalo mere saath.")],
  end: "Toh kal se office yahin?", endIcon: "x", endVoice: "female",
};
const plan: Direction = {
  cast: ["simran", "boss"], apart: false, night: false, mood: "funny", walkIn: true, closing: "laugh", screen: null,
  beats: [
    { who: 0, act: "tell", feel: "sad", react: "shock", hit: 0.5, place: "office" }, { who: 1, act: "shock", feel: "shock", react: "sad", hit: 0.2, place: "office" }, { who: 0, act: "refuse", feel: "bored", react: "confused", hit: 0.3, place: "office" },
    { who: 1, act: "point", feel: "sly", react: "confused", hit: 0.3, place: "stall", card: "Agle din" }, { who: 0, act: "ask", feel: "sly", react: "laugh", hit: 0.7, place: "stall" },
  ],
};
const line = (o: object = {}) => ({ place: "office", act: "tell", feel: "warm", react: "joy", stress: "x", card: null, ...o });
beforeEach(() => llmObject.mockReset());
beforeAll(async () => {
  process.env.DATABASE_URL = "pglite:";
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const { db } = await import("@/lib/db");
  await migrate(db() as never, { migrationsFolder: "drizzle" });
}, 60_000);

describe("pixel cast", () => {
  it("gives a name the same face every time, and two people two faces", async () => {
    const { castOne } = await import("@/lib/video/pixel/cast");
    expect(castOne("Simran", "female")).toBe("simran");
    expect(castOne("Mummy", "female")).toBe("mummy");
    expect(castOne("Manager", "male")).toBe("boss");
    expect(castOne("Manager", "female")).toBe("naina");
    expect(castOne("Auto driver", "male")).toBe("bhaiya");
    expect(castOne("Priya", "female")).toBe(castOne("Priya", "female"));
    for (const a of ["Priya", "Neha", "Pooja"]) expect(castOne("Anjali", "female", castOne(a, "female"))).not.toBe(castOne(a, "female"));
  });
  it("puts the first speaker on the left and knows whose line each is", async () => {
    const { castPair } = await import("@/lib/video/pixel/direct");
    expect(castPair(spec)).toEqual({ cast: ["simran", "boss"], who: [0, 1, 0, 1, 0] });
    const girls = { ...spec, scenes: [scene("Riya", "female", "a"), scene("Naina", "female", "b")] };
    expect(castPair(girls)).toEqual({ cast: ["naina", "riya"], who: [0, 1, 0, 1] });
    expect(castPair({ ...spec, scenes: [scene("ChatGPT", "male", "a")] })).toBeNull();
    expect(castPair({ ...spec, scenes: spec.scenes.map((s) => ({ ...s, label: undefined })) })).toBeNull();
  });
});

describe("directing", () => {
  it("takes the model's plan and keeps it drawable", async () => {
    const { directPixels } = await import("@/lib/video/pixel/direct");
    llmObject.mockResolvedValueOnce({ apart: false, night: true, mood: "warm", walkIn: true, closing: "hug", screen: { app: "Bank", lines: ["₹0 left"] }, lines: [line({ act: "sip" }), line({ act: "call", stress: "Paise" }), line({ act: "phone" }), line({ place: "stall", act: "sip", card: "5 minute baad" }), line({ place: "stall", act: "sip", card: "Agle din" })] });
    const d = (await directPixels(spec))!;
    // No chai in the office, no call when they stand together, one phone, one cup.
    expect(d.beats.map((b) => b.act)).toEqual(["tell", "phone", "tell", "sip", "tell"]);
    expect(d.beats[3].card).toBe("5 minute baad");
    expect(d.beats[1].hit).toBeGreaterThan(0.2);
    expect(d.screen?.lines).toEqual(["₹0 left"]);
  });
  it("keeps two people on the phone in their own places", async () => {
    const { tidy } = await import("@/lib/video/pixel/direct");
    const d = tidy({ ...plan, apart: true, beats: plan.beats.map((b, i) => ({ ...b, act: "call", place: i === 0 ? "bedroom" : i === 1 ? "home" : "street" })) });
    expect(d.beats.map((b) => b.place)).toEqual(["bedroom", "home", "bedroom", "home", "bedroom"]);
    expect(d.beats.every((b) => b.act === "call" && !b.card)).toBe(true);
    expect(d.walkIn).toBe(false);
  });
  it("still has a plan when no model answers", async () => {
    const { directPixels } = await import("@/lib/video/pixel/direct");
    llmObject.mockRejectedValueOnce(new Error("busy"));
    const d = (await directPixels(spec))!;
    expect(d.beats).toHaveLength(5);
    expect(d.beats[1]).toMatchObject({ who: 1, feel: "shock", place: "office" });
    d.beats.forEach((b, i) => i && expect(b.act).not.toBe(d.beats[i - 1].act));
  });
});

describe("the storyboard", () => {
  it("fills the whole film with shots and says every line inside it", async () => {
    const { planShots } = await import("@/lib/video/pixel/board");
    const { ACTS } = await import("@/lib/video/pixel/acts");
    for (const closing of ["hug", "laugh", "leave", "stare"] as const) for (const apart of [false, true]) for (const act of ACTS) {
      const d = { ...plan, closing, apart, screen: { app: "Bank", lines: ["a"] }, beats: plan.beats.map((b, i) => (i === 2 ? { ...b, act } : b)) };
      const p = planShots(spec, d, [2, 1.4, 2.9, 2.6, 2]);
      p.shots.forEach((s, i) => expect(s.from).toBeCloseTo(i ? p.shots[i - 1].to : 0, 5));
      p.lines.forEach(([a, z], i) => { expect(z).toBeGreaterThan(a); if (i) expect(a).toBeGreaterThan(p.lines[i - 1][1]); });
      expect(p.lines.at(-1)![1]).toBeLessThan(p.seconds - 1);
      expect(p.seconds).toBeLessThan(45);
      expect(p.shots.at(-1)!.kind).toBe(apart && closing !== "hug" ? "stare" : closing);
    }
  });
  it("draws every act, feeling, place and ending without a broken number", async () => {
    const { makeFilm } = await import("@/lib/video/pixel/board");
    const { ACTS, FEELS } = await import("@/lib/video/pixel/acts");
    const { PLACE_NAMES } = await import("@/lib/video/pixel/places");
    const { WHO } = await import("@/lib/video/pixel/cast");
    for (let k = 0; k < ACTS.length; k++) {
      const place = PLACE_NAMES[k % PLACE_NAMES.length], d: Direction = { ...plan, cast: [WHO[k % WHO.length], WHO[(k + 3) % WHO.length]], apart: k % 3 === 0, closing: (["hug", "laugh", "leave", "stare"] as const)[k % 4], screen: { app: "Chat", lines: ["Haan", "Kal?"] }, beats: plan.beats.map((b, i) => ({ ...b, act: ACTS[(k + i) % ACTS.length], feel: FEELS[(k + i) % FEELS.length], react: FEELS[(k + i * 5) % FEELS.length], place: b.who && k % 3 === 0 ? "door" as const : place })) };
      const f = await makeFilm({ ...spec, part: { n: 1, of: 3 } }, d, null, { seed: k });
      for (const s of f.shots) for (const at of [0.02, 0.5, 0.97]) {
        const { svg, backs } = f.draw(Math.round((s.from + (s.to - s.from) * at) * 24), new Map());
        expect(svg).not.toMatch(/NaN|undefined|Infinity/);
        expect(backs.every((b) => Number.isFinite(b.z + b.cx + b.cy))).toBe(true);
      }
    }
  }, 60_000);
});

describe("a pixel draft", () => {
  const add = async (variant: Partial<Variant> = {}) => {
    const { db, schema } = await import("@/lib/db");
    return (await db().insert(schema.drafts).values({ kind: "manual", pillar: "x", format: "reel", look: "pixel", topic: "chai", status: "generating", variants: [{ text: "t", asset: spec, voice: null, ...variant }] }).returning())[0].id;
  };
  const load = async (id: number) => (await (await import("@/lib/actions/drafts")).getDraft(id))!.variants[0];
  it("is directed once and then drawn to a video with sound", async () => {
    const { directDraft, finishDraft, countShots } = await import("@/lib/content/pipeline");
    llmObject.mockResolvedValueOnce({ apart: false, night: false, mood: "funny", walkIn: false, closing: "stare", screen: null, lines: [line(), line({ act: "shock" }), line(), line({ act: "point" }), line({ act: "me" })] });
    const id = await add({ asset: { ...spec, scenes: spec.scenes.map((s) => ({ ...s, text: "Haan ji." })), hook: "Suno.", end: "Bas." } });
    await directDraft(id);
    await directDraft(id);
    expect(llmObject).toHaveBeenCalledTimes(1);
    expect((await load(id)).pixel?.cast).toEqual(["simran", "boss"]);
    vi.stubEnv("AGNES_API_KEY", "k");
    expect(await countShots(id)).toBe(0); // no AI clips for it
    vi.unstubAllEnvs();
    await finishDraft(id);
    const v = await load(id);
    expect(v.problems ?? []).toEqual([]);
    expect(v.videoUrl).toBe(`https://blob/reel-${id}.mp4`);
  }, 90_000);
});

describe("midnight drama", () => {
  const line3 = (who: 0 | 1, act: Direction["beats"][number]["act"]) => ({ who, act, feel: "sad" as const, react: "shock" as const, hit: 0.4, place: "studio" as const });
  const ex: ReelSpec = { ...spec, hook: "Ek naam mitana hai.", narrator: "male", scenes: [scene("Rhea", "female", "Ex ka naam?"), scene("Vikram", "male", "Bas mita do.")], end: "Peeche mudke usi ko bolo.", endVoice: "female" };
  const dir: Direction = { cast: ["vikram", "rhea"], apart: false, night: true, mood: "tense", walkIn: true, closing: "enter", guest: "zoya", arm: { line: 1, who: 0, text: "Zoya" }, screen: null, beats: [line3(0, "tell"), line3(1, "point"), line3(0, "me"), line3(1, "ask")] };
  it("casts them only when a script names them", async () => {
    const { castOne } = await import("@/lib/video/pixel/cast");
    expect([castOne("Zoya", "female"), castOne("Rhea", "female"), castOne("Vikram", "male")]).toEqual(["zoya", "rhea", "vikram"]);
    for (const n of ["Priya", "Neha", "Pooja", "Anjali", "Rohan", "Amit"]) for (const v of ["female", "male"] as const) expect(["zoya", "rhea", "vikram"]).not.toContain(castOne(n, v));
  });
  it("shows the name on the arm before the line, and brings the third one in at the end", async () => {
    const { planShots, makeFilm } = await import("@/lib/video/pixel/board");
    const p = planShots(ex, dir), arm = p.shots.find((s) => s.kind === "arm")!;
    expect(p.lines[1][0]).toBeGreaterThanOrEqual(arm.to);
    expect(p.shots.slice(-2).map((s) => s.kind)).toEqual(["enter", "guest"]);
    for (let i = 1; i < p.shots.length; i++) expect(p.shots[i].from).toBeCloseTo(p.shots[i - 1].to, 5);
    expect(planShots(ex, { ...dir, guest: undefined }).shots.at(-1)!.kind).toBe("stare");
    const f = await makeFilm(ex, dir, null, { seed: 1 });
    for (const s of f.shots) expect(f.draw(Math.round(((s.from + s.to) / 2) * 24), new Map()).svg).not.toMatch(/NaN|undefined/);
  });
  it("plays an almost-kiss that a phone call breaks, with a letter and a locked door before it", async () => {
    const { planShots, makeFilm } = await import("@/lib/video/pixel/board");
    const two: Direction = { ...dir, cast: ["zoya", "vikram"], walkIn: false, closing: "almost", guest: undefined, arm: undefined, intro: { who: "rhea", card: "Baat karo" }, letter: { line: 1, text: ["Zoya,", "Mujhe bheja gaya."] }, near: 2, caller: "Fiancé" };
    const p = planShots(ex, two), kinds = p.shots.map((s) => s.kind);
    expect(kinds[0]).toBe("intro");
    expect(kinds.slice(-5)).toEqual(["near", "near", "almost", "call", "stare"]);
    expect(p.lines[1][0]).toBeGreaterThanOrEqual(p.shots.find((s) => s.kind === "letter")!.to);
    for (let i = 1; i < p.shots.length; i++) expect(p.shots[i].from).toBeCloseTo(p.shots[i - 1].to, 5);
    const f = await makeFilm(ex, two, null, { seed: 1 });
    for (const s of f.shots) for (const k of [0.1, 0.5, 0.9]) expect(f.draw(Math.round((s.from + (s.to - s.from) * k) * 24), new Map()).svg).not.toMatch(/NaN|undefined/);
  });
});
