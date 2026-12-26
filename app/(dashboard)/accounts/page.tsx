import { Suspense } from "react";
import { connection } from "next/server";
import { Badge, Card, PageTitle, Skeleton } from "@/components/ui";
import { BrandForm } from "@/components/brand-form";
import { BRANDS, brandName, brandSettings, isConnected, SERVICES, SIDE_BRANDS, type Brand } from "@/lib/brands";
import { optionalEnv } from "@/lib/env";
import { bufferChannels, claimMain, hasBuffer, type BufferChannel } from "@/lib/publisher/buffer";
import { getSettings } from "@/lib/settings";

export default function Page() {
  return (
    <>
      <PageTitle sub="Each account has its own channels, characters, style and times. A draft can only go to the channels picked for its account.">Accounts</PageTitle>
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
  const [s, main, ...sides] = await Promise.all([getSettings(), channelsFor("tech"), ...SIDE_BRANDS.map(channelsFor)]);
  const fixed = Object.fromEntries(SERVICES.map((k) => [k, !!optionalEnv(ENV_NAMES[k])]));
  const mainIds = SERVICES.flatMap((k) => [optionalEnv(ENV_NAMES[k]), s.mainChannels[k]]);
  const taken = SIDE_BRANDS.flatMap((b) => Object.values(brandSettings(s, b).channels));
  return (
    <div className="space-y-4">
      <Card title={brandName("tech")} right={<Badge tone="posted">main account</Badge>}>
        <p className="mb-3 text-sm text-muted">{BRANDS.tech.about}. Times, topics and the usual style are on the Settings page.</p>
        {unclear && !main.problem && <p className="mb-3 text-sm text-amber-600 dark:text-amber-400">{unclear}.</p>}
        {main.problem ? <p className="text-sm text-red-600 dark:text-red-400">{main.problem}</p> : <BrandForm brand="tech" channels={s.mainChannels} fixed={fixed} available={main.list.filter((c) => !taken.includes(c.id))} />}
      </Card>
      {SIDE_BRANDS.map((b, i) => {
        const x = brandSettings(s, b), { list, problem } = sides[i];
        const free = list.filter((c) => !mainIds.includes(c.id));
        return (
          <Card key={b} title={brandName(b)} right={<Badge tone={isConnected(x) ? (x.on ? "posted" : "approved") : "pending"}>{isConnected(x) ? (x.on ? "on" : "connected, daily reels off") : "not connected"}</Badge>}>
            <p className="mb-3 text-sm text-muted">{BRANDS[b].about}.</p>
            {problem && <p className="mb-3 text-sm text-red-600 dark:text-red-400">{problem}</p>}
            {!problem && !free.length && (
              <p className="mb-3 text-sm">
                No free channel in Buffer yet. Create the account, connect it at buffer.com, then reload this page. If Buffer says you have reached its channel limit, use a second Buffer account and add its key in Vercel as <code>BUFFER_API_KEY_{b.toUpperCase()}</code>.
              </p>
            )}
            <BrandForm brand={b} channels={x.channels} available={free} settings={x} />
          </Card>
        );
      })}
    </div>
  );
}
