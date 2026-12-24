import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReelSpec } from "@/lib/db/schema";
import { voiceTrack } from "@/lib/video/audio";
import { timeline } from "@/lib/video/script";

vi.mock("@/lib/log", () => ({ log: vi.fn() }));
const llmObject = vi.fn();
vi.mock("@/lib/llm", async (original) => ({ ...(await original<object>()), llmObject }));
const { speak, forTheEar, packVoice, unpackVoice } = await import("@/lib/video/voice");
/** What the script says once Hindi is in Hindi script, then how each take is judged. */
const SPOKEN = ["Mummy को U P I charges का पता चला", "चाय पे भी charge?", "सिर्फ़ merchants के लिए", "और हम वापस toffee पे"];
const studio = (...scores: number[]) => {
  llmObject.mockReset().mockResolvedValueOnce({ spoken: SPOKEN });
  for (const score of scores) llmObject.mockResolvedValueOnce({ score, notes: "" });
};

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
    studio(9);
    const f = setup(async () => reply());
    const voice = await speak(reel);
    expect(f).toHaveBeenCalledTimes(1);
    expect(String(f.mock.calls[0][0])).toContain("gemini-3.8-flash-tts");
    const body = JSON.stringify(JSON.parse(String(f.mock.calls[0][1].body)));
    for (const s of ["Sulafat", "Achird", "चाय पे भी charge?", "shocked", "Playing Mummy"]) expect(body).toContain(s);
    expect(voice!.lines.map((l) => Math.round((l.length / voice!.rate) * 10) / 10)).toEqual([1.7, 1.3, 1.4, 1.5]);
  });
  it("tries the second model when the first is out of quota", async () => {
    studio(8);
    const f = setup(async (url) => (String(url).includes("lite") ? reply() : Response.json({ error: { code: 429, message: "exceeded your current quota", status: "RESOURCE_EXHAUSTED" } }, { status: 429 })));
    expect((await speak(reel))!.lines).toHaveLength(4);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("records again after a bad take and keeps the best one", async () => {
    studio(4, 5, 3);
    const f = setup(async () => reply());
    expect((await speak(reel))!.lines).toHaveLength(4);
    expect(f).toHaveBeenCalledTimes(3);
    studio(4, 8);
    f.mockClear();
    await speak(reel);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("reads the script as written when the rewrite comes back cut or fails", async () => {
    llmObject.mockReset().mockResolvedValueOnce({ spoken: ["एक"] }).mockRejectedValueOnce(new Error("quota"));
    expect(await forTheEar(["Chai pe bhi charge?", "Haan"])).toEqual(["Chai pe bhi charge?", "Haan"]);
    expect(await forTheEar(["Haan"])).toEqual(["Haan"]);
  });
  it("survives the trip between steps", () => {
    const lines = [new Float32Array(100).fill(0.5), new Float32Array(50).fill(-0.25)];
    const { bytes, lengths } = packVoice({ rate: RATE, lines });
    const back = unpackVoice(bytes, lengths);
    expect([back.rate, ...back.lines.map((l) => l.length)]).toEqual([RATE, 100, 50]);
    expect(back.lines[1][10]).toBeCloseTo(-0.25, 1);
  });
  it("gives up quietly when no model can speak: the reel still gets made", async () => {
    setup(async () => Response.json({ error: { code: 404, message: "not found", status: "NOT_FOUND" } }, { status: 404 }));
    expect(await speak(reel)).toBeNull();
  });
});
