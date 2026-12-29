"use client";

import { useActionState } from "react";
import { saveBrand } from "@/app/(dashboard)/actions";
import { SERVICES, SERVICE_NAMES, looksOf, type Brand, type BrandSettings, type Channels } from "@/lib/brands";
import { LOOKS } from "@/lib/formats";
import type { BufferChannel } from "@/lib/publisher/buffer";
import { Button, inputCls } from "./ui";

const label = "block space-y-1 text-sm font-medium";
const hint = "block text-xs font-normal text-muted";

/** `settings` is left out for the main account: only its channels are chosen here. */
export function BrandForm({ brand, channels, available, fixed = {}, settings }: { brand: Brand; channels: Channels; available: BufferChannel[]; /** Networks set outside this page. */ fixed?: Partial<Record<keyof Channels, boolean>>; settings?: BrandSettings }) {
  const [msg, save, pending] = useActionState(saveBrand, "");
  return (
    // Remounted after a save, so the fields show what was stored.
    <form action={save} key={JSON.stringify([channels, settings])} className="space-y-4">
      <input type="hidden" name="brand" value={brand} />
      <div className="grid gap-3 sm:grid-cols-3">
        {SERVICES.map((service) => (
          <label key={service} className={label}>
            <span>{SERVICE_NAMES[service]}</span>
            {fixed[service] ? (
              <span className={hint}>Set in Vercel, so it can&apos;t be changed here.</span>
            ) : (
              <select name={service} defaultValue={channels[service] ?? ""} className={inputCls}>
                <option value="">{settings ? "Not used" : "Automatic"}</option>
                {available.filter((c) => c.service === service).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            )}
          </label>
        ))}
      </div>
      {settings && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={label}>
            <span>Reel style</span>
            <select name="look" defaultValue={settings.look} className={inputCls}>
              {looksOf(brand).map((k) => <option key={k} value={k}>{LOOKS[k].name}: {LOOKS[k].about}</option>)}
            </select>
          </label>
          <label className={label}>
            <span>Reels per day</span>
            <input name="perDay" type="number" min={1} max={3} defaultValue={settings.perDay} className={inputCls} />
            <span className={hint}>Accounts share the free AI limits, so start with 1.</span>
          </label>
          <label className={label}>
            <span>Fixed times</span>
            <input name="times" placeholder="automatic" defaultValue={settings.times.join(" ")} className={inputCls} />
            <span className={hint}>Empty: picked for you, away from your main account&apos;s times. Or up to 3, like 09:00 13:00 21:00.</span>
          </label>
          <label className={label}>
            <span>Handle</span>
            <input name="handle" placeholder="gharkichai" defaultValue={settings.handle} className={inputCls} />
            <span className={hint}>Shown on its 3D sets videos.</span>
          </label>
          <label className="flex items-center gap-2 text-sm font-medium sm:col-span-2">
            <input name="on" type="checkbox" defaultChecked={settings.on} /> Make and post its reels every day
          </label>
        </div>
      )}
      <div className="flex items-center gap-3">
        <Button variant="primary" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
        <span role="status" className="text-sm text-muted">{msg}</span>
      </div>
    </form>
  );
}
