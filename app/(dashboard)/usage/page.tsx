import { inventory } from "@/lib/api-accounts";
import { connection } from "next/server";
import { Suspense } from "react";
import { Card, PageTitle, Skeleton, Empty } from "@/components/ui";
import { usageNote, usageReport } from "@/lib/usage";

export default function Page() {
  return <>
    <PageTitle sub="Across all accounts · also available in Telegram with /usage">API usage</PageTitle>
    <Suspense fallback={<Skeleton />}><Report /></Suspense>
  </>;
}

async function Report() {
  await connection();
  const rows = await usageReport();
  const slots = inventory();
  return <div className="space-y-4">
    <Card title="Configured API keys">
      <div className="flex flex-wrap gap-2">
        {slots.map(line => <span key={line} className="rounded-md border border-line px-3 py-1.5 text-sm tabular-nums">{line}</span>)}
        {!slots.length && <Empty>No server key slots configured.</Empty>}
      </div>
      <p className="mt-3 text-xs text-muted">Server settings only · credentials are unverified. See Accounts for saved publishing connections.</p>
    </Card>
    <Card title="Requests by provider">
    {rows.length ? <div className="overflow-x-auto">
      <table className="w-full whitespace-nowrap text-right text-sm tabular-nums">
        <thead className="text-muted"><tr>
          {["Provider", "This hour", "Today", "Failed today", "7 days", "Input tokens today", "Output tokens today"].map(label =>
            <th key={label} className="p-2 text-xs font-medium first:text-left">{label}</th>)}
        </tr></thead>
        <tbody>{rows.map(r => <tr key={r.api} className="border-t border-line">
          <th className="p-2 text-left font-medium">{r.api}</th>
          <td className="p-2">{r.hour}</td><td className="p-2">{r.today}</td>
          <td className="p-2">{r.api === "monid" ? "—" : r.failed}</td><td className="p-2">{r.week}</td>
          <td className="p-2">{r.input?.toLocaleString("en-US") ?? "—"}</td>
          <td className="p-2">{r.output?.toLocaleString("en-US") ?? "—"}</td>
        </tr>)}</tbody>
      </table>
    </div> : <Empty>No calls recorded in the last seven days.</Empty>}
    <p className="mt-4 text-xs leading-relaxed text-muted">{usageNote}</p>
    <p className="mt-2 text-xs text-muted">Includes writing models, voice, embeddings, research, Buffer and Agnes. Check Modal for rendering costs.</p>
    </Card>
  </div>;
}
