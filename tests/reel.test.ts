import { describe, it, expect } from "vitest";
import { firstEmoji, reelProblems, timeline, BEAT } from "@/lib/video/script";
import { soundtrack } from "@/lib/video/audio";
import { beatFrame, flight } from "@/lib/video/astra-motion.mjs";
import { assetText, cheapProblems } from "@/lib/content/gates";
import { bufferPostInput, bufferThreadsInput } from "@/lib/publisher/buffer";
import { toVariant } from "@/lib/content/draft";
import type { ReelSpec } from "@/lib/db/schema";

const reel: ReelSpec = {
  kind: "reel", style: "skit", hook: "Mummy hears about UPI charges", hookEmoji: "😱",
  scenes: [{ label: "Mummy", emoji: "👩", text: "Chai pe bhi charge?" }, { label: "Me", emoji: "🧑‍💻", text: "Sirf merchants ke liye" }],
  end: "Aur hum wapas toffee pe", endEmoji: "🍬",
};

describe("reel script", () => {
  it("puts every scene on a beat, back to back", () => {
    const { stations, seconds } = timeline(reel);
    stations.forEach((s, i) => {
      expect(s.start / BEAT).toBe(Math.round(s.start / BEAT));
      expect(s.start).toBe(i ? stations[i - 1].end : 0);
    });
    expect(stations.at(-1)!.end).toBe(seconds);
  });
  it("rejects scripts that won't fit the screen or the attention span", () => {
    expect(reelProblems(reel)).toEqual([]);
    expect(reelProblems({ ...reel, hook: "x".repeat(80) }).join()).toContain("hook too long");
    const long = { text: "word ".repeat(17).trim(), emoji: "👩" };
    expect(reelProblems({ ...reel, scenes: Array(5).fill(long) }).join()).toContain("reel too long");
  });
  it("keeps one whole emoji, including joined ones", () => {
    expect(firstEmoji("🧑‍💻🔥", "x")).toBe("🧑‍💻");
    expect(firstEmoji("🇮🇳", "x")).toBe("🇮🇳");
    expect(firstEmoji("laptop", "💬")).toBe("💬");
  });
  it("makes a soundtrack exactly as long as the picture", () => {
    const { stations, seconds } = timeline(reel);
    expect(soundtrack(stations, seconds, 3).length).toBe(44 + seconds * 44_100 * 2);
  });
  it("vendored astra helpers behave as documented", () => {
    expect(beatFrame(12, 120, 60, 0.2)).toBe(372);
    expect(flight(1, [0, 0, 0], [2, 0, -1])).toEqual([2, 0, -1]);
  });
});

describe("reel checks and publishing", () => {
  it("judges what's on screen, not just the caption", () => {
    const v = { text: "every house today", asset: reel };
    expect(assetText(v)).toContain("Mummy: Chai pe bhi charge?");
    const bad = { ...v, asset: { ...reel, end: "A total game-changer" } };
    expect(cheapProblems(bad, { bannedPhrases: [], format: "reel" }).join()).toContain("game-changer");
    expect(cheapProblems({ text: "hi", asset: null }, { bannedPhrases: [], format: "reel" }).join()).toContain("needs a reel asset");
    expect(assetText({ text: "x", asset: { kind: "meme", layout: "versus", panels: [{ label: "a", text: "joke" }] } })).toContain("joke");
  });
  it("sends the video, not its poster, to X and Threads", () => {
    const p = { text: "t", imageUrl: "https://b/p.png", videoUrl: "https://b/v.mp4" };
    expect(bufferPostInput("c", p).assets).toEqual([{ video: { url: "https://b/v.mp4" } }]);
    expect(bufferThreadsInput("c", p).assets).toEqual([{ video: { url: "https://b/v.mp4" } }]);
  });
  it("accepts the writer's raw output", () => {
    const v = toVariant({ text: "caption", selfReply: null, thread: [], asset: { ...reel, scenes: reel.scenes.map((s) => ({ ...s, label: s.label ?? null })) } }, "reel");
    expect(v.asset).toEqual(reel);
  });
});
