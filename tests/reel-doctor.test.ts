import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReelSpec } from "@/lib/db/schema";

const llmObject = vi.fn();
const log = vi.fn(async () => {});
vi.mock("@/lib/llm", async (original) => ({ ...(await original<object>()), llmObject }));
vi.mock("@/lib/log", () => ({ log }));
const { doctorReel } = await import("@/lib/content/reel-doctor");

const spec = (): ReelSpec => ({
  kind: "reel", style: "explainer", hook: "UPI badal raha hai", hookIcon: "coin", narrator: "female",
  scenes: [{ icon: "coin", text: "Bank ne naya charge lagaya", voice: "female" }, { icon: "coin", text: "Chhoti payment abhi bhi free hai", voice: "female" }],
  end: "Toh chai ab bhi free nahi", endIcon: "coffee", endVoice: "female",
});
const ctx = { sourcesText: "Banks add a fee. Small payments stay free.", voice: "", bannedPhrases: [] };
const line = (text: string) => ({ text, emphasis: text.split(" ")[0] });
const options = { hooks: [line("Kal se paisa bhejna mehenga?")], ends: [line("Udhaar abhi bhi free hai")] };

beforeEach(() => { llmObject.mockReset(); });

describe("script doctor", () => {
  it("uses the picked opening, ending and reworded line once they pass the checks", async () => {
    llmObject.mockResolvedValueOnce(options).mockResolvedValueOnce({ hook: 1, end: 1, fixes: [{ scene: 1, text: "Bank ab charge lega" }], why: "" }).mockResolvedValueOnce({ unsupported: [] });
    const out = await doctorReel({ text: "c", asset: spec() }, ctx);
    expect(out).toMatchObject({ hook: "Kal se paisa bhejna mehenga?", hookEmphasis: "Kal", end: "Udhaar abhi bhi free hai" });
    expect(out.scenes.map((s) => s.text)).toEqual(["Bank ab charge lega", "Chhoti payment abhi bhi free hai"]);
  });
  it("keeps the reviewed script when the new lines aren't backed by the sources", async () => {
    llmObject.mockResolvedValueOnce(options).mockResolvedValueOnce({ hook: 1, end: 0, fixes: [], why: "" }).mockResolvedValueOnce({ unsupported: ["kal se"] });
    expect(await doctorReel({ text: "c", asset: spec() }, ctx)).toEqual(spec());
  });
  it("ignores a pick that's too long or doesn't exist", async () => {
    llmObject.mockResolvedValueOnce({ ...options, hooks: [line("x".repeat(90))] }).mockResolvedValueOnce({ hook: 1, end: 9, fixes: [], why: "" });
    expect((await doctorReel({ text: "c", asset: spec() }, ctx)).hook).toBe(spec().hook);
  });
});

describe("camera", () => {
  it("blurs only fast moves, and never across a cut", async () => {
    const { buildScene } = await import("@/lib/video/render");
    const scene = await buildScene(spec(), { seed: 1 });
    const cut = scene.stations[1].start * 30;
    expect(scene.samplesAt(cut + 40)).toEqual([cut + 40]);
    expect(scene.samplesAt(cut - 1).length).toBeGreaterThan(2);
    expect(scene.samplesAt(cut - 1).every((x) => x < cut)).toBe(true);
    expect(scene.samplesAt(cut).every((x) => x >= cut)).toBe(true);
    expect(scene.viewAt(0).set).toBe("stage");
    expect(["day", "night"]).toContain(scene.viewAt(cut + 5).set);
  });
  it("moves near things more than far ones", async () => {
    const { filmSet } = await import("@/lib/video/sets");
    const W = 864, H = 1536, pixels = new Uint32Array(W * H), depth = new Uint8Array(W * H);
    // Top half far, bottom half near; one bright column in the middle of both.
    for (let y = 0; y < H; y++) { pixels[y * W + 432] = 255; depth.fill(y < 768 ? 40 : 160, y * W, y * W + W); }
    const shot = new Uint8Array(720 * 1280 * 3);
    filmSet(shot, { pixels, depth }, { fx: 540, fy: 960, zoom: 1, dx: 60, dy: 0, slide: 0, pulse: 1 }, [0, 0, 0], 720, 1280);
    const bright = (y: number) => { let best = 0; for (let x = 0; x < 720; x++) if (shot[(y * 720 + x) * 3] > shot[(y * 720 + best) * 3]) best = x; return best - 360; };
    expect(bright(100)).toBe(10);
    expect(bright(1100)).toBe(40);
  });
});

describe("characters", () => {
  it("has a picture for everyone, in every expression", async () => {
    const { EVERYONE, loadCharacters, mascot } = await import("@/lib/video/mascot");
    await loadCharacters(EVERYONE);
    for (const who of EVERYONE) for (const talk of [0, 0.4, 0.9]) for (const mood of ["neutral", "bad"] as const) {
      expect(mascot({ x: 0, y: 0, scale: 1, t: 0, talk, mood, who, react: 0.5 })).toContain("data:image/png");
    }
  });
});
