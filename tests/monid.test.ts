import { describe, it, expect, vi, afterEach } from "vitest";

afterEach(() => {
  vi.restoreAllMocks();
  delete process.env.MONID_API_KEY;
});

const post = (id: string, handle: string, extra: Record<string, unknown> = {}) => ({
  id, url: `https://x.com/${handle}/status/${id}`, author: { handle }, text: "Shipping Effect in prod &gt; promises, here is why", likes: 40, comments: 3, reposts: 1, views: 5000, postedAt: new Date().toISOString(), ...extra,
});

describe("monid free tools", () => {
  it("does nothing without a key", async () => {
    const { xSearch } = await import("@/lib/research/monid");
    const f = vi.spyOn(globalThis, "fetch");
    expect(await xSearch("typescript")).toEqual([]);
    expect(f).not.toHaveBeenCalled();
  });

  it("runs the free search, polls until done, and decodes the text", async () => {
    process.env.MONID_API_KEY = "monid_test";
    const bodies: unknown[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      if (String(url).endsWith("/v1/run")) {
        bodies.push(JSON.parse(String(init?.body)));
        expect((init?.headers as Record<string, string>).authorization).toBe("Bearer monid_test");
        return Response.json({ runId: "r1", status: "RUNNING" }, { status: 202 });
      }
      return Response.json({ runId: "r1", status: "COMPLETED", providerResponse: { httpStatus: 200 }, output: { posts: [post("1", "someone")] } });
    });
    vi.useFakeTimers();
    const { xSearch } = await import("@/lib/research/monid");
    const p = xSearch("typescript");
    await vi.runAllTimersAsync();
    const posts = await p;
    vi.useRealTimers();
    expect(bodies[0]).toMatchObject({ provider: "sft", endpoint: "/free/x/search", input: { query: expect.stringMatching(/^typescript after:\d{4}-\d\d-\d\d$/), limit: 10 } });
    expect(posts[0]).toMatchObject({ id: "1", handle: "someone", likes: 40, views: 5000, text: "Shipping Effect in prod > promises, here is why" });
  });

  it("treats the tool's 404 as no results", async () => {
    process.env.MONID_API_KEY = "monid_test";
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ message: "no replies" }, { status: 404 }));
    const { xReplies } = await import("@/lib/research/monid");
    expect(await xReplies("123")).toEqual([]);
  });
});
