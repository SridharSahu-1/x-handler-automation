import { workerArchive, workerFilename } from "../render/package";
import { InputFile, InlineKeyboard, type Context } from "grammy";
import { deviceAction, deviceReport, pairingCode } from "../render/queue";
import { setSetting } from "../settings";

export async function renderPanel(ctx: Context, action = "", id = 0) {
  if (action === "download") {
    const archive = await workerArchive();
    if (!archive) return ctx.reply("The Mac worker package is unavailable. Please try again later.");
    return ctx.replyWithDocument(new InputFile(archive, workerFilename), {
      caption: "Cinematic Desk · Mac worker\nUnzip on your Mac with Chrome and Node.js 22+. In that folder run npm install, then npm run pair. Get a one-time code below. Start with npm start.",
      reply_markup: new InlineKeyboard().text("Add device", "device:pair"),
    });
  }
  if (action === "pair") {
    const code = await pairingCode();
    await ctx.reply(`Enter this one-time code on a trusted device within 10 minutes. It grants access to unpublished Cinematic Desk reels.\n\n<code>${code}</code>\n\nMac · run npm run pair in the worker folder.\niPhone · open Dashboard → Render devices in Safari.\nThen choose Auto or a specific device here.`, { parse_mode: "HTML", protect_content: true });
    return;
  }
  if (action === "confirm") {
    await ctx.reply("Disconnect this worker and release its job?", { reply_markup: new InlineKeyboard().text("Disconnect", "device:remove:" + id).text("Cancel", "device:refresh") });
    return;
  }
  if (action === "enable" || action === "disable" || action === "remove") await deviceAction(id, action);
  if (action === "auto" || action === "paused") await setSetting("renderMode", action);
  if (action === "choose" && (await deviceReport()).devices.some(d => d.id === id && d.enabled)) await setSetting("renderMode", id);
  const { mode, queued, devices } = await deviceReport();
  const selected = devices.find(d => d.id === mode)?.name;
  const lines = ["Cinematic Desk rendering · " + (selected ?? mode), queued + " waiting · completions in the last 24 hours", ""];
  const kb = new InlineKeyboard();
  for (const d of devices) {
    const state = !d.enabled ? "Paused" : d.work ? "Rendering draft #" + d.work.draft + " · " + d.work.percent + "%" : d.online ? "Idle · online" : "Stopped";
    lines.push("#" + d.id + " " + d.name + " · " + state + " · " + d.count + " done");
    if (d.enabled) kb.text("Use " + d.name, "device:choose:" + d.id);
    kb.text((d.enabled ? "Stop #" : "Enable #") + d.id, "device:" + (d.enabled ? "disable" : "enable") + ":" + d.id)
      .text("Remove #" + d.id, "device:confirm:" + d.id).row();
  }
  if (!devices.length) lines.push("No devices paired. Add a Mac or a browser.");
  if (!process.env.BLOB_READ_WRITE_TOKEN) lines.push("Configure public Blob storage to enable device rendering.");
  lines.push("", "Auto uses online workers. Pausing stops new claims. Desk jobs wait up to 24 hours for you to start a paired worker. Classic always renders on Vercel.");
  kb.text("Auto", "device:auto").text("Pause queue", "device:paused").row()
    .text("Download Mac worker", "device:download").row()
    .text("Add device", "device:pair").text("Refresh", "device:refresh");
  if (action) await ctx.editMessageText(lines.join("\n"), { reply_markup: kb }).catch(async e => {
    if (!String(e).includes("message is not modified")) throw e;
  });
  else await ctx.reply(lines.join("\n"), { reply_markup: kb });
}
