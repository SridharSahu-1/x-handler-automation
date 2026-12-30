import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import ffmpegStatic from "ffmpeg-static";
import { z } from "zod";
import type { ReelSpec } from "../../db/schema";
import { llmObject } from "../../llm";
import { isMock } from "../../llm/mock";
import { log } from "../../log";
import { PHOTO_H, PHOTO_W, TALL_H, TALL_W } from "./size";

/** Real photos by scene index, cropped to the frame they're shown in. */
export type Photos = Map<number, Uint8Array>;

// Openverse searches openly licensed pictures and needs no key. Only licences that allow cropping and any use are
// asked for (public domain and CC BY); CC BY wants the photographer named, so the credit is drawn on the picture.
const LICENSES = "cc0,pdm,by";
const HOSTS = /^https:\/\/(?:live\.staticflickr\.com|upload\.wikimedia\.org|cdn\.stocksnap\.io|images\.rawpixel\.com)\//;
const MAX_BYTES = 8_000_000;
const MAX_PHOTOS = 3;

export type Found = { url: string; thumbnail: string; title?: string | null; creator?: string | null; source: string; license: string; license_version?: string | null; foreign_landing_url: string; width?: number | null; height?: number | null; mature?: boolean };

export const usable = (r: Found) => !r.mature && LICENSES.split(",").includes(r.license) && HOSTS.test(r.url) && (r.width ?? 0) >= 800 && (r.height ?? 0) >= 500 && (r.license !== "by" || !!r.creator);

export function creditFor(r: Found): string {
  const site = { flickr: "Flickr", wikimedia: "Wikimedia Commons" }[r.source] ?? r.source;
  const by = (r.creator ?? "").replace(/\s+/g, " ").trim().slice(0, 32);
  return `Photo: ${by ? `${by} / ` : ""}${site}, ${r.license === "by" ? `CC BY ${r.license_version ?? ""}`.trim() : r.license === "cc0" ? "CC0" : "public domain"}`;
}

async function download(url: string): Promise<Uint8Array> {
  const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
  if (!res.ok || !/^image\/jpeg/.test(res.headers.get("content-type") ?? "")) throw new Error(`HTTP ${res.status} ${res.headers.get("content-type")}`);
  if (Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) throw new Error("photo too big");
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length > MAX_BYTES) throw new Error("photo too big");
  return bytes;
}

async function search(query: string): Promise<Found[]> {
  const q = new URLSearchParams({ q: query, license: LICENSES, page_size: "20", mature: "false", extension: "jpg" });
  const res = await fetch(`https://api.openverse.org/v1/images/?${q}`, { signal: AbortSignal.timeout(12_000) });
  if (!res.ok) throw new Error(`photo search: HTTP ${res.status}`);
  return ((await res.json()) as { results?: Found[] }).results?.filter(usable) ?? [];
}

/** Titles in photo libraries are often wrong or empty, so a model looks at the pictures. No look, no photo. */
async function choose(query: string, line: string, thumbs: Uint8Array[]): Promise<number> {
  const { best } = await llmObject({
    files: thumbs.map((data) => ({ data, mediaType: "image/jpeg" as const })),
    temperature: 0,
    schema: z.object({ seen: z.string().describe("what each picture shows, a few words each"), best: z.number().int().describe("number of the best picture, from 1; 0 if none is right") }),
    system: "You pick photos for a short news video. A wrong or ugly photo is worse than none.",
    prompt: `The voice says: "${line}". The scene needs a photo of: ${query}. Which of these ${thumbs.length} pictures (numbered from 1 in order) clearly shows that, looks good and would make sense to an Indian viewer? Answer 0 if none does. Rule out any where a recognisable person is the subject, and any with a watermark, text laid over it, a crash, injury, weapon, nudity, a political or religious gathering, or a company that has nothing to do with the line.`,
  });
  return best - 1;
}

// Frames are drawn at two thirds of the layout size; a little extra leaves room for the slow zoom.
const pixels = (tall: boolean) => [tall ? TALL_W : PHOTO_W, tall ? TALL_H : PHOTO_H].map((n) => Math.round((n * 0.72) / 2) * 2);

/** Same size and format for every photo, so drawing it 30 times a second stays cheap. */
export async function crop(jpeg: Uint8Array, tall = false): Promise<Uint8Array> {
  const [PIX_W, PIX_H] = pixels(tall);
  const bin = process.env.FFMPEG_PATH || ffmpegStatic;
  if (!bin) throw new Error("ffmpeg isn't available");
  const dir = await mkdtemp(path.join(tmpdir(), "photo-"));
  try {
    await writeFile(path.join(dir, "in.jpg"), jpeg);
    // A light, even grade makes snapshots from different cameras look like one video.
    await promisify(execFile)(bin, ["-y", "-loglevel", "error", "-f", "mjpeg", "-i", path.join(dir, "in.jpg"), "-vf", `scale=${PIX_W}:${PIX_H}:force_original_aspect_ratio=increase:flags=lanczos,crop=${PIX_W}:${PIX_H},eq=contrast=1.06:saturation=1.1`, "-frames:v", "1", "-q:v", "3", path.join(dir, "out.jpg")], { timeout: 20_000 });
    return new Uint8Array(await readFile(path.join(dir, "out.jpg")));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Finds a photo for each scene that asks for one. A scene without a good one goes back to its icon. */
export async function findPhotos(spec: ReelSpec): Promise<Photos> {
  const photos: Photos = new Map();
  const used = new Set<string>();
  for (const [i, scene] of spec.scenes.entries()) {
    if (scene.show?.type !== "photo") continue;
    const query = scene.show.items[0] ?? "";
    try {
      if (photos.size >= MAX_PHOTOS || isMock() || spec.style === "skit") throw new Error("not needed");
      const found = (await search(query)).filter((r) => !used.has(r.url)).slice(0, 6);
      const seen = (await Promise.all(found.map(async (r) => ({ r, thumb: await download(r.thumbnail).catch(() => null) })))).filter((x) => x.thumb);
      const pick = seen.length ? seen[await choose(query, scene.text, seen.map((x) => x.thumb!))]?.r : undefined;
      if (!pick) throw new Error(`none of ${seen.length} fits`);
      photos.set(i, await crop(await download(pick.url), spec.design?.photos === "full"));
      used.add(pick.url);
      scene.show = { ...scene.show, photo: { credit: creditFor(pick), page: pick.foreign_landing_url } };
      await log("reel", `photo for "${query}": ${pick.foreign_landing_url}`);
    } catch (e) {
      delete scene.show;
      await log("reel", `no photo for "${query}": ${(e instanceof Error ? e.message : String(e)).slice(0, 200)}`);
    }
  }
  return photos;
}
