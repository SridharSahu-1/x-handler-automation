import type { ReelSpec } from "../db/schema";
import { castOf } from "./cast";
import { timeline } from "./script";
import { setOf } from "./sets";
import { still } from "./still";

/** One AI shot per scene of a story, opening and ending included, in the order they're seen. */
export type Shot = { prompt: string; seconds: number; /** Who is talking: 0 stands on the left, 1 on the right. */ speaker: number };

export function shotList(spec: ReelSpec, spoken?: number[]): Shot[] {
  const { cast, speaker } = castOf(spec);
  const names = cast.map((c, k) => `${c.label ?? "the other one"} on the ${k ? "right" : "left"}`).join(" and ");
  const actions = [spec.hookShot, ...spec.scenes.map((s) => s.shot), spec.endShot];
  return timeline(spec, spoken).stations.map((s, i) => {
    const who = cast[speaker[i]]?.label ?? "the one on the left";
    const talks = i ? `${who} is the one talking, with lively face and hands; the other listens and reacts.` : "Nobody talks yet.";
    const camera = i === 0 ? "Slow camera push-in." : i % 2 ? `The camera moves in closer on ${who}.` : "The camera slides gently sideways.";
    return {
      speaker: speaker[i],
      seconds: s.end - s.start,
      // The order their guide asks for: subject, action, camera, style, sound, what must stay the same.
      prompt: `${names}, in the ${setOf(cast.map((c) => c.look)) === "office" ? "office" : "living room"} of the first frame. ${actions[i]?.trim() || "They face each other."} ${talks} ${camera} Polished 3D animated film with soft toy-like characters, expressive acting, warm light. No music. Both characters keep exactly the faces, clothes and proportions of the first frame, and so does the room. No text, no captions, no logos, nobody else.`,
    };
  });
}

/** The picture a shot starts from: both characters in their room, whoever talks a step closer. */
export function firstFrame(spec: ReelSpec, shot: Shot): Promise<Uint8Array> {
  const { cast } = castOf(spec);
  return still(setOf(cast.map((c) => c.look)), cast.map((c, k) => ({ who: c.look, x: k ? 800 : 280, y: 1380, scale: k === shot.speaker ? 3.5 : 3.1, look: k ? -1 : 1 })));
}
