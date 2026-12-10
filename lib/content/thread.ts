import type { Variant } from "../db/schema";

/** In an edit, a line of "---" separates the posts of a thread. */
const THREAD_SEPARATOR = /\n[ \t]*-{3,}[ \t]*\n/;
export const splitThread = (text: string) => text.split(THREAD_SEPARATOR).map((t) => t.trim()).filter(Boolean);
export const joinThread = (parts: string[]) => parts.join("\n---\n");

/**
 * Every post a draft will publish, in order. An edit with "---" lines replaces the whole thread;
 * an edit without them replaces only the first post and keeps the follow-ups.
 */
export function draftParts(d: { editedText: string | null; variants: Variant[]; chosen: number }): string[] {
  const v = d.variants[d.chosen];
  if (!d.editedText) return v ? [v.text, ...(v.thread ?? [])] : [];
  const parts = splitThread(d.editedText);
  return parts.length > 1 ? parts : [parts[0] ?? "", ...(v?.thread ?? [])];
}
