import { describe, it, expect, vi, afterEach } from "vitest";

// Critic: human and original, but a meme that isn't funny.
vi.mock("@/lib/llm", () => ({
  llmObject: vi.fn(async ({ system }: { system: string }) =>
    system.includes("fact checker") ? { unsupported: [] } : { human: 8, originality: 7, specificity: 2, value: 6, reportRisk: 1, personal: 0, humor: 4, notes: "the joke is generic" },
  ),
}));

afterEach(() => vi.restoreAllMocks());

describe("post mix", () => {
  it("picks extra formats by share and falls back to research posts", async () => {
    const { pickExtraFormat } = await import("@/lib/formats");
    const mix = { thread: 0.1, trending: 0.2, meme: 0.1, random: 0.1 };
    expect(pickExtraFormat(mix, 0.05)).toBe("thread");
    expect(pickExtraFormat(mix, 0.15)).toBe("trending");
    expect(pickExtraFormat(mix, 0.35)).toBe("meme");
    expect(pickExtraFormat(mix, 0.45)).toBe("random");
    expect(pickExtraFormat(mix, 0.5)).toBeNull();
    expect(pickExtraFormat({}, 0)).toBeNull();
  });

  it("the bandit only explores research formats", async () => {
    const { chooseArm } = await import("@/lib/content/bandit");
    const { CORE_FORMATS } = await import("@/lib/formats");
    for (let i = 0; i < 50; i++) expect(CORE_FORMATS).toContain(chooseArm({}, ["a", "b"]).format);
  });
});

describe("text that Postgres accepts", () => {
  it("drops half an emoji and NUL bytes", async () => {
    const { clip, wellFormed } = await import("@/lib/text");
    const cut = clip("ok 🚀 go", 4);
    expect(cut).toBe("ok ");
    expect(wellFormed("a\u0000b")).toBe("ab");
    expect(wellFormed("ok 🚀")).toBe("ok 🚀");
    const { PGlite } = await import("@electric-sql/pglite");
    const pg = new PGlite();
    await expect(pg.query("select $1::jsonb", [JSON.stringify([{ body: cut }])])).resolves.toBeTruthy();
  }, 30_000); // boots an embedded Postgres
});

describe("writer output", () => {
  it("keeps follow-ups only on threads and drops images on random posts", async () => {
    const { toVariant } = await import("@/lib/content/draft");
    const raw = { text: "Hook", thread: ["two", "three"], selfReply: null, asset: { kind: "headline" as const, kicker: "k", title: "t", points: ["p"] } };
    expect(toVariant(raw, "thread").thread).toEqual(["two", "three"]);
    expect(toVariant(raw, "take").thread).toBeUndefined();
    expect(toVariant(raw, "random").asset).toBeNull();
  });

  it("maps meme panels and rejects a one-panel meme", async () => {
    const { toVariant } = await import("@/lib/content/draft");
    const meme = (panels: { label: string; text: string }[]) =>
      toVariant({ text: "x", thread: [], selfReply: null, asset: { kind: "meme", layout: "versus", title: null, panels } }, "meme").asset;
    expect(meme([{ label: "expectation", text: "5 min" }, { label: "reality", text: "&gt; 3 days" }])).toEqual({
      kind: "meme", layout: "versus", panels: [{ label: "expectation", text: "5 min" }, { label: "reality", text: "> 3 days" }],
    });
    expect(meme([{ label: "a", text: "only one" }])).toBeNull();
  });
});

describe("format-aware gates", () => {
  const ctx = { sourcesText: "", voice: "", bannedPhrases: [] as string[] };

  it("checks every post of a thread and names the one that's too long", async () => {
    const { cheapProblems } = await import("@/lib/content/gates");
    const long = "x".repeat(300);
    const p = cheapProblems({ text: "Hook line\n\nmore", thread: ["fine", long] }, { ...ctx, format: "thread" });
    expect(p).toContain("post 3: too long: 300/280");
    expect(cheapProblems({ text: "Hook\n\nmore", thread: ["only one"] }, { ...ctx, format: "thread" }).join()).toContain("not a thread");
  });

  it("lets a one-line random post through but wants a meme card on memes", async () => {
    const { cheapProblems } = await import("@/lib/content/gates");
    const line = "The fastest code is the code you deleted during review, and every senior engineer learns that lesson the hard way, usually on a Friday evening.";
    expect(cheapProblems({ text: line + " Always." }, { ...ctx, format: "random" })).toEqual([]);
    expect(cheapProblems({ text: line + " Always." }, { ...ctx, format: "take" }).join()).toContain("one flat block");
    expect(cheapProblems({ text: "Sprint planning, again", asset: null }, { ...ctx, format: "meme" }).join()).toContain("meme asset");
  });

  it("judges memes on humour instead of specificity", async () => {
    const { runGates } = await import("@/lib/content/gates");
    const meme = { text: "Sprint planning, again", asset: { kind: "meme" as const, layout: "versus" as const, panels: [{ label: "a", text: "b" }, { label: "c", text: "d" }] } };
    const r = await runGates(meme, { ...ctx, format: "meme" });
    expect(r.problems.join()).toContain("not funny enough");
    expect(r.problems.join()).not.toContain("too vague");
    const take = await runGates({ text: "Short take\n\nwith a second line" }, { ...ctx, format: "take" });
    expect(take.problems.join()).toContain("too vague");
  });
});

describe("threads", () => {
  it("an edit with --- replaces the thread; a single post keeps the follow-ups", async () => {
    const { draftParts } = await import("@/lib/content/thread");
    const variants = [{ text: "one", thread: ["two", "three"] }];
    expect(draftParts({ editedText: null, variants, chosen: 0 })).toEqual(["one", "two", "three"]);
    expect(draftParts({ editedText: "ONE", variants, chosen: 0 })).toEqual(["ONE", "two", "three"]);
    expect(draftParts({ editedText: "A\n---\nB", variants, chosen: 0 })).toEqual(["A", "B"]);
  });

  it("puts the source link on the last post, never on the hook", async () => {
    const { withSourceLink } = await import("@/lib/content/pipeline");
    const v = withSourceLink({ text: "hook", thread: ["two", "last"] }, "https://a.dev/x", "post");
    expect(v.text).toBe("hook");
    expect(v.thread).toEqual(["two", "last\n\nhttps://a.dev/x"]);
    const r = withSourceLink({ text: "hook", thread: ["two", "y".repeat(270)] }, "https://a.dev/x", "post");
    expect(r.selfReply).toBe("https://a.dev/x");
  });

  it("with links off, nothing gets a link", async () => {
    const { withSourceLink } = await import("@/lib/content/pipeline");
    const v = { text: "hook", thread: ["two"] };
    expect(withSourceLink(v, "https://a.dev/x", "none")).toEqual(v);
    expect(withSourceLink({ text: "post" }, "https://a.dev/x", "none")).toEqual({ text: "post" });
  });

  it("buffer sends post, follow-ups, then the link reply as one X thread", async () => {
    const { bufferPostInput } = await import("@/lib/publisher/buffer");
    const input = bufferPostInput("ch", { text: "hook", thread: ["two", "three"], selfReply: "https://a.dev", imageUrl: "https://blob/i.png" });
    expect(input.metadata?.twitter.thread.map((t) => t.text)).toEqual(["hook", "two", "three", "https://a.dev"]);
    expect(input.metadata?.twitter.thread[0].assets).toEqual([{ image: { url: "https://blob/i.png" } }]);
    expect(input.metadata?.twitter.thread[1].assets).toEqual([]);
  });
});

describe("metrics", () => {
  it("doesn't count your own thread and link replies as engagement", async () => {
    const { fetchMetrics } = await import("@/lib/publisher");
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ __typename: "Tweet", favorite_count: 2, conversation_count: 1 }));
    expect(await fetchMetrics({ provider: "manual", tweetId: "123", externalId: null }, 1)).toMatchObject({ likes: 2, replies: 0 });
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ __typename: "Tweet", favorite_count: 2, conversation_count: 5 }));
    expect(await fetchMetrics({ provider: "manual", tweetId: "123", externalId: null }, 3)).toMatchObject({ replies: 2 });
  });
});

describe("trends and search", () => {
  it("a one-word trend matches articles that mention it", async () => {
    const { isRelated, isReadable } = await import("@/lib/content/research");
    expect(isRelated("Cloudflare", "Cloudflare outage takes down half the web")).toBe(true);
    expect(isRelated("Cloudflare", "Arsenal win again")).toBe(false);
    expect(isReadable("https://x.com/search?q=Cloudflare")).toBe(false);
    expect(isReadable("https://blog.cloudflare.com/post")).toBe(true);
  });

  it("reads the latest hour of X trends", async () => {
    const { xTrends } = await import("@/lib/trends/sources");
    const html = `<ol class=trend-card__list><li><a href="#" class=trend-link>Cloudflare</a></li><li><a href="#" class=trend-link>#AWSOutage &amp; more</a></li></ol><ol class=trend-card__list><li><a class=trend-link>old</a></li></ol>`;
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response(html));
    const t = await xTrends();
    expect(t.map((x) => x.title)).toEqual(["Cloudflare", "#AWSOutage & more", "Cloudflare", "#AWSOutage & more"]);
    expect(t[0]).toMatchObject({ source: "x", url: "https://x.com/search?q=Cloudflare", points: 25 });
  });

  it("parses posts found through Exa", async () => {
    process.env.EXA_API_KEY = "k";
    const { exaPosts, postedAt } = await import("@/lib/research/exa");
    const freshId = ((BigInt(Date.now() - 2 * 36e5 - 1288834974657) << BigInt(22)) + BigInt(5)).toString();
    expect(Math.abs(postedAt(freshId).getTime() - (Date.now() - 2 * 36e5))).toBeLessThan(1000);
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({
        results: [
          { url: `https://x.com/someone/status/${freshId}`, text: "Bun 2 just dropped and the install times are wild" },
          { url: "https://x.com/old/status/20", text: "from 2006" },
          { url: "https://example.com/not-a-post", text: "nope" },
        ],
      }),
    );
    const posts = await exaPosts("bun");
    delete process.env.EXA_API_KEY;
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({ handle: "someone", id: freshId });
    expect(posts[0].ageH).toBeCloseTo(2, 1);
  });
});

describe("threads (Meta) cross-post", () => {
  it("sends a chain with the root post first and the image only on it", async () => {
    const { bufferThreadsInput } = await import("@/lib/publisher/buffer");
    const one = bufferThreadsInput("th", { text: "solo", imageUrl: "https://blob/i.png" });
    expect(one).toMatchObject({ channelId: "th", text: "solo", mode: "shareNow", assets: [{ image: { url: "https://blob/i.png" } }] });
    expect(one).not.toHaveProperty("metadata");
    const chain = bufferThreadsInput("th", { text: "hook", thread: ["two", "three"], imageUrl: "https://blob/i.png" });
    expect(chain.metadata?.threads.thread.map((t) => t.text)).toEqual(["hook", "two", "three"]);
    expect(chain.metadata?.threads.thread[1].assets).toEqual([]);
  });

  it("never throws and skips in dry run", async () => {
    process.env.BUFFER_API_KEY = "k";
    process.env.DRY_RUN = "1";
    const { crossPostToThreads } = await import("@/lib/publisher");
    expect(await crossPostToThreads({ text: "x" })).toMatchObject({ status: "skipped" });
    delete process.env.DRY_RUN;
    process.env.BUFFER_THREADS_CHANNEL_ID = "th";
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ data: { createPost: { __typename: "InvalidInputError", message: "too long" } } }));
    expect(await crossPostToThreads({ text: "x" })).toMatchObject({ status: "failed", why: expect.stringContaining("too long") });
    delete process.env.BUFFER_API_KEY;
    delete process.env.BUFFER_THREADS_CHANNEL_ID;
  });
});
