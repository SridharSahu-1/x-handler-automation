import { start } from "workflow/api";
import { coachMorning, coachEvening } from "@/workflows/coach";
import { isCronAuthorized } from "@/lib/cron";

/** The growth coach: ?part=morning (plan + reply ideas, lunch batch) or ?part=evening (ideas + recap). */
export async function GET(req: Request) {
  if (!isCronAuthorized(req)) return new Response("unauthorized", { status: 401 });
  const part = new URL(req.url).searchParams.get("part");
  const run = await start(part === "evening" ? coachEvening : coachMorning, []);
  return Response.json({ part: part === "evening" ? "evening" : "morning", run: run.runId });
}
