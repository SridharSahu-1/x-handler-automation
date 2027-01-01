import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { PageTitle, Skeleton, Empty } from "@/components/ui";
import { DraftCard } from "@/components/draft-card";
import { AddContent, NewDraftButton } from "@/components/controls";
import { draftsList } from "@/lib/queries";
import { accountViews, brandName, defaultNetworks, isBrand } from "@/lib/brands";
import { destinationsFor } from "@/lib/publisher";
import { getSettings } from "@/lib/settings";

type Props = { searchParams: Promise<{ account?: string }> };

export default function Page({ searchParams }: Props) {
  return (
    <>
      <PageTitle sub="Pick a variant, edit inline, approve. Same actions as the Telegram buttons.">Drafts</PageTitle>
      <Suspense fallback={<Skeleton />}>
        <List searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function List({ searchParams }: Props) {
  await connection();
  const [s, { account }] = await Promise.all([getSettings(), searchParams]);
  const active = isBrand(s, account) ? account : undefined;
  const drafts = await draftsList(30, active);
  const accounts = accountViews(s);
  const networks = Object.fromEntries(await Promise.all(accounts.filter(a => drafts.some(d => d.brand === a.id)).map(async (a) => [a.id, await destinationsFor(a.id, "video")] as const)));
  return (
    <div className="space-y-4">
      <nav aria-label="Filter drafts by account" className="flex flex-wrap gap-2">
        {[{ id: "", name: "All accounts" }, ...accounts].map(a => (
          <Link key={a.id} href={a.id ? { pathname: "/drafts", query: { account: a.id } } : "/drafts"}
            aria-current={(active ?? "") === a.id ? "page" : undefined}
            className="rounded-full border border-line px-4 py-2 text-sm hover:bg-stone-500/10 aria-[current=page]:border-accent aria-[current=page]:text-accent">{a.name}</Link>
        ))}
      </nav>
      <div key={active} className="rounded-xl border border-line bg-panel p-4">
        <NewDraftButton withTopic accounts={accounts} initial={active} />
        <AddContent accounts={accounts} initial={active} />
      </div>
      {!drafts.length && <Empty>No drafts yet.</Empty>}
      {drafts.map((d) => (
        <DraftCard key={`${d.id}-${d.updatedAt.getTime()}`} d={d} accounts={accounts} name={brandName(s, d.brand)} networks={networks[d.brand] ?? []}
          defaults={defaultNetworks(s, d.brand, !!d.variants[d.chosen]?.videoUrl, networks[d.brand] ?? [])} />
      ))}
    </div>
  );
}
