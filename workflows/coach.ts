import { sleep } from "workflow";
import { replySuggestions } from "./replies";
import { getSettings } from "@/lib/settings";
import { slotDate } from "@/lib/time";

async function morningStep() {
  "use step";
  const { morningBriefing } = await import("@/lib/growth/coach");
  await morningBriefing();
}

async function eveningStep() {
  "use step";
  const { eveningRecap } = await import("@/lib/growth/coach");
  await eveningRecap();
}

/** The later batches of reply ideas, in your timezone. */
async function batchTimesStep() {
  "use step";
  const s = await getSettings();
  return ["13:00", "16:30"].map((t) => slotDate(t, s.timezone).toISOString());
}

async function pausedStep() {
  "use step";
  return (await getSettings()).paused;
}

/** Morning: today's plan, the first reply ideas, then more at 13:00 and 16:30. */
export async function coachMorning() {
  "use workflow";
  if (await pausedStep()) return { status: "paused" };
  await morningStep();
  await replySuggestions();
  for (const at of await batchTimesStep()) {
    if (new Date(at).getTime() <= Date.now()) continue;
    await sleep(new Date(at));
    await replySuggestions();
  }
  return { status: "ok" };
}

/** Night: the last batch of reply ideas, then the day's recap. */
export async function coachEvening() {
  "use workflow";
  if (await pausedStep()) return { status: "paused" };
  await replySuggestions();
  await eveningStep();
  return { status: "ok" };
}
