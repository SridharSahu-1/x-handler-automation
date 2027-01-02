import { renderPanel } from "./devices";
import { editions } from "../video/classic/design";
import { redrawDraft } from "@/workflows/redraw";
import { account, inventory, metric } from "../api-accounts";
import { trackedFetch, draftTokenReport, usageNote, usageReport } from "../usage";
import { createHash } from "node:crypto";
import { Bot, InlineKeyboard, InputFile, type Context } from "grammy";
import { experimental_transcribe as transcribe } from "ai";
import { createGroq } from "@ai-sdk/groq";
import { and, desc, eq, gte, inArray, lt } from "drizzle-orm";
import { start } from "workflow/api";
import { loginLink } from "./login";
import { canReviewDraft } from "../draft-status";
import { env, optionalEnv, isDryRun } from "../env";
import { db, schema } from "../db";
import { getSettings, setSetting } from "../settings";
import { addContent, destinationOptions, setDestinations, decide, editDraft, getDraft, deletePost, latestPendingDraft, attachTweet, draftParts, joinThread } from "../actions/drafts";
import { suggestRepliesFor, suggestRepliesTo, fetchTweet, replyIntentUrl, canSearchPosts } from "../actions/replies";
import { recordRating } from "../actions/learning";
import { publisherMode, canEditProfile } from "../publisher";
import { tweetIdFromUrl } from "../publisher/buffer";
import { hasBuffer } from "../publisher/connections";
import { getBotState, setBotState, saveInterviewAnswer, draftStyleCard, finishOnboarding, resetInterview } from "../actions/onboarding";
import { proposeProfile, applyProfileChange, proposeAvatar, proposeBanner, PROFILE_EDIT_URL } from "../actions/profile";
import { INTERVIEW_QUESTIONS } from "../content/voice";
import { draftKeyboard, sendDraftCard, refreshDraftCard } from "./send";
import { storeFile } from "../assets/store";
import { recentUnusedTrends, collectTrends } from "../trends";
import { slotDate, fmtLocal } from "../time";
import { minutes, MIN_GAP_MIN } from "../growth/times";
import { dailyPost } from "@/workflows/daily-post";
import { cleanCommand, MENU, spokenCommand } from "./commands";
import { replySuggestions } from "@/workflows/replies";
import { regulars, setRegular, followSuggestions } from "../growth/accounts";
import { allTopics, saveBuildNote } from "../content/pipeline";
import { GOALS } from "../growth/coach";
import { isLook, LOOKS, STORY_LOOKS, takes, type Look } from "../formats";
import { MAIN, SERVICES, SERVICE_NAMES, defaultNetworks, allBrands, brandName, brandSettings, isBrand, isConnected, looksOf, sideBrands, type Brand } from "../brands";
import { moveDraft } from "../actions/move";

const REGEN_REASONS: Record<string, string> = {
  formal: "Too formal / stiff. Write more casually, like texting a dev friend.",
  boring: "Boring / obvious. Needs a sharper, less obvious angle or a concrete surprising detail.",
  topic: "Wrong topic for this account.",
  ai: "Sounds AI-written. More specific, less polished, fewer tidy parallel structures.",
};

const HELP = `<b>Publishing</b>
/drafts — review, switch accounts and choose networks
/devices — download the Mac worker or manage devices
/worker — download the Mac worker ZIP
/keys — configured API slots
/usage — API calls and tokens across accounts
/usage 123 — model tokens for draft #123
<b>Growing (your daily coach)</b>
/today - today's plan: replies, follows, regulars, profile fixes
/recap - how today went, with suggestions
/build &lt;what you did&gt; - turn today's work into a build-in-public post
/regular @handle - add someone you'll reply to most days (/regular -@handle removes)
/regulars - your regulars, with links
/follow - a few accounts worth following
I message you at 9:00 with the plan and at 21:00 with the recap.

<b>Your 3 posts a day</b>
/plan - today's posts and times, and which times work best for you
/slot auto - let me pick the best times (default)
/slot 09:30 13:30 20:30 - fix the times yourself (1 to 3)
/reel [topic] - make a short vertical video now
/story [topic] - a story in 3 parts; /story on its own makes the next part

<b>Commands</b>
/login - get a dashboard sign-in link (valid for 5 minutes)
/new [topic] - choose an account and draft a post
/add &lt;your text&gt; - save your own post for one of your accounts
/thread [topic] - draft a thread (deep-dive, 4-7 posts)
/trend - a take on what's trending on X right now
/meme [topic] - an Indian meme with a meme card
/random - a short random thought, no research
/accounts - your accounts, what each posts and where
(on a draft: 📍 picks the networks, 🔀 gives it to another account)
/status - what's happening today
/pause · /resume - kill switch for all posting
/stats - last 7 days
/trends - today's top trends
/comments [comment link] - respond to comments without X API fees
/replies - find fresh posts in your niche and draft replies (you post them)
(paste any X post link and I'll draft replies to it)
/profile - propose name/bio/location
/banner - propose a banner
/dp - send 1-5 photos of you, I'll make a profile pic
/intro - draft your pinned intro post
/interview - redo the voice interview
/voice &lt;text&gt; - add something you wrote as a voice sample
/topics a; b; c; d - set content pillars
/delete &lt;postId&gt; - delete a post
/cancel - leave edit/interview mode`;

function isOwner(ctx: Context) {
  return String(ctx.chat?.id ?? "") === env("TELEGRAM_CHAT_ID");
}

async function transcribeVoice(ctx: Context): Promise<string | null> {
  const a = account("groq");
  const fileId = ctx.message?.voice?.file_id ?? ctx.message?.audio?.file_id;
  if (!a || !fileId) return null;
  const file = await ctx.api.getFile(fileId);
  const audio = new Uint8Array(await (await fetch(`https://api.telegram.org/file/bot${env("TELEGRAM_BOT_TOKEN")}/${file.file_path}`)).arrayBuffer());
  const { text } = await transcribe({ model: createGroq({ apiKey: a.key, fetch: trackedFetch(metric("groq-audio", a.slot)) }).transcription("whisper-large-v3-turbo"), audio });
  return text.trim();
}

type AskedFormat = "reel" | "series" | "meme" | "thread";
const LABELS = {
  reel: "a reel (script, checks, then the video)",
  series: "a story reel (script, checks, then the video)",
  meme: "a meme",
  thread: "a thread",
  trending: "a take on what's trending",
  random: "a random thought",
};
/** How long a "what topic?" question waits for its answer. */
const TOPIC_WAIT_MS = 15 * 60_000;

/** What a reel still needs before it can start. */
type ReelAsk = { format: "reel" | "series"; topic?: string; brand?: Brand };

/** Reels and stories can be for any account, in several looks, so it asks: first which account, then which style. The topic waits in the bot's state: it can be longer than a button may carry. */
async function askReel(ctx: Context, ask: ReelAsk): Promise<unknown> {
  const chatId = String(ctx.chat!.id), { format, topic, brand } = ask;
  // In the middle of something else (the interview, an edit): don't lose it to a question.
  if (!["idle", "topic", "look", "awaitlink"].includes((await getBotState(chatId)).mode)) return startDraft(ctx, format, topic, format === "series" ? STORY_LOOKS[0] : (await getSettings()).reelLook, brand ?? "tech");
  await setBotState(chatId, "look", { topic: topic ?? null, format, brand: brand ?? null, at: Date.now() });
  const kb = new InlineKeyboard(), about = topic ? ` for "${topic.slice(0, 120)}"` : "";
  const s = await getSettings();
  if (!brand) {
    const all = allBrands(s);
    for (const b of all) kb.text(brandName(s, b), `acc:${b}`).row();
    return ctx.reply(`Which account${about}?\n\n${all.map((b) => `${brandName(s, b)}: ${brandSettings(s, b).about}${b !== MAIN && !isConnected(brandSettings(s, b)) ? " (not connected yet, so preview only)" : ""}`).join("\n")}`, { reply_markup: kb });
  }
  const looks = looksOf(s, brand).filter((k) => format !== "series" || (STORY_LOOKS as readonly Look[]).includes(k));
  for (const k of looks) kb.text(LOOKS[k].name, `look:${k}`).row();
  return ctx.reply(`Which style${about}?\n\n${looks.map((k) => `${LOOKS[k].name}: ${LOOKS[k].about}`).join("\n")}`, { reply_markup: kb });
}

async function startDraft(ctx: Context, format: keyof typeof LABELS, topic?: string, look?: Look, brand?: Brand): Promise<unknown> {
  if ((format === "reel" || format === "series") && !look) return askReel(ctx, { format, topic, brand });
  const side = brand && brand !== MAIN ? brand : undefined;
  const run = await start(dailyPost, [{ manual: true, forceTopic: topic, format, ...(look ? { look } : {}), ...(side ? { brand: side } : {}) }]);
  return ctx.reply(`On it: ${LABELS[format]}${side ? ` for ${brandName(await getSettings(), side)}` : ""}${look ? `, ${LOOKS[look].name}` : ""}${topic ? ` about ${topic}` : ""}. Takes ${takes(format, look)} min. Run ${run.runId.slice(-8)}`);
}

/** Which accounts exist, where each posts and when. */
async function accountsText() {
  const s = await getSettings();
  const lines = [`<b>${escapeHtml(brandName(s, MAIN))}</b>: ✅ on, ${s.fixedSlots.length || s.postsPerDay} posts a day`];
  const many = (n: number, what: string) => (n ? `${n} ${what}${n > 1 ? "s" : ""}` : "");
  for (const b of sideBrands(s)) {
    const x = brandSettings(s, b), where = (to: readonly (typeof SERVICES)[number][]) => to.filter((k) => x.channels[k]).map((k) => SERVICE_NAMES[k]).join(", ") || "nowhere";
    const goes = `posts → ${where(x.posts)}, reels → ${where(x.reels)}`;
    const state = !isConnected(x) ? "🔌 not connected yet: you can make previews, nothing can be posted" : !x.on ? `⏸ connected (${goes}), daily posting off` : `✅ on, ${x.times.length ? `${x.times.length} a day` : [many(x.postsPerDay, "post"), many(x.perDay, "reel")].filter(Boolean).join(" + ") + " a day"} (${goes})`;
    lines.push(`<b>${escapeHtml(brandName(s, b))}</b>: ${state}`);
  }
  lines.push("", `Add accounts and change what they post: ${optionalEnv("APP_URL") ?? "Dashboard"}${optionalEnv("APP_URL") ? "/accounts" : " > Accounts"}`);
  return lines.join("\n");
}

async function askQuestion(ctx: Context, i: number) {
  await ctx.reply(`<b>${i + 1}/${INTERVIEW_QUESTIONS.length}</b> ${INTERVIEW_QUESTIONS[i]}\n\n<i>Answer by text or voice note, however you'd naturally say it. /skip to skip.</i>`, { parse_mode: "HTML" });
}

async function handleUserText(ctx: Context, text: string) {
  const chatId = String(ctx.chat!.id);
  const st = await getBotState(chatId);
  if (st.mode === "interview") {
    const i = Number(st.data.i ?? 0);
    if (text !== "/skip") await saveInterviewAnswer(i, text);
    if (i + 1 < INTERVIEW_QUESTIONS.length) {
      await setBotState(chatId, "interview", { i: i + 1 });
      return askQuestion(ctx, i + 1);
    }
    await setBotState(chatId, "idle");
    await ctx.reply("Thanks. Writing your style card…");
    const card = await draftStyleCard();
    await setBotState(chatId, "stylecard", { card });
    return ctx.reply(`<b>Your style card</b>\n\n${escapeHtml(card)}\n\nLooks right? Reply with an edited version, or tap OK.`, {
      parse_mode: "HTML",
      reply_markup: new InlineKeyboard().text("👍 OK", "sc:ok"),
    });
  }
  if (st.mode === "stylecard") {
    await finishOnboarding(text);
    await setBotState(chatId, "idle");
    return afterOnboarding(ctx);
  }
  const link = text.match(/https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/\S+\/status(?:es)?\/\d+\S*/)?.[0];
  if (st.mode === "topic") {
    await setBotState(chatId, "idle");
    if (!link && Date.now() - Number(st.data.at) < TOPIC_WAIT_MS) return startDraft(ctx, st.data.format as AskedFormat, text.trim());
    st.mode = "idle";
  }
  // Typing something else instead of tapping a style just moves on.
  if (st.mode === "look") {
    await setBotState(chatId, "idle");
    st.mode = "idle";
  }
  if (st.mode === "comments") {
    if (link && (typeof st.data.tweetId !== "string" || text.trim() === link)) return sendCommentIdeas(ctx, tweetIdFromUrl(link)!);
    if (typeof st.data.tweetId === "string") {
      await ctx.reply("Drafting responses from the comment text…");
      const { rows } = await suggestRepliesTo({ id: st.data.tweetId, handle: "commenter", text }, true);
      await setBotState(chatId, "idle");
      return sendReplyOptions(ctx, rows);
    }
    return ctx.reply("Paste the comment's X link first (Share → Copy link). /cancel to leave comment mode.");
  }
  if (link && (st.mode === "idle" || st.mode === "awaitlink")) return handleLink(ctx, link, st);
  if (st.mode === "edit") {
    const draftId = Number(st.data.draftId);
    const msg = await editDraft(draftId, text);
    if (msg.startsWith("Saved")) {
      await setBotState(chatId, "idle");
      const d = await getDraft(draftId);
      if (d) await sendDraftCard(d, "✏️ Your edit is in. Approve when ready.");
      return;
    }
    return ctx.reply(msg);
  }
  const asked = st.mode === "idle" ? spokenCommand(text) : null;
  if (asked) return startDraft(ctx, asked.format as AskedFormat, asked.topic);
  return ctx.reply("I didn't catch a command there. For a video, send: /reel your topic\n\n/help lists everything.");
}

/** A pasted post link: either the post you just published by hand, or something to reply to. */
async function handleLink(ctx: Context, link: string, st: { mode: string; data: Record<string, unknown> }) {
  const tweetId = tweetIdFromUrl(link)!;
  if (st.mode === "awaitlink") {
    const postId = Number(st.data.postId);
    return ctx.reply(`Is this post #${postId} that you just published, or one you want to reply to?`, {
      reply_markup: new InlineKeyboard().text(`📌 My post #${postId}`, `ml:${postId}:${tweetId}`).text("💬 Reply ideas", `rl:${tweetId}`),
    });
  }
  return sendReplyIdeas(ctx, tweetId);
}

async function sendReplyIdeas(ctx: Context, tweetId: string) {
  await ctx.reply("Reading the post and drafting replies…");
  const { tweet, rows } = await suggestRepliesFor(`https://x.com/i/status/${tweetId}`);
  if (!tweet) return ctx.reply("Couldn't read that post (deleted, protected, or not a post link).");
  return sendReplyOptions(ctx, rows);
}

async function sendCommentIdeas(ctx: Context, tweetId: string) {
  await ctx.reply("Reading the comment and drafting responses…");
  const tweet = await fetchTweet(`https://x.com/i/status/${tweetId}`).catch(() => null);
  if (!tweet) {
    await setBotState(String(ctx.chat!.id), "comments", { tweetId });
    return ctx.reply("I couldn't read that comment for free. Paste its text here instead; include your original post for context if needed. I'll keep the comment link so the reply opens in the right place. /cancel to stop.");
  }
  const { rows } = await suggestRepliesTo(tweet, true);
  await setBotState(String(ctx.chat!.id), "idle");
  return sendReplyOptions(ctx, rows);
}

async function sendReplyOptions(ctx: Context, rows: typeof schema.replySuggestions.$inferSelect[]) {
  if (!rows.length) return ctx.reply("Nothing worth adding to that one, honestly. Skip it and find a post where you've got a real take.");
  for (const r of rows) {
    await ctx.reply(`→ <code>${escapeHtml(r.suggestion)}</code>`, {
      parse_mode: "HTML",
      reply_markup: new InlineKeyboard().url("✍️ Reply on X", replyIntentUrl(r.tweetId, r.suggestion)).text("✅ Done", `rs:${r.id}:used`),
    });
  }
}

async function afterOnboarding(ctx: Context) {
  await ctx.reply(
    "You're set up. Next steps:\n1. /profile to get your name and bio\n2. /dp then send photos for a profile pic\n3. /banner\n4. /intro for your pinned intro post\n5. Follow 50-100 devs in your niche manually.\n\nDaily drafts start automatically at your slot. /new makes one right now.",
  );
}

/** Followers right now, from the public profile (free via Monid). */
async function followersLine() {
  try {
    const { hasMonid, xProfile } = await import("../research/monid");
    const { myHandle } = await import("../actions/comments");
    if (!hasMonid()) return "";
    const handle = await myHandle();
    const p = handle ? await xProfile(handle) : null;
    return p ? `Followers: ${p.followers} · following ${p.following} (@${p.handle})` : "";
  } catch {
    return "";
  }
}

/** One line for /status: whether posts also go to Threads. */
async function threadsStatus(enabled: boolean) {
  if (!(await hasBuffer())) return "";
  if (!enabled) return "Threads: off (Settings → Also post to Threads)";
  try {
    const { mainChannel } = await import("../publisher/buffer");
    return (await mainChannel("threads")) ? "Threads: ✅ connected, every post is copied there" : "Threads: not connected in Buffer";
  } catch (e) {
    return `Threads: couldn't check Buffer (${e instanceof Error ? e.message.slice(0, 80) : e})`;
  }
}

function escapeHtml(s: string) {
  return s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
}

let _bot: Bot | null = null;

export function getBot() {
  if (_bot) return _bot;
  const bot = new Bot(env("TELEGRAM_BOT_TOKEN"));

  // Only you. Everyone else gets silence.
  bot.use(async (ctx, next) => {
    if (!isOwner(ctx)) return;
    await next();
  });

  // Commands pasted with a bullet or quotes, or capitalised by a phone keyboard, count too.
  bot.use(async (ctx, next) => {
    const msg = ctx.message;
    const clean = msg?.text ? cleanCommand(msg.text) : null;
    if (msg && clean && (clean.text !== msg.text || !msg.entities?.some((e) => e.type === "bot_command" && e.offset === 0))) {
      msg.text = clean.text;
      msg.entities = [{ type: "bot_command", offset: 0, length: clean.length }];
    }
    await next();
  });

  const sendLogin = async (ctx: Context) => {
    const link = await loginLink();
    if (!link) return ctx.reply("Set APP_URL and SESSION_SECRET to enable dashboard login.");
    return ctx.reply(link.text, link.options);
  };
  bot.command("start", async (ctx) => {
    if (ctx.match === "login") return sendLogin(ctx);
    const s = await getSettings();
    if (s.onboarded) return ctx.reply(HELP, { parse_mode: "HTML" });
    await ctx.reply(
      `Hey 👋 Let's set up your account from scratch. I'll ask ${INTERVIEW_QUESTIONS.length} quick questions so posts sound like you, not like AI. Voice notes are great.${isDryRun() ? "\n\n(DRY_RUN is on, so nothing will actually be posted to X.)" : ""}`,
    );
    await setBotState(String(ctx.chat.id), "interview", { i: 0 });
    return askQuestion(ctx, 0);
  });
  bot.command("login", sendLogin);
  bot.command("help", async (ctx) => {
    await ctx.api.setMyCommands(MENU).catch(() => {}); // keeps the menu current after an update
    return ctx.reply(HELP, { parse_mode: "HTML" });
  });
  bot.command("cancel", async (ctx) => {
    await setBotState(String(ctx.chat.id), "idle");
    return ctx.reply("OK, back to normal.");
  });
  bot.command("skip", (ctx) => handleUserText(ctx, "/skip"));
  bot.command("interview", async (ctx) => {
    await resetInterview();
    await setBotState(String(ctx.chat.id), "interview", { i: 0 });
    return askQuestion(ctx, 0);
  });

  /** Asks which account something is for. The answer comes back as an `acc:` tap. */
  const askAccount = async (ctx: Context, data: Record<string, unknown>) => {
    const s = await getSettings(), kb = new InlineKeyboard();
    for (const b of allBrands(s)) kb.text(brandName(s, b), `acc:${b}`).row();
    await setBotState(String(ctx.chat!.id), "look", { ...data, at: Date.now() });
    return ctx.reply("Which account?", { reply_markup: kb });
  };
  bot.command("add", async (ctx) => {
    const text = ctx.match.trim(), [first] = text.split(/\s+/), rest = text.slice(first.length).trim();
    if (!text) return ctx.reply("Send /add followed by your post.");
    // "/add comedy your text" still skips the question.
    if (rest && isBrand(await getSettings(), first)) return ctx.reply(await addContent(first, rest));
    return askAccount(ctx, { format: "add", topic: text });
  });
  bot.command("new", (ctx) => askAccount(ctx, { format: "new", topic: ctx.match?.trim() || null }));
  const newPost = async (ctx: Context, topic?: string, brand: Brand = MAIN) => {
    const run = await start(dailyPost, [{ manual: true, forceTopic: topic, ...(brand === MAIN ? {} : { brand }) }]);
    return ctx.reply(`On it${brand === MAIN ? "" : ` for ${brandName(await getSettings(), brand)}`}${topic ? ` (topic: ${topic})` : ""}. Researching and drafting takes 1-3 min. Run ${run.runId.slice(-8)}`);
  };
  const startFormat = (format: AskedFormat | "trending" | "random") => async (ctx: Context) => {
    const topic = typeof ctx.match === "string" ? ctx.match.trim() || undefined : undefined;
    // Sent on its own (the command menu does that): ask, unless you're in the middle of something else.
    if (!topic && format in LABELS && format !== "trending" && format !== "random") {
      const chatId = String(ctx.chat!.id);
      if (["idle", "topic", "look"].includes((await getBotState(chatId)).mode)) {
        await setBotState(chatId, "topic", { format, at: Date.now() });
        return ctx.reply(`What should ${LABELS[format].split(" (")[0]} be about? Send me the topic.`, { reply_markup: new InlineKeyboard().text("🎲 You pick", `go:${format}`) });
      }
    }
    return startDraft(ctx, format, topic);
  };
  bot.command("thread", startFormat("thread"));
  bot.command(["trend", "trending"], startFormat("trending"));
  bot.command("meme", startFormat("meme"));
  bot.command("random", startFormat("random"));
  bot.command(["reel", "video"], startFormat("reel"));

  bot.command("story", async (ctx) => {
    const { unfinishedStory } = await import("../content/pipeline");
    const story = ctx.match.trim() ? null : await unfinishedStory();
    if (!story) return startFormat("series")(ctx);
    await ctx.reply(`Making part ${story.next}. For a new story instead, send: /story your topic`);
    return startDraft(ctx, "series", story.topic, story.look, story.brand);
  });

  bot.command("plan", async (ctx) => {
    const s = await getSettings();
    const { todaysPlan, bestTimes, usualTimes, usualRoles, ROLE_LABELS, slotLabel } = await import("../growth/plan");
    const clock = (d: Date) => d.toLocaleTimeString("en-GB", { timeZone: s.timezone, hour: "2-digit", minute: "2-digit" });
    const rows = await todaysPlan(s);
    const usual = await usualTimes(s);
    const roles = usualRoles(s, usual.length);
    const lines = rows.length
      ? ["🗓 <b>Today</b>", ...rows.map((r) => `${clock(r.at)} · ${escapeHtml(slotLabel(s, r))} · <i>${r.state}</i>${r.text ? `\n   ${escapeHtml(r.text.split("\n")[0].slice(0, 90))}` : ""}`)]
      : ["🗓 <b>No plan yet today</b> (I make it around 5:30 every morning). Most likely:", ...usual.map((t, i) => `${t} · ${ROLE_LABELS[roles[i]]}`)];
    const times = s.fixedSlots.length
      ? ["", `⏰ Times fixed by you. /slot auto to let me pick.`]
      : ["", "⏰ <b>Best times so far</b> (chance of beating your median post)", ...(await bestTimes(s)).map((w) => `${w.window}: ${w.times.map((t) => `${t.time} ${Math.round(t.mean * 100)}%${t.posts ? ` (${t.posts})` : ""}`).join(" · ")}`), "<i>(n) = your posts at that time. With no number it's still a starting guess.</i>"];
    return ctx.reply([...lines, ...times].join("\n"), { parse_mode: "HTML" });
  });

  bot.command("intro", async (ctx) => {
    const s = await getSettings();
    await start(dailyPost, [
      {
        manual: true,
        kind: "intro",
        forceTopic: `Pinned intro post: who the author is (from their notes) and what they'll post about (${s.pillars.join(", ")}). Human, specific, not a résumé, no "Hi everyone!" opener.`,
      },
    ]);
    return ctx.reply("Drafting your intro post…");
  });

  bot.command("today", async (ctx) => {
    await ctx.reply("Putting today's plan together…");
    const { morningBriefing } = await import("../growth/coach");
    await morningBriefing();
  });
  bot.command("recap", async (ctx) => {
    await ctx.reply("Checking how today went…");
    const { eveningRecap } = await import("../growth/coach");
    await eveningRecap();
  });
  bot.command("build", async (ctx) => {
    const note = ctx.match?.trim();
    if (!note) return ctx.reply("Tell me what you built, shipped, broke or learned, in a line or two:\n/build got the reply radar to rank 1k-50k accounts first; free API caps at 50 calls/hour so I added a budget guard");
    await saveBuildNote(note, true);
    const run = await start(dailyPost, [{ manual: true, forceTopic: note, format: "build" }]);
    return ctx.reply(`Drafting a build-in-public post from that. Takes 1-2 min. Run ${run.runId.slice(-8)}`);
  });
  bot.command("regular", async (ctx) => {
    const arg = (ctx.match ?? "").trim();
    if (!arg) return ctx.reply("Usage: /regular @handle (or /regular -@handle to remove)");
    const remove = arg.startsWith("-");
    try {
      const h = await setRegular(arg.replace(/^-/, ""), !remove);
      return ctx.reply(remove ? `Removed @${h} from your regulars.` : `⭐ @${h} is a regular. Their posts rank first in your reply ideas, and they show up in your morning plan.`);
    } catch (e) {
      return ctx.reply(e instanceof Error ? e.message : String(e));
    }
  });
  bot.command("regulars", async (ctx) => {
    const regs = await regulars();
    if (!regs.length) return ctx.reply("No regulars yet. Tap ⭐ on a reply idea, or /regular @handle. Aim for 15-20 Indian devs around your size whose posts you'd reply to most days.");
    const kb = new InlineKeyboard();
    regs.forEach((r, i) => {
      kb.url(`@${r.displayHandle}`, `https://x.com/${r.displayHandle}`);
      if (i % 3 === 2) kb.row();
    });
    return ctx.reply(`⭐ ${regs.length} regulars. Open each, reply to anything from today.`, { reply_markup: kb });
  });
  bot.command("follow", async (ctx) => {
    const list = await followSuggestions(8, (await getSettings()).xHandle);
    if (!list.length) return ctx.reply("No new suggestions yet: they come from accounts the reply radar keeps running into. Meanwhile, follow Indian devs (1k-50k followers) whose posts you replied to today.");
    const kb = new InlineKeyboard();
    list.forEach((a, i) => {
      kb.url(`➕ @${a.displayHandle}${a.followers ? ` · ${a.followers >= 1000 ? `${Math.round(a.followers / 100) / 10}k` : a.followers}` : ""}`, `https://x.com/${a.displayHandle}`);
      if (i % 2) kb.row();
    });
    return ctx.reply("Worth following (they keep showing up in your niche). Follow the ones you'd actually read:", { reply_markup: kb });
  });

  const queue = async (ctx: Context, before?: number, brand?: string) => {
    const s = await getSettings(), t = schema.drafts;
    const rows = await db().select().from(t).where(and(
      inArray(t.status, ["pending", "approved", "expired"]),
      before ? lt(t.id, before) : undefined, brand ? eq(t.brand, brand) : undefined,
    )).orderBy(desc(t.id)).limit(9);
    const kb = new InlineKeyboard();
    for (const d of rows.slice(0,8)) {
      const text = d.editedText ?? d.variants[d.chosen]?.text ?? d.format ?? "";
      kb.text(`#${d.id} · ${brandName(s,d.brand)} · ${text.slice(0,32)}`, `review:${d.id}`).row();
    }
    if (rows.length > 8) kb.text("Older drafts", `queue:${rows[7].id}:${brand ?? ""}`).row();
    if (brand || before) kb.text("All accounts", "queue:0").row();
    for (const account of allBrands(s)) {
      if (account !== brand) kb.text(brandName(s,account), `queue:0:${account}`).row();
    }
    return ctx.reply(`${brand ? brandName(s,brand) : "All accounts"} · ${rows.length ? "Choose a draft to review" : "No open drafts. Try /new or /add."}`, { reply_markup: kb });
  };
  bot.command("drafts", ctx => queue(ctx));
  bot.command("worker", async ctx => { await renderPanel(ctx, "download"); });
  bot.command("devices", ctx => renderPanel(ctx));

  bot.command("keys", ctx => {
    const rows = inventory();
    return ctx.reply(["Server API keys · configured slots", ...rows, rows.length ? "Use /usage for activity and /accounts for destinations." : "No numbered providers configured.", "Keep secrets in server settings. Never send keys here."].join("\n"));
  });

  bot.command("usage", async ctx => {
    const arg = ctx.match.trim().replace(/^#/, "");
    if (arg) {
      if (!/^\d+$/.test(arg) || !Number.isSafeInteger(Number(arg))) return ctx.reply("Use /usage or /usage 123 for a draft.");
      const totals = await draftTokenReport(Number(arg));
      if (!totals) return ctx.reply(`No model tokens recorded for draft #${arg}.`);
      return ctx.reply([`Draft #${arg} · ${totals.input + totals.output} reported tokens`,
        `${totals.input} input · ${totals.output} output`,
        "Includes metered draft steps and redraws. Excludes planning, research, speech synthesis and embeddings."].join("\n"));
    }
    const rows = await usageReport();
    const report = ["API usage · all accounts", ...rows.map(r =>
      `${r.api} · ${r.hour} this hour · ${r.today} today${r.api === "monid" ? "" : ` (${r.failed} failed)`} · ${r.week} in 7 days`),
      ...rows.filter(r => r.input != null || r.output != null).map(r =>
        `${r.api} today · ${r.input ?? "—"} input · ${r.output ?? "—"} output tokens`),
      rows.length ? "" : "No recorded calls in seven days.", "For a single draft use /usage 123.", usageNote];
    let page = "";
    for (const line of report) {
      if (page.length + line.length > 3900) {
        await ctx.reply(page);
        page = "";
      }
      page += (page ? "\n" : "") + line;
    }
    return ctx.reply(page);
  });

  bot.command(["accounts", "account"], async (ctx) => {
    const base = optionalEnv("APP_URL");
    const kb = new InlineKeyboard().text("Review drafts", "queue:0").text("New draft", "compose:0").row();
    if (base) kb.url("Connect or change", new URL("/accounts", base).toString());
    return ctx.reply(`👥 <b>Your accounts</b>\n${await accountsText()}`, { parse_mode: "HTML", reply_markup: kb });
  });

  bot.command("pause", async (ctx) => {
    await setSetting("paused", true);
    return ctx.reply("⏸ Paused. Nothing will be posted until /resume.");
  });
  bot.command("resume", async (ctx) => {
    await setSetting("paused", false);
    return ctx.reply("▶️ Resumed.");
  });

  bot.command("status", async (ctx) => {
    const s = await getSettings();
    const pending = await latestPendingDraft();
    const [lastPost] = await db().select().from(schema.posts).orderBy(desc(schema.posts.id)).limit(1);
    const { nextSlot } = await import("../growth/plan");
    const next = await nextSlot(s);
    return ctx.reply(
      [
        s.paused ? "⏸ PAUSED" : "▶️ Running",
        isDryRun() ? "🧪 DRY_RUN on (not posting to X)" : "",
        `Posting via: ${{ xapi: "X API", buffer: "Buffer (free)", manual: "you (I prepare it, you tap post)" }[await publisherMode()]}`,
        await threadsStatus(s.crossPostThreads),
        await followersLine(),
        `Next slot: ${fmtLocal(next, s.timezone)}`,
        pending ? `Pending draft: #${pending.id}` : "No pending draft",
        lastPost ? `Last post: #${lastPost.id} at ${fmtLocal(lastPost.postedAt, s.timezone)}` : "No posts yet",
        `Pillars: ${s.pillars.join(" · ")}`,
      ].filter(Boolean).join("\n"),
    );
  });

  bot.command("stats", async (ctx) => {
    const since = new Date(Date.now() - 7 * 864e5);
    const posts = await db().select().from(schema.posts).where(gte(schema.posts.postedAt, since));
    const ms = await db().select().from(schema.metrics).where(gte(schema.metrics.fetchedAt, since));
    const latest = new Map<number, (typeof ms)[number]>();
    for (const m of ms) if (!latest.has(m.postId) || latest.get(m.postId)!.fetchedAt < m.fetchedAt) latest.set(m.postId, m);
    const line = (ps: typeof posts) => {
      const of = ps.flatMap((p) => latest.get(p.id) ?? []), sum = (k: "impressions" | "likes" | "replies" | "bookmarks") => of.reduce((t, m) => t + m[k], 0);
      return `${ps.length} posts · ${sum("impressions")} impressions · ${sum("likes")} likes · ${sum("replies")} replies · ${sum("bookmarks")} bookmarks`;
    };
    const used = [...new Set(posts.map((p) => p.brand))], s = await getSettings();
    return ctx.reply(used.some((b) => b !== MAIN) ? `Last 7 days\n${used.map((b) => `${brandName(s, b)}: ${line(posts.filter((p) => p.brand === b))}`).join("\n")}` : `Last 7 days: ${line(posts)}`);
  });

  bot.command("trends", async (ctx) => {
    let t = await recentUnusedTrends(24);
    if (!t.length) {
      await ctx.reply("Collecting trends…");
      await collectTrends(allTopics(await getSettings()));
      t = await recentUnusedTrends(24);
    }
    const kb = new InlineKeyboard();
    t.slice(0, 6).forEach((x, i) => kb.text(`Write #${i + 1}`, `tw:${x.id}`).row());
    return ctx.reply(t.slice(0, 6).map((x, i) => `${i + 1}. ${escapeHtml(x.title)} <i>(${x.source}, ${x.score})</i>`).join("\n") || "No trends found.", {
      parse_mode: "HTML",
      reply_markup: kb,
    });
  });

  bot.command("comments", async (ctx) => {
    const tweetId = tweetIdFromUrl(ctx.match?.trim() ?? "");
    if (tweetId) {
      await setBotState(String(ctx.chat.id), "comments");
      return sendCommentIdeas(ctx, tweetId);
    }
    const { hasMonid } = await import("../research/monid");
    if (hasMonid()) {
      await ctx.reply("Checking your last 2 days of posts for new comments…");
      const { checkComments } = await import("../actions/comments");
      const n = await checkComments();
      return ctx.reply(n ? `Found ${n} new comment${n > 1 ? "s" : ""}; reply ideas are above.` : "No new comments from others on your recent posts. (I also check automatically 1h and 6h after each post.)");
    }
    await setBotState(String(ctx.chat.id), "comments");
    const posts = await db().select().from(schema.posts).orderBy(desc(schema.posts.id)).limit(10);
    const kb = new InlineKeyboard();
    for (const post of posts.filter((p) => p.tweetId && !p.tweetId.startsWith("dry-") && !p.deleted).slice(0, 4)) {
      kb.url(`Comments on post #${post.id}`, `https://x.com/i/status/${post.tweetId}`).row();
    }
    return ctx.reply("Open one of your posts, copy a comment's link (Share → Copy link), and paste it here. I'll suggest responses in your voice. Choose one, tap Reply on X, then press Post yourself. No paid X API access is needed.", {
      reply_markup: kb,
    });
  });

  bot.command("replies", async (ctx) => {
    await start(replySuggestions, []);
    return ctx.reply(
      (await publisherMode()) === "xapi" || canSearchPosts()
        ? "Looking for fresh posts in your niche to reply to. Ideas arrive here in a minute or two, each with a button that opens X's reply box pre-filled. You press Post."
        : "Paste any X post link here and I'll draft replies. Sending a few accounts to check… (add EXA_API_KEY and I'll find posts for you)",
    );
  });

  bot.command("profile", async (ctx) => {
    await ctx.reply("Drafting profile options…");
    const rows = await proposeProfile();
    for (const r of rows) {
      await ctx.reply(`<b>${r.field}</b>: <code>${escapeHtml(r.value)}</code>`, {
        parse_mode: "HTML",
        reply_markup: new InlineKeyboard().text("Use this", `pa:${r.id}`),
      });
    }
  });
  bot.command("banner", async (ctx) => {
    const r = await proposeBanner();
    return ctx.replyWithPhoto(r.value, { caption: "Banner proposal", reply_markup: new InlineKeyboard().text("Use this", `pa:${r.id}`) });
  });
  bot.command("dp", async (ctx) => {
    await setBotState(String(ctx.chat.id), "dp");
    return ctx.reply("Send 1-5 clear photos of yourself (face visible, good light). I'll crop each into a profile pic. Real photos only, AI faces read as fake.");
  });

  bot.command("voice", async (ctx) => {
    const text = ctx.match?.trim();
    if (!text) return ctx.reply("Usage: /voice something you wrote");
    await db().insert(schema.voiceSamples).values({ kind: "sample", text });
    return ctx.reply("Added to your voice samples.");
  });
  bot.command("topics", async (ctx) => {
    const pillars = (ctx.match ?? "").split(";").map((s) => s.trim()).filter(Boolean);
    if (pillars.length < 2) return ctx.reply("Usage: /topics AI tooling; TypeScript; career lessons; dev news");
    await setSetting("pillars", pillars);
    return ctx.reply(`Pillars set: ${pillars.join(" · ")}`);
  });
  bot.command("slot", async (ctx) => {
    const arg = (ctx.match ?? "").trim();
    if (arg === "auto") {
      await setSetting("fixedSlots", []);
      return ctx.reply("⏰ I'll pick the times and keep learning from your numbers. /plan shows them. Starts with tomorrow's plan.");
    }
    const times = [...new Set(arg.split(/[\s,]+/).filter(Boolean))].sort();
    if (!times.length || times.length > 3 || !times.every((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t))) return ctx.reply("Usage: /slot 09:30 13:30 20:30 (1 to 3 times), or /slot auto");
    if (minutes(times[0]) < 7 * 60) return ctx.reply("The day is planned around 5:30-6:30 and drafting needs time, so the earliest slot is 07:00.");
    const tight = times.some((t, i) => i > 0 && minutes(t) - minutes(times[i - 1]) < MIN_GAP_MIN);
    await setSetting("fixedSlots", times);
    return ctx.reply(`Fixed: ${times.join(", ")}. Starts with tomorrow's plan.${tight ? "\n⚠️ Some are less than 3 hours apart, so those posts will compete with each other." : ""}`);
  });
  bot.command("delete", async (ctx) => {
    const id = Number(ctx.match);
    if (!id) return ctx.reply("Usage: /delete <postId>");
    return ctx.reply(await deletePost(id));
  });

  bot.on("callback_query:data", async (ctx) => {
    const [kind, a, b, c] = ctx.callbackQuery.data.split(":");
    const id = Number(a);
    let answer = "";
    try {
      switch (kind) {
        case "device": {
          await renderPanel(ctx, a, Number(b));
          break;
        }
        case "deskRetry": {
          const d = await getDraft(id);
          if (!d || d.look !== "desk" || !["pending", "expired"].includes(d.status) || d.variants[d.chosen]?.videoUrl) {
            answer = "Open /drafts for the current version.";
            break;
          }
          const { devicesReady } = await import("../render/queue");
          if (!await devicesReady()) {
            answer = "Start a paired renderer and check /devices first.";
            break;
          }
          await start(redrawDraft, [id]);
          await ctx.editMessageReplyMarkup();
          answer = "Retrying Cinematic Desk with your saved script.";
          break;
        }
        case "style": {
          const d = await getDraft(id);
          if (!d || !["pending", "expired"].includes(d.status) || d.look !== "classic" || d.variants[d.chosen]?.asset?.kind !== "reel") {
            answer = "Choose an unapproved Classic reel.";
            break;
          }
          if (!b) {
            const kb = new InlineKeyboard();
            editions.forEach((e, i) => {
              kb.text(`${i+1} · ${e.palette} / ${e.backdrop}`, `style:${id}:${i}`);
              if (i % 2) kb.row();
            });
            kb.text("Back", `back:${id}`);
            await ctx.editMessageReplyMarkup({ reply_markup: kb });
          } else if (editions[Number(b)]) {
            await start(redrawDraft, [id, Number(b)]);
            await ctx.editMessageReplyMarkup();
            answer = `Making Classic ${Number(b)+1} with the same script. I'll send a new card when it's ready.`;
          }
          break;
        }
        case "compose":
          await askAccount(ctx, { format: "new" });
          break;
        case "queue":
          await queue(ctx, id, b || undefined);
          break;
        case "review": {
          const d = await getDraft(id);
          if (d && canReviewDraft(d.status)) await sendDraftCard(d);
          else answer = "This draft is closed.";
          break;
        }
        case "where":
        case "dest": {
          const d = await getDraft(id);
          if (!d || !canReviewDraft(d.status)) {
            answer = "This draft is closed.";
            break;
          }
          const choices = await destinationOptions(d);
          if (kind === "dest") {
            const selected = SERVICES.filter(s => b?.includes(String(SERVICES.indexOf(s))));
            answer = await setDestinations(id, b === "default" ? null : selected);
            if (answer !== "Destinations saved.") break;
            const updated = (await getDraft(id))!;
            const origin = Number(c);
            if (origin > 0 && ctx.chat) {
              await ctx.api.editMessageReplyMarkup(ctx.chat.id, origin, { reply_markup: draftKeyboard(updated) });
            }
            const s = await getSettings();
            const current = updated.destinations ?? defaultNetworks(s, updated.brand, !!updated.variants[updated.chosen]?.videoUrl, choices);
            const targets = current.map(n => SERVICE_NAMES[n]).join(" + ") || "No networks selected";
            await ctx.editMessageText(
              `✅ <b>Destinations saved</b>\nAccount: <b>${escapeHtml(brandName(s, updated.brand))}</b>\nPost to: <b>${escapeHtml(targets)}</b>\n\nReview the draft card and tap Approve or Post now.`,
              { parse_mode: "HTML" },
            );
            break;
          }
          const defaults = defaultNetworks(await getSettings(), d.brand, !!d.variants[d.chosen]?.videoUrl, choices);
          const s = await getSettings();
          const account = brandName(s, d.brand);
          const shortAccount = account.length > 30 ? `${account.slice(0, 29)}…` : account;
          const current = d.destinations ?? defaults;
          const currentNames = current.map(n => SERVICE_NAMES[n]).join(" + ") || "No networks selected";
          const origin = ctx.callbackQuery.message?.message_id ?? 0;
          const kb = new InlineKeyboard();
          if (defaults.length) kb.text(`${d.destinations === null ? "✅ " : ""}Use account defaults · ${defaults.map(n => SERVICE_NAMES[n]).join(" + ")}`, `dest:${id}:default:${origin}`).row();
          for (let mask = 1; mask < 2 ** choices.length; mask++) {
            const selected = choices.filter((_, i) => mask & (1 << i));
            const codes = selected.map(s => SERVICES.indexOf(s)).join("");
            const active = d.destinations !== null && selected.length === current.length && selected.every((n, i) => n === current[i]);
            const target = selected.map(n => SERVICE_NAMES[n]).join(" + ");
            kb.text(`${active ? "✅ " : ""}${target} · ${shortAccount}`, `dest:${id}:${codes}:${origin}`).row();
          }
          kb.text("Back to draft", `back:${id}:${origin}`);
          await ctx.reply(
            `📍 <b>Choose where to post</b>\nDraft #${id}\nAccount: <b>${escapeHtml(account)}</b>\nCurrently selected: <b>${escapeHtml(currentNames)}</b>\n\n${choices.length ? "Each option posts to the channel(s) assigned to this account. Switching accounts resets these destinations." : "No connected publishing channels are assigned to this account yet. Connect one in Dashboard → Accounts, then try again."}`,
            { parse_mode: "HTML", reply_markup: kb },
          );
          break;
        }
        case "back": {
          const d = await getDraft(id);
          if (d && canReviewDraft(d.status)) {
            const origin = Number(c);
            if (origin > 0 && ctx.chat) await ctx.api.editMessageReplyMarkup(ctx.chat.id, origin, { reply_markup: draftKeyboard(d) });
            await ctx.editMessageText(`Back to Draft #${id} · <b>${escapeHtml(brandName(await getSettings(), d.brand))}</b>. Choose destinations from the draft card when you're ready.`, { parse_mode: "HTML" });
          }
          break;
        }
        case "mv": {
          const d = await getDraft(id);
          if (!d || !canReviewDraft(d.status)) {
            answer = "This draft is closed.";
            break;
          }
          if (!b) {
            const s = await getSettings(), kb = new InlineKeyboard();
            for (const x of allBrands(s)) kb.text(`${x === d.brand ? "• " : ""}${brandName(s, x)}`, `mv:${id}:${x}`).row();
            await ctx.editMessageReplyMarkup({ reply_markup: kb });
            break;
          }
          const r = await moveDraft(id, b);
          answer = r.message;
          const now = (await getDraft(id))!;
          // While its video is being made again there is nothing to approve: the new card has the buttons.
          if (r.redrawing) await ctx.editMessageReplyMarkup();
          else if (r.moved) await refreshDraftCard(ctx, now);
          else await ctx.editMessageReplyMarkup({ reply_markup: draftKeyboard(now) });
          break;
        }
        case "pk": {
          const before = await getDraft(id);
          if (!before || !canReviewDraft(before.status)) {
            answer = before ? `Draft is already ${before.status}.` : "Draft not found.";
            break;
          }
          const chosen = Number(b);
          if (!Number.isInteger(chosen) || !before.variants[chosen]) {
            answer = "Variant not found.";
            break;
          }
          await db().update(schema.drafts).set({ chosen, editedText: null, updatedAt: new Date() }).where(eq(schema.drafts.id, id));
          const d = await getDraft(id);
          if (d) await refreshDraftCard(ctx, d);
          answer = `Variant ${Number(b) + 1}`;
          break;
        }
        case "go":
          await setBotState(String(ctx.chat!.id), "idle");
          if (["reel", "series", "meme", "thread"].includes(a)) await startDraft(ctx, a as AskedFormat);
          break;
        case "acc": {
          const chat = String(ctx.chat!.id), st = await getBotState(chat);
          const format = st.data.format === "series" ? "series" : "reel", topic = typeof st.data.topic === "string" ? st.data.topic : undefined;
          const s = await getSettings();
          if (!isBrand(s, a) || st.mode !== "look" || Date.now() - Number(st.data.at) > TOPIC_WAIT_MS) {
            answer = `That question has expired. Send ${st.data.format === "new" || st.data.format === "add" ? `/${st.data.format}` : format === "series" ? "/story" : "/reel"} again.`;
            break;
          }
          if (st.data.format === "add") {
            await setBotState(chat, "idle");
            answer = await addContent(a, topic ?? "");
            break;
          }
          if (st.data.format === "new" && a === MAIN) {
            await setBotState(chat, "idle");
            await newPost(ctx, topic);
            break;
          }
          if (st.data.format === "new" && brandSettings(s, a).kind === "info") {
            await setBotState(chat, "look", { format: "new", topic: topic ?? null, brand: a, at: Date.now() });
            await ctx.reply(`A post or a reel for ${brandName(s, a)}?`, { reply_markup: new InlineKeyboard().text("📝 Post", "mk:post").text("🎬 Reel", "mk:reel") });
            break;
          }
          await askReel(ctx, { format, topic, brand: a });
          break;
        }
        case "mk": {
          const chat = String(ctx.chat!.id), st = await getBotState(chat), topic = typeof st.data.topic === "string" ? st.data.topic : undefined;
          if (st.mode !== "look" || st.data.format !== "new" || !isBrand(await getSettings(), st.data.brand) || Date.now() - Number(st.data.at) > TOPIC_WAIT_MS) {
            answer = "That question has expired. Send /new again.";
            break;
          }
          if (a === "reel") {
            await askReel(ctx, { format: "reel", topic, brand: st.data.brand });
            break;
          }
          await setBotState(chat, "idle");
          await newPost(ctx, topic, st.data.brand);
          break;
        }
        case "look": {
          const chat = String(ctx.chat!.id), st = await getBotState(chat);
          const s = await getSettings(), brand = isBrand(s, st.data.brand) ? st.data.brand : null;
          if (!isLook(a) || !brand || !looksOf(s, brand).includes(a) || st.mode !== "look" || Date.now() - Number(st.data.at) > TOPIC_WAIT_MS) {
            answer = `That question has expired. Send ${st.data.format === "series" ? "/story" : "/reel"} again.`;
            break;
          }
          await setBotState(chat, "idle"); // before starting: a double tap makes one reel
          await startDraft(ctx, st.data.format === "series" ? "series" : "reel", typeof st.data.topic === "string" ? st.data.topic : undefined, a, brand);
          break;
        }
        case "ap":
        case "pn": {
          const [d, s] = await Promise.all([getDraft(id), getSettings()]);
          if (!d || !canReviewDraft(d.status)) { answer = d ? `Draft is already ${d.status}.` : "Draft not found."; break; }
          if (s.paused) { answer = "Posting is paused. Resume before approving."; break; }
          const options = await destinationOptions(d);
          const selected = d.destinations ?? defaultNetworks(s, d.brand, !!d.variants[d.chosen]?.videoUrl, options);
          const name = brandName(s, d.brand);
          if (!selected.length || selected.some(n => !options.includes(n))) {
            answer = "Choose connected networks or switch accounts first.";
            break;
          }
          const now = kind === "pn" || !d.hookToken || d.status === "expired";
          const token = createHash("sha256").update(JSON.stringify([kind, d.id, d.brand, name, d.updatedAt, d.chosen, d.editedText, selected, now, brandSettings(s,d.brand).channels])).digest("hex").slice(0,16);
          if (!b) {
            const kb = new InlineKeyboard().text(`${now ? "Post now" : "Approve for slot"} · ${name} → ${selected.map(n => SERVICE_NAMES[n]).join(" + ")}`, `${kind}:${id}:${token}`).row()
              .text("Change networks", `where:${id}`).text("Back", `back:${id}`);
            await ctx.editMessageReplyMarkup({ reply_markup: kb });
          } else if (b !== token) {
            answer = "The draft or destination changed. Review the latest card.";
            await sendDraftCard(d);
          } else {
            answer = await decide(id, kind === "pn" ? { action: "approve", now: true } : { action: "approve" });
          }
          break;
        }
        case "sk":
          answer = await decide(id, { action: "skip" });
          break;
        case "rg":
          answer = await decide(id, { action: "regen", reason: b, note: REGEN_REASONS[b] });
          break;
        case "ed":
          await setBotState(String(ctx.chat!.id), "edit", { draftId: id });
          {
            const d = await getDraft(id);
            const parts = d ? draftParts(d) : [];
            await ctx.reply(
              parts.length > 1
                ? `Send your version. For the whole thread, put a line with just --- between posts (current version below, tap to copy). Send only one post to change just the first one. /cancel to stop.\n\n<code>${escapeHtml(joinThread(parts))}</code>`
                : "Send me your version of the post (just the text). /cancel to stop.",
              { parse_mode: "HTML" },
            );
          }
          answer = "Edit mode";
          break;
        case "del":
          answer = await deletePost(id);
          break;
        case "pa": {
          answer = await applyProfileChange(id);
          const [c] = await db().select().from(schema.profileChanges).where(eq(schema.profileChanges.id, id));
          if (!canEditProfile() && c?.status === "applied" && (c.field === "avatar" || c.field === "banner")) {
            // Full-quality file to upload yourself (photos get recompressed).
            await ctx.replyWithDocument(new InputFile(new URL(c.value), `${c.field}.png`), {
              caption: `Upload this as your ${c.field === "avatar" ? "profile photo" : "header"}: ${PROFILE_EDIT_URL}`,
            });
          }
          break;
        }
        case "mp":
          answer = "Nice. Paste the post's link here so I can track it.";
          break;
        case "np":
          await db().update(schema.posts).set({ deleted: true }).where(eq(schema.posts.id, id));
          await setBotState(String(ctx.chat!.id), "idle");
          answer = "OK, not posting that one.";
          break;
        case "rt":
          answer = await recordRating(id, Number(b));
          break;
        case "ml":
          await attachTweet(id, b);
          await setBotState(String(ctx.chat!.id), "idle");
          answer = `🔗 Tracking post #${id}. Stick around for the first hour and reply to anyone who comments.`;
          break;
        case "rl":
          await sendReplyIdeas(ctx, a);
          answer = "";
          break;
        case "sc": {
          const st = await getBotState(String(ctx.chat!.id));
          await finishOnboarding(String(st.data.card ?? ""));
          await setBotState(String(ctx.chat!.id), "idle");
          await afterOnboarding(ctx);
          answer = "Saved";
          break;
        }
        case "rs": {
          await db().update(schema.replySuggestions).set({ status: b }).where(eq(schema.replySuggestions.id, id));
          if (b === "used") {
            const since = slotDate("00:00", (await getSettings()).timezone);
            const done = await db().select({ id: schema.replySuggestions.id }).from(schema.replySuggestions).where(and(eq(schema.replySuggestions.status, "used"), gte(schema.replySuggestions.createdAt, since)));
            answer = `Nice! ${done.length}/${GOALS.replies} today`;
          } else answer = "Skipped";
          break;
        }
        case "rgl": {
          const [r] = await db().select().from(schema.replySuggestions).where(eq(schema.replySuggestions.id, id));
          if (r) answer = `⭐ @${await setRegular(r.handle, true)} is a regular`;
          break;
        }
        case "cfg":
          if (a === "radar20") {
            await setSetting("replySuggestionsPerDay", 20);
            answer = "Done: ~5 reply ideas per batch, 4 batches a day";
          }
          break;
        case "tw": {
          const [t] = await db().select().from(schema.trends).where(eq(schema.trends.id, id));
          if (t) await start(dailyPost, [{ manual: true, forceTopic: `${t.title} (${t.url})` }]);
          answer = "Drafting…";
          break;
        }
      }
    } catch (e) {
      answer = `Error: ${e instanceof Error ? e.message.slice(0, 150) : e}`;
    }
    await ctx.answerCallbackQuery({ text: answer.slice(0, 190) }).catch(() => {});
    if (answer && !["pk", "ed"].includes(kind) && answer.length > 30) await ctx.reply(answer);
  });

  bot.on("message:photo", async (ctx) => {
    const st = await getBotState(String(ctx.chat.id));
    if (st.mode !== "dp" && !/dp|avatar|profile/i.test(ctx.message.caption ?? "")) return ctx.reply("To make a profile pic, send /dp first.");
    const photo = ctx.message.photo.at(-1)!;
    const file = await ctx.api.getFile(photo.file_id);
    const bytes = new Uint8Array(await (await fetch(`https://api.telegram.org/file/bot${env("TELEGRAM_BOT_TOKEN")}/${file.file_path}`)).arrayBuffer());
    const sourceUrl = await storeFile(bytes, "photo-src.jpg", "image/jpeg");
    const r = await proposeAvatar(sourceUrl);
    return ctx.replyWithPhoto(r.value, { caption: "Profile pic option", reply_markup: new InlineKeyboard().text("Use this", `pa:${r.id}`) });
  });

  bot.on(["message:voice", "message:audio"], async (ctx) => {
    const text = await transcribeVoice(ctx).catch(() => null);
    if (!text) return ctx.reply("Couldn't transcribe that (needs GROQ_API_KEY). Send text instead?");
    await ctx.reply(`🎙 "${text.slice(0, 500)}"`);
    return handleUserText(ctx, text);
  });

  bot.on("message:text", (ctx) => handleUserText(ctx, ctx.message.text));

  bot.catch((err) => console.error("bot error", err));
  _bot = bot;
  return bot;
}
