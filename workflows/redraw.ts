import { deviceRender } from "./device";
import { meterDraft } from "@/lib/llm/meter";
import { redrawReel } from "@/lib/content/pipeline";
import { getDraft } from "@/lib/actions/drafts";
import { notify, sendDraftCard } from "@/lib/telegram/send";

async function redrawStep(draftId: number, edition?: number, remote?: Awaited<ReturnType<typeof deviceRender>>) {
  "use step";
  return meterDraft(draftId, () => redrawReel(draftId, edition, remote));
}
redrawStep.maxRetries = 2;

async function showStep(draftId: number) {
  "use step";
  const d = await getDraft(draftId);
  if (d) await sendDraftCard(d);
}

async function failedStep(draftId: number, why: string) {
  "use step";
  await notify(`❌ Couldn't make the video of draft #${draftId} again: ${why.slice(0, 200).replace(/[<>&]/g, "")}\nOpen /drafts to review the current version or retry.`);
}

/** Makes a reel's video again after its draft was moved to another account. */
export async function redrawDraft(draftId: number, edition?: number) {
  "use workflow";
  try {
    const result = await deviceRender(draftId, true);
    if (await redrawStep(draftId, edition, result)) await showStep(draftId);
  } catch (e) {
    await failedStep(draftId, e instanceof Error ? e.message : String(e));
  }
}
