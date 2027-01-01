import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { ReelSpec, Variant } from "@/lib/db/schema";

const writeVariants = vi.fn();
vi.mock("@/lib/content/draft", async (original) => ({ ...(await original<object>()), writeVariants }));

const story: ReelSpec = {
  kind: "reel", style: "story", hook: "Mummy ko mera phone mil gaya", hookIcon: "device-mobile", host: "phone", narrator: "male", hookShot: "Mummy picks up the phone",
  scenes: [{ label: "Mummy", icon: "key", text: "Yeh Priya kaun hai?", voice: "female", shot: "Mummy points at the son" }, { label: "Me", icon: "robot", text: "Mummy, woh toh AI hai", voice: "male", shot: "The son backs away" }],
  end: "Toh AI ne ghar kyun bulaya?", endIcon: "house", endVoice: "female", endShot: "Mummy turns to the door",
};
const reply = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("asking for AI shots", () => {
  it("sends the first frame and a length the service accepts", async () => {
    vi.stubEnv("AGNES_API_KEY", "k");
    const fetch = reply(200, { video_id: "v1" });
    vi.stubGlobal("fetch", fetch);
    const { startClip } = await import("@/lib/video/agnes");
    expect(await startClip({ prompt: "p", seconds: 2.5, frame: "https://b/f.jpg" })).toBe("v1");
    const body = JSON.parse((fetch.mock.calls[0] as unknown as [string, { body: string }])[1].body);
    expect(body).toMatchObject({ mode: "keyframe", seconds: "4", first_frame: "https://b/f.jpg" });
    expect(body).not.toHaveProperty("aspect_ratio");
  });
  it("tells a full queue from a refusal", async () => {
    vi.stubEnv("AGNES_API_KEY", "test");
    const { startClip, checkClip } = await import("@/lib/video/agnes");
    vi.stubGlobal("fetch", reply(503, { code: "video_queue_full" }));
    expect(await startClip({ prompt: "p", seconds: 5, frame: "f" })).toBeNull();
    expect(await checkClip("v")).toEqual({ state: "pending" });
    vi.stubGlobal("fetch", reply(400, { message: "bad" }));
    await expect(startClip({ prompt: "p", seconds: 5, frame: "f" })).rejects.toThrow("400");
    vi.stubGlobal("fetch", reply(200, { status: "completed", url: "https://c/v.mp4" }));
    expect(await checkClip("v")).toEqual({ state: "done", url: "https://c/v.mp4" });
    vi.stubGlobal("fetch", reply(200, { status: "failed" }));
    expect((await checkClip("v")).state).toBe("failed");
  });
  it("plans a shot for the opening, every scene and the ending", async () => {
    const { shotList } = await import("@/lib/video/shots");
    const shots = shotList(story);
    expect(shots).toHaveLength(4);
    expect(shots[0].prompt).toContain("Mummy picks up the phone");
    expect(shots.map((s) => s.speaker)).toEqual([0, 0, 1, 0]);
    expect(shots[2].prompt).toContain("Me is the one talking");
  });
});

describe("a story's script", () => {
  it("needs something to see in every scene", async () => {
    const { reelProblems } = await import("@/lib/video/script");
    expect(reelProblems(story)).toEqual([]);
    expect(reelProblems({ ...story, endShot: undefined }).join()).toContain("shot");
  });
});

describe("parts", () => {
  beforeAll(async () => {
    process.env.DATABASE_URL = "pglite:";
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    const { db } = await import("@/lib/db");
    await migrate(db() as never, { migrationsFolder: "drizzle" });
    await import("@/lib/content/pipeline");
  }, 30_000);
  it("carries on from the parts that were kept, and starts again after the last one", async () => {
    const { db, schema } = await import("@/lib/db");
    const { writeDraft, unfinishedStory } = await import("@/lib/content/pipeline");
    writeVariants.mockResolvedValue([{ text: "x", asset: story }]);
    const add = async (status: string, n?: number, topic = "lost phone") => (await db().insert(schema.drafts).values({ kind: "manual", pillar: "x", format: "series", topic, status, variants: n ? [{ text: "t", asset: { ...story, hook: `opening ${n}`, part: { n, of: 3 } } } as Variant] : [] }).returning())[0].id;
    const note = async () => { await writeDraft(await add("generating")); return writeVariants.mock.calls.at(-1)![0].now as string; };
    expect(await unfinishedStory()).toBeNull();
    expect(await note()).toContain("PART 1 OF 3");
    await add("posted", 1);
    await add("skipped", 2);
    await add("posted", 1, "another story");
    const second = await note();
    expect(second).toContain("PART 2 OF 3");
    expect(second).toContain("opening 1");
    expect(second).not.toContain("opening 2");
    expect(await unfinishedStory()).toEqual({ topic: "another story", next: 2, look: "pixel", brand: "tech" });
    await add("posted", 2);
    expect(await note()).toContain("PART 3 OF 3");
    await add("posted", 3);
    expect(await unfinishedStory()).toBeNull();
    expect(await note()).toContain("PART 1 OF 3");
  });
});
