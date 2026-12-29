"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { SESSION_COOKIE, verifySession } from "@/lib/auth";
import { isBrand } from "@/lib/brands";
import { getSettings } from "@/lib/settings";
import { fitsTweet } from "@/lib/content/length";
import { db, schema } from "@/lib/db";
import { localStudio, removeStudioFile } from "@/lib/studio/store";
import { isStudioUrl, lookConfig, STUDIO_KINDS, type SavedLook, type StudioFile } from "@/lib/studio/types";

async function guard() {
  if (!(await verifySession((await cookies()).get(SESSION_COOKIE)?.value))) throw new Error("unauthorized");
}
type Result<T> = { ok: true; value: T } | { ok: false; error: string };
const no = (error: string) => ({ ok: false as const, error });

const newFile = z.object({ kind: z.enum(STUDIO_KINDS), name: z.string().trim().min(1).max(80), url: z.string().max(600), size: z.number().int().min(0) });

export async function addStudioFile(input: z.infer<typeof newFile>): Promise<Result<StudioFile>> {
  await guard();
  const f = newFile.safeParse(input);
  if (!f.success || !isStudioUrl(f.data.url, localStudio())) return no("That file wasn't uploaded here.");
  const [row] = await db().insert(schema.studioFiles).values(f.data).returning();
  revalidatePath("/studio");
  return { ok: true, value: { id: row.id, kind: row.kind, name: row.name, url: row.url, size: row.size } };
}

export async function deleteStudioFile(id: number): Promise<Result<null>> {
  await guard();
  const [f] = await db().select().from(schema.studioFiles).where(eq(schema.studioFiles.id, id));
  if (!f) return no("That file is already gone.");
  const looks = await db().select().from(schema.studioLooks);
  const used = looks.filter((l) => l.characterId === id || [l.config.outfit?.id, l.config.hair?.id, l.config.motion.file, l.config.backdrop.file].includes(id));
  if (used.length) return no(`Still used by: ${used.map((l) => l.name).join(", ")}. Delete that look first.`);
  await db().delete(schema.studioFiles).where(eq(schema.studioFiles.id, id));
  await removeStudioFile(f.url);
  revalidatePath("/studio");
  return { ok: true, value: null };
}

export async function saveLook(input: { id?: number; name: string; characterId: number; config: unknown }): Promise<Result<SavedLook>> {
  await guard();
  const name = String(input.name).trim().slice(0, 60), config = lookConfig.safeParse(input.config);
  if (!name) return no("Give the look a name.");
  if (!config.success || !Number.isInteger(input.characterId)) return no("That look couldn't be read.");
  const values = { name, characterId: input.characterId, config: config.data, updatedAt: new Date() };
  const [row] = input.id
    ? await db().update(schema.studioLooks).set(values).where(eq(schema.studioLooks.id, input.id)).returning()
    : await db().insert(schema.studioLooks).values(values).returning();
  if (!row) return no("That look is gone. Save it as a new one.");
  revalidatePath("/studio");
  return { ok: true, value: { id: row.id, name: row.name, characterId: row.characterId, config: row.config } };
}

export async function deleteLook(id: number): Promise<Result<null>> {
  await guard();
  await db().delete(schema.studioLooks).where(eq(schema.studioLooks.id, id));
  revalidatePath("/studio");
  return { ok: true, value: null };
}

/** Puts a finished video on the Drafts page. Nothing is posted until it's approved there. */
export async function videoToDraft(input: { text: string; videoUrl: string; posterUrl: string; brand: string }): Promise<Result<number>> {
  await guard();
  const text = String(input.text).trim();
  if (!text) return no("Write the post's text first.");
  if (!fitsTweet(text)) return no("The text is over 280 characters.");
  if (!isBrand(await getSettings(), input.brand)) return no("Unknown account.");
  if (![input.videoUrl, input.posterUrl].every((u) => isStudioUrl(u, localStudio()))) return no("That video wasn't made here.");
  const [d] = await db().insert(schema.drafts).values({
    brand: input.brand, status: "pending", kind: "manual", format: "reel", topic: "3D studio", assetUrl: input.posterUrl,
    variants: [{ text, assetUrl: input.posterUrl, videoUrl: input.videoUrl }],
  }).returning({ id: schema.drafts.id });
  revalidatePath("/drafts");
  return { ok: true, value: d.id };
}
