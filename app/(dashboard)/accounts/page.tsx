import { Suspense } from "react";
import { connection } from "next/server";
import { Badge, Card, PageTitle, Skeleton } from "@/components/ui";
import { AddAccount, BrandForm, MainForm, type ChannelOption } from "@/components/brand-form";
import { brandName, brandSettings, handleOf, isConnected, MAIN, SERVICES, sideBrands, type Brand } from "@/lib/brands";
import { optionalEnv } from "@/lib/env";
import { BufferAccounts } from "@/components/buffer-accounts";
import { claimMain, lookAround, type BufferChannel } from "@/lib/publisher/buffer";
import { hasBuffer } from "@/lib/publisher/connections";
import { getSettings } from "@/lib/settings";

export default function Page() {
  return (
    <>
      <PageTitle sub="Each account has its own channels, content, reel style and times. A draft can only go to the channels picked for its account.">Accounts</PageTitle>
      <Suspense fallback={<Skeleton />}>
        <Body />
      </Suspense>
    </>
  );
}

const ENV_NAMES = { twitter: "BUFFER_CHANNEL_ID", threads: "BUFFER_THREADS_CHANNEL_ID", instagram: "BUFFER_INSTAGRAM_CHANNEL_ID" } as const;

async function Body() {
  await connection();
  const any = await hasBuffer();
  const unclear = any ? await claimMain() : null;
  const inside = await lookAround();
  const s = await getSettings();
  const ids = sideBrands(s);
  const list = inside.flatMap((x) => x.channels);
  const fixed = Object.fromEntries(SERVICES.map((k) => [k, !!optionalEnv(ENV_NAMES[k])]));
  /** Who has each channel. */
  const owners = new Map<string, Brand>();
  for (const b of ids) for (const id of Object.values(brandSettings(s, b).channels)) owners.set(id, b);
  for (const k of SERVICES) for (const id of [optionalEnv(ENV_NAMES[k]), s.mainChannels[k]]) if (id) owners.set(id, MAIN);
  const optionsFor = (b: Brand): ChannelOption[] => list.map((c: BufferChannel) => {
    const owner = owners.get(c.id);
    return owner && owner !== b ? { ...c, usedBy: brandName(s, owner) } : c;
  });
  return (
    <div className="space-y-4">
      <Card title="Buffer accounts" right={<span className="text-xs text-muted">{list.length} channels</span>}>
        <BufferAccounts accounts={inside.map((x) => ({ ref: x.connection.ref, name: x.connection.name, hint: x.connection.hint, stored: x.connection.stored, problem: x.problem, channels: x.channels.map((c) => ({ id: c.id, name: c.name, service: c.service, usedBy: owners.has(c.id) ? brandName(s, owners.get(c.id)!) : undefined })) }))} />
      </Card>
      <Card title="Add an account"><AddAccount /></Card>
      <Card title={brandName(s, MAIN)} right={<Badge tone="posted">main account</Badge>}>
        <p className="mb-3 text-sm text-muted">{brandSettings(s, MAIN).about}. Times, topics and the usual style are on the Settings page. To give one of its channels to another account, set it to &ldquo;Not used&rdquo; here first.</p>
        {unclear && <p className="mb-3 text-sm text-amber-600 dark:text-amber-400">{unclear}.</p>}
        <MainForm brand={MAIN} channels={s.mainChannels} fixed={fixed} available={optionsFor(MAIN)} handle={handleOf(s, MAIN)} />
      </Card>
      {ids.map((b) => {
        const x = brandSettings(s, b);
        const options = optionsFor(b);
        return (
          <Card key={b} title={brandName(s, b)} right={<Badge tone={isConnected(x) ? (x.on ? "posted" : "approved") : "pending"}>{isConnected(x) ? (x.on ? "on" : "connected, daily posting off") : "not connected"}</Badge>}>
            {any && options.every((c) => c.usedBy) && (
              <p className="mb-3 text-sm">
                No free channel yet. Connect the network at buffer.com, then reload this page. If that Buffer account is full (3 channels on the free plan), add another one at the top.
              </p>
            )}
            <BrandForm brand={b} available={options} settings={x} />
          </Card>
        );
      })}
    </div>
  );
}
