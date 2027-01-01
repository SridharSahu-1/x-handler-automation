"use client";

import { useState, useTransition } from "react";
import twitter from "twitter-text";
import type { drafts } from "@/lib/db/schema";
import { canReviewDraft } from "@/lib/draft-status";
import { draftParts, joinThread, splitThread } from "@/lib/content/thread";
import { SERVICE_NAMES, type AccountView, type Service } from "@/lib/brands";
import { Badge, Button } from "./ui";
import { decideAction, moveDraftAction, pickVariant, saveEdit, setDestinationsAction } from "@/app/(dashboard)/actions";

type Draft = typeof drafts.$inferSelect;

export function DraftCard({ d, accounts, name, networks, defaults }: { defaults: Service[]; d: Draft; accounts: AccountView[]; name: string; /** Every network its account is connected to. */ networks: Service[] }) {
  const v = d.variants[d.chosen];
  const [text, setText] = useState(joinThread(draftParts(d)));
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const parts = splitThread(text);
  const lengths = parts.map((p) => twitter.parseTweet(p));
  const saved = joinThread(draftParts(d));
  const live = canReviewDraft(d.status);
  const run = (fn: () => Promise<string | void>) => start(async () => setMsg((await fn()) || "Done"));

  return (
    <article id={`d${d.id}`} className="rounded-xl border border-line bg-panel p-4">
      <header className="mb-3 flex flex-wrap items-center gap-2 text-xs text-muted">
        <span className="font-mono">#{d.id}</span>
        <Badge tone={d.status}>{d.status}</Badge>
        <span>{name}</span>·<span>{d.format}</span>
        {d.scheduledFor && <span>· slot {new Date(d.scheduledFor).toLocaleString()}</span>}
        <span>· {(d.destinations ?? defaults).map(s => SERVICE_NAMES[s]).join(", ") || "Choose networks"}</span>
        <span className="ml-auto">{new Date(d.createdAt).toLocaleString()}</span>
      </header>
      {d.error && <p className="mb-2 text-xs text-red-500">{d.error}</p>}

      {d.variants.length > 0 && (
        <div className="grid gap-3 lg:grid-cols-3">
          {d.variants.map((x, i) => (
            <button
              key={i}
              disabled={!live || pending || text !== saved}
              onClick={() =>
                start(async () => {
                  await pickVariant(d.id, i);
                  setText(joinThread([x.text, ...(x.thread ?? [])]));
                })
              }
              className={`rounded-lg border p-3 text-left text-sm transition ${i === d.chosen ? "border-accent" : "border-line hover:border-stone-400"}`}
            >
              <div className="mb-2 flex items-center justify-between text-xs text-muted">
                <span>Variant {i + 1}</span>
                {x.scores && <span>human {x.scores.human}{x.scores.originality != null && <> · original {x.scores.originality}</>} · value {x.scores.value} · risk {x.scores.reportRisk}</span>}
              </div>
              <p className="whitespace-pre-wrap">{x.text}</p>
              {x.thread?.map((t, j) => (
                <p key={j} className="mt-2 whitespace-pre-wrap border-l-2 border-line pl-2"><span className="text-xs text-muted">{j + 2}/{x.thread!.length + 1} </span>{t}</p>
              ))}
              {x.assetUrl && !x.videoUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={x.assetUrl} alt="" className="mt-2 rounded-md border border-line" />
              )}
              {x.selfReply && <p className="mt-2 text-xs text-muted">↳ {x.selfReply}</p>}
              {x.problems && x.problems.length > 0 && <p className="mt-2 text-xs text-amber-600">⚠ {x.problems.join("; ")}</p>}
            </button>
          ))}
        </div>
      )}

      {live && (
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={parts.length > 1 ? 14 : 6} className="w-full rounded-lg border border-line bg-bg p-3 text-sm" />
            <div className="mt-1 flex items-center justify-between gap-2 text-xs">
              <span className="text-muted">
                {lengths.map((l, i) => (
                  <span key={i} className={l.valid ? "" : "text-red-500"}>{i ? " · " : ""}{l.weightedLength}/280</span>
                ))}
                {parts.length > 1 ? " · posts split by ---" : ""}
              </span>
              <Button variant="ghost" disabled={pending || text === saved} onClick={() => run(() => saveEdit(d.id, text))}>
                Save edit
              </Button>
            </div>
          </div>
          <div className="space-y-2">
            {parts.map((p, i) => <TweetPreview name={name} key={i} text={p} image={i === 0 ? v?.assetUrl ?? null : null} video={i === 0 ? v?.videoUrl ?? null : null} />)}
          </div>
        </div>
      )}

      {live && (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <label className="flex items-center gap-2">
            Account
            <select className="rounded-lg border border-line bg-bg px-2 py-1 text-sm" disabled={pending || text !== saved} value={d.brand} onChange={(e) => { const to = e.target.value; run(() => moveDraftAction(d.id, to)); }}>
              {!accounts.some((a) => a.id === d.brand) && <option value={d.brand}>{name}</option>}
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          <WhereTo d={d} defaults={defaults} pending={pending || text !== saved} options={networks.filter((n) => n !== "instagram" || v?.assetUrl || v?.videoUrl)} onSave={(to) => run(() => setDestinationsAction(d.id, to))} />
        </div>
      )}

      {live && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="primary" disabled={pending || text !== saved} onClick={() => run(() => decideAction(d.id, { action: "approve" }))}>{d.status === "expired" || !d.hookToken ? "Approve and post" : "Approve for slot"}</Button>
          <Button disabled={pending || text !== saved} onClick={() => run(() => decideAction(d.id, { action: "approve", now: true }))}>Post now</Button>
          <Button disabled={pending} onClick={() => run(() => decideAction(d.id, { action: "regen", reason: "boring", note: "Boring / obvious. Needs a sharper angle." }))}>Regenerate</Button>
          <Button disabled={pending} onClick={() => run(() => decideAction(d.id, { action: "regen", reason: "topic", note: "Wrong topic for this account." }))}>New topic</Button>
          <Button variant="danger" disabled={pending} onClick={() => run(() => decideAction(d.id, { action: "skip" }))}>Skip</Button>
          {msg && <span className="self-center text-xs text-muted">{msg}</span>}
        </div>
      )}

      {d.sources.length > 0 && (
        <details className="mt-3 text-xs text-muted">
          <summary className="cursor-pointer">Sources ({d.sources.length})</summary>
          <ul className="mt-2 space-y-1">
            {d.sources.map((s, i) => (
              <li key={i}>
                <a className="underline" href={s.url} target="_blank" rel="noreferrer">{s.title}</a>
              </li>
            ))}
          </ul>
        </details>
      )}
    </article>
  );
}

/** The networks this one draft goes to: the account's usual ones, or exactly those ticked. */
function WhereTo({ d, defaults, options, pending, onSave }: { defaults: Service[]; d: Draft; options: Service[]; pending: boolean; onSave: (to: Service[] | null) => void }) {
  if (!options.length) return <span className="text-xs text-muted">Not connected yet: set it up on the Accounts page.</span>;
  const chosen = d.destinations ?? defaults;
  return (
    <fieldset className="flex flex-wrap items-center gap-3" disabled={pending}>
      <legend className="sr-only">Where it is posted</legend>
      <span className="text-muted">Post to</span>
      {options.map(n => (
        <label key={n} className="flex cursor-pointer items-center gap-2 rounded-lg border border-line px-3 py-2 has-checked:border-accent">
          <input type="checkbox" checked={chosen.includes(n)} disabled={chosen.length === 1 && chosen[0] === n}
            onChange={() => onSave(chosen.includes(n) ? chosen.filter(x => x !== n) : [...chosen, n])} />
          {SERVICE_NAMES[n]}
        </label>
      ))}
      {d.destinations ? <button className="text-xs underline" onClick={() => onSave(null)}>Reset to defaults</button>
        : <span className="text-xs text-muted">Account defaults</span>}
    </fieldset>
  );
}

function TweetPreview({ name, text, image, video }: { name: string; text: string; image: string | null; video: string | null }) {
  return (
    <div className="rounded-xl border border-line bg-bg p-3">
      <div className="flex gap-3">
        <div className="h-10 w-10 shrink-0 rounded-full bg-stone-500/30" />
        <div className="min-w-0">
          <div className="text-sm"><span className="font-semibold">{name}</span> <span className="text-muted">· Preview</span></div>
          <p className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-snug">{text}</p>
          {video && <video src={video} poster={image ?? undefined} controls playsInline preload="none" className="mt-2 max-h-[32rem] rounded-2xl border border-line" />}
          {image && !video && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image} alt="" className="mt-2 rounded-2xl border border-line" />
          )}
        </div>
      </div>
    </div>
  );
}
