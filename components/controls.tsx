"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, inputCls } from "./ui";
import { setPaused, newDraft } from "@/app/(dashboard)/actions";
import { CORE_FORMATS, EXTRA_FORMATS, LOOKS, REEL_FORMAT, SERIES_FORMAT, STORY_LOOKS, takes } from "@/lib/formats";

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
  const story = format === SERIES_FORMAT;
  // A story can only be made in some of the looks.
  const picked = story ? (STORY_LOOKS.find((k) => k === look) ?? STORY_LOOKS[0]) : look;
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
      {(format === REEL_FORMAT || story) && (
        <select aria-label="Style" className={`${inputCls} w-40`} value={picked} onChange={(e) => setLook(e.target.value)}>
          {!story && <option value="">Usual style</option>}
          {Object.entries(LOOKS).filter(([k]) => !story || (STORY_LOOKS as readonly string[]).includes(k)).map(([k, l]) => <option key={k} value={k} title={l.about}>{l.name}</option>)}
        </select>
      )}
      <Button
        disabled={pending}
        onClick={() =>
          start(async () => {
            await newDraft(topic, format || undefined, format === REEL_FORMAT || story ? picked : undefined);
            setMsg(`Drafting… takes ${takes(format, picked)} min. It'll show up here and in Telegram.`);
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
