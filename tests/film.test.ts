import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReelSpec, Variant } from "@/lib/db/schema";

const llmObject = vi.fn();
vi.mock("@/lib/llm", async (original) => ({ ...(await original<object>()), llmObject }));
vi.mock("@/lib/llm/mock", async (original) => ({ ...(await original<object>()), isMock: () => false }));
const studio = { canShoot: vi.fn(() => true), startFilm: vi.fn(async (job: Record<string, unknown>) => (job ? "fc-1" : "")), checkFilm: vi.fn() };
vi.mock("@/lib/video/studio", () => ({ ...studio, FILM_COST: 1.3 }));
const storeFile = vi.fn(async (_: Uint8Array, name: string) => `https://blob/${name}`);
vi.mock("@/lib/assets/store", () => ({ storeFile, storePng: storeFile }));

const story: ReelSpec = {
  kind: "reel", style: "story", hook: "Kabir! Mera pizza kisne khaya?", hookIcon: "x", narrator: "female", hookShot: "Riya points at Kabir",
  scenes: [
    { label: "Kabir", icon: "x", text: "Main toh diet pe hoon!", voice: "male", mood: "nervous", shot: "Kabir waves no" },
    { label: "Riya", icon: "x", text: "Toh yeh photo kiski hai?", voice: "female", mood: "sly", shot: "Riya holds up her phone", act: "show-phone" },
  ],
  end: "Mummy ko mat batana!", endIcon: "x", endVoice: "male", endShot: "Kabir begs", endMood: "desperate",
};
const line = (act: string, stress = "") => ({ act, feel: "joy", react: "ohno", stress });

beforeAll(async () => {
  process.env.DATABASE_URL = "pglite:";
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const { db } = await import("@/lib/db");
  await migrate(db() as never, { migrationsFolder: "drizzle" });
}, 30_000);
beforeEach(() => { llmObject.mockReset(); studio.startFilm.mockClear(); studio.checkFilm.mockReset(); });
afterEach(() => vi.unstubAllEnvs());

describe("casting", () => {
  it("gives a name the same face every time, and refuses what the cast can't play", async () => {
    const { castFilm } = await import("@/lib/video/direction");
    expect(castFilm(story)).toEqual({ mummy: "riya", son: "kabir" });
    const as = (her: string, him: string) => castFilm({ ...story, scenes: [{ ...story.scenes[0], label: him }, { ...story.scenes[1], label: her }] });
    expect(as("Mummy", "Me")).toEqual({ mummy: "mummy_fair", son: "aarav" });
    expect(as("Pooja", "Rohit")).toEqual(as("Pooja", "Rohit"));
    expect(as("Mummy", "AI")).toBeNull();
    expect(as("Mummy", "Papa")).toBeNull();
    expect(castFilm({ ...story, scenes: story.scenes.map((s) => ({ ...s, voice: "female" as const })) })).toBeNull();
  });
});

describe("directing", () => {
  it("puts each gesture on its word and keeps one phone in the scene", async () => {
    const { direct } = await import("@/lib/video/direction");
    llmObject.mockResolvedValue({ lines: [line("accuse", "pizza"), line("refuse", "nowhere"), line("show-phone", "photo"), line("show-phone")], screen: { app: "Gallery", lines: ["Kabir + pizza"] } });
    const d = (await direct(story))!;
    expect(d.beats.map((b) => b.who)).toEqual(["mummy", "son", "mummy", "son"]);
    expect(d.beats.map((b) => b.act)).toEqual(["accuse", "refuse", "show-phone", "tell"]);
    expect(d.beats[0].hit).toBeGreaterThan(0.3);
    expect(d.beats[1].hit).toBe(0.45);
    expect(d.screens).toEqual({ mummy: { app: "Gallery", lines: ["Kabir + pizza"] } });
  });
  it("acts from the script alone when no model answers properly", async () => {
    const { direct } = await import("@/lib/video/direction");
    llmObject.mockResolvedValue({ lines: [line("tell")], screen: null });
    const d = (await direct(story))!;
    expect(d.beats).toHaveLength(4);
    expect(d.beats[1].feel).toBe("panic");
    expect(d.beats[2].act).toBe("show-phone");
    expect(d.beats[3].act).toBe("plead");
    expect(d.screens.mummy?.lines.length).toBe(1);
  });
});

describe("words over the film", () => {
  it("carries the characters' credit and the next part, and moves captions below a phone", async () => {
    const { overlays } = await import("@/lib/video/film");
    const film = { frames: 240, lines: [[0.3, 2], [2.3, 4], [4.3, 6], [6.5, 8.4]] as [number, number][], views: [[0, "two", null], [4.2, "phone", "mummy"], [6.4, "mid", "son"]] as [number, string, "mummy" | "son" | null][] };
    const all = await overlays({ ...story, part: { n: 1, of: 3 } }, film);
    expect(all[0].frame).toBe(0);
    expect(all.every((o, i) => !i || o.frame > all[i - 1].frame)).toBe(true);
    const at = (t: number) => all.findLast((o) => o.frame <= t * 24)!.svg;
    expect(at(1)).toContain("translate(540 1400)");
    expect(at(5)).toContain("translate(540 1660)");
    expect(at(9.5).length).toBeGreaterThan(at(6.45).length);
    expect(at(9.5)).toContain('opacity="0.85"');
  });
});

describe("filming a draft", () => {
  const add = async (variant: Partial<Variant> = {}) => {
    const { db, schema } = await import("@/lib/db");
    return (await db().insert(schema.drafts).values({ kind: "manual", pillar: "x", format: "series", look: "film", topic: "pizza", status: "generating", variants: [{ text: "t", asset: story, voice: null, ...variant }] }).returning())[0].id;
  };
  const load = async (id: number) => {
    const { getDraft } = await import("@/lib/actions/drafts");
    return (await getDraft(id))!.variants[0];
  };
  const done = { state: "done", film: { video: new Uint8Array(3), voice: new Uint8Array(3), lines: [[0, 1], [1, 2], [2, 3], [3, 5]], views: [], frames: 150, cost: 1.1, notes: [] } };

  it("asks for a film, waits, and keeps what comes back", async () => {
    const { shootFilm, collectFilm, countShots } = await import("@/lib/content/pipeline");
    llmObject.mockResolvedValueOnce({ lines: [line("accuse"), line("refuse"), line("show-phone"), line("knock", "Mummy")], screen: null }).mockResolvedValue({ spoken: ["एक दो तीन चार पाँच", "एक दो तीन चार पाँच", "एक दो तीन चार पाँच", "एक दो तीन चार"] });
    const id = await add();
    const order = (await shootFilm(id))!;
    expect(order).toMatchObject({ id: "fc-1", knock: { line: 3 } });
    const job = studio.startFilm.mock.calls[0][0] as { said: string[]; wavs?: unknown; pictures: Record<string, Uint8Array> };
    expect(job.said).toHaveLength(4);
    expect(job.wavs).toBeUndefined();
    expect(job.pictures.mummy.length).toBeGreaterThan(1000);
    studio.checkFilm.mockResolvedValueOnce({ state: "pending" });
    expect(await collectFilm(id, order)).toBe(false);
    studio.checkFilm.mockResolvedValueOnce(done);
    expect(await collectFilm(id, order)).toBe(true);
    const v = await load(id);
    expect(v.film).toMatchObject({ cost: 1.1, videoUrl: `https://blob/film-${id}.mp4` });
    expect(v.film!.knock).toBeCloseTo(3.2);
    vi.stubEnv("AGNES_API_KEY", "k");
    expect(await countShots(id)).toBe(0); // never filmed a second way
  });
  it("leaves the story to the other ways of telling it when the studio fails", async () => {
    const { collectFilm, shootFilm } = await import("@/lib/content/pipeline");
    const id = await add();
    studio.checkFilm.mockResolvedValueOnce({ state: "failed", why: "no credit" });
    expect(await collectFilm(id, { id: "fc-2", knock: null })).toBe(true);
    expect((await load(id)).film).toBeNull();
    expect(await shootFilm(id)).toBeNull();
  });
  it("films only the look it was asked for, single reels too", async () => {
    const { shootFilm } = await import("@/lib/content/pipeline");
    const { db, schema } = await import("@/lib/db");
    llmObject.mockResolvedValue({ spoken: [] });
    const reel = async (look: "classic" | "film") => (await db().insert(schema.drafts).values({ kind: "manual", pillar: "x", format: "reel", look, topic: "pizza", status: "generating", variants: [{ text: "t", asset: { ...story, style: "skit" }, voice: null }] }).returning())[0].id;
    expect(await shootFilm(await reel("classic"))).toBeNull();
    expect(await shootFilm(await reel("film"))).toMatchObject({ id: "fc-1" });
  });
  it("stops at the monthly budget", async () => {
    const { shootFilm } = await import("@/lib/content/pipeline");
    vi.stubEnv("FILM_BUDGET", "2");
    expect(await shootFilm(await add())).toBeNull(); // $1.10 is spent above, and another would go past $2
    expect(studio.startFilm).not.toHaveBeenCalled();
  });
});
