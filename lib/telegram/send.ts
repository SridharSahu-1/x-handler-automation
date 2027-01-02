import { Api, InlineKeyboard, InputFile, type Context } from "grammy";
import { env, optionalEnv, isDryRun } from "../env";
import { tweetLength } from "../content/length";
import type { drafts } from "../db/schema";
import { draftParts } from "../content/thread";
import { LOOKS } from "../formats";
import { brandName, SERVICE_NAMES } from "../brands";
import { accountName, DEFAULT_SETTINGS } from "../settings";

let _api: Api | null = null;
export function tg() {
  if (!_api) _api = new Api(env("TELEGRAM_BOT_TOKEN"));
  return _api;
}
export const ownerChatId = () => env("TELEGRAM_CHAT_ID");

const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);

/** Fire-and-forget notification to you. Never throws (Telegram must not break the pipeline). */
export async function notify(html: string, keyboard?: InlineKeyboard) {
  if (!optionalEnv("TELEGRAM_BOT_TOKEN") || !optionalEnv("TELEGRAM_CHAT_ID")) return null;
  try {
    const m = await tg().sendMessage(ownerChatId(), html, {
      parse_mode: "HTML",
      link_preview_options: { is_disabled: true },
      reply_markup: keyboard,
    });
    return m.message_id;
  } catch (e) {
    console.error("telegram notify failed", e);
    return null;
  }
}

export function draftKeyboard(d: typeof drafts.$inferSelect) {
  const kb = new InlineKeyboard();
  if (d.look === "desk" && !d.variants[d.chosen]?.videoUrl && ["pending", "expired"].includes(d.status)) kb.text("Retry Cinematic Desk", `deskRetry:${d.id}`).row();
  if (d.status !== "approved" && d.look === "classic" && d.variants[d.chosen]?.asset?.kind === "reel") kb.text("Classic · Change style", `style:${d.id}`).row();
  if (d.variants.length > 1) d.variants.forEach((_, i) => kb.text(i === d.chosen && !d.editedText ? `• ${i + 1} •` : `${i + 1}`, `pk:${d.id}:${i}`));
  if (d.variants.length > 1) kb.row();
  const destinations = d.destinations?.map(s => SERVICE_NAMES[s]).join(" + ");
  kb.text(`📍 ${destinations || "Choose destinations"}`, `where:${d.id}`).text("🔀 Switch account", `mv:${d.id}`);
  kb.row()
    .text("✅ Approve", `ap:${d.id}`)
    .text("⚡ Post now", `pn:${d.id}`)
    .row()
    .text("✏️ Edit", `ed:${d.id}`)
    .text("⏭ Skip", `sk:${d.id}`)
    .row()
    .text("🔁 Too formal", `rg:${d.id}:formal`)
    .text("🔁 Boring", `rg:${d.id}:boring`)
    .row()
    .text("🔁 Wrong topic", `rg:${d.id}:topic`)
    .text("🔁 Sounds AI", `rg:${d.id}:ai`);
  return kb;
}

export function draftCaption(d: typeof drafts.$inferSelect, extra?: string, name = brandName(DEFAULT_SETTINGS, d.brand)) {
  const v = d.variants[d.chosen];
  const [text = "", ...thread] = draftParts(d);
  const s = v?.scores;
  const lines = [
    `<b>Draft #${d.id}</b> · ${esc(name)} · <i>${esc(d.format ?? "")}</i>${d.look ? ` · ${LOOKS[d.look].name}` : ""}${thread.length ? ` · 🧵 ${thread.length + 1} posts` : ""}${isDryRun() ? " · DRY RUN" : ""}`,
    "",
    esc(text) + (thread.length ? "\n" : ""),
    "",
    ...thread.map((t, i) => `<b>${i + 2}/${thread.length + 1}</b> ${esc(t)}\n`),
    v?.selfReply ? `↳ <i>self-reply:</i> ${esc(v.selfReply)}\n` : "",
    `<code>${[text, ...thread].map((t) => tweetLength(t)).join(" · ")}/280</code>${s ? ` · human ${s.human}${s.originality != null ? ` · original ${s.originality}` : ""}${s.professional != null ? ` · credible ${s.professional}` : ""}${s.smug != null ? ` · smug ${s.smug}` : ""}${s.humor ? ` · funny ${s.humor}` : ""}${s.fresh != null ? ` · fresh ${s.fresh}` : ""} · value ${s.value} · specific ${s.specificity} · risk ${s.reportRisk}` : ""}${d.editedText ? " · ✏️ edited" : ""}`,
    v?.problems?.length ? `⚠️ ${esc(v.problems.join("; "))}` : "",
    d.look === "film" && v?.asset?.kind === "reel" && !v.film ? "🎬 The 3D actors weren't available this time, so this is the simpler animation." : "",
    d.look === "pixel" && v?.asset?.kind === "reel" && !v.pixel ? "👾 This one couldn't be drawn as a pixel story, so it's the 3D sets instead." : "",
    v?.voiceless ? "🔇 Music only: no voice was available this time." : "",
    d.sources.length ? `\nSources: ${d.sources.slice(0, 3).map((x, i) => `<a href="${esc(x.url)}">[${i + 1}]</a>`).join(" ")}` : "",
    d.scheduledFor ? `🕒 Slot: ${d.scheduledFor.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" })} IST` : "",
    extra ?? "",
  ];
  return lines.filter((l) => l !== "").join("\n");
}

/** Sends (or refreshes) the approval card for a draft, with its image when it has one. */
export async function sendDraftCard(d: typeof drafts.$inferSelect, extra?: string): Promise<number | null> {
  if (!optionalEnv("TELEGRAM_BOT_TOKEN") || !optionalEnv("TELEGRAM_CHAT_ID")) return null;
  const v = d.variants[d.chosen];
  const name = await accountName(d.brand);
  const caption = draftCaption(d, extra, name);
  const reply_markup = draftKeyboard(d);
  try {
    if (v?.videoUrl) {
      const m = await tg().sendVideo(ownerChatId(), new InputFile(new URL(v.videoUrl), "reel.mp4"), {
        caption: photoCaption(d, caption, name), parse_mode: "HTML", reply_markup, width: 720, height: 1280, supports_streaming: true,
      });
      if (caption.length > 1024) await notify(caption, reply_markup);
      return m.message_id;
    }
    if (v?.assetUrl) {
      const m = await tg().sendPhoto(ownerChatId(), new InputFile(new URL(v.assetUrl)), {
        caption: photoCaption(d, caption, name), parse_mode: "HTML", reply_markup,
      });
      if (caption.length > 1024) await notify(caption, reply_markup);
      return m.message_id;
    }
    const m = await tg().sendMessage(ownerChatId(), caption, { parse_mode: "HTML", reply_markup, link_preview_options: { is_disabled: true } });
    return m.message_id;
  } catch (e) {
    console.error("telegram draft card failed", e);
    return notify(`${caption}\n\n⚠️ Preview unavailable. Open the dashboard to view it.`, reply_markup);
  }
}

// Never cut an HTML string mid-tag/entity to fit Telegram's photo caption limit.
function photoCaption(d: typeof drafts.$inferSelect, caption: string, name: string) {
  return caption.length <= 1024 ? caption : `<b>Draft #${d.id}</b> · <b>${esc(name)}</b> · Variant ${d.chosen + 1}\nFull draft details below.`;
}

/** A variant change must replace the media as well as the text. */
export async function refreshDraftCard(ctx: Context, d: typeof drafts.$inferSelect) {
  const name = await accountName(d.brand);
  const caption = draftCaption(d, undefined, name);
  const opts = { parse_mode: "HTML" as const, reply_markup: draftKeyboard(d) };
  const { assetUrl: image, videoUrl: video } = d.variants[d.chosen] ?? {};
  const message = ctx.callbackQuery?.message;
  try {
    if (video) {
      await ctx.editMessageCaption({ caption: photoCaption(d, caption, name), ...opts });
    } else if (image) {
      await ctx.editMessageMedia({ type: "photo", media: new InputFile(new URL(image)), caption: photoCaption(d, caption, name), parse_mode: "HTML" }, { reply_markup: opts.reply_markup });
      if (caption.length > 1024) await notify(caption, opts.reply_markup);
    } else if (message && "photo" in message && message.photo) {
      // Telegram cannot turn a photo into a text-only message. Replace the card.
      const replacement = await sendDraftCard(d);
      if (replacement) await ctx.deleteMessage();
    } else {
      await ctx.editMessageText(caption, { ...opts, link_preview_options: { is_disabled: true } });
    }
  } catch (e) {
    if (e instanceof Error && e.message.includes("message is not modified")) return;
    await sendDraftCard(d);
  }
}
