"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, inputCls } from "./ui";
import { setPaused, newDraft, saveContent } from "@/app/(dashboard)/actions";
import { BRANDS, brandName, looksOf, type Brand } from "@/lib/brands";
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
  const [brand, setBrand] = useState<Brand>("tech");
  const story = format === SERIES_FORMAT;
  const reel = format === REEL_FORMAT || story;
  // A story, and each account, only comes in some of the looks.
  const looks = looksOf(brand).filter((k) => !story || (STORY_LOOKS as readonly string[]).includes(k));
  const picked = looks.find((k) => k === look) ?? (story ? STORY_LOOKS[0] : "");
  const [msg, setMsg] = useState("");
  const router = useRouter();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {withTopic && <input className={`${inputCls} w-64`} placeholder="Optional topic or URL" value={topic} onChange={(e) => setTopic(e.target.value)} />}
      <select aria-label="Format" className={`${inputCls} w-40`} value={format} onChange={(e) => {
        setFormat(e.target.value);
        if (e.target.value !== REEL_FORMAT && e.target.value !== SERIES_FORMAT) setBrand("tech");
      }}>
        <option value="">Any format</option>
        {[REEL_FORMAT, ...EXTRA_FORMATS].map((f) => <option key={f} value={f}>{f}</option>)}
        <option value={SERIES_FORMAT}>story in 3 parts</option>
        <optgroup label="Research post">
          {CORE_FORMATS.map((f) => <option key={f} value={f}>{f}</option>)}
        </optgroup>
      </select>
      <select aria-label="Account" className={`${inputCls} w-44`} value={brand} onChange={(e) => {
          const account = e.target.value as Brand;
          setBrand(account);
          if (account !== "tech" && !reel) setFormat(REEL_FORMAT);
        }}>
          {(Object.keys(BRANDS) as Brand[]).map((b) => <option key={b} value={b} title={BRANDS[b].about}>{brandName(b)}</option>)}
        </select>
      {reel && (
        <select aria-label="Style" className={`${inputCls} w-40`} value={picked} onChange={(e) => setLook(e.target.value)}>
          {!story && <option value="">Usual style</option>}
          {looks.map((k) => <option key={k} value={k} title={LOOKS[k].about}>{LOOKS[k].name}</option>)}
        </select>
      )}
      <Button
        disabled={pending}
        onClick={() =>
          start(async () => {
            await newDraft(topic, format || undefined, reel ? picked : undefined, reel ? brand : undefined);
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

export function AddContent() {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");
  return (
    <details className="my-4">
      <summary className="cursor-pointer text-sm font-medium">Add your own post</summary>
      <form className="mt-3 space-y-2" action={data => {
        start(async () => {
          setMessage(await saveContent(String(data.get("brand")), String(data.get("text"))));
        });
      }}>
        <select name="brand" aria-label="Account" className={inputCls}>
          {(Object.keys(BRANDS) as Brand[]).map(b => <option key={b} value={b}>{brandName(b)}</option>)}
        </select>
        <textarea name="text" required aria-label="Post text" placeholder="Write your post" className={inputCls} />
        <Button disabled={pending}>Save draft</Button>
        <p role="status">{message}</p>
      </form>
    </details>
  );
}
