"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { addAccount, removeAccount, saveBrand } from "@/app/(dashboard)/actions";
import { KINDS, LANGUAGES, NO_CHANNEL, POST_FORMATS, SERVICES, SERVICE_NAMES, type Brand, type BrandSettings, type Channels, type Kind } from "@/lib/brands";
import { LOOKS } from "@/lib/formats";
import type { BufferChannel } from "@/lib/publisher/buffer";
import { Button, inputCls } from "./ui";

/** Sent by hand: React empties a form after its action, which would throw away what you typed when a save is refused. */
const keep = (save: (data: FormData) => void) => (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  const data = new FormData(e.currentTarget);
  startTransition(() => save(data));
};

const label = "block space-y-1 text-sm font-medium";
const hint = "block text-xs font-normal text-muted";
const tick = "flex items-center gap-2 text-sm font-normal";

/** `usedBy` names the account that already has a channel. */
export type ChannelOption = BufferChannel & { usedBy?: string };

function ChannelPicker({ channels, available, fixed = {}, main = false }: { channels: Channels; available: ChannelOption[]; fixed?: Partial<Record<keyof Channels, boolean>>; main?: boolean }) {
  const several = new Set(available.map((c) => c.ref)).size > 1;
  // Kept in the list while its Buffer account doesn't answer, so saving something else doesn't drop it.
  const lost = (id?: string) => id && id !== NO_CHANNEL && !available.some((c) => c.id === id);
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {SERVICES.map((service) => (
        <label key={service} className={label}>
          <span>{SERVICE_NAMES[service]}</span>
          {fixed[service] ? (
            <span className={hint}>Set in Vercel, so it can&apos;t be changed here.</span>
          ) : (
            <select name={service} defaultValue={channels[service] ?? ""} className={inputCls}>
              <option value="">{main ? "Automatic" : "Not used"}</option>
              {main && service !== "twitter" && <option value={NO_CHANNEL}>Not used</option>}
              {lost(channels[service]) && <option value={channels[service]}>Current channel (Buffer doesn&apos;t list it now)</option>}
              {available.filter((c) => c.service === service).map((c) => <option key={c.id} value={c.id} disabled={!!c.usedBy}>{c.name}{several ? ` · ${c.via}` : ""}{c.usedBy ? ` (used by ${c.usedBy})` : ""}</option>)}
            </select>
          )}
        </label>
      ))}
    </div>
  );
}

const Saved = ({ pending, msg }: { pending: boolean; msg: string }) => (
  <div className="flex items-center gap-3">
    <Button variant="primary" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
    <span role="status" className="text-sm text-muted">{msg}</span>
  </div>
);

/** The main account: only its channels and the name on its reels are chosen here. */
export function MainForm({ brand, channels, available, fixed, handle }: { brand: Brand; channels: Channels; available: ChannelOption[]; /** Networks set outside this page. */ fixed: Partial<Record<keyof Channels, boolean>>; handle: string }) {
  const [msg, save, pending] = useActionState(saveBrand, "");
  return (
    <form onSubmit={keep(save)} key={JSON.stringify([channels, handle])} className="space-y-4">
      <input type="hidden" name="brand" value={brand} />
      <ChannelPicker main channels={channels} available={available} fixed={fixed} />
      <label className={`${label} sm:max-w-xs`}>
        <span>Handle on its reels</span>
        <input name="handle" defaultValue={handle} className={inputCls} />
        <span className={hint}>Shown at the end of Classic and 3D sets reels. Empty: no name.</span>
      </label>
      <Saved pending={pending} msg={msg} />
    </form>
  );
}

function Networks({ name, title, chosen }: { name: "posts" | "reels"; title: string; chosen: readonly string[] }) {
  return (
    <fieldset className="space-y-1">
      <legend className="text-sm font-medium">{title}</legend>
      <div className="flex flex-wrap gap-4">
        {SERVICES.map((x) => <label key={x} className={tick}><input type="checkbox" name={name} value={x} defaultChecked={chosen.includes(x)} /> {SERVICE_NAMES[x]}</label>)}
      </div>
    </fieldset>
  );
}

export function BrandForm({ brand, available, settings: x }: { brand: Brand; available: ChannelOption[]; settings: BrandSettings }) {
  const [msg, save, pending] = useActionState(saveBrand, "");
  const [kind, setKind] = useState<Kind>(x.kind);
  const [sure, setSure] = useState(false);
  const info = kind === "info";
  return (
    // Remounted after a save, so the fields show what was stored.
    <form onSubmit={keep(save)} key={JSON.stringify(x)} className="space-y-5">
      <input type="hidden" name="brand" value={brand} />
      <ChannelPicker channels={x.channels} available={available} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Networks name="posts" title="Posts go to" chosen={x.posts} />
        <Networks name="reels" title="Reels go to" chosen={x.reels} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3">
          <label className={label}><span>Emoji</span><input name="emoji" defaultValue={x.emoji} className={inputCls} /></label>
          <label className={label}><span>Name</span><input name="name" required maxLength={40} defaultValue={x.name} className={inputCls} /></label>
        </div>
        <label className={label}>
          <span>Handle on its reels</span>
          <input name="handle" placeholder="the channel's name" defaultValue={x.handle} className={inputCls} />
          <span className={hint}>Shown at the end of Classic and 3D sets reels. Empty: the name of its Buffer channel.</span>
        </label>
        <label className={label}>
          <span>What it posts</span>
          <select name="kind" value={kind} onChange={(e) => setKind(e.target.value as Kind)} className={inputCls}>
            {(Object.keys(KINDS) as Kind[]).map((k) => <option key={k} value={k}>{KINDS[k].name}: {KINDS[k].about}</option>)}
          </select>
        </label>
        <label className={label}>
          <span>Language</span>
          <select name="language" defaultValue={x.language} className={inputCls}>
            {Object.entries(LANGUAGES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className={`${label} sm:col-span-2`}>
          <span>What it&apos;s about, and for whom</span>
          <input name="about" maxLength={400} defaultValue={x.about} className={inputCls} />
        </label>
        <label className={label}>
          <span>{info ? "Topics" : "Situations"}</span>
          <textarea name="topics" rows={5} defaultValue={x.topics.join("\n")} className={inputCls} />
          <span className={hint}>{info ? "One per line. News is matched to these; on quiet days it answers a question about one." : "One per line, like “Papa refuses to ask for directions”. Empty: the built-in list."}</span>
        </label>
        <label className={label}>
          <span>Your instructions for the writer</span>
          <textarea name="notes" rows={5} maxLength={1500} defaultValue={x.notes} className={inputCls} />
          <span className={hint}>Tone, things to always or never do. Added to every draft.</span>
        </label>
        {info && (
          <fieldset className="space-y-2 sm:col-span-2">
            <legend className="text-sm font-medium">Kinds of post</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {Object.entries(POST_FORMATS).map(([k, v]) => <label key={k} className={tick}><input type="checkbox" name="formats" value={k} defaultChecked={(x.formats as string[]).includes(k)} /> {v}</label>)}
            </div>
            <label className={tick}><input type="checkbox" name="techNews" defaultChecked={x.techNews} /> Also cover the day&apos;s biggest tech stories</label>
          </fieldset>
        )}
        <label className={label}>
          <span>Posts per day</span>
          <input name="postsPerDay" type="number" min={0} max={3} defaultValue={x.postsPerDay} className={inputCls} />
          <span className={hint}>Posts and reels together: up to 3. Accounts share the free AI limits.</span>
        </label>
        <label className={label}>
          <span>Reels per day</span>
          <input name="perDay" type="number" min={0} max={3} defaultValue={x.perDay} className={inputCls} />
        </label>
        <label className={label}>
          <span>Reel style</span>
          <select key={kind} name="look" defaultValue={x.look} className={inputCls}>
            {KINDS[kind].looks.map((k) => <option key={k} value={k}>{LOOKS[k].name}: {LOOKS[k].about}</option>)}
          </select>
        </label>
        <label className={label}>
          <span>Fixed times</span>
          <input name="times" placeholder="automatic" defaultValue={x.times.join(" ")} className={inputCls} />
          <span className={hint}>Empty: picked for you, away from your main account&apos;s times. Or up to 3, like 09:00 13:00 21:00: that is then how many it makes a day.</span>
        </label>
        <label className="flex items-center gap-2 text-sm font-medium sm:col-span-2">
          <input name="on" type="checkbox" defaultChecked={x.on} /> Make and post its content every day
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Saved pending={pending} msg={msg} />
        {sure ? (
          <span className="flex items-center gap-2 text-sm">
            Remove {x.name}? Its past posts stay listed.
            <Button type="button" variant="danger" onClick={() => removeAccount(brand)}>Remove</Button>
            <Button type="button" onClick={() => setSure(false)}>Keep</Button>
          </span>
        ) : <Button type="button" variant="ghost" onClick={() => setSure(true)}>Remove account</Button>}
      </div>
    </form>
  );
}

export function AddAccount() {
  const [msg, add, pending] = useActionState(addAccount, "");
  return (
    <form action={add} className="flex flex-wrap items-end gap-3">
      <label className={label}><span>Name</span><input name="name" required maxLength={40} placeholder="The Why Club" className={inputCls} /></label>
      <label className={label}>
        <span>What it posts</span>
        <select name="kind" className={inputCls}>{(Object.keys(KINDS) as Kind[]).map((k) => <option key={k} value={k}>{KINDS[k].name}</option>)}</select>
      </label>
      <Button variant="primary" disabled={pending}>{pending ? "Adding…" : "Add account"}</Button>
      <span role="status" className="text-sm text-muted">{msg}</span>
    </form>
  );
}
