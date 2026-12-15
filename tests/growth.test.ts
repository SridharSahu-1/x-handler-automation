import { describe, it, expect, beforeAll, vi } from "vitest";

vi.mock("workflow/api", () => ({ start: vi.fn(async () => ({ runId: "wrun_test" })), resumeHook: vi.fn() }));

beforeAll(async () => {
  process.env.DATABASE_URL = "pglite:"; // in-memory
  process.env.LLM_MOCK = "1";
  delete process.env.MONID_API_KEY;
  const { db } = await import("@/lib/db");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  await migrate(db() as never, { migrationsFolder: "./drizzle" });
}, 60_000);

describe("free API budget", () => {
  it("stops at the hourly cap and counts nothing past it", async () => {
    const { takeBudget, budgetLeft } = await import("@/lib/usage");
    const results = [];
    for (let i = 0; i < 5; i++) results.push(await takeBudget("test-api", { hour: 3, day: 10 }));
    expect(results).toEqual([true, true, true, false, false]);
    expect(await budgetLeft("test-api", 10)).toBe(7);
  });

  it("stops at the daily cap", async () => {
    const { takeBudget } = await import("@/lib/usage");
    expect(await takeBudget("test-day", { hour: 50, day: 1 })).toBe(true);
    expect(await takeBudget("test-day", { hour: 50, day: 1 })).toBe(false);
  });
});

describe("reply radar ranking helpers", () => {
  it("prefers mid-size accounts and pushes mega accounts down", async () => {
    const { sizeFit } = await import("@/lib/growth/accounts");
    expect(sizeFit(5_000)).toBe(1);
    expect(sizeFit(45_000)).toBe(1);
    expect(sizeFit(800)).toBeLessThan(1);
    expect(sizeFit(2_000_000)).toBeLessThan(0);
    expect(sizeFit(undefined)).toBe(0);
  });

  it("rotates through every query over the day, a few per run", async () => {
    const { rotate } = await import("@/lib/actions/replies");
    const qs = ["a", "b", "c", "d", "e", "f", "g", "h", "i"];
    const seen = new Set<string>();
    for (let h = 0; h < 6; h++) {
      const run = rotate(qs, 4, new Date(Date.UTC(2026, 11, 15, h)));
      expect(run).toHaveLength(4);
      run.forEach((q) => seen.add(q));
    }
    expect(seen.size).toBe(qs.length);
    expect(rotate(["x", "y"], 4)).toEqual(["x", "y"]);
  });
});

describe("regulars and follow suggestions", () => {
  it("adds and removes regulars, rejecting things that aren't handles", async () => {
    const { setRegular, regulars } = await import("@/lib/growth/accounts");
    expect(await setRegular("@Kirat_dev", true)).toBe("Kirat_dev");
    expect((await regulars()).map((r) => r.displayHandle)).toEqual(["Kirat_dev"]);
    await setRegular("kirat_dev", false);
    expect(await regulars()).toEqual([]);
    await expect(setRegular("not a handle!", true)).rejects.toThrow();
  });

  it("suggests mid-size accounts the radar keeps seeing, never the same one twice, never you", async () => {
    const { db, schema } = await import("@/lib/db");
    const { followSuggestions, sawAccounts } = await import("@/lib/growth/accounts");
    await db().insert(schema.accounts).values([
      { handle: "dev_a", displayHandle: "dev_a", followers: 4_000, seenCount: 5 },
      { handle: "dev_b", displayHandle: "dev_b", followers: 12_000, seenCount: 2 },
      { handle: "mega", displayHandle: "mega", followers: 3_000_000, seenCount: 9 },
      { handle: "tiny", displayHandle: "tiny", followers: 40, seenCount: 9 },
      { handle: "me_myself", displayHandle: "me_myself", followers: 5_000, seenCount: 9 },
    ]);
    await sawAccounts(["dev_b", "dev_b"]);
    const first = await followSuggestions(5, "Me_Myself");
    expect(first.map((a) => a.handle)).toEqual(["dev_a", "dev_b"]);
    expect(await followSuggestions(5, "me_myself")).toEqual([]);
  });
});

describe("coach", () => {
  it("flags a vague bio and a missing pinned intro", async () => {
    const { profileFixes } = await import("@/lib/growth/coach");
    const p = { handle: "me", displayName: "me", bio: "Trying to learn everything", followers: 8, following: 30, posts: 128 };
    const fixes = profileFixes(p, false);
    expect(fixes.join()).toContain("Fix your bio");
    expect(fixes.join()).toContain("/intro");
    expect(profileFixes({ ...p, bio: "Full-stack dev in Bengaluru · building AI agents · sharing what I learn + dev memes" }, true)).toEqual([]);
  });

  it("pushes replies when none were done, and celebrates the goal", async () => {
    const { suggestions, GOALS } = await import("@/lib/growth/coach");
    const base = { repliesWeek: 0, followersDelta7: null, postLikes: null, postReplies: null, regulars: 10 };
    expect(suggestions({ ...base, repliesToday: 0 }).join()).toContain("Replies are ~80% of growth");
    expect(suggestions({ ...base, repliesToday: GOALS.replies }).join()).toContain("Goal hit");
    expect(suggestions({ ...base, repliesToday: 5, regulars: 0 }).join()).toContain("Add regulars");
    expect(suggestions({ ...base, repliesToday: 25, repliesWeek: 120, followersDelta7: 0 }).join()).toContain("check your bio");
  });

  it("has a tip every day", async () => {
    const { tipOfDay, TIPS } = await import("@/lib/growth/coach");
    const days = new Set(Array.from({ length: TIPS.length }, (_, i) => tipOfDay(new Date(Date.UTC(2026, 0, 1 + i)))));
    expect(days.size).toBe(TIPS.length);
  });
});

describe("build in public", () => {
  it("uses a recent /build note once", async () => {
    const { saveBuildNote, planTopic } = await import("@/lib/content/pipeline");
    await saveBuildNote("added a budget guard so the free API never hits its cap", false);
    const plan = await planTopic({ format: "build" });
    expect(plan).toMatchObject({ format: "build", research: false, topic: expect.stringContaining("budget guard") });
    // Marked used, so tomorrow's "build" slot won't reuse it.
    const { db, schema } = await import("@/lib/db");
    const { eq } = await import("drizzle-orm");
    const notes = await db().select().from(schema.voiceSamples).where(eq(schema.voiceSamples.kind, "build"));
    expect(notes.map((n) => n.prompt)).toEqual(["used"]);
  });
});
