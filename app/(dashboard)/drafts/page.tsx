import { Suspense } from "react";
import { connection } from "next/server";
import { PageTitle, Skeleton, Empty } from "@/components/ui";
import { DraftCard } from "@/components/draft-card";
import { AddContent, NewDraftButton } from "@/components/controls";
import { draftsList } from "@/lib/queries";
import { accountViews, brandName } from "@/lib/brands";
import { destinationsFor } from "@/lib/publisher";
import { getSettings } from "@/lib/settings";

export default function Page() {
  return (
    <>
      <PageTitle sub="Pick a variant, edit inline, approve. Same actions as the Telegram buttons.">Drafts</PageTitle>
      <Suspense fallback={<Skeleton />}>
        <List />
      </Suspense>
    </>
  );
}

async function List() {
  await connection();
  const [s, drafts] = await Promise.all([getSettings(), draftsList()]);
  const accounts = accountViews(s);
  const networks = Object.fromEntries(await Promise.all(accounts.map(async (a) => [a.id, await destinationsFor(a.id, "video")] as const)));
  return (
    <div className="space-y-4">
      <NewDraftButton withTopic accounts={accounts} />
      <AddContent accounts={accounts} />
      {!drafts.length && <Empty>No drafts yet.</Empty>}
      {drafts.map((d) => (
        <DraftCard key={`${d.id}-${d.updatedAt.getTime()}`} d={d} accounts={accounts} name={brandName(s, d.brand)} networks={networks[d.brand] ?? []} />
      ))}
    </div>
  );
}
