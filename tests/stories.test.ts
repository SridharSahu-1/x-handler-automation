import { describe, it, expect, beforeAll, vi, afterEach } from "vitest";
import { sameStory, coverage } from "@/lib/trends/stories";
import { rightNow } from "@/lib/content/prompts";
import { topStory, MUST_COVER, DESI_PILLAR } from "@/lib/trends";

vi.mock("workflow/api", () => ({ start: vi.fn(), resumeHook: vi.fn() }));

beforeAll(async () => {
  process.env.DATABASE_URL = "pglite:";
  process.env.LLM_MOCK = "1";
  const { db } = await import("@/lib/db");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  await migrate(db() as never, { migrationsFolder: "./drizzle" });
}, 60_000);
afterEach(() => vi.unstubAllGlobals());

describe("same story", () => {
  it("matches one story across outlets", () => {
    expect(sameStory("Govt Puts Brakes On UPI Merchant Charges; No Start Date Yet On MDR", "UPI MDR rollout remains on hold; merchant charges have no fresh date")).toBe(true);
    expect(sameStory("Apple Releases Emergency iPhone Security Update After Zero-Day Exploited", "Apple patches iPhone zero-day exploited in attacks with emergency update")).toBe(true);
  });
  it("keeps different stories about the same company apart", () => {
    expect(sameStory("Infosys employees face prolonged bench periods", "Infosys wins $2B cloud deal with German bank")).toBe(false);
    expect(sameStory("GLM-5.4 Weights Released", "Baldur's Gate II")).toBe(false);
  });
  it("counts how many sources carry a story", () => {
    const n = coverage([
      { source: "hn", title: "Cloudflare outage takes down half the web" },
      { source: "techmeme", title: "Cloudflare outage hits thousands of sites across the web" },
      { source: "hn", title: "Show HN: a tiny Lisp" },
    ]);
    expect(n).toEqual([2, 2, 1]);
  });
});

describe("important stories", () => {
  const t = (title: string, importance: number, pillar: string | null, score = 0.5, source = "techmeme") => ({ source, title, importance, pillar, score });
  it("takes the most important tech story, not the best-scored niche one", () => {
    const picked = topStory([t("niche lib", 3, "Web", 0.95), t("big outage", 9, "News", 0.6), t("film trailer", 10, DESI_PILLAR), t("#SomeHashtag", 10, "News", 0.9, "x")]);
    expect(picked?.title).toBe("big outage");
    expect(topStory([t("niche lib", 3, "Web")], MUST_COVER)).toBeNull();
  });

  it("the news slot covers the big story even when the learner prefers another pillar", async () => {
    const { db, schema } = await import("@/lib/db");
    const { setSetting } = await import("@/lib/settings");
    const { planTopic } = await import("@/lib/content/pipeline");
    await setSetting("bandit", { "Web & TypeScript craft|list": { a: 500, b: 2 } });
    await db().insert(schema.trends).values([
      { source: "hn", title: "A tiny CSS trick for grids", url: "https://a.example/1", pillar: "Web & TypeScript craft", score: 0.99, importance: 3 },
      { source: "techmeme", title: "Massive Cloudflare outage takes down UPI apps", url: "https://a.example/2", pillar: "Dev news takes", score: 0.6, importance: 9 },
    ]);
    const plan = await planTopic({ role: "news" });
    expect(plan.topic).toContain("Cloudflare outage");
    expect(plan.format).toBe("news");
  });

  it("refreshes a story that comes back instead of offering it again", async () => {
    const { db, schema } = await import("@/lib/db");
    const { saveTrends, recentUnusedTrends } = await import("@/lib/trends");
    const before = (await db().select().from(schema.trends)).length;
    await saveTrends([{ source: "news-tech", title: "Massive Cloudflare outage takes down UPI apps across India", url: "https://b.example/9", pillar: "Dev news takes", score: 0.9, importance: 10 }]);
    expect((await db().select().from(schema.trends)).length).toBe(before);
    expect((await recentUnusedTrends(20)).some((x) => x.title.includes("Cloudflare"))).toBe(false); // used by the test above
  });
});

describe("up-to-date humour", () => {
  it("tells the writer the date and what people are talking about", () => {
    const n = rightNow(["King advance booking crosses Rs 55 crore"], "Asia/Kolkata", new Date("2026-12-23T20:00:00Z"));
    expect(n).toContain("24 December 2026"); // already tomorrow in India
    expect(n).toContain("King advance booking");
  });

  it("reads Techmeme and Google News headlines without the outlet names", async () => {
    const { techmeme, indiaNews } = await import("@/lib/trends/sources");
    const feed = (title: string, source = "") => `<rss><channel><item><title>${title}</title><link>https://n.example/1</link><pubDate>${new Date().toUTCString()}</pubDate>${source ? `<source url="https://x">${source}</source>` : ""}</item></channel></rss>`;
    vi.stubGlobal("fetch", vi.fn(async (u: string) => new Response(String(u).includes("techmeme") ? feed("OpenAI ships a thing (Jane Doe/Bloomberg)") : feed("UPI charges on hold - Livemint", "Livemint"))));
    expect((await techmeme())[0].title).toBe("OpenAI ships a thing");
    expect((await indiaNews()).map((x) => x.title)).toEqual(Array(3).fill("UPI charges on hold"));
  });
});
