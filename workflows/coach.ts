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

/** 13:00 in your timezone today, for the lunch batch of reply ideas. */
async function lunchStep() {
  "use step";
  const s = await getSettings();
  return slotDate("13:00", s.timezone).toISOString();
}

async function pausedStep() {
  "use step";
  return (await getSettings()).paused;
}

/** Morning: today's plan, the first reply ideas, then the lunch batch at 13:00. */
export async function coachMorning() {
  "use workflow";
  if (await pausedStep()) return { status: "paused" };
  await morningStep();
  await replySuggestions();
  const lunch = await lunchStep();
  if (new Date(lunch).getTime() > Date.now()) {
    await sleep(new Date(lunch));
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
