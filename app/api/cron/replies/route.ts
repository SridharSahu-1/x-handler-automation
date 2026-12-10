import { start } from "workflow/api";
import { replySuggestions } from "@/workflows/replies";
import { isCronAuthorized } from "@/lib/cron";

/** Extra reply-radar runs: viral posts move fast, so once a day (with the post cron) isn't enough. */
export async function GET(req: Request) {
  if (!isCronAuthorized(req)) return new Response("unauthorized", { status: 401 });
  const run = await start(replySuggestions, []);
  return Response.json({ run: run.runId });
}
