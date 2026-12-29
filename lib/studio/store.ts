import { del } from "@vercel/blob";
import { unlink } from "node:fs/promises";
import path from "node:path";

/** Local development without Blob keeps files on disk. */
export const localStudio = () => !process.env.BLOB_READ_WRITE_TOKEN && process.env.NODE_ENV !== "production";

export async function removeStudioFile(url: string) {
  if (!localStudio()) return del(url);
  const name = path.basename(new URL(url).pathname);
  if (name.startsWith("studio-")) await unlink(path.join(process.cwd(), "public", "generated", name)).catch(() => {});
}
