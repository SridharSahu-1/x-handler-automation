"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, inputCls } from "./ui";
import { setPaused, newDraft } from "@/app/(dashboard)/actions";
import { CORE_FORMATS, EXTRA_FORMATS, LOOKS, REEL_FORMAT, SERIES_FORMAT } from "@/lib/formats";

export function PauseToggle({ paused }: { paused: boolean }) {
  const [pending, start] = useTransition();
  return (
    <Button variant={paused ? "primary" : "danger"} disabled={pending} onClick={() => start(() => setPaused(!paused))}>
      {paused ? "▶ Resume posting" : "⏸ Pause all posting"}
    </Button>
  );
}

export function NewDraftButton({ withTopic = false }: { withTopic?: boolean }) {
  const [pending, start] = useTransition();
  const [topic, setTopic] = useState("");
  const [format, setFormat] = useState("");
  const [look, setLook] = useState("");
  const [msg, setMsg] = useState("");
  const router = useRouter();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {withTopic && <input className={`${inputCls} w-64`} placeholder="Optional topic or URL" value={topic} onChange={(e) => setTopic(e.target.value)} />}
      <select aria-label="Format" className={`${inputCls} w-40`} value={format} onChange={(e) => setFormat(e.target.value)}>
        <option value="">Any format</option>
        {[REEL_FORMAT, ...EXTRA_FORMATS].map((f) => <option key={f} value={f}>{f}</option>)}
        <option value={SERIES_FORMAT}>story in 3 parts</option>
        <optgroup label="Research post">
          {CORE_FORMATS.map((f) => <option key={f} value={f}>{f}</option>)}
        </optgroup>
      </select>
      {format === REEL_FORMAT && (
        <select aria-label="Style" className={`${inputCls} w-40`} value={look} onChange={(e) => setLook(e.target.value)}>
          <option value="">Usual style</option>
          {Object.entries(LOOKS).map(([k, l]) => <option key={k} value={k} title={l.about}>{l.name}</option>)}
        </select>
      )}
      <Button
        disabled={pending}
        onClick={() =>
          start(async () => {
            await newDraft(topic, format || undefined, format === REEL_FORMAT ? look : undefined);
            setMsg(`Drafting… takes ${format === SERIES_FORMAT || (format === REEL_FORMAT && look === "film") ? "15-30" : format === REEL_FORMAT ? "3-8" : "1-3"} min. It'll show up here and in Telegram.`);
            setTimeout(() => router.refresh(), 60_000);
          })
        }
      >
        ✨ New draft now
      </Button>
      {msg && <span className="text-xs text-muted">{msg}</span>}
    </div>
  );
}
