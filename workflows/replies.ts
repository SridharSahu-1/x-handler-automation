import { InlineKeyboard } from "grammy";
import { generateReplySuggestions, newReplySuggestions, replyIntentUrl, replyTargetsToCheck } from "@/lib/actions/replies";
import { notify } from "@/lib/telegram/send";
import { getSettings } from "@/lib/settings";
import { publicCounts } from "@/lib/publisher/syndication";

const esc = (t: string) => t.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);

const OFF = -2;

/** Number of new suggestions; -1 when there's no way to find posts (no X API, no Exa key). */
async function suggestStep() {
  "use step";
  const s = await getSettings();
  if (s.paused || s.replySuggestionsPerDay <= 0) return OFF;
  return generateReplySuggestions();
}

async function sendSuggestionsStep(sinceIso: string) {
  "use step";
  const items = await newReplySuggestions(new Date(sinceIso));
  if (items.length) await notify(`🎯 <b>${items.length} reply idea${items.length > 1 ? "s" : ""}</b> on fresh posts. Reply in the next hour: early replies get seen most. Tap ✅ Done after posting so I can count your day.`);
  for (const r of items.reverse()) {
    const kb = new InlineKeyboard()
      .url("✍️ Reply on X", replyIntentUrl(r.tweetId, r.suggestion))
      .url("👀 Open post", `https://x.com/${r.handle}/status/${r.tweetId}`)
      .row()
      .text("✅ Done", `rs:${r.id}:used`)
      .text("✖ Skip", `rs:${r.id}:dismissed`)
      .text("⭐ Regular", `rgl:${r.id}`);
    const likes = (await publicCounts(r.tweetId).catch(() => null))?.likes;
    const heat = likes ? ` · ${likes >= 100 ? "🔥 " : ""}${likes.toLocaleString("en-US")} likes` : "";
    await notify(`💬 <b>@${esc(r.handle)}</b>${heat}${r.mode ? ` · <i>${r.mode}</i>` : ""}\n<i>${esc(r.tweetText.slice(0, 280))}</i>\n\n→ ${esc(r.suggestion)}`, kb);
  }
}

async function nudgeStep(found: number) {
  "use step";
  const handles = await replyTargetsToCheck(4);
  const kb = new InlineKeyboard();
  handles.forEach((h, i) => {
    kb.url(`@${h}`, `https://x.com/${h}`);
    if (i % 2) kb.row();
  });
  await notify(
    `💬 <b>Reply time</b> (the fastest way to grow from zero)\n${found === 0 ? "I couldn't find fresh posts worth replying to right now. " : ""}Open a couple of these, find a post from the last few hours where you have something real to add, and paste its link here. I'll draft replies.`,
    kb,
  );
}

async function commentsStep() {
  "use step";
  const { checkComments } = await import("@/lib/actions/comments");
  return checkComments();
}

async function nowStep() {
  "use step";
  return new Date().toISOString();
}

export async function replySuggestions() {
  "use workflow";
  await commentsStep();
  const since = await nowStep();
  const n = await suggestStep();
  if (n > 0) await sendSuggestionsStep(since);
  else if (n !== OFF) await nudgeStep(n);
  return { suggestions: Math.max(0, n) };
}
