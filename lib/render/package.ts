import { createHash } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "../db";
import { workerDigest } from "./package-id";

const packages = schema.workerPackages;
const digest = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
export const workerFilename = "render-worker.zip";

// Encode explicitly at the driver boundary so Neon HTTP and local Postgres use the same representation.
export async function workerArchive(database = db()) {
  const [row] = await database.select({ encoded: sql<string>`encode(${packages.archive}, 'base64')` })
    .from(packages).where(eq(packages.sha256, workerDigest));
  if (!row) return null;
  const archive = Buffer.from(row.encoded, "base64");
  if (digest(archive) !== workerDigest) throw new Error("Render worker archive failed integrity verification");
  return archive;
}

export async function installWorker(archive: Uint8Array, database = db()) {
  if (digest(archive) !== workerDigest) throw new Error("Worker package changed. Run pnpm worker:pack first.");
  await database.insert(packages).values({
    sha256: workerDigest,
    archive: sql`decode(${Buffer.from(archive).toString("base64")}, 'base64')`,
  }).onConflictDoNothing();
  const stored = await workerArchive(database);
  if (!stored) throw new Error("Render worker package not found after installation");
  return stored.length;
}
