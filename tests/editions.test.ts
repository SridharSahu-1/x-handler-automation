import { expect, it } from "vitest";
import { editions, editorialDesign } from "@/lib/video/classic/design";
import { summarizeUsage } from "@/lib/usage";
import { defaultNetworks, MAIN } from "@/lib/brands";
import type { ReelSpec } from "@/lib/db/schema";

it("cycles through all 16 character-free designs before repeating", () => {
  const recent: ReelSpec[] = [];
  const spec: ReelSpec = { kind: "reel", style: "explainer", hook: "", end: "", hookIcon: "", endIcon: "", scenes: [], narrator: "female", endVoice: "female" };
  for (let i = 0; i < 17; i++) {
    const design = editorialDesign(spec, recent, i);
    expect(design).toMatchObject({ ...editions[i % 16], staging: "graphics" });
    recent.unshift({ ...spec, design });
  }
  expect(new Set(editions.map(e => JSON.stringify(e))).size).toBe(16);
});

it("does not count failures twice or include yesterday in today's calls", () => {
  expect(summarizeUsage([
    { api: "exa", count: 3, hour: "2026-12-31T23" },
    { api: "exa", count: 2, hour: "2027-01-01T00" },
    { api: "exa/failed", count: 1, hour: "2027-01-01T00" },
  ], new Date("2027-01-01T00:30Z"))).toEqual([{ api: "exa", hour: 2, today: 2, failed: 1, week: 5 }]);
});

it("respects account, media and available networks", () => {
  const s = { brands: { other: { posts: ["threads" as const], reels: ["instagram" as const] } }, crossPostThreads: false, crossPostInstagram: true };
  expect(defaultNetworks(s, MAIN, false, ["twitter","instagram"])).toEqual(["twitter"]);
  expect(defaultNetworks(s, "other", true, ["twitter","instagram"])).toEqual(["instagram"]);
  expect(defaultNetworks(s, "other", false, ["twitter"])).toEqual([]);
});

it("keeps reported input and output separate from provider requests", () => {
  expect(summarizeUsage([
    { api: "groq", count: 2, hour: "2027-01-01T00" },
    { api: "groq/input/41", count: 250, hour: "2027-01-01T00" },
    { api: "groq/input/shared", count: 30, hour: "2027-01-01T00" },
    { api: "groq/output/41", count: 36, hour: "2027-01-01T00" },
    { api: "groq/output/41", count: 90, hour: "2026-12-31T23" },
  ], new Date("2027-01-01T00:30Z"))).toEqual([
    { api: "groq", hour: 2, today: 2, failed: 0, week: 2, input: 280, output: 36 },
  ]);
});
