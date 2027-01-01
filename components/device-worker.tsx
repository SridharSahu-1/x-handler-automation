"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Card } from "./ui";
import { client, runOne, WorkerError } from "@/lib/render/client";

const key = "x-handler.render-device";
export function DeviceWorker() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const controller = useRef<AbortController | null>(null);
  const [status, setStatus] = useState("");
  const [device, setDevice] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setDevice(localStorage.getItem(key + ".name") ?? ""));
    return () => { cancelAnimationFrame(frame); controller.current?.abort(); };
  }, []);

  async function run(data?: FormData) {
    setBusy(true);
    const abort = new AbortController();
    controller.current = abort;
    let wake: WakeLockSentinel | undefined;
    try {
      setStatus("Checking video and audio support…");
      const { checkCodecs, browserEncoder } = await import("@/lib/render/browser");
      await checkCodecs();
      if (data) {
        const name = String(data.get("name")).trim();
        const { token } = await client(location.origin)<{ token: string }>("pair", { code: String(data.get("code")).trim(), name, kind: "browser" });
        localStorage.setItem(key, token);
        localStorage.setItem(key + ".name", name);
        setDevice(name);
        setStatus("Paired. Select Auto or this device in Telegram /devices.");
        return;
      }
      wake = await navigator.wakeLock?.request("screen").catch(() => undefined);
      const api = client(location.origin, localStorage.getItem(key) ?? "");
      const render = browserEncoder(canvas.current!, abort.signal);
      while (!abort.signal.aborted) {
        if (await runOne(api, render, setStatus)) break;
        setStatus("Idle · renderer stopped to save power");
        break;
      }
      if (abort.signal.aborted) setStatus("Stopped");
    } catch (e) {
      setStatus(abort.signal.aborted ? "Stopped" : e instanceof WorkerError ? e.message : e instanceof Error ? e.message : "Could not render.");
    } finally {
      await wake?.release().catch(() => {});
      controller.current = null;
      setBusy(false);
    }
  }

  return <Card title={device || "Pair this browser"}>
    <p className="mb-4 text-sm text-muted">Tap Start to check for one Cinematic Desk reel. It stops when idle or after one render.</p>
    {!device ? <form className="grid gap-3" onSubmit={e => { e.preventDefault(); void run(new FormData(e.currentTarget)); }}>
      <label className="text-sm">Device name<input name="name" required maxLength={40} placeholder="iPhone 16 Pro Max" className="mt-1 block w-full rounded-lg border border-line p-2" /></label>
      <label className="text-sm">One-time code from Telegram /devices → Add device<input name="code" required autoCapitalize="none" autoComplete="off" spellCheck={false} className="mt-1 block w-full rounded-lg border border-line p-2 font-mono"/></label>
      <Button variant="primary" disabled={busy}>Pair browser</Button>
    </form> : <div className="flex flex-wrap gap-2">
      {busy ? <Button onClick={() => controller.current?.abort()}>Stop worker</Button> : <>
        <Button variant="primary" onClick={() => void run()}>Start worker · render next</Button>
        <Button onClick={() => { localStorage.removeItem(key); localStorage.removeItem(key + ".name"); setDevice(""); setStatus("Remove this device in Telegram to revoke access."); }}>Forget browser</Button>
      </>}
    </div>}
    <p className="mt-3 text-sm" role="status">{status}</p>
    <canvas ref={canvas} className={busy ? "mx-auto mt-3 w-44 rounded-xl" : "hidden"} />
  </Card>;
}
