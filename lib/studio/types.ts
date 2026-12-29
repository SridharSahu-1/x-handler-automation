import { z } from "zod";

/** Shared by the browser and the server: what the 3D studio stores. */
export const STUDIO_KINDS = ["character", "outfit", "hair", "motion", "backdrop"] as const;
export type StudioKind = (typeof STUDIO_KINDS)[number];
export const KIND_NAMES: Record<StudioKind, string> = { character: "Character", outfit: "Dress", hair: "Hairstyle", motion: "Movement", backdrop: "Background" };
export type StudioFile = { id: number; kind: StudioKind; name: string; url: string; size: number };

export const MAX_FILE_MB = 150;
/** Bytes a studio file may have, and what it may be. */
export const UPLOAD_TYPES = ["model/gltf-binary", "image/jpeg", "image/png", "image/webp", "video/mp4"];

export const PART_KINDS = ["body", "hair", "clothes", "shoes", "other"] as const;
export type PartKind = (typeof PART_KINDS)[number];

const fit = z.object({
  /** 1 = as fitted automatically. */
  size: z.number().min(0.2).max(4),
  width: z.number().min(0.4).max(2.5),
  /** Metres. */
  up: z.number().min(-1).max(1),
  forward: z.number().min(-0.5).max(0.5),
  /** Degrees. */
  turn: z.number().min(-180).max(180),
  /** Outfits: millimetres of air between cloth and body. */
  loose: z.number().min(0).max(60),
});
export type Fit = z.infer<typeof fit>;
export const DEFAULT_FIT: Fit = { size: 1, width: 1, up: 0, forward: 0, turn: 0, loose: 6 };

const colour = z.string().regex(/^#[0-9a-f]{6}$/i);
const worn = z.object({ id: z.number().int(), fit, colour: colour.nullable() });

export const SHOTS = ["full", "half", "face", "mine"] as const;
export const MOVES = ["still", "push", "orbit"] as const;
export const BACKDROPS = {
  warm: { name: "Warm studio", wall: "#6d4635", floor: "#4a2c1e" },
  office: { name: "Office grey", wall: "#aeb7c2", floor: "#7d8792" },
  night: { name: "Night blue", wall: "#1a2140", floor: "#0f1428" },
  rose: { name: "Rose", wall: "#c9828f", floor: "#8d4e5b" },
  green: { name: "Green screen", wall: "#00b140", floor: "#00b140" },
} as const;
export type BackdropName = keyof typeof BACKDROPS;

export const lookConfig = z.object({
  outfit: worn.nullable(),
  hair: worn.nullable(),
  /** Your corrections per part of the character's own file, by part key. */
  parts: z.record(z.string().max(200), z.object({ kind: z.enum(PART_KINDS).optional(), colour: colour.nullable().optional() })),
  motion: z.object({ file: z.number().int().nullable(), clip: z.string().max(200).nullable(), speed: z.number().min(0.1).max(3) }),
  backdrop: z.object({ preset: z.enum(Object.keys(BACKDROPS) as [BackdropName, ...BackdropName[]]), file: z.number().int().nullable() }),
  shot: z.enum(SHOTS),
  /** For the "mine" shot: where the camera stands and what it looks at. */
  camera: z.array(z.number()).length(6).nullable(),
  /** Degrees the character is turned. */
  facing: z.number().min(-180).max(180),
  move: z.enum(MOVES),
  seconds: z.number().min(2).max(60),
  caption: z.string().max(160),
});
export type LookConfig = z.infer<typeof lookConfig>;
export const DEFAULT_LOOK: LookConfig = {
  outfit: null, hair: null, parts: {}, motion: { file: null, clip: null, speed: 1 },
  backdrop: { preset: "warm", file: null }, shot: "full", camera: null, facing: 0, move: "still", seconds: 8, caption: "",
};
export type SavedLook = { id: number; name: string; characterId: number; config: LookConfig };

/** Only files this app stored itself: its own Blob folder, or the local dev folder. */
export function isStudioUrl(url: string, local: boolean): boolean {
  try {
    const u = new URL(url);
    if (local && ["localhost", "127.0.0.1"].includes(u.hostname)) return u.pathname.startsWith("/generated/");
    return u.protocol === "https:" && u.hostname.endsWith(".public.blob.vercel-storage.com") && u.pathname.startsWith("/studio/");
  } catch {
    return false;
  }
}
