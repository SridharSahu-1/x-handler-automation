import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { SESSION_COOKIE, verifySession } from "@/lib/auth";
import { localStudio } from "@/lib/studio/store";
import { MAX_FILE_MB, UPLOAD_TYPES } from "@/lib/studio/types";

const signedIn = async () => verifySession((await cookies()).get(SESSION_COOKIE)?.value);

/** Hands the browser a short-lived pass to send one file straight to Blob: functions can't take bodies over 4.5 MB. */
export async function POST(request: Request) {
  if (!(await signedIn())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const body = (await request.json()) as HandleUploadBody;
    const json = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (!/^studio\/[a-z]+\/[\w.-]{1,120}$/.test(pathname)) throw new Error("That file name isn't allowed.");
        return { allowedContentTypes: UPLOAD_TYPES, maximumSizeInBytes: MAX_FILE_MB * 1024 * 1024, addRandomSuffix: true };
      },
    });
    return NextResponse.json(json);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Upload failed." }, { status: 400 });
  }
}

/** Local development without Blob: keeps the file in public/generated. */
export async function PUT(request: Request) {
  if (!(await signedIn())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!localStudio()) return NextResponse.json({ error: "Only for local development." }, { status: 404 });
  const name = (new URL(request.url).searchParams.get("name") ?? "file").replace(/[^\w.-]/g, "_").slice(-100);
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length !== Number(request.headers.get("content-length"))) return NextResponse.json({ error: "The file didn't arrive whole. Try again." }, { status: 400 });
  if (bytes.length > MAX_FILE_MB * 1024 * 1024) return NextResponse.json({ error: "That file is too big." }, { status: 413 });
  const file = `studio-${Date.now()}-${name}`, dir = path.join(process.cwd(), "public", "generated");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, file), bytes);
  return NextResponse.json({ url: new URL(`/generated/${file}`, request.url).href });
}
