import { beforeAll, describe, expect, it, vi } from "vitest";

const buildSourcePack = vi.fn(async () => [{ title: "Story", url: "https://example.com/a", excerpt: "x", body: "the full story" }]);
const writeVariants = vi.fn();
vi.mock("@/lib/content/research", async (original) => ({ ...(await original<object>()), buildSourcePack }));
vi.mock("@/lib/content/draft", async (original) => ({ ...(await original<object>()), writeVariants }));

describe("drafting stages", () => {
  beforeAll(async () => {
    process.env.DATABASE_URL = "pglite:";
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    const { db } = await import("@/lib/db");
    await migrate(db() as never, { migrationsFolder: "drizzle" });
    await import("@/lib/content/pipeline"); // slow to load the first time: not on the test's clock
  }, 30_000);
  it("retries the writing on the same draft without researching again", async () => {
    const { researchDraft, writeDraft } = await import("@/lib/content/pipeline");
    const { db, schema } = await import("@/lib/db");
    const id = await researchDraft({ pillar: "News", format: "news", topic: "A big story", trendId: null, url: "https://example.com/a" } as never);
    writeVariants.mockRejectedValueOnce(new Error("rate limit")).mockResolvedValueOnce([{ text: "one" }, { text: "two" }]);
    await expect(writeDraft(id)).rejects.toThrow("rate limit");
    expect((await db().select().from(schema.drafts))[0].status).toBe("generating"); // not failed yet: a retry is coming
    expect(await writeDraft(id)).toBe(2);
    expect(await writeDraft(id)).toBe(2); // a replayed step doesn't write twice
    expect(buildSourcePack).toHaveBeenCalledTimes(1);
    expect(writeVariants).toHaveBeenCalledTimes(2);
    expect(writeVariants.mock.calls[1][0]).toMatchObject({ topic: "A big story", pillar: "News", format: "news" });
    expect(writeVariants.mock.calls[1][0].sourcesText).toContain("the full story");
    const rows = await db().select().from(schema.drafts);
    expect(rows).toHaveLength(1);
    expect(rows[0].variants).toHaveLength(2);
  });
});
