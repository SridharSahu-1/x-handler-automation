import { connection } from "next/server";
import { workerArchive, workerFilename } from "@/lib/render/package";
import { workerDigest } from "@/lib/render/package-id";

// The dashboard proxy checks the session on this path, including after a login redirect.
export async function GET() {
  await connection();
  const archive = await workerArchive();
  if (!archive) return new Response("Worker package unavailable", { status: 503 });
  return new Response(new Uint8Array(archive), { headers: {
    "Content-Type": "application/zip",
    "Content-Disposition": `attachment; filename="${workerFilename}"`,
    "Content-Length": String(archive.length),
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Digest": `sha-256=:${Buffer.from(workerDigest, "hex").toString("base64")}:`,
  } });
}
