import { mkdir, writeFile } from "node:fs/promises";
import { editorialDesign, editions } from "../lib/video/classic/design";
import { renderReel } from "../lib/video/classic/render";
import type { ReelSpec } from "../lib/db/schema";

const items = ["Report", "Reproduce", "Regression test"];
const graphics = ["checklist", "cards", "timeline", "terminal"] as const;

async function main() {
  await mkdir("samples/editions", { recursive: true });
  for (const [i, edition] of editions.entries()) {
    const type = graphics[Math.floor(i / 4)];
    const spec: ReelSpec = {
      kind: "reel", style: "explainer", presenter: "none", hook: "The same bug came back?", hookIcon: "code", narrator: "female",
      scenes: [
        { title: "Capture the failure", icon: "code", text: "Save the input and the result you expected.", voice: "female",
          show: { type: ["split","versus","cards","checklist"][i % 4] as "split" | "versus" | "cards" | "checklist", items: ["Expected", "Actual"], tone: "neutral" } },
        { title: "Make it repeatable", icon: "check", text: "Reproduce the bug, then write a test that fails.", voice: "female",
          show: { type, items: type === "timeline" ? items.map((v,k) => "0"+(k+1)+": "+v) : items, tone: "neutral" } },
      ],
      end: "Fix the bug. Keep the test.", endIcon: "check", endVoice: "female",
    };
    spec.design = editorialDesign(spec, [], 0, i);
    const { mp4 } = await renderReel(spec, { seed: 0 });
    const file = `samples/editions/${String(i+1).padStart(2,"0")}-${edition.palette}-${edition.backdrop}.mp4`;
    await writeFile(file, mp4);
    console.log(file);
  }
}
void main();
