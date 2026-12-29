import { Suspense } from "react";
import { connection } from "next/server";
import { Card, PageTitle, Skeleton, Badge } from "@/components/ui";
import { draftsList } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { slotDate } from "@/lib/time";
import { brandSettings } from "@/lib/brands";

export default function Page() {
  return (
    <>
      <PageTitle sub="Past 14 days and the next 7. Times are chosen each morning unless you fix them in Settings.">Calendar</PageTitle>
      <Suspense fallback={<Skeleton />}>
        <Body />
      </Suspense>
    </>
  );
}

async function Body() {
  await connection();
  const [drafts, s] = await Promise.all([draftsList(150), getSettings()]);
  const now = new Date();
  const days: { date: Date; key: string }[] = [];
  for (let i = -13; i <= 7; i++) {
    const d = slotDate("12:00", s.timezone, new Date(now.getTime() + i * 864e5));
    days.push({ date: d, key: d.toLocaleDateString("en-CA", { timeZone: s.timezone }) });
  }
  return (
    <Card>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {days.map(({ date, key }) => {
          const ds = drafts.filter((d) => d.createdAt.toLocaleDateString("en-CA", { timeZone: s.timezone }) === key);
          const posted = ds.filter((d) => d.status === "posted");
          const shown = posted.length ? posted : ds.slice(0, 1);
          const future = date > now;
          return (
            <div key={key} className={`min-h-24 rounded-lg border p-2 text-xs ${key === now.toLocaleDateString("en-CA", { timeZone: s.timezone }) ? "border-accent" : "border-line"}`}>
              <div className="mb-1 text-muted">{date.toLocaleDateString("en-IN", { timeZone: s.timezone, weekday: "short", day: "numeric", month: "short" })}</div>
              {shown.length ? (
                <div className="space-y-2">
                  {shown.map((d) => (
                    <div key={d.id}>
                      <Badge tone={d.status}>{d.status}</Badge> <span className="text-muted">{d.brand === "tech" ? "" : `${brandSettings(s, d.brand).emoji} `}{d.format}</span>
                      <div className="mt-1 line-clamp-2">{d.editedText ?? d.variants[d.chosen]?.text ?? d.topic}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <span className="text-muted">{future ? (s.paused ? "paused" : `${s.fixedSlots.length || s.postsPerDay} planned`) : "-"}</span>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
