import "dotenv/config";
import { readFile } from "node:fs/promises";
import { installWorker } from "../lib/render/package";
import * as schema from "../lib/db/schema";
import { config } from "dotenv";
config({ path: ".env.local" });

// Applies ./drizzle migrations to Neon or to a local PGlite database.
async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const archive = await readFile("worker-assets/render-worker.zip");
  let size: number;
  if (url.startsWith("pglite:")) {
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle } = await import("drizzle-orm/pglite");
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    const client = new PGlite(url.slice("pglite:".length) || undefined);
    try {
      const local = drizzle(client, { schema });
      await migrate(local, { migrationsFolder: "./drizzle" });
      size = await installWorker(archive, local as unknown as Parameters<typeof installWorker>[1]);
    } finally { await client.close(); }
  } else {
    const { neon } = await import("@neondatabase/serverless");
    const { drizzle } = await import("drizzle-orm/neon-http");
    const { migrate } = await import("drizzle-orm/neon-http/migrator");
    const production = drizzle(neon(url), { schema });
    await migrate(production, { migrationsFolder: "./drizzle" });
    size = await installWorker(archive, production);
  }
  console.log("migrations applied. Verified render worker from database:", size, "bytes");
}
main().catch((e) => {
  console.error((e instanceof Error ? e.message : String(e)).split("\nparams:")[0].slice(0, 500));
  process.exit(1);
});
