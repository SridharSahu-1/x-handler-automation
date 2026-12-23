import { start } from "workflow/api";
import { dayPlan } from "@/workflows/day-plan";
import { isCronAuthorized } from "@/lib/cron";
import { getSettings } from "@/lib/settings";
import { notify } from "@/lib/telegram/send";

/** Early morning: plan the day's posts. Reply ideas run from the coach cron. */
export async function GET(req: Request) {
  if (!isCronAuthorized(req)) return new Response("unauthorized", { status: 401 });
  const s = await getSettings();
  if (s.paused) return Response.json({ skipped: "paused" });
  if (!s.onboarded) {
    await notify("👋 Daily posts skipped: finish setup first. Send /start.");
    return Response.json({ skipped: "not onboarded" });
  }
  const run = await start(dayPlan, []);
  return Response.json({ run: run.runId });
}
