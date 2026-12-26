import { z } from "zod";
import type { ReelSpec, Variant } from "../db/schema";
import { llmObject } from "../llm";
import { log } from "../log";
import { cheapProblems, unsupportedClaims } from "./gates";
import { DESI_BRIEF, WRITER_SYSTEM } from "./prompts";
import { reelText } from "../video/script";

// The first two seconds decide whether anyone sees the rest, and the last line whether they share it. The writer
// gives each one try while also writing everything else; here they get several, and another model picks.

const line = z.object({ text: z.string(), emphasis: z.string().describe("the 1-3 words of it to stress, copied exactly") });
const optionsSchema = z.object({
  hooks: z.array(line).describe("6 openings, each max 50 characters"),
  ends: z.array(line).describe("4 endings, each max 55 characters"),
});
const verdictSchema = z.object({
  hook: z.number().int().describe("number of the best opening"),
  end: z.number().int().describe("number of the best ending for that opening"),
  fixes: z.array(z.object({ scene: z.number().int(), text: z.string() })).describe("0-2 middle lines nobody would say like that out loud, rewritten; max 55 characters, same meaning, same facts"),
  why: z.string().describe("one short sentence"),
});

/** The script with its best opening and ending, or unchanged when nothing beats what it has. */
export async function doctorReel(v: Variant, ctx: { sourcesText: string; voice: string; bannedPhrases: string[]; /** Played by characters: the opening is a line in the scene. */ acted?: boolean }): Promise<ReelSpec> {
  const spec = v.asset as ReelSpec;
  const script = reelText(spec);
  const facts = ctx.sourcesText.trim() ? `\nFACTS (the only ones you may use):\n${ctx.sourcesText.slice(0, 5000)}\n` : "";
  const options = await llmObject({
    schema: optionsSchema,
    system: `${WRITER_SYSTEM}\n\n${DESI_BRIEF}`,
    temperature: 1,
    prompt: `SCRIPT of a short vertical video, read aloud:
"""${script}"""
${facts}
Write 6 openings and 4 endings for this same video, in the same language mix as the script.
Openings, one of each kind: (1) the stake for the viewer's own money, time or phone; (2) the most surprising true detail; (3) a question they badly want answered; (4) starting in the middle of a scene; (5) saying the opposite of what everyone assumes, if it's true; (6) your best one, any kind. Said to a friend, never like a headline or an ad. Don't promise anything the video doesn't show.
Endings: a punchline or a turn that answers the opening, not advice and not a summary. One of them should flow back into the opening when the video loops.${spec.style === "skit" ? `\nThe last line is said by ${spec.endVoice === spec.scenes.at(-1)?.voice ? "whoever spoke last" : "the other character"}.` : ""}${ctx.acted ? `\nThis is a scene: every opening and ending is something one character says TO THE OTHER, in the story, that makes the next line still make sense. Never to the viewer.` : ""}`,
  });
  const hooks = [{ text: spec.hook, emphasis: spec.hookEmphasis ?? "" }, ...options.hooks.map(clean)];
  const ends = [{ text: spec.end, emphasis: spec.endEmphasis ?? "" }, ...options.ends.map(clean)];
  const number = (xs: typeof hooks) => xs.map((x, i) => `${i}. ${x.text}`).join("\n");
  const verdict = await llmObject({
    prefer: "groq", // not the family that wrote them
    schema: verdictSchema,
    system: "You edit short videos for Indian Twitter and Instagram. You know the thumb is already moving when a video starts. You prefer specific over clever, spoken over written, and you hate clickbait that the video doesn't pay off.",
    temperature: 0.2,
    prompt: `SCRIPT:\n"""${script}"""\n\nOPENINGS (0 is the current one):\n${number(hooks)}\n\nENDINGS (0 is the current one):\n${number(ends)}\n\nPick the opening that would stop the most people and is honest about this video, and the ending that lands best after it. Keep 0 unless another is clearly better. SCENES, for fixes:\n${spec.scenes.map((s, i) => `${i + 1}. ${s.text}`).join("\n")}`,
  });

  const hook = hooks[verdict.hook] ?? hooks[0], end = ends[verdict.end] ?? ends[0];
  const fixes = new Map(verdict.fixes.slice(0, 2).map((x) => [x.scene - 1, x.text.trim()]));
  const lines = { ...spec, hook: hook.text, hookEmphasis: hook.emphasis, end: end.text, endEmphasis: end.emphasis };
  const tries: ReelSpec[] = [{ ...lines, scenes: spec.scenes.map((s, i) => (fixes.get(i) ? { ...s, text: fixes.get(i)! } : s)) }];
  if (fixes.size) tries.push(lines);
  // The new lines were never reviewed: they face the same checks, against what already passed.
  const before = new Set(cheapProblems(v, { ...ctx, format: "reel" }));
  for (const t of tries) {
    if (reelText(t) === script) return spec;
    if (cheapProblems({ ...v, asset: t }, { ...ctx, format: "reel" }).some((p) => !before.has(p))) continue;
    if (ctx.sourcesText.trim() && (await unsupportedClaims(reelText(t), ctx.sourcesText, ctx.voice, true)).length) continue;
    await log("reel", `script doctor: "${spec.hook}" → "${t.hook}" · "${spec.end}" → "${t.end}"${fixes.size && t !== lines ? ` · ${fixes.size} line(s) reworded` : ""} (${verdict.why.slice(0, 160)})`);
    return t;
  }
  return spec;
}

const clean = (x: { text: string; emphasis: string }) => ({ text: x.text.trim().replace(/^["“]|["”]$/g, ""), emphasis: x.emphasis.trim() });
