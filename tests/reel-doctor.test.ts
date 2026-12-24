import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReelSpec } from "@/lib/db/schema";

const llmObject = vi.fn();
const log = vi.fn(async () => {});
vi.mock("@/lib/llm", async (original) => ({ ...(await original<object>()), llmObject }));
vi.mock("@/lib/log", () => ({ log }));
const { doctorReel } = await import("@/lib/content/reel-doctor");
const { creditFor, findPhotos, usable } = await import("@/lib/video/photos");

const spec = (): ReelSpec => ({
  kind: "reel", style: "explainer", hook: "UPI badal raha hai", hookIcon: "coin", narrator: "female",
  scenes: [{ icon: "coin", text: "Bank ne naya charge lagaya", voice: "female" }, { icon: "coin", text: "Chhoti payment abhi bhi free hai", voice: "female" }],
  end: "Toh chai ab bhi free nahi", endIcon: "coffee", endVoice: "female",
});
const ctx = { sourcesText: "Banks add a fee. Small payments stay free.", voice: "", bannedPhrases: [] };
const line = (text: string) => ({ text, emphasis: text.split(" ")[0] });
const options = { hooks: [line("Kal se paisa bhejna mehenga?")], ends: [line("Udhaar abhi bhi free hai")] };

beforeEach(() => { llmObject.mockReset(); });
afterEach(() => { vi.unstubAllGlobals(); });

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

describe("photos", () => {
  const found = { url: "https://live.staticflickr.com/1/a.jpg", thumbnail: "https://api.openverse.org/t/1", creator: "Asha", source: "flickr", license: "by", license_version: "2.0", foreign_landing_url: "https://flickr.com/a", width: 1024, height: 768 };
  it("takes only licences that allow it, from known hosts, and names the photographer", () => {
    expect(usable(found)).toBe(true);
    for (const bad of [{ license: "by-nc" }, { license: "by-nd" }, { creator: null }, { width: 300 }, { mature: true }, { url: "http://169.254.169.254/a.jpg" }, { url: "https://live.staticflickr.com.evil.com/a.jpg" }]) expect(usable({ ...found, ...bad })).toBe(false);
    expect(creditFor(found)).toBe("Photo: Asha / Flickr, CC BY 2.0");
  });
  it("falls back to the icon when no picture fits, without losing the reel", async () => {
    const s = spec();
    s.scenes[0].show = { type: "photo", items: ["indian rupee notes"], tone: "neutral" };
    vi.stubGlobal("fetch", vi.fn(async (u: string) => (String(u).includes("/images/?") ? Response.json({ results: [found] }) : new Response(new Uint8Array(10), { headers: { "content-type": "image/jpeg" } }))));
    llmObject.mockResolvedValueOnce({ seen: "a cat", best: 0 });
    expect((await findPhotos(s)).size).toBe(0);
    expect(s.scenes[0].show).toBeUndefined();
  });
});
