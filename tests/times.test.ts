import { describe, it, expect, beforeAll } from "vitest";
import { chooseTimes, minutes, MIN_GAP_MIN, rolesFor, timeStats, type PostResult } from "@/lib/growth/times";

const mean = (a: number, b: number) => a / (a + b);
const posts = (time: string, n: number, impressions: number, format = "take"): PostResult[] => Array.from({ length: n }, () => ({ minute: minutes(time) + 5, format, score: 0, impressions }));

describe("posting times", () => {
  it("starts from sensible defaults", () => {
    expect(chooseTimes(timeStats([]), 3, mean)).toEqual(["09:30", "13:30", "20:30"]);
    expect(chooseTimes(timeStats([]), 1, mean)).toEqual(["20:30"]);
    expect(chooseTimes(timeStats([]), 2, mean)).toHaveLength(2);
  });
  it("moves to the times that work for you", () => {
    const results = [...posts("18:30", 12, 900), ...posts("20:30", 12, 40), ...posts("09:30", 12, 60)];
    expect(chooseTimes(timeStats(results), 3, mean)[2]).toBe("18:30");
  });
  it("compares a post with its own format, so a weak format doesn't make an hour look bad", () => {
    const results = [...posts("20:30", 6, 10, "thread"), ...posts("20:30", 6, 30, "thread"), ...posts("09:30", 12, 500, "meme")];
    const s = timeStats(results).find((x) => x.time === "20:30")!;
    expect(s.wins).toBeGreaterThan(0);
  });
  it("always keeps posts at least 3 hours apart, even while exploring", () => {
    for (let i = 0; i < 300; i++) {
      const t = chooseTimes(timeStats([]), 3).map(minutes);
      expect(t).toHaveLength(3);
      expect(Math.min(t[1] - t[0], t[2] - t[1])).toBeGreaterThanOrEqual(MIN_GAP_MIN);
    }
  });
  it("gives the first slot to news and the evening to the reel", () => {
    expect(rolesFor(3, 1)).toEqual(["news", "mix", "reel"]);
    expect(rolesFor(3, 3)).toEqual(["reel", "reel", "reel"]);
    expect(rolesFor(1, 0)).toEqual(["mix"]);
  });
});

describe("day plan", () => {
  beforeAll(async () => {
    process.env.DATABASE_URL = "pglite:";
    const { db } = await import("@/lib/db");
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    await migrate(db() as never, { migrationsFolder: "./drizzle" });
  }, 60_000);

  it("is made once a day, however often the cron fires", async () => {
    const { planDay } = await import("@/lib/growth/times");
    const { DEFAULT_SETTINGS } = await import("@/lib/settings");
    const now = new Date("2026-12-24T00:10:00Z"); // 05:40 IST
    const [a, b] = await Promise.all([planDay(DEFAULT_SETTINGS, now), planDay(DEFAULT_SETTINGS, now)]);
    const again = await planDay(DEFAULT_SETTINGS, now);
    expect(again).toHaveLength(3);
    expect(a.map((x) => x.id)).toEqual(again.map((x) => x.id));
    expect(b.map((x) => x.id)).toEqual(again.map((x) => x.id));
    expect(again.map((x) => x.role)).toEqual(["news", "mix", "reel"]);
  });

  it("uses fixed times when set, leaving out ones already past", async () => {
    const { planDay } = await import("@/lib/growth/times");
    const { DEFAULT_SETTINGS } = await import("@/lib/settings");
    const slots = await planDay({ ...DEFAULT_SETTINGS, fixedSlots: ["09:00", "21:00"] }, new Date("2026-12-25T06:00:00Z")); // 11:30 IST
    expect(slots.map((x) => x.slotAt.toISOString())).toEqual(["2026-12-25T15:30:00.000Z"]);
  });
});
