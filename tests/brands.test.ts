import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReelSpec } from "@/lib/db/schema";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { BRAND_DEFAULTS, BRAND_THEMES } from "@/lib/brands";

vi.mock("workflow/api", () => ({ start: vi.fn(async () => ({ runId: "r" })), resumeHook: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: "ok" }) }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth", async (real) => ({ ...(await real<object>()), verifySession: async () => true }));
vi.mock("@/workflows/daily-post", () => ({ dailyPost: () => {} }));
vi.mock("@/workflows/replies", () => ({ replySuggestions: () => {} }));

vi.setConfig({ testTimeout: 20_000 }); // the first one loads the whole app

type Ch = { id: string; name: string; service: string; isDisconnected: boolean };
const ch = (id: string, service: string): Ch => ({ id, name: id, service, isDisconnected: false });
/** Buffer accounts by key, and every post that was created. */
let buffer: Record<string, Ch[]> = {};
let created: { key: string; channelId: string; input: Record<string, unknown> }[] = [];
let failOn: string[] = [];

beforeAll(async () => {
  process.env.DATABASE_URL = "pglite:";
  process.env.LLM_MOCK = "1";
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const { db } = await import("@/lib/db");
  await migrate(db() as never, { migrationsFolder: "drizzle" });
}, 60_000);

beforeEach(async () => {
  for (const k of ["DRY_RUN", "PUBLISHER", "BUFFER_API_KEY_COMEDY", "BUFFER_THREADS_CHANNEL_ID", "TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID"]) delete process.env[k];
  process.env.BUFFER_API_KEY = "main";
  process.env.BUFFER_CHANNEL_ID = "x-main";
  buffer = { main: [ch("x-main", "twitter"), ch("th-main", "threads")] };
  created = [];
  failOn = [];
  const { db, schema } = await import("@/lib/db");
  await db().delete(schema.settings);
  await db().delete(schema.postSlots);
  vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
    const key = String((init?.headers as Record<string, string>)?.Authorization).replace("Bearer ", "");
    const { query, variables } = JSON.parse(String(init?.body ?? "{}"));
    if (query?.includes("organizations")) return Response.json({ data: { account: { organizations: [{ id: "o" }] } } });
    if (query?.includes("channels(")) return Response.json({ data: { channels: buffer[key] ?? [] } });
    if (query?.includes("createPost")) {
      const id = variables.input.channelId as string;
      if (failOn.includes(id)) return Response.json({ data: { createPost: { __typename: "InvalidInputError", message: "no" } } });
      created.push({ key, channelId: id, input: variables.input });
      const externalLink = id.startsWith("x-") ? "https://x.com/me/status/123" : `https://www.instagram.com/reel/${id}`;
      return Response.json({ data: { createPost: { __typename: "PostActionSuccess", post: { id: `p-${id}`, status: "sent", externalLink, error: null } } } });
    }
    return new Response("{}", { status: 500 });
  });
});

const spec: ReelSpec = { kind: "reel", style: "skit", hook: "a", hookIcon: "x", narrator: "female", scenes: [], end: "b", endIcon: "x", endVoice: "male" };
const draft = async (brand: "tech" | "comedy", text = "Mummy vs AC") => {
  const { db, schema } = await import("@/lib/db");
  return (await db().insert(schema.drafts).values({ brand, status: "pending", format: "reel", variants: [{ text, asset: spec, assetUrl: "https://b/p.png", videoUrl: "https://b/v.mp4" }] }).returning())[0].id;
};
const setComedy = async (o: object) => (await import("@/lib/settings")).setSetting("brands", { comedy: { ...BRAND_DEFAULTS, ...o } });

describe("where posts go", () => {
  it("sends another account's reel only to its own channels", async () => {
    buffer.main.push(ch("ig-comedy", "instagram"), ch("th-comedy", "threads"));
    await setComedy({ channels: { threads: "th-comedy", instagram: "ig-comedy" } });
    const { publishDraft } = await import("@/lib/actions/drafts");
    const id = await publishDraft(await draft("comedy"));
    expect(created.map((c) => c.channelId)).toEqual(["th-comedy", "ig-comedy"]);
    const { db, schema } = await import("@/lib/db");
    const p = (await db().select().from(schema.posts)).find((x) => x.id === id)!;
    expect(p).toMatchObject({ brand: "comedy", tweetId: null, externalId: "p-th-comedy", link: "https://www.instagram.com/reel/th-comedy" });
  });
  it("sends the main account's posts only to the main channels", async () => {
    buffer.main.push(ch("th-comedy", "threads"));
    await setComedy({ on: true, channels: { threads: "th-comedy" } });
    const { publishDraft } = await import("@/lib/actions/drafts");
    await publishDraft(await draft("tech"));
    expect(created.map((c) => c.channelId)).toEqual(["x-main", "th-main"]);
  });
  it("limits a draft to the chosen channels and supports resetting defaults", async () => {
    const { setDestinations, publishDraft } = await import("@/lib/actions/drafts");
    const id = await draft("tech");
    expect(await setDestinations(id, ["threads"])).toBe("Destinations saved.");
    await publishDraft(id);
    expect(created.map(c => c.channelId)).toEqual(["th-main"]);
    const next = await draft("tech");
    await setDestinations(next, ["twitter"]);
    await setDestinations(next, null);
    await publishDraft(next);
    expect(created.map(c => c.channelId)).toEqual(["th-main", "x-main", "th-main"]);
  });
  it("never sends a comedy draft to a main channel", async () => {
    buffer.main.push(ch("ig-comedy", "instagram"));
    await setComedy({ channels: { instagram: "ig-comedy" } });
    const { setDestinations, publishDraft } = await import("@/lib/actions/drafts");
    const id = await draft("comedy");
    expect(await setDestinations(id, ["threads"])).toContain("connected channels");
    await setDestinations(id, ["instagram"]);
    await publishDraft(id);
    expect(created.map(c => c.channelId)).toEqual(["ig-comedy"]);
  });
  it("remembers the main Threads channel, so connecting another one later changes nothing", async () => {
    const { bufferThreadsChannelId } = await import("@/lib/publisher/buffer");
    expect(await bufferThreadsChannelId()).toBe("th-main");
    buffer.main.unshift(ch("th-new", "threads"));
    expect(await bufferThreadsChannelId()).toBe("th-main");
  });
  it("posts to no Threads at all rather than guess between two", async () => {
    buffer.main.unshift(ch("th-new", "threads"));
    const { crossPostToThreads } = await import("@/lib/publisher");
    expect(await crossPostToThreads({ text: "x" })).toMatchObject({ status: "failed", why: expect.stringContaining("several Threads channels") });
    expect(created).toEqual([]);
  });
  it("won't post for an account that isn't connected, and keeps the draft", async () => {
    const { decide, publishDraft, getDraft } = await import("@/lib/actions/drafts");
    const id = await draft("comedy");
    expect(await decide(id, { action: "approve", now: true })).toContain("isn't connected yet");
    await expect(publishDraft(id)).rejects.toThrow("isn't connected yet");
    expect((await getDraft(id))!.status).toBe("pending");
    expect(created).toEqual([]);
  });
  it("never uses a main channel for another account, even if it was saved as one", async () => {
    await setComedy({ on: true, channels: { twitter: "x-main" } });
    const { publishDraft } = await import("@/lib/actions/drafts");
    await expect(publishDraft(await draft("comedy"))).rejects.toThrow("isn't connected yet");
    expect(created).toEqual([]);
  });
  it("can use a second Buffer account", async () => {
    process.env.BUFFER_API_KEY_COMEDY = "second";
    buffer.second = [ch("x-comedy", "twitter")];
    await setComedy({ channels: { twitter: "x-comedy" } });
    const { publishDraft } = await import("@/lib/actions/drafts");
    await publishDraft(await draft("comedy"));
    expect(created).toMatchObject([{ key: "second", channelId: "x-comedy" }]);
  });
  it("counts as posted once the first network has it, even if the next one fails", async () => {
    await setComedy({ channels: { threads: "th-c", instagram: "ig-c" } });
    failOn = ["ig-c"];
    const { publishDraft, getDraft } = await import("@/lib/actions/drafts");
    const id = await draft("comedy");
    expect(await publishDraft(id)).toBeTruthy();
    expect((await getDraft(id))!.status).toBe("posted");
    await publishDraft(id);
    expect(created.map((c) => c.channelId)).toEqual(["th-c"]);
  });
});

describe("the day's plan", () => {
  const now = new Date("2026-12-28T00:10:00Z"); // 05:40 IST
  it("gives another account reels of its own, away from the main one's times", async () => {
    const { planDay } = await import("@/lib/growth/times");
    const s = { ...DEFAULT_SETTINGS, brands: { comedy: { ...BRAND_DEFAULTS, on: true, channels: { threads: "t" } } } };
    const main = await planDay(s, now), side = await planDay(s, now, "comedy");
    expect(main).toHaveLength(3);
    expect(side).toHaveLength(3);
    expect(side[0]).toMatchObject({ brand: "comedy", role: "reel" });
    for (const m of main) expect(Math.abs(m.slotAt.getTime() - side[0].slotAt.getTime())).toBeGreaterThanOrEqual(45 * 6e4);
    expect(await planDay(s, now)).toHaveLength(3);
    expect(await planDay(s, now, "comedy")).toHaveLength(3);
  });
  it("leaves it out while it's off or not connected", async () => {
    const { planDay } = await import("@/lib/growth/times");
    for (const c of [{ on: false, channels: { threads: "t" } }, { on: true, channels: {} }]) expect(await planDay({ ...DEFAULT_SETTINGS, brands: { comedy: { ...BRAND_DEFAULTS, ...c } } }, now, "comedy")).toEqual([]);
  });
});

describe("what it writes about", () => {
  it("is fiction in the account's own style, with nothing looked up", async () => {
    const { planTopic, researchDraft } = await import("@/lib/content/pipeline");
    const { getDraft } = await import("@/lib/actions/drafts");
    const plan = await planTopic({ role: "reel", brand: "comedy" });
    expect(plan).toMatchObject({ brand: "comedy", format: "reel", research: false, trendId: null });
    expect(BRAND_THEMES.comedy).toContain(plan.topic);
    expect(await getDraft(await researchDraft(plan))).toMatchObject({ brand: "comedy", look: "pixel", personal: false });
    expect((await planTopic({ brand: "comedy", format: "series", forceTopic: "udhaar" })).format).toBe("series");
  });
});

describe("the stand-in writer", () => {
  it("writes reels in the shape the real ones have to", async () => {
    const { mockObject } = await import("@/lib/llm/mock");
    const { variantsSchema } = await import("@/lib/content/draft");
    for (const f of ["reel", "series", "meme", "thread", "take"]) expect(variantsSchema.safeParse(mockObject("", `FORMAT: ${f}\ngenuinely different variants`)).error?.message).toBeUndefined();
  });
});

describe("the accounts page", () => {
  const save = async (o: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(o)) f.set(k, v);
    return (await import("@/app/(dashboard)/actions")).saveBrand("", f);
  };
  it("saves a channel once, and never one of the main account's", async () => {
    buffer.main.push(ch("ig-c", "instagram"));
    expect(await save({ brand: "comedy", twitter: "x-main" })).toContain("belongs to");
    expect(await save({ brand: "comedy", on: "on" })).toContain("pick at least one channel");
    expect(await save({ brand: "comedy", instagram: "th-main" })).toContain("isn't connected");
    expect(await save({ brand: "comedy", instagram: "ig-c", on: "on", look: "classic", handle: "@gharkichai", times: "13:00 06:00" })).toContain("Saved");
    const { getSettings } = await import("@/lib/settings");
    expect((await getSettings()).brands.comedy).toEqual({ on: true, perDay: 3, times: ["13:00"], look: "pixel", handle: "gharkichai", channels: { instagram: "ig-c" } });
    expect(await save({ brand: "tech", instagram: "ig-c" })).toContain("another account");
  });
  it("won't hand over the main Threads channel, and asks when it can't tell which that is", async () => {
    expect(await save({ brand: "comedy", threads: "th-main" })).toContain("belongs to");
    const { setSetting, getSettings } = await import("@/lib/settings");
    await setSetting("mainChannels", {});
    buffer.main.push(ch("th-c", "threads"));
    expect(await save({ brand: "comedy", threads: "th-c" })).toContain("First choose which channel");
    expect(await save({ brand: "tech", threads: "th-main" })).toBe("Saved.");
    expect(await save({ brand: "comedy", threads: "th-c" })).toBe("Saved.");
    expect((await getSettings()).brands.comedy?.channels).toEqual({ threads: "th-c" });
  });
});
