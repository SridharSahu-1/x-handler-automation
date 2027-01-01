import { describe, it, expect, beforeAll, vi } from "vitest";

// Workflows can't start outside the runtime in unit tests.
vi.mock("workflow/api", () => ({ start: vi.fn(async () => ({ runId: "wrun_test" })), resumeHook: vi.fn() }));
vi.mock("@/workflows/daily-post", () => ({ dailyPost: () => {} }));
vi.mock("@/workflows/redraw", () => ({ redrawDraft: () => {} }));
vi.mock("@/workflows/replies", () => ({ replySuggestions: () => {} }));

const OWNER = 4242;
const sent: { method: string; payload: Record<string, unknown> }[] = [];

async function setup() {
  process.env.DATABASE_URL = "pglite:"; // in-memory
  process.env.TELEGRAM_BOT_TOKEN = "1:test";
  process.env.TELEGRAM_CHAT_ID = String(OWNER);
  process.env.LLM_MOCK = "1";
  process.env.DRY_RUN = "1";
  const { db } = await import("@/lib/db");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  await migrate(db() as never, { migrationsFolder: "./drizzle" });
  const { getBot } = await import("@/lib/telegram/bot");
  const bot = getBot();
  bot.botInfo = { id: 1, is_bot: true, first_name: "t", username: "t_bot", can_join_groups: false, can_read_all_group_messages: false, supports_inline_queries: false, can_connect_to_business: false, has_main_web_app: false } as never;
  const record: Parameters<typeof bot.api.config.use>[0] = async (_prev, method, payload) => {
    sent.push({ method, payload: payload as Record<string, unknown> });
    return { ok: true, result: { message_id: sent.length, chat: { id: OWNER }, date: 0 } } as never;
  };
  bot.api.config.use(record);
  const { tg } = await import("@/lib/telegram/send");
  tg().config.use(record);
  return bot;
}

let bot: Awaited<ReturnType<typeof setup>>;
let uid = 1;
const msg = (text: string, chatId = OWNER) => ({
  update_id: uid++,
  message: {
    message_id: uid,
    date: 0,
    chat: { id: chatId, type: "private" as const, first_name: "me" },
    from: { id: chatId, is_bot: false, first_name: "me" },
    text,
    ...(text.startsWith("/") ? { entities: [{ type: "bot_command" as const, offset: 0, length: text.split(" ")[0].length }] } : {}),
  },
});
function confirmation() {
  const markup = sent.findLast(x => x.method === "editMessageReplyMarkup")?.payload.reply_markup as { inline_keyboard: { callback_data: string }[][] };
  const data = markup.inline_keyboard[0][0].callback_data;
  expect(data).toMatch(/^(ap|pn):[0-9]+:[a-f0-9]+$/);
  return data;
}
const lastText = () => String(sent.at(-1)?.payload.text ?? sent.at(-1)?.payload.caption ?? "");
/** The last message in the chat, after a tap (which is also answered with a toast). */
const lastReply = () => String(sent.findLast((x) => x.method === "sendMessage")?.payload.text ?? "");

describe("telegram bot", () => {
  beforeAll(async () => {
    bot = await setup();
  }, 60_000);

  it("ignores strangers completely", async () => {
    const before = sent.length;
    await bot.handleUpdate(msg("/status", 999));
    await bot.handleUpdate(msg("/pause", 999));
    await bot.handleUpdate(msg("/login", 999));
    await bot.handleUpdate(msg("/comments", 999));
    expect(sent.length).toBe(before);
    const { getSettings } = await import("@/lib/settings");
    expect((await getSettings()).paused).toBe(false);
  });

  it("delivers the stored Mac worker from /worker and the private device panel", async () => {
    const { readFile } = await import("node:fs/promises");
    const { installWorker } = await import("@/lib/render/package");
    const archive = await readFile("worker-assets/render-worker.zip");
    await installWorker(archive);
    const before = sent.length;
    await bot.handleUpdate(msg("/worker", 999));
    expect(sent.length).toBe(before);
    await bot.handleUpdate(msg("/devices"));
    expect(JSON.stringify(sent.at(-1)?.payload.reply_markup)).toContain("device:download");
    await bot.handleUpdate(msg("/worker"));
    await bot.handleUpdate({ update_id: uid++, callback_query: { id: "1", chat_instance: "1", data: "device:download", from: { id: OWNER, is_bot: false, first_name: "me" }, message: msg("x").message } } as never);
    const docs = sent.slice(before).filter(s => s.method === "sendDocument");
    expect(docs).toHaveLength(2);
    for (const doc of docs) {
      const file = doc.payload.document as { filename: string; toRaw(): Promise<Uint8Array> };
      expect(file.filename).toBe("render-worker.zip");
      expect(Buffer.from(await file.toRaw()).equals(archive)).toBe(true);
    }
  });

  describe("starting a reel", () => {
    const started = async () => vi.mocked((await import("workflow/api")).start).mock.calls;
    const tap = (data: string) => bot.handleUpdate({ update_id: uid++, callback_query: { id: "1", chat_instance: "1", data, from: { id: OWNER, is_bot: false, first_name: "me" }, message: msg("x").message } } as never);
    const plain = (text: string) => { const u = msg(text); delete (u.message as { entities?: unknown }).entities; return u; };

    it.each([
      "/reel UPI new charges", "/Reel UPI new charges", "- /reel UPI new charges", "• /reel UPI new charges", "`/reel UPI new charges`",
      "/reel\nUPI new charges", "- /reel UPI new charges\n- /reel mummy using AI", "reel UPI new charges", "Reel about UPI new charges",
    ])("takes the topic from %j", async (text) => {
      const calls = await started();
      const before = calls.length;
      await bot.handleUpdate(plain(text));
      expect(calls.length).toBe(before); // which style comes first
      expect(lastText()).toContain('Which account for "UPI new charges"');
      await tap("acc:tech");
      expect(calls.length).toBe(before);
      expect(lastReply()).toContain('Which style for "UPI new charges"');
      await tap("look:classic");
      expect(calls.length).toBe(before + 1);
      expect(calls.at(-1)![1]).toEqual([{ manual: true, forceTopic: "UPI new charges", format: "reel", look: "classic" }]);
      expect(sent.slice(-2).some((x) => String(x.payload.text ?? "").includes("about UPI new charges"))).toBe(true);
    });

    it("asks when there's no topic, and uses the next message", async () => {
      const calls = await started();
      const before = calls.length;
      await bot.handleUpdate(msg("/reel"));
      expect(calls.length).toBe(before);
      expect(lastText()).toContain("Send me the topic");
      await bot.handleUpdate(msg("UPI new charges"));
      await tap("acc:tech");
      await tap("look:film");
      expect(calls.at(-1)![1]).toEqual([{ manual: true, forceTopic: "UPI new charges", format: "reel", look: "film" }]);
      await tap("look:film"); // tapped twice
      await bot.handleUpdate(msg("thanks"));
      expect(calls.length).toBe(before + 1);
    });

    it("can still pick the topic itself", async () => {
      const calls = await started();
      const before = calls.length;
      await bot.handleUpdate(msg("/reel"));
      await tap("go:reel");
      await tap("acc:tech");
      await tap("look:sets");
      expect(calls.length).toBe(before + 1);
      expect(calls.at(-1)![1]).toEqual([{ manual: true, forceTopic: undefined, format: "reel", look: "sets" }]);
    });

    it("asks a story's style too, and only offers the ones that can tell it", async () => {
      const calls = await started();
      const before = calls.length;
      await bot.handleUpdate(msg("/story udhaar at the chai stall"));
      expect(calls.length).toBe(before);
      await tap("acc:tech");
      expect(lastReply()).toContain("Pixel story");
      expect(lastReply()).not.toContain("Classic");
      await tap("look:pixel");
      expect(calls.at(-1)![1]).toEqual([{ manual: true, forceTopic: "udhaar at the chai stall", format: "series", look: "pixel" }]);
    });

    it("makes a reel for another account, in one of its own styles only", async () => {
      const calls = await started();
      const before = calls.length;
      await bot.handleUpdate(msg("/reel Mummy vs AC"));
      expect(lastText()).toContain("not connected yet, so preview only");
      await tap("look:pixel"); // an old button, before the account was picked
      expect(calls.length).toBe(before);
      await tap("acc:comedy");
      expect(lastReply()).toContain("Pixel story");
      expect(lastReply()).not.toContain("Classic");
      await tap("look:classic");
      expect(calls.length).toBe(before);
      await tap("look:pixel");
      expect(calls.at(-1)![1]).toEqual([{ manual: true, forceTopic: "Mummy vs AC", format: "reel", look: "pixel", brand: "comedy" }]);
      await bot.handleUpdate(msg("/accounts"));
      expect(lastText()).toContain("Tech &amp; News");
      expect(lastText()).toContain("not connected yet");
    });

    it("asks what to make for an information account", async () => {
      const calls = await started();
      await bot.handleUpdate(msg("/new why is petrol taxed twice"));
      await tap("acc:whyclub");
      expect(lastReply()).toContain("A post or a reel for 🤔 The Why Club?");
      await tap("mk:post");
      expect(calls.at(-1)![1]).toEqual([{ manual: true, forceTopic: "why is petrol taxed twice", brand: "whyclub" }]);
      await bot.handleUpdate(msg("/new"));
      await tap("acc:whyclub");
      await tap("mk:reel");
      await tap("look:classic");
      expect(calls.at(-1)![1]).toEqual([{ manual: true, forceTopic: undefined, format: "reel", look: "classic", brand: "whyclub" }]);
    });

    it("saves your own post for the account you tap, and gives a draft to another one", async () => {
      const { db, schema } = await import("@/lib/db");
      const { desc } = await import("drizzle-orm");
      const newest = async () => (await db().select().from(schema.drafts).orderBy(desc(schema.drafts.id)).limit(1))[0];
      await bot.handleUpdate(msg("/add Why do cats purr?"));
      await tap("acc:whyclub");
      const d = await newest();
      expect(d).toMatchObject({ brand: "whyclub", variants: [{ text: "Why do cats purr?" }] });
      await tap(`mv:${d.id}`);
      expect(JSON.stringify(sent.findLast((x) => x.method === "editMessageReplyMarkup")?.payload)).toContain(`mv:${d.id}:comedy`);
      await tap(`mv:${d.id}:comedy`);
      expect((await newest()).brand).toBe("comedy");
      await bot.handleUpdate(msg("/add tech straight to it"));
      expect(await newest()).toMatchObject({ brand: "tech", variants: [{ text: "straight to it" }] });
    });

    it("forgets the style question when you do something else", async () => {
      const calls = await started();
      const before = calls.length;
      await bot.handleUpdate(msg("/reel UPI new charges"));
      await bot.handleUpdate(msg("never mind"));
      await tap("look:sets");
      expect(calls.length).toBe(before);
    });

    it("leaves ordinary sentences and edits alone", async () => {
      const calls = await started();
      const before = calls.length;
      await bot.handleUpdate(plain("really nice post"));
      await bot.handleUpdate(plain("see https://x.com/reel for more"));
      expect(calls.length).toBe(before);
    });
  });

  it("gives only the owner a short-lived dashboard login link", async () => {
    process.env.APP_URL = "https://dashboard.example.com";
    process.env.SESSION_SECRET = "test-secret-for-bot-login";
    await bot.handleUpdate(msg("/login"));
    const markup = sent.at(-1)?.payload.reply_markup as { inline_keyboard: { url: string }[][] };
    const url = new URL(markup.inline_keyboard[0][0].url);
    expect(url.origin).toBe("https://dashboard.example.com");
    const { verifyTelegramLoginToken } = await import("@/lib/auth");
    expect(await verifyTelegramLoginToken(url.searchParams.get("token")!)).toBe(String(OWNER));
  });

  it("sends the dashboard link directly to the owner and throttles repeat requests", async () => {
    process.env.APP_URL = "https://dashboard.example.com";
    process.env.SESSION_SECRET = "test-secret-for-bot-login";
    const { requestLoginLink } = await import("@/app/login/actions");
    const before = sent.length;
    await expect(requestLoginLink()).rejects.toThrow("NEXT_REDIRECT");
    expect(sent.at(-1)?.payload).toMatchObject({ chat_id: String(OWNER), protect_content: true });
    await expect(requestLoginLink()).rejects.toThrow("NEXT_REDIRECT");
    expect(sent).toHaveLength(before + 1);
  });

  it("runs the onboarding interview and saves answers", async () => {
    await bot.handleUpdate(msg("/start"));
    expect(lastText()).toContain("1/12");
    await bot.handleUpdate(msg("I build Next.js apps and Postgres stuff at a startup"));
    expect(lastText()).toContain("2/12");
    for (let i = 2; i <= 12; i++) await bot.handleUpdate(msg(i === 5 ? "/skip" : `answer ${i}`));
    expect(sent.some((s) => String(s.payload.text ?? "").includes("Your style card"))).toBe(true);
    const { interviewAnswers } = await import("@/lib/actions/onboarding");
    expect((await interviewAnswers()).length).toBe(11); // one skipped
    await bot.handleUpdate(msg("- lowercase\n- no emojis"));
    const { getSettings } = await import("@/lib/settings");
    const s = await getSettings();
    expect(s.onboarded).toBe(true);
    expect(s.styleCard).toContain("lowercase");
  });

  it("pause / resume flips the kill switch", async () => {
    const { getSettings } = await import("@/lib/settings");
    await bot.handleUpdate(msg("/pause"));
    expect((await getSettings()).paused).toBe(true);
    await bot.handleUpdate(msg("/status"));
    expect(lastText()).toContain("PAUSED");
    await bot.handleUpdate(msg("/resume"));
    expect((await getSettings()).paused).toBe(false);
  });

  it("validates /slot and /topics", async () => {
    await bot.handleUpdate(msg("/slot 25:99"));
    expect(lastText()).toContain("Usage");
    await bot.handleUpdate(msg("/slot 05:00"));
    expect(lastText()).toContain("earliest slot is 07:00");
    await bot.handleUpdate(msg("/slot 20:15 09:30"));
    await bot.handleUpdate(msg("/topics Rust; Postgres; career"));
    const { getSettings } = await import("@/lib/settings");
    const s = await getSettings();
    expect(s.fixedSlots).toEqual(["09:30", "20:15"]);
    await bot.handleUpdate(msg("/plan"));
    expect(lastText()).toContain("09:30");
    await bot.handleUpdate(msg("/slot auto"));
    expect((await getSettings()).fixedSlots).toEqual([]);
    expect(s.pillars).toEqual(["Rust", "Postgres", "career"]);
  });

  it("edit mode stores your version and learns from it", async () => {
    const { db, schema } = await import("@/lib/db");
    const [d] = await db()
      .insert(schema.drafts)
      .values({ status: "pending", pillar: "Rust", format: "take", variants: [{ text: "original draft text" }] })
      .returning();
    await bot.handleUpdate({
      update_id: uid++,
      callback_query: { id: "cb1", chat_instance: "x", from: { id: OWNER, is_bot: false, first_name: "me" }, data: `ed:${d.id}`, message: { message_id: 1, date: 0, chat: { id: OWNER, type: "private", first_name: "me" } } },
    } as never);
    await bot.handleUpdate(msg("x".repeat(300)));
    expect(lastText()).toContain("over 280");
    await bot.handleUpdate(msg("my own better version"));
    const { getDraft } = await import("@/lib/actions/drafts");
    expect((await getDraft(d.id))?.editedText).toBe("my own better version");
    const edits = await db().select().from(schema.voiceSamples);
    expect(edits.some((e) => e.kind === "edit" && e.prompt === "original draft text")).toBe(true);
  });

  it("approving a draft with no workflow posts it directly (dry run) exactly once", async () => {
    const { db, schema } = await import("@/lib/db");
    const [d] = await db().insert(schema.drafts).values({ status: "pending", variants: [{ text: "ship it" }] }).returning();
    const cb = (data: string) => ({
      update_id: uid++,
      callback_query: { id: `cb${uid}`, chat_instance: "x", from: { id: OWNER, is_bot: false, first_name: "me" }, data, message: { message_id: 1, date: 0, chat: { id: OWNER, type: "private", first_name: "me" } } },
    });
    await bot.handleUpdate(cb(`ap:${d.id}`) as never);
    const confirm = confirmation();
    expect((await db().select().from(schema.posts)).some(p => p.draftId === d.id)).toBe(false);
    await bot.handleUpdate(cb(confirm) as never);
    await bot.handleUpdate(cb(confirm) as never);
    const posts = await db().select().from(schema.posts);
    expect(posts.filter((p) => p.draftId === d.id).length).toBe(1);
    const answers = sent.filter((s) => s.method === "answerCallbackQuery").map((s) => s.payload.text);
    expect(answers).toContain("Posted.");
    expect(answers.at(-1)).toContain("already posted");
  });

  const cbq = (data: string) => ({
    update_id: uid++,
    callback_query: { id: `cb${uid}`, chat_instance: "x", from: { id: OWNER, is_bot: false, first_name: "me" }, data, message: { message_id: 1, date: 0, chat: { id: OWNER, type: "private", first_name: "me" } } },
  });

  it("opens Classic drafts and redraws the selected edition without publishing", async () => {
    const { db, schema } = await import("@/lib/db");
    const { start } = await import("workflow/api");
    const [d] = await db().insert(schema.drafts).values({
      status: "pending", format: "reel", look: "classic",
      variants: [{ text: "One script", asset: { kind: "reel", style: "explainer", hook: "Start", hookIcon: "code",
        narrator: "male", scenes: [], end: "End", endIcon: "code", endVoice: "male" } }],
    }).returning();
    await bot.handleUpdate(msg("/drafts"));
    expect(JSON.stringify(sent.at(-1)?.payload.reply_markup)).toContain(`review:${d.id}`);
    await bot.handleUpdate(cbq(`style:${d.id}`) as never);
    const menu = sent.findLast(x => x.method === "editMessageReplyMarkup");
    expect(JSON.stringify(menu?.payload.reply_markup)).toContain(`style:${d.id}:15`);
    await bot.handleUpdate(cbq(`style:${d.id}:15`) as never);
    expect(start).toHaveBeenLastCalledWith(expect.any(Function), [d.id, 15]);
    vi.stubEnv("GROQ_API_KEY_3", "test-private-value");
    try {
      await bot.handleUpdate(msg("/keys"));
      expect(lastText()).toContain("#3");
      expect(lastText()).not.toContain("test-private-value");
    } finally {
      vi.unstubAllEnvs();
    }
    await bot.handleUpdate(msg("/usage"));
    expect(lastText()).toContain("API usage");
  });

  it("rejects a confirmation after the content changes", async () => {
    const { db, schema } = await import("@/lib/db");
    const { editDraft, getDraft } = await import("@/lib/actions/drafts");
    const [d] = await db().insert(schema.drafts).values({ status: "pending", variants: [{ text: "old copy" }] }).returning();
    await bot.handleUpdate(cbq(`pn:${d.id}`) as never);
    const data = confirmation();
    await editDraft(d.id, "revised copy");
    await bot.handleUpdate(cbq(data) as never);
    expect(lastReply()).toContain("changed");
    expect((await getDraft(d.id))?.status).toBe("pending");
  });

  it("allows an expired draft with a stale hook to post exactly once", async () => {
    const { db, schema } = await import("@/lib/db");
    const { resumeHook } = await import("workflow/api");
    const { getDraft } = await import("@/lib/actions/drafts");
    const before = vi.mocked(resumeHook).mock.calls.length;
    const [d] = await db().insert(schema.drafts).values({ status: "expired", hookToken: "old-hook", scheduledFor: new Date(0), variants: [{ text: "missed yesterday, still worth posting" }] }).returning();
    await bot.handleUpdate(cbq(`pn:${d.id}`) as never);
    const confirm = confirmation();
    expect((await db().select().from(schema.posts)).some(p => p.draftId === d.id)).toBe(false);
    await bot.handleUpdate(cbq(confirm) as never);
    await bot.handleUpdate(cbq(confirm) as never);
    expect((await getDraft(d.id))?.status).toBe("posted");
    expect((await db().select().from(schema.posts)).filter((p) => p.draftId === d.id)).toHaveLength(1);
    expect(vi.mocked(resumeHook).mock.calls).toHaveLength(before);
  });

  it("delivers text and the image when an expired draft is approved in manual mode", async () => {
    const { db, schema } = await import("@/lib/db");
    const dryRun = process.env.DRY_RUN;
    const publisher = process.env.PUBLISHER;
    process.env.DRY_RUN = "0";
    process.env.PUBLISHER = "manual";
    try {
      const [d] = await db().insert(schema.drafts).values({ status: "expired", variants: [{ text: "late manual post", assetUrl: "https://example.com/late.png" }] }).returning();
      const before = sent.length;
      await bot.handleUpdate(cbq(`pn:${d.id}`) as never);
      await bot.handleUpdate(cbq(confirmation()) as never);
      const out = sent.slice(before);
      expect(out.some((s) => s.method === "sendDocument")).toBe(true);
      expect(out.some((s) => String(s.payload.text).includes("late manual post") && JSON.stringify(s.payload.reply_markup).includes("intent/post"))).toBe(true);
    } finally {
      process.env.DRY_RUN = dryRun;
      if (publisher === undefined) delete process.env.PUBLISHER;
      else process.env.PUBLISHER = publisher;
      const { setBotState } = await import("@/lib/actions/onboarding");
      await setBotState(String(OWNER), "idle");
    }
  });

  it("keeps expired approvals subject to the pause switch", async () => {
    const { db, schema } = await import("@/lib/db");
    const { getDraft } = await import("@/lib/actions/drafts");
    const [d] = await db().insert(schema.drafts).values({ status: "expired", variants: [{ text: "wait until resumed" }] }).returning();
    await bot.handleUpdate(msg("/pause"));
    await bot.handleUpdate(cbq(`ap:${d.id}`) as never);
    expect((await getDraft(d.id))?.status).toBe("expired");
    expect(sent.at(-1)?.payload.text).toContain("paused");
    await bot.handleUpdate(msg("/resume"));
  });

  it("replaces the first variant's photo when a different variant is selected", async () => {
    const { db, schema } = await import("@/lib/db");
    const [d] = await db().insert(schema.drafts).values({ status: "expired", variants: [
      { text: "first", assetUrl: "https://example.com/first.png" },
      { text: "second", assetUrl: "https://example.com/second.png" },
      { text: "text only" },
    ] }).returning();
    const update = cbq(`pk:${d.id}:1`);
    Object.assign(update.callback_query.message, { photo: [{ file_id: "old-photo" }] });
    const before = sent.length;
    await bot.handleUpdate(update as never);
    const media = sent.slice(before).find((s) => s.method === "editMessageMedia");
    expect(media).toBeDefined();
    expect(media?.payload.media).toMatchObject({ type: "photo", caption: expect.stringContaining("second") });
    const input = (media?.payload.media as { media: { fileData: URL } }).media;
    expect(String(input.fileData)).toBe("https://example.com/second.png");
    const textUpdate = cbq(`pk:${d.id}:2`);
    Object.assign(textUpdate.callback_query.message, { photo: [{ file_id: "old-photo" }] });
    const textBefore = sent.length;
    await bot.handleUpdate(textUpdate as never);
    expect(sent.slice(textBefore).some((s) => s.method === "sendMessage" && String(s.payload.text).includes("text only"))).toBe(true);
    expect(sent.slice(textBefore).some((s) => s.method === "deleteMessage")).toBe(true);
  });

  function mockOembed() {
    const real = globalThis.fetch;
    return vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      if (String(url).startsWith("https://publish.x.com/oembed"))
        return Response.json({ author_url: "https://x.com/somedev", html: '<blockquote><p lang="en">pnpm workspaces &amp; turbo are <a href="#">overkill</a> for 2 packages</p>&mdash; dev</blockquote>' });
      return real(url, init);
    });
  }

  it("a pasted post link turns into reply ideas with a pre-filled reply button", async () => {
    const spy = mockOembed();
    const before = sent.length;
    await bot.handleUpdate(msg("https://x.com/somedev/status/1850000000000000001?s=20"));
    spy.mockRestore();
    const out = sent.slice(before).filter((s) => s.method === "sendMessage");
    const ideas = out.filter((s) => String(s.payload.text).startsWith("→"));
    expect(ideas.length).toBe(2);
    const kb = JSON.stringify(ideas[0].payload.reply_markup);
    expect(kb).toContain("in_reply_to=1850000000000000001");
    const { db, schema } = await import("@/lib/db");
    const rows = await db().select().from(schema.replySuggestions);
    expect(rows.some((r) => r.handle === "somedev" && r.tweetText.includes("pnpm workspaces & turbo are overkill"))).toBe(true);
  });

  it("offers a free comment flow with links to your posts and review-before-posting instructions", async () => {
    const { db, schema } = await import("@/lib/db");
    const [post] = await db().insert(schema.posts).values({ provider: "manual", tweetId: "1850000000000000100", text: "my original post" }).returning();
    await bot.handleUpdate(msg("/comments"));
    expect(lastText()).toContain("press Post yourself");
    expect(lastText()).toContain("No paid X API");
    expect(JSON.stringify(sent.at(-1)?.payload.reply_markup)).toContain(`Comments on post #${post.id}`);
    await bot.handleUpdate(msg("/cancel"));
  });

  it("drafts responses to a comment using only its public embed and targets the comment's link", async () => {
    const spy = mockOembed();
    try {
      const before = sent.length;
      await bot.handleUpdate(msg("/comments https://x.com/somedev/status/1850000000000000101"));
      const options = sent.slice(before).filter((s) => String(s.payload.text).startsWith("→"));
      expect(options).toHaveLength(2);
      expect(JSON.stringify(options[0].payload.reply_markup)).toContain("in_reply_to=1850000000000000101");
      expect(spy.mock.calls.every(([url]) => String(url).startsWith("https://publish.x.com/oembed"))).toBe(true);
      const { getBotState } = await import("@/lib/actions/onboarding");
      expect((await getBotState(String(OWNER))).mode).toBe("idle");
    } finally {
      spy.mockRestore();
    }
  });

  it("uses pasted comment text when the embed is unavailable, preserving the reply target", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("not found", { status: 404 }));
    try {
      await bot.handleUpdate(msg("/comments https://x.com/somedev/status/1850000000000000102"));
      expect(lastText()).toContain("Paste its text");
      const before = sent.length;
      await bot.handleUpdate(msg("Would a transaction prevent partial writes here? Original post context: https://x.com/me/status/1850000000000000100"));
      const options = sent.slice(before).filter((s) => String(s.payload.text).startsWith("→"));
      expect(options).toHaveLength(2);
      expect(JSON.stringify(options[0].payload.reply_markup)).toContain("in_reply_to=1850000000000000102");
      expect(spy).toHaveBeenCalledTimes(1);
      const { db, schema } = await import("@/lib/db");
      const rows = await db().select().from(schema.replySuggestions);
      expect(rows.some((r) => r.tweetId === "1850000000000000102" && r.tweetText.includes("partial writes"))).toBe(true);
    } finally {
      spy.mockRestore();
    }
  });

  it("manual mode: after a handoff, your link attaches to the post (and someone else's can still get reply ideas)", async () => {
    const { db, schema } = await import("@/lib/db");
    const { setBotState } = await import("@/lib/actions/onboarding");
    const [p] = await db().insert(schema.posts).values({ provider: "manual", text: "my post", pillar: "Rust", format: "take" }).returning();
    await setBotState(String(OWNER), "awaitlink", { postId: p.id });
    await bot.handleUpdate(msg("https://x.com/me/status/777"));
    expect(lastText()).toContain(`post #${p.id}`);
    expect(JSON.stringify(sent.at(-1)?.payload.reply_markup)).toContain(`ml:${p.id}:777`);
    await bot.handleUpdate(cbq(`ml:${p.id}:777`) as never);
    const [after] = await db().select().from(schema.posts).where((await import("drizzle-orm")).eq(schema.posts.id, p.id));
    expect(after.tweetId).toBe("777");
    const { getBotState } = await import("@/lib/actions/onboarding");
    expect((await getBotState(String(OWNER))).mode).toBe("idle");
  });

  it("a 1-tap rating records a score once and trains the bandit", async () => {
    const { db, schema } = await import("@/lib/db");
    const { eq } = await import("drizzle-orm");
    const [p] = await db().insert(schema.posts).values({ provider: "manual", tweetId: "778", text: "rated post", pillar: "Rust", format: "take" }).returning();
    await bot.handleUpdate(cbq(`rt:${p.id}:4`) as never);
    await bot.handleUpdate(cbq(`rt:${p.id}:1`) as never);
    const ms = await db().select().from(schema.metrics).where(eq(schema.metrics.postId, p.id));
    expect(ms.length).toBe(1);
    expect(ms[0].score).toBeGreaterThan(0.05);
    const { getSettings } = await import("@/lib/settings");
    expect((await getSettings()).bandit["Rust|take"]).toBeDefined();
    const answers = sent.filter((s) => s.method === "answerCallbackQuery").map((s) => String(s.payload.text));
    expect(answers.at(-1)).toContain("Already rated");
  });

  it("free mode: choosing a bio doesn't call X, it tells you where to paste it", async () => {
    const { db, schema } = await import("@/lib/db");
    const [c] = await db().insert(schema.profileChanges).values({ field: "bio", value: "TypeScript, Postgres, and whatever broke today" }).returning();
    const f = vi.spyOn(globalThis, "fetch");
    await bot.handleUpdate(cbq(`pa:${c.id}`) as never);
    expect(f).not.toHaveBeenCalled();
    f.mockRestore();
    expect(lastText()).toContain("x.com/settings/profile");
  });

  it("reports tokens separately for concurrent drafts and adds redraws", async () => {
    const { meterDraft, recordTokens } = await import("@/lib/llm/meter");
    const { draftTokenReport } = await import("@/lib/usage");
    await Promise.all([71, 72].map(id => meterDraft(id, async () => {
      await Promise.resolve();
      await recordTokens("gemini", { inputTokens: id, outputTokens: 5 });
    })));
    await meterDraft(71, () => recordTokens("gemini", { inputTokens: 10, outputTokens: 2 }));
    await meterDraft(71, () => recordTokens("groq", { inputTokens: 1, outputTokens: 1 }));
    await recordTokens("gemini", { inputTokens: 999 });
    expect(await draftTokenReport(72)).toEqual({input: 72, output: 5});
    await bot.handleUpdate(msg("/usage 71"));
    expect(lastText()).toContain("90 reported tokens");
    expect(lastText()).toContain("82 input · 8 output");
  });
});
