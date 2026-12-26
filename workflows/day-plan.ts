import { sleep } from "workflow";
import { planDayStep, startSlotStep } from "./steps";

/**
 * Runs once each morning: fixes today's posting times for every account, then wakes up before each one to research and
 * draft on what's happening at that point, so an evening post isn't written from the morning's news.
 */
export async function dayPlan() {
  "use workflow";
  const slots = await planDayStep();
  const runs: string[] = [];
  for (const s of slots) {
    if (new Date(s.draftAt).getTime() > Date.now()) await sleep(new Date(s.draftAt));
    const run = await startSlotStep(s.id);
    if (run) runs.push(run);
  }
  return { slots: slots.length, runs };
}
