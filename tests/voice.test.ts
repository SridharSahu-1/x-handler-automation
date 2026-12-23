import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReelSpec } from "@/lib/db/schema";
import { voiceTrack } from "@/lib/video/audio";
import { timeline } from "@/lib/video/script";

vi.mock("@/lib/log", () => ({ log: vi.fn() }));
const { speak } = await import("@/lib/video/voice");

const reel: ReelSpec = {
  kind: "reel", style: "skit", hook: "Mummy hears about UPI charges", hookIcon: "wallet", narrator: "male",
  scenes: [{ label: "Mummy", icon: "coffee", text: "Chai pe bhi charge?", voice: "female", mood: "shocked" }, { label: "Me", icon: "receipt", text: "Sirf merchants ke liye", voice: "male" }],
  end: "Aur hum wapas toffee pe", endIcon: "coins", endVoice: "male",
};
const RATE = 24_000;
const recording = () => {
  const { stations, seconds } = timeline(reel, [1.6, 1.2, 1.3, 1.4]);
  const lines = [1.6, 1.2, 1.3, 1.4].map((s) => Float32Array.from({ length: s * RATE }, (_, i) => 0.5 * Math.sin(i * 0.1)));
  return Buffer.from(voiceTrack(stations, seconds, { rate: RATE, lines })).toString("base64");
};
const reply = () => Response.json({ candidates: [{ content: { parts: [{ inlineData: { mimeType: "audio/wav", data: recording() } }] }, finishReason: "STOP" }] });

describe("speak", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  const setup = (fetch: (url: string, init: RequestInit) => Promise<Response>) => {
    vi.stubEnv("LLM_MOCK", "0");
    vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "test-key");
    vi.stubEnv("GEMINI_TTS_MODEL", "");
    const f = vi.fn(fetch);
    vi.stubGlobal("fetch", f);
    return f;
  };
  it("voices the whole reel in one request, with both speakers", async () => {
    const f = setup(async () => reply());
    const voice = await speak(reel);
    expect(f).toHaveBeenCalledTimes(1);
    expect(String(f.mock.calls[0][0])).toContain("gemini-3.8-flash-tts");
    const body = JSON.stringify(JSON.parse(String(f.mock.calls[0][1].body)));
    for (const s of ["Sulafat", "Achird", "Chai pe bhi charge?", "shocked", "Playing Mummy"]) expect(body).toContain(s);
    expect(voice!.lines.map((l) => Math.round((l.length / voice!.rate) * 10) / 10)).toEqual([1.7, 1.3, 1.4, 1.5]);
  });
  it("tries the second model when the first is out of quota", async () => {
    const f = setup(async (url) => (String(url).includes("lite") ? reply() : Response.json({ error: { code: 429, message: "exceeded your current quota", status: "RESOURCE_EXHAUSTED" } }, { status: 429 })));
    expect((await speak(reel))!.lines).toHaveLength(4);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("gives up quietly when no model can speak: the reel still gets made", async () => {
    setup(async () => Response.json({ error: { code: 404, message: "not found", status: "NOT_FOUND" } }, { status: 404 }));
    expect(await speak(reel)).toBeNull();
  });
});
