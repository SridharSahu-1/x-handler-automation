import type { ReelSpec } from "../db/schema";
import type { Station } from "../video/script";
import type { Cue } from "../video/audio";

export type Plan = { style: "desk"; seed: number; handle: string; spec: ReelSpec; stations: Station[]; seconds: number; cues: Cue[] };

export type Payload = { plan: Plan; voice?: { url: string; lengths: number[] } };
export type Result = { videoUrl: string; assetUrl: string };
export type Ticket = { id: number; lease: string };
export type Work = Ticket & { draftId: number; payload: Payload };
export type Grant = { path: string; token: string; type: string };
export type Grants = { video: Grant; poster: Grant };
