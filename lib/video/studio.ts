import { ModalClient, TimeoutError } from "modal";
import { account, accounts, jobOwner, jobRef } from "../api-accounts";
import { optionalEnv } from "../env";
import type { Beat, Direction, Side } from "./direction";

// The 3D characters are filmed on Modal's cloud machines (tools/film/cast/service.py): Vercel has no graphics card, and a film
// takes longer than one of its steps. So a film is asked for, and picked up when it's ready.

/** What one film usually costs, in dollars of Modal's free monthly credit. */
export const FILM_COST = 1.3;
const APP = "reel-film";

export type Film = { /** Silent picture. */ video: Uint8Array; /** The voices, laid out in time. */ voice: Uint8Array; /** When each line is said. */ lines: [number, number][]; /** Each shot: from when, and what kind. */ views: [number, string, Side | null][]; frames: number; cost: number; notes: string[] };

/** Set up with a token from modal.com (or, on your own computer, the profile that `modal token new` saved). */
export const canShoot = () => !!accounts("modal").length || !!optionalEnv("MODAL_PROFILE");

export async function startFilm(job: { direction: Direction; seed: number; /** As a voice reads them, Hindi in Hindi script. */ said: string[]; /** WAVs; without them the studio's own free voice reads. */ wavs?: Uint8Array[]; pictures: Partial<Record<Side, Uint8Array>> }): Promise<string> {
  const a = account("modal", job.seed);
  const modal = new ModalClient(a ? { tokenId: a.key, tokenSecret: a.secret } : undefined);
  try {
    const film = await modal.functions.fromName(APP, "film");
    const lines = job.direction.beats.map((b: Beat, i) => ({ ...b, say: job.said[i], ...(job.wavs ? { wav: Buffer.from(job.wavs[i]) } : {}) }));
    const pictures = Object.fromEntries(Object.entries(job.pictures).map(([k, v]) => [k, Buffer.from(v)]));
    const quality = { width: Number(optionalEnv("FILM_WIDTH") ?? 1080), samples: Number(optionalEnv("FILM_SAMPLES") ?? 28) };
    const id = (await film.spawn([{ cast: job.direction.cast, seed: job.seed, lines, pictures, ...quality }])).functionCallId;
    return a ? jobRef(a.slot, id) : id;
  } finally {
    modal?.close();
  }
}

export async function checkFilm(id: string): Promise<{ state: "pending" } | { state: "failed"; why: string } | { state: "done"; film: Film }> {
  let modal: ModalClient | undefined;
  try {
    const { owner, id: callId } = jobOwner("modal", id);
    modal = new ModalClient(owner ? { tokenId: owner.key, tokenSecret: owner.secret } : undefined);
    const call = await modal.functionCalls.fromId(callId);
    return { state: "done", film: (await call.get({ timeoutMs: 2_000 })) as Film };
  } catch (e) {
    if (e instanceof TimeoutError) return { state: "pending" };
    return { state: "failed", why: (e instanceof Error ? e.message : String(e)).slice(-400) };
  } finally {
    modal?.close();
  }
}
