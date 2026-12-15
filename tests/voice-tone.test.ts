import { describe, it, expect } from "vitest";
import { usesHinglish } from "@/lib/formats";
import { COMBATIVE_OPENER } from "@/lib/content/prompts";
import { limitPushback, usableReply } from "@/lib/actions/replies";

describe("hinglish share", () => {
  it("is stable per draft, so a rewrite keeps the same language", () => {
    for (let id = 1; id < 50; id++) expect(usesHinglish(id, "meme", 0.4)).toBe(usesHinglish(id, "meme", 0.4));
  });

  it("hits roughly the configured share on casual formats only", () => {
    const ids = Array.from({ length: 2000 }, (_, i) => i + 1);
    const share = ids.filter((id) => usesHinglish(id, "random", 0.4)).length / ids.length;
    expect(share).toBeGreaterThan(0.33);
    expect(share).toBeLessThan(0.47);
    expect(ids.some((id) => usesHinglish(id, "tip-code", 1))).toBe(false);
    expect(ids.some((id) => usesHinglish(id, "thread", 1))).toBe(false);
    expect(ids.some((id) => usesHinglish(id, "meme", 0))).toBe(false);
  });
});

describe("reply tone", () => {
  it("drops replies that open like a correction", () => {
    for (const r of ["Actually, this is wrong", "counterpoint: no", "Except it doesn't scale", "Well technically..."]) expect(COMBATIVE_OPENER.test(r)).toBe(true);
    expect(usableReply("Actually, this is wrong")).toBe(false);
    expect(usableReply("bhai ye toh har sprint ki kahani hai 😭")).toBe(true);
    expect(usableReply("the bit about cold starts is so underrated")).toBe(true);
  });

  it("keeps at most one pushback per batch", () => {
    const rows = limitPushback([
      { mode: "pushback" as const }, { mode: "funny" as const }, { mode: "pushback" as const }, { mode: "appreciate" as const },
    ]);
    expect(rows.map((r) => r.mode)).toEqual(["pushback", "funny", "appreciate"]);
  });
});
