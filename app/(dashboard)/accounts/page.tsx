import { Suspense } from "react";
import { connection } from "next/server";
import { Badge, Card, PageTitle, Skeleton } from "@/components/ui";
import { AddAccount, BrandForm, MainForm, type ChannelOption } from "@/components/brand-form";
import { brandName, brandSettings, handleOf, isConnected, MAIN, SERVICES, sideBrands, type Brand } from "@/lib/brands";
import { optionalEnv } from "@/lib/env";
import { bufferChannels, claimMain, hasBuffer, type BufferChannel } from "@/lib/publisher/buffer";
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

async function channelsFor(brand: Brand): Promise<{ list: BufferChannel[]; problem?: string }> {
  if (!hasBuffer(brand)) return { list: [], problem: "Buffer isn't set up, so there is nothing to connect yet." };
  try {
    return { list: await bufferChannels(brand) };
  } catch (e) {
    return { list: [], problem: `Couldn't ask Buffer: ${e instanceof Error ? e.message.slice(0, 160) : e}` };
  }
}

async function Body() {
  await connection();
  const unclear = hasBuffer() ? await claimMain() : null;
  const s = await getSettings();
  const ids = sideBrands(s);
  const [main, ...sides] = await Promise.all([MAIN, ...ids].map(channelsFor));
  const fixed = Object.fromEntries(SERVICES.map((k) => [k, !!optionalEnv(ENV_NAMES[k])]));
  /** Who has each channel. */
  const owners = new Map<string, Brand>();
  for (const b of ids) for (const id of Object.values(brandSettings(s, b).channels)) owners.set(id, b);
  for (const k of SERVICES) for (const id of [optionalEnv(ENV_NAMES[k]), s.mainChannels[k]]) if (id) owners.set(id, MAIN);
  const optionsFor = (b: Brand, list: BufferChannel[]): ChannelOption[] => list.map((c) => {
    const owner = owners.get(c.id);
    return owner && owner !== b ? { ...c, usedBy: brandName(s, owner) } : c;
  });
  return (
    <div className="space-y-4">
      <Card title="Add an account"><AddAccount /></Card>
      <Card title={brandName(s, MAIN)} right={<Badge tone="posted">main account</Badge>}>
        <p className="mb-3 text-sm text-muted">{brandSettings(s, MAIN).about}. Times, topics and the usual style are on the Settings page. To give one of its channels to another account, set it to &ldquo;Not used&rdquo; here first.</p>
        {unclear && !main.problem && <p className="mb-3 text-sm text-amber-600 dark:text-amber-400">{unclear}.</p>}
        {main.problem && <p className="mb-3 text-sm text-red-600 dark:text-red-400">{main.problem}</p>}
        <MainForm brand={MAIN} channels={s.mainChannels} fixed={fixed} available={optionsFor(MAIN, main.list)} handle={handleOf(s, MAIN)} />
      </Card>
      {ids.map((b, i) => {
        const x = brandSettings(s, b), { list, problem } = sides[i];
        const options = optionsFor(b, list);
        return (
          <Card key={b} title={brandName(s, b)} right={<Badge tone={isConnected(x) ? (x.on ? "posted" : "approved") : "pending"}>{isConnected(x) ? (x.on ? "on" : "connected, daily posting off") : "not connected"}</Badge>}>
            {problem && <p className="mb-3 text-sm text-red-600 dark:text-red-400">{problem}</p>}
            {!problem && options.every((c) => c.usedBy) && (
              <p className="mb-3 text-sm">
                No free channel in Buffer yet. Connect the account at buffer.com, then reload this page. If Buffer says you have reached its channel limit, use a second Buffer account and add its key in Vercel as <code>BUFFER_API_KEY_{b.toUpperCase()}</code>.
              </p>
            )}
            <BrandForm brand={b} available={options} settings={x} />
          </Card>
        );
      })}
    </div>
  );
}
