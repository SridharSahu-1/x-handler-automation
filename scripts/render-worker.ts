import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { setTimeout as wait } from "node:timers/promises";
import { client, runOne, WorkerError, type Encode } from "../lib/render/client";
import { createRequire } from "node:module";

const folder = join(homedir(), ".x-handler-worker");
const file = join(folder, "device.json");

// The packaged Chrome tab sees only the scene and its narration. Authentication stays in Node.
const render: Encode = async (payload, progress) => {
  const root = process.argv[1].endsWith(".ts") ? join(process.cwd(), "dist/render-worker/worker.cjs") : process.argv[1];
  const { chromium } = createRequire(root)("playwright-core");
  const browser = await chromium.launch({ channel: "chrome", args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  try {
    const page = await browser.newPage();
    await page.route("**/*", (route: { request(): { url(): string }; fulfill(opts: object): Promise<void>; continue(): Promise<void>; abort(): Promise<void> }) => {
      const url = route.request().url();
      if (url === "https://renderer.invalid/") return route.fulfill({ contentType: "text/html", body: "<canvas></canvas>" });
      if (url === payload.voice?.url) return route.continue();
      return route.abort();
    });
    await page.goto("https://renderer.invalid/");
    await page.addScriptTag({ path: join(root, "..", "desk.js") });
    await page.exposeFunction("report", progress);
    const parts: Record<"video" | "poster", Uint8Array[]> = { video: [], poster: [] };
    await page.exposeFunction("savePart", (name: "video" | "poster", data: string) => parts[name].push(Buffer.from(data, "base64")));
    await page.evaluate(async (data: typeof payload) => {
      const api = window as unknown as {
        Desk: typeof import("../lib/render/browser");
        report(n: number): Promise<void>;
        savePart(name: string, data: string): Promise<void>;
      };
      await api.Desk.checkCodecs();
      const draw = api.Desk.browserEncoder(document.querySelector("canvas")!, new AbortController().signal);
      let last = -1;
      const media = await draw(data, n => { if (last !== n) void api.report(last = n); });
      for (const name of ["poster", "video"] as const) {
        for (let n = 0; n < media[name].size; n += 262144) {
          const reader = new FileReader();
          const encoded = await new Promise<string>((resolve, reject) => {
            reader.onerror = reject;
            reader.onload = () => resolve(String(reader.result).split(",")[1]);
            reader.readAsDataURL(media[name].slice(n, n + 262144));
          });
          await api.savePart(name, encoded);
        }
      }
    }, payload);
    return { video: new Blob([new Uint8Array(Buffer.concat(parts.video))], { type: "video/mp4" }),
      poster: new Blob([new Uint8Array(Buffer.concat(parts.poster))], { type: "image/png" }) };
  } finally { await browser.close(); }
};

async function main() {
  if (process.argv[2] === "pair") {
    const input = createInterface({ input: process.stdin, output: process.stdout });
    try {
      const url = new URL((await input.question("Dashboard URL: ")).trim());
      if (url.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(url.hostname)) throw new Error("Use an HTTPS dashboard URL.");
      const name = (await input.question("Device name: ")).trim();
      if (!/^[\p{L}\p{N} ._’-]{1,40}$/u.test(name)) throw new Error("Use a short device name with letters, spaces or numbers.");
      const code = (await input.question("Pairing code from /devices: ")).trim();
      const { token } = await client(url.origin)<{ token: string }>("pair", { code, name, kind: "mac" });
      await mkdir(folder, { recursive: true, mode: 0o700 });
      await chmod(folder, 0o700);
      await writeFile(file, JSON.stringify({ origin: url.origin, token }), { mode: 0o600 });
      await chmod(file, 0o600);
      console.log("Paired. Start the worker and select Auto in /devices.");
    } finally { input.close(); }
    return;
  }
  const { origin, token } = JSON.parse(await readFile(file, "utf8").catch(() => { throw new Error("Run the worker with pair first."); }));
  const api = client(origin, token);
  const stop = () => { console.log("Stopping render worker."); process.exit(0); };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  let last = "";
  const report = (s: string) => { if (s !== last) console.log(s); last = s; };
  do {
    try {
      if (await runOne(api, render, report)) continue;
      report("Idle. Run npm stop to exit and free this Mac.");
    } catch (e) {
      if (e instanceof WorkerError && e.status === 401) throw e;
      report(e instanceof WorkerError ? e.message : "Render or network error. Retrying in 30 seconds.");
    }
    await wait(30000);
  } while (true);
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
