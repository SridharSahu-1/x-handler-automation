import { trackedFetch } from "../usage";
import { accounts, account, metric } from "../api-accounts";
import type { SearchProvider } from "./types";

export const serper: SearchProvider | null = accounts("serper").length
  ? async (query, { days = 7, max = 6 }) => {
      const tbs = days <= 1 ? "qdr:d" : days <= 7 ? "qdr:w" : "qdr:m";
      const a = account("serper")!;
      const res = await trackedFetch(metric("serper", a.slot))("https://google.serper.dev/search", {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": a.key },
        body: JSON.stringify({ q: query, num: max, tbs }),
      });
      if (!res.ok) throw new Error(`serper ${res.status}: ${await res.text()}`);
      const json = (await res.json()) as { organic?: { title: string; link: string; snippet: string; date?: string }[] };
      return (json.organic ?? []).map((r) => ({
        title: r.title,
        url: r.link,
        content: r.snippet,
        publishedAt: r.date,
      }));
    }
  : null;
