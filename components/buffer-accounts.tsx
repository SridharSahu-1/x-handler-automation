"use client";

import { useActionState, useState, useTransition } from "react";
import { addBuffer, changeBuffer, removeBuffer } from "@/app/(dashboard)/actions";
import { SERVICE_NAMES, type Service } from "@/lib/brands";
import { Badge, Button, inputCls } from "./ui";

export type BufferView = { ref: string; name: string; hint: string; stored: boolean; problem?: string; channels: { id: string; name: string; service: Service; usedBy?: string }[] };

const label = "block space-y-1 text-sm font-medium";
const keyField = { name: "key", type: "password", autoComplete: "off", spellCheck: false, className: inputCls } as const;

export function BufferAccounts({ accounts }: { accounts: BufferView[] }) {
  const [msg, add, pending] = useActionState(addBuffer, "");
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">Connect as many as you like, and use their channels for any account below. Buffer&apos;s free plan holds 3 channels each.</p>
      {accounts.length > 0 && <ul className="divide-y divide-line border-y border-line">{accounts.map((a) => <Row key={a.ref} a={a} />)}</ul>}
      <form action={add} className="flex flex-wrap items-end gap-3">
        <label className={label}><span>Name</span><input name="name" required maxLength={40} placeholder="My second Buffer" className={inputCls} /></label>
        <label className={label}><span>API key</span><input {...keyField} required /></label>
        <Button variant="primary" disabled={pending}>{pending ? "Checking…" : "Add Buffer account"}</Button>
        <span role="status" className="text-sm text-muted">{msg}</span>
      </form>
      <p className="text-xs text-muted">Create a key at buffer.com under Settings &gt; API, and tick reading and writing for posts, account and assets. It is stored encrypted and never shown again.</p>
    </div>
  );
}

function Row({ a }: { a: BufferView }) {
  const [open, setOpen] = useState(false);
  const [sure, setSure] = useState(false);
  const [msg, save, saving] = useActionState(changeBuffer, "");
  const [note, setNote] = useState("");
  const [removing, start] = useTransition();
  return (
    <li className="space-y-3 py-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium">{a.name}</span>
        <span className="font-mono text-xs text-muted">{a.hint}</span>
        <Badge tone={a.problem ? "failed" : "posted"}>{a.problem ? "not working" : "connected"}</Badge>
        <span className="ml-auto">{a.stored ? <Button type="button" variant="ghost" onClick={() => setOpen(!open)}>{open ? "Close" : "Edit"}</Button> : <span className="text-xs text-muted">Set in Vercel</span>}</span>
      </div>
      {a.problem && <p className="text-sm text-red-600 dark:text-red-400">{a.problem}</p>}
      {!a.problem && <p className="text-xs text-muted">{a.channels.map((c) => `${SERVICE_NAMES[c.service]}: ${c.name} (${c.usedBy ?? "free"})`).join(" · ") || "No X, Threads or Instagram channel in it yet."}</p>}
      {open && (
        <form action={save} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="ref" value={a.ref} />
          <label className={label}><span>Name</span><input name="name" required maxLength={40} defaultValue={a.name} className={inputCls} /></label>
          <label className={label}><span>New API key</span><input {...keyField} placeholder="keep the current one" /></label>
          <Button variant="primary" disabled={saving}>{saving ? "Checking…" : "Save"}</Button>
          {sure ? (
            <>
              <Button type="button" variant="danger" disabled={removing} onClick={() => start(async () => { setNote(await removeBuffer(a.ref)); setSure(false); })}>Really remove</Button>
              <Button type="button" onClick={() => setSure(false)}>Keep</Button>
            </>
          ) : <Button type="button" variant="ghost" onClick={() => setSure(true)}>Remove</Button>}
          <span role="status" className="text-sm text-muted">{note || msg}</span>
        </form>
      )}
    </li>
  );
}
