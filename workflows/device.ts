import { sleep } from "workflow";
import { deviceStep, deviceResultStep } from "./steps";

// Durable sleeps leave the worker time to render without keeping a Vercel invocation open.
export async function deviceRender(draftId: number, redraw: boolean) {
  const id = await deviceStep(draftId, redraw);
  if (!id) return;
  for (;;) {
    await sleep("30s");
    const result = await deviceResultStep(id);
    if (result !== "waiting") return result ?? undefined;
  }
}
