import { readFile } from "node:fs/promises";
import { migrate } from "drizzle-orm/pglite/migrator";
import { expect, it, vi } from "vitest";
import { db, schema } from "@/lib/db";
import { installWorker, workerArchive } from "@/lib/render/package";
import { GET } from "@/app/render-worker.zip/route";

vi.mock("next/server", () => ({ connection: async () => {} }));

it("serves only the verified ZIP from the database and stores one copy on repeated installs", async () => {
  vi.stubEnv("DATABASE_URL", "pglite:");
  await migrate(db() as never, { migrationsFolder: "./drizzle" });
  const archive = await readFile("worker-assets/render-worker.zip");
  expect((await GET()).status).toBe(503);
  await installWorker(archive);
  await installWorker(archive);
  expect(await db().select({ id: schema.workerPackages.sha256 }).from(schema.workerPackages)).toHaveLength(1);
  const response = await GET();
  expect(response.headers.get("content-type")).toBe("application/zip");
  expect(response.headers.get("content-disposition")).toContain("render-worker.zip");
  expect(Buffer.from(await response.arrayBuffer()).equals(archive)).toBe(true);
  await expect(installWorker(archive.subarray(0, 10))).rejects.toThrow("changed");
  await db().execute("update worker_packages set archive = decode('00','hex')");
  await expect(workerArchive()).rejects.toThrow("integrity");
}, 60000);
