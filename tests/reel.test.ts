import { describe, it, expect } from "vitest";
import { captionChunks, emphasised, pickIcon, reelProblems, spokenLines, stat, timeline, wordCues, BEAT, VOICE_LEAD } from "@/lib/video/script";
import { soundtrack, voiceTrack } from "@/lib/video/audio";
import { castOf, characterOf, hostOf } from "@/lib/video/cast";
import { focus, moments, perch, type PreparedShow } from "@/lib/video/shows";
import { readWav, splitLines } from "@/lib/video/voice";
import { beatFrame, flight } from "@/lib/video/astra-motion.mjs";
import { assetText, cheapProblems } from "@/lib/content/gates";
import { bufferPostInput, bufferThreadsInput } from "@/lib/publisher/buffer";
import { toVariant } from "@/lib/content/draft";
import type { ReelSpec } from "@/lib/db/schema";

const reel = {
  kind: "reel", style: "skit", hook: "Mummy hears about UPI charges", hookIcon: "wallet", host: "coin" as const, hookEmphasis: "UPI charges", narrator: "male",
  scenes: [
    { label: "Mummy", icon: "coffee", text: "Chai pe bhi charge?", voice: "female", mood: "shocked" },
    { label: "Me", icon: "receipt", text: "Sirf merchants ke liye", voice: "male", mood: "patient" },
  ],
  end: "Aur hum wapas toffee pe", endIcon: "coins", endVoice: "male", endMood: "defeated", endEmphasis: "toffee pe",
} satisfies ReelSpec;

/** A recording: a tone for each line, with pauses inside and between lines. */
function recording(lines: number[], opts: { between: number; inside?: number }) {
  const rate = 8000;
  const out: number[] = Array(rate / 5).fill(0);
  const tone = (s: number) => { for (let i = 0; i < s * rate; i++) out.push(0.5 * Math.sin(i * 0.4)); };
  const rest = (s: number) => { for (let i = 0; i < s * rate; i++) out.push(0); };
  lines.forEach((s, i) => {
    if (i) rest(opts.between);
    if (opts.inside) { tone(s / 2); rest(opts.inside); tone(s / 2); } else tone(s);
  });
  rest(0.3);
  return { rate, pcm: Float32Array.from(out) };
}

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
    const long = { text: "word ".repeat(17).trim(), icon: "clock", voice: "female" as const };
    expect(reelProblems({ ...reel, scenes: Array(8).fill(long) }).join()).toContain("reel too long");
  });
  it("maps near-miss icon names onto the set", () => {
    expect(pickIcon("Wallet", "x")).toBe("wallet");
    expect(pickIcon("chart line up", "x")).toBe("chart-line-up");
    expect(pickIcon("phone-call", "x")).toBe("phone");
    expect(pickIcon("zzz", "sparkle")).toBe("sparkle");
  });
  it("finds the amount worth showing big, and ignores plain numbers", () => {
    expect(stat("Above ₹2,000 you pay")).toMatchObject({ before: "₹", value: 2000, after: "" });
    expect(stat("a $1.5 billion deal")).toMatchObject({ before: "$", value: 1.5, decimals: 1, after: "billion" });
    expect(stat("40% of jobs")).toMatchObject({ value: 40, after: "%" });
    expect(stat("Version 5 is out in 2026")).toBeNull();
  });
  it("stresses only words that are really in the line", () => {
    expect([...emphasised(["Ye", "band", "ho", "gaya!"], "ho gaya")]).toEqual([2, 3]);
    expect(emphasised(["Ye", "gaya"], "kuch aur").size).toBe(0);
    expect(emphasised(["Ye", "gaya"], "ye gaya").size).toBe(0);
    expect(emphasised(["Ye", "gaya"], undefined).size).toBe(0);
  });
  it("doesn't blow up a meaningless 2x", () => {
    expect(stat("it costs 2x now")).toBeNull();
    expect(stat("10x faster")).toMatchObject({ value: 10, after: "x" });
  });
  it("rejects lines nobody would say out loud", () => {
    const say = (text: string) => reelProblems({ ...reel, scenes: [reel.scenes[0], { ...reel.scenes[1], text }] }).join();
    expect(say("max_tokens badhana padega")).toContain("max_tokens");
    expect(say("ye kaam {} se hoga")).toContain("plain words");
    expect(say("₹2,000 se upar charge, samjhe?")).toBe("");
    expect(say("x".repeat(70))).toContain("one breath");
  });
  it("shows a few words at a time and never strands a short one", () => {
    const parts = captionChunks("Beta, ye toh bahut sanskaari hai");
    expect(parts.flat().join(" ")).toBe("Beta, ye toh bahut sanskaari hai");
    for (const line of ["Mummy, woh sabse aise hi bolta hai", "Aur subah tak shikayaton ki line lag gayi", "Usne kabhi bartan dhoye hain?", "Ek do teen chaar ho"]) {
      const chunks = captionChunks(line);
      expect(chunks.flat().join(" ")).toBe(line);
      expect(chunks.every((c) => c.length <= 5)).toBe(true);
      expect(chunks.at(-1)!.length > 1 || chunks.at(-1)![0].length >= 8).toBe(true);
    }
  });
  it("lights words only while there is sound, in order", () => {
    // Half a second of silence in the middle of a 3s line, at 30 frames a second.
    const loud = Float32Array.from({ length: 90 }, (_, i) => (i >= 40 && i < 55 ? 0 : 1));
    const cues = wordCues(["ek", "do", "teen", "char", "paanch"], { start: 10, end: 13 }, loud);
    expect([...cues].sort((a, b) => a - b)).toEqual(cues);
    expect(cues[0]).toBe(10);
    for (const c of cues) expect(c - 10 < 40 / 30 || c - 10 >= 55 / 30).toBe(true);
  });
  it("shows the critic the words inside a scene", () => {
    const show = { type: "alerts" as const, items: ["₹500 debited"], tone: "bad" as const };
    expect(assetText({ text: "x", asset: { ...reel, scenes: [{ ...reel.scenes[0], show }] } })).toContain("₹500 debited");
  });
  it("holds each scene for as long as its line is spoken", () => {
    const { stations } = timeline(reel, [1.2, 4.1, 0.4, 2]);
    stations.forEach((s, i) => {
      expect(s.start / BEAT).toBe(Math.round(s.start / BEAT));
      expect(s.say.start).toBeCloseTo(s.start + VOICE_LEAD);
      expect(s.end).toBeGreaterThan(s.say.end);
      if (i) expect(s.start).toBe(stations[i - 1].end);
    });
  });
  it("makes a soundtrack exactly as long as the picture", () => {
    const { stations, seconds } = timeline(reel);
    expect(soundtrack(stations, seconds, 3).length).toBe(44 + seconds * 44_100 * 2);
  });
  it("adds sound effects without changing the length, and ignores ones past the end", () => {
    const { stations, seconds } = timeline(reel);
    const plain = soundtrack(stations, seconds, 3);
    const sounds = (["pop", "ding", "key", "swipe", "good", "bad", "hop"] as const).map((sound, k) => ({ at: 0.5 + k * 0.4, sound }));
    const full = soundtrack(stations, seconds, 3, [...sounds, { at: seconds - 0.01, sound: "good" }, { at: seconds + 5, sound: "bad" }]);
    expect(full.length).toBe(plain.length);
    expect(Buffer.compare(full, plain)).not.toBe(0);
  });
  it("makes every picture's point while its line is being said", () => {
    const block = { words: [], size: 40, height: 100, rows: 2 };
    const line = { words: [], size: 40, width: 100 };
    const show = (type: PreparedShow["type"], lines: number, blocks: number) => ({ type, tone: "neutral", icon: "", icons: [], lines: Array(lines).fill(line), blocks: Array(blocks).fill(block), small: [] }) as PreparedShow;
    const all = [show("terminal", 3, 0), show("alerts", 3, 0), show("cards", 0, 3), show("flow", 0, 4), show("chat", 0, 2), show("source", 0, 1), show("versus", 0, 2), show("chart-up", 1, 0), show("chart-down", 0, 0), show("number", 0, 0), show("icon", 0, 0)];
    for (const s of all) {
      const { at, pay } = moments(s, 2.4);
      expect([...at].sort((a, b) => a - b), s.type).toEqual(at);
      expect(pay, s.type).toBeGreaterThanOrEqual(at.at(-1)!);
      expect(pay, s.type).toBeLessThanOrEqual(2.4);
      // The host stands clear of the captions, with room for the camera's lean.
      expect(perch(s).y, s.type).toBeLessThanOrEqual(440);
      expect(Math.abs(focus(s).x), s.type).toBeLessThanOrEqual(240);
    }
  });
  it("vendored astra helpers behave as documented", () => {
    expect(beatFrame(12, 120, 60, 0.2)).toBe(372);
    expect(flight(1, [0, 0, 0], [2, 0, -1])).toEqual([2, 0, -1]);
  });
});

describe("reel characters", () => {
  const about = (hook: string, host?: string) => hostOf({ ...reel, host, hook, scenes: [] , end: "" });
  it("matches the host to the story", () => {
    expect(about("Aapka AI app kal band ho sakta hai")).toBe("robot");
    expect(about("UPI pe ab charge lagega")).toBe("coin");
    expect(about("Ye OTP scam sabko phasa raha hai")).toBe("lock");
    expect(about("WhatsApp ka naya feature")).toBe("phone");
    expect(about("Nvidia ka naya chip aa gaya")).toBe("chip");
    expect(about("Chai pe charcha")).toBe("chai");
    expect(about("Kuch bhi ho sakta hai", "car")).toBe("car");
  });
  it("doesn't take a chai glass for a story that isn't about chai", () => {
    expect(about("ISRO ne kamaal kar diya", "chai")).toBe("rocket");
    expect(about("Main kal said hai", undefined)).toBe("laptop"); // "said" doesn't contain "ai"
  });
  it("draws people as who they are", () => {
    expect(characterOf("Mummy", "female")).toBe("mummy");
    expect(characterOf("Sharma ji", "male")).toBe("papa");
    expect(characterOf("HR", "female")).toBe("hr");
    expect(characterOf("Tech Lead", "male")).toBe("boss");
    expect(characterOf("ChatGPT", "male")).toBe("robot");
    expect(characterOf("Me", "male")).toBe("man");
    expect(characterOf("Me", "female")).toBe("woman");
  });
  it("keeps two speakers apart even with the same voice, and gives the ending to the right one", () => {
    const line = (label: string, voice: "female" | "male") => ({ label, voice, icon: "coffee", text: "haan" });
    expect(castOf(reel)).toEqual({ cast: [{ label: "Mummy", look: "mummy" }, { label: "Me", look: "man" }], speaker: [0, 0, 1, 1] });
    const two = castOf({ ...reel, scenes: [line("Priya", "female"), line("Neha", "female"), line("Priya", "female")], endVoice: "female" });
    expect(two.speaker).toEqual([0, 0, 1, 0, 1]);
    expect(two.cast[0].look).not.toBe(two.cast[1].look);
    expect(castOf({ ...reel, scenes: [line("Me", "male")], endVoice: "female" }).speaker).toEqual([0, 0, 0]);
  });
});

describe("reel voice", () => {
  const texts = ["a".repeat(20), "b".repeat(40), "c".repeat(10)];
  it("cuts one recording into its lines, not at pauses inside a line", () => {
    const { rate, pcm } = recording([1.5, 3, 0.8], { between: 0.5, inside: 0.15 });
    const cut = splitLines(pcm, rate, texts)!;
    expect(cut.map((c) => c.length / rate).map((s) => Math.round(s * 10) / 10)).toEqual([1.7, 3.2, 1]);
  });
  it("refuses audio that can't be this script", () => {
    const { rate, pcm } = recording([0.2], { between: 0 });
    expect(splitLines(pcm, rate, texts)).toBeNull();
    const one = recording([5], { between: 0 });
    expect(splitLines(one.pcm, one.rate, texts)).toBeNull();
  });
  it("reads WAVs, including streamed ones with a placeholder size", () => {
    const { stations, seconds } = timeline(reel);
    const wav = voiceTrack(stations, seconds, { rate: 24_000, lines: spokenLines(reel).map(() => new Float32Array(2400).fill(0.5)) });
    new DataView(wav.buffer).setUint32(40, 0xffffffff, true);
    const { rate, pcm } = readWav(wav);
    expect([rate, pcm.length]).toEqual([24_000, seconds * 24_000]);
    expect(pcm[Math.round((stations[1].say.start + 0.05) * rate)]).toBeCloseTo(0.49, 1);
    expect(() => readWav(new Uint8Array(100))).toThrow(/WAV/);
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
    const v = toVariant({ text: "caption", selfReply: null, thread: [], asset: { ...reel, scenes: reel.scenes.map((s) => ({ ...s, label: s.label ?? null, show: { type: "icon" as const, items: [], tone: "neutral" as const }, title: null, emphasis: null, shot: null, act: null })), hookShot: null, endShot: null, hookAct: null, endAct: null } }, "reel");
    expect(v.asset).toEqual(reel);
  });
  it("keeps what characters do in a story, and only there", () => {
    const raw = { ...reel, hookShot: "she lifts the phone", endShot: "they turn", hookAct: "show-phone" as const, endAct: "knock" as const, scenes: reel.scenes.map((s) => ({ ...s, label: s.label ?? null, show: { type: "icon" as const, items: [], tone: "neutral" as const }, title: null, emphasis: null, shot: "she points", act: "accuse" as const })) };
    const made = (format: "series" | "reel") => toVariant({ text: "c", selfReply: null, thread: [], asset: raw }, format).asset as ReelSpec;
    expect(made("series")).toMatchObject({ style: "story", hookAct: "show-phone", endAct: "knock" });
    expect(made("series").scenes[0]).toMatchObject({ act: "accuse", shot: "she points" });
    expect(made("reel")).toEqual(reel);
  });
  it("keeps headlines for explainers, and drops a picture it can't draw", () => {
    const scene = (type: "flow" | "chat" | "source", items: string[]) => ({ label: null, icon: "robot", text: "line", voice: "male" as const, mood: "calm", show: { type, items, tone: "neutral" as const }, title: "Kaise hua", emphasis: "hua", shot: null, act: null });
    const v = toVariant({ text: "c", selfReply: null, thread: [], asset: { ...reel, style: "explainer", hookShot: null, endShot: null, hookAct: null, endAct: null, scenes: [scene("flow", ["a", "b", "c", "d"]), scene("chat", ["only a question"]), scene("source", [])] } }, "reel");
    const scenes = (v.asset as ReelSpec).scenes;
    expect(scenes[0]).toMatchObject({ title: "Kaise hua", emphasis: "hua", show: { items: ["a", "b", "c", "d"] } });
    expect(scenes[1].show).toBeUndefined();
    expect(scenes[2].show?.type).toBe("source");
  });
});
