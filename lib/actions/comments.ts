import { and, desc, eq, gte, inArray, isNotNull } from "drizzle-orm";
import { InlineKeyboard } from "grammy";
import { db, schema } from "../db";
import { getSettings, setSetting } from "../settings";
import { hasMonid, xReplies } from "../research/monid";
import { publicCounts } from "../publisher/syndication";
import { notify } from "../telegram/send";
import { suggestRepliesTo, replyIntentUrl } from "./replies";
import { log } from "../log";

const esc = (t: string) => t.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);

/** Your X handle: saved in settings, or learned once from one of your own posts' public data. */
export async function myHandle(): Promise<string> {
  const s = await getSettings();
  if (s.xHandle) return s.xHandle;
  const [p] = await db().select().from(schema.posts).where(and(isNotNull(schema.posts.tweetId), eq(schema.posts.brand, "tech"))).orderBy(desc(schema.posts.id)).limit(5);
  if (!p?.tweetId || p.tweetId.startsWith("dry-")) return "";
  const author = (await publicCounts(p.tweetId).catch(() => null))?.author;
  if (author) await setSetting("xHandle", author);
  return author ?? "";
}

/**
 * New comments from other people on your recent posts, each with drafted replies and a button
 * that opens X's reply box. Replying fast to every commenter is one of the strongest signals the
 * ranker has (mutual replies are weighted ×15). Free: Monid's free X tools. Returns how many
 * comments were new.
 */
export async function checkComments(opts: { postIds?: number[]; hours?: number; max?: number } = {}): Promise<number> {
  if (!hasMonid()) return 0;
  const since = new Date(Date.now() - (opts.hours ?? 48) * 36e5);
  const posts = await db()
    .select()
    .from(schema.posts)
    .where(and(isNotNull(schema.posts.tweetId), eq(schema.posts.brand, "tech"), eq(schema.posts.deleted, false), opts.postIds?.length ? inArray(schema.posts.id, opts.postIds) : gte(schema.posts.postedAt, since)))
    .orderBy(desc(schema.posts.id))
    .limit(5);
  const me = (await myHandle()).toLowerCase();
  let fresh = 0;
  for (const p of posts) {
    if (!p.tweetId || p.tweetId.startsWith("dry-")) continue;
    let comments;
    try {
      comments = await xReplies(p.tweetId);
    } catch (e) {
      await log("comments", `reading replies to post ${p.id} failed: ${e instanceof Error ? e.message : e}`, { level: "warn" });
      continue;
    }
    // Your own thread posts and link replies are replies too: only other people's count.
    const others = comments.filter((c) => c.handle && c.handle.toLowerCase() !== me);
    if (!others.length) continue;
    const seen = new Set(
      (await db().select({ t: schema.replySuggestions.tweetId }).from(schema.replySuggestions).where(inArray(schema.replySuggestions.tweetId, others.map((c) => c.id)))).map((r) => r.t),
    );
    for (const c of others.filter((c) => !seen.has(c.id)).slice(0, opts.max ?? 5)) {
      fresh++;
      const text = c.text.replace(/^(@\w+\s+)+/, "").trim() || c.text;
      const { rows } = await suggestRepliesTo({ id: c.id, handle: c.handle, text: `(Comment on your post: "${p.text.slice(0, 200)}")\n${text}` }, true);
      if (!rows.length) {
        // Remember it anyway, so the same comment isn't drafted for again on the next run.
        await db().insert(schema.replySuggestions).values({ handle: c.handle, tweetId: c.id, tweetText: text, suggestion: "", status: "dismissed" });
      }
      const kb = new InlineKeyboard();
      rows.forEach((r, i) => kb.url(`✍️ Reply ${rows.length > 1 ? i + 1 : ""}`.trim(), replyIntentUrl(c.id, r.suggestion)).row());
      kb.url("👀 Open comment", c.url);
      await notify(
        [
          `💬 <b>@${esc(c.handle)} commented</b> on post #${p.id}`,
          `<i>${esc(text.slice(0, 300))}</i>`,
          "",
          ...rows.map((r, i) => `${rows.length > 1 ? `${i + 1}. ` : "→ "}${esc(r.suggestion)}`),
          rows.length ? "\nReply soon: fast replies to commenters are the strongest boost a post can get." : "No reply worth drafting; reply yourself if you want to.",
        ].join("\n"),
        kb,
      );
    }
  }
  return fresh;
}
