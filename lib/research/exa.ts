import { trackedFetch } from "../usage";
import { accounts, account, metric } from "../api-accounts";
import type { SearchProvider } from "./types";

export const exa: SearchProvider | null = accounts("exa").length
  ? async (query, { days = 7, max = 6 }) => {
      const a = account("exa")!;
      const res = await trackedFetch(metric("exa", a.slot))("https://api.exa.ai/search", {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": a.key },
        body: JSON.stringify({
          query,
          numResults: max,
          startPublishedDate: new Date(Date.now() - days * 864e5).toISOString(),
          contents: { text: { maxCharacters: 1500 } },
        }),
      });
      if (!res.ok) throw new Error(`exa ${res.status}: ${await res.text()}`);
      const json = (await res.json()) as {
        results: { title: string; url: string; text?: string; publishedDate?: string }[];
      };
      return json.results.map((r) => ({
        title: r.title,
        url: r.url,
        content: r.text ?? "",
        publishedAt: r.publishedDate,
      }));
    }
  : null;

export type FoundPost = { id: string; handle: string; text: string; url: string; ageH: number };

const STATUS = /(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/status(?:es)?\/(\d+)/;
const X_DOMAINS = ["x.com", "twitter.com"];

/** X post ids are snowflakes: the top bits are milliseconds since X's epoch. */
export function postedAt(id: string): Date {
  return new Date(Number((BigInt(id) >> BigInt(22)) + BigInt(1288834974657)));
}

function toFound(url: string, text: string): FoundPost | null {
  const m = url.match(STATUS);
  if (!m) return null;
  return { handle: m[1], id: m[2], text: text.trim(), url, ageH: (Date.now() - postedAt(m[2]).getTime()) / 36e5 };
}

/**
 * Recent posts on X about a subject, found through web search engines restricted to x.com
 * (Exa, then Tavily). No X API, no X login. The snippet text can be page chrome, so callers
 * should re-read the post through the embed endpoint. Returns [] without a search key.
 */
export async function exaPosts(query: string, opts: { hours?: number; max?: number } = {}): Promise<FoundPost[]> {
  const hours = opts.hours ?? 24;
  const max = opts.max ?? 10;
  const out = new Map<string, FoundPost>();
  const errors: string[] = [];
  const add = (url: string, text: string) => {
    const f = toFound(url, text);
    if (f && f.ageH <= hours && !out.has(f.id)) out.set(f.id, f);
  };
  const exaKey = account("exa");
  if (exaKey) {
    try {
      const res = await trackedFetch(metric("exa", exaKey.slot))("https://api.exa.ai/search", {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": exaKey.key },
        body: JSON.stringify({
          query,
          includeDomains: X_DOMAINS,
          numResults: max,
          startPublishedDate: new Date(Date.now() - hours * 36e5).toISOString(),
          contents: { text: { maxCharacters: 600 } },
        }),
      });
      if (!res.ok) throw new Error(`exa ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const json = (await res.json()) as { results?: { url: string; title?: string; text?: string }[] };
      for (const r of json.results ?? []) add(r.url, r.text || r.title || "");
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
    }
  }
  const tavilyKey = account("tavily");
  if (tavilyKey && out.size < max) {
    try {
      const res = await trackedFetch(metric("tavily", tavilyKey.slot))("https://api.tavily.com/search", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${tavilyKey.key}` },
        body: JSON.stringify({ query, include_domains: X_DOMAINS, time_range: hours <= 24 ? "day" : "week", max_results: max, search_depth: "basic" }),
      });
      if (!res.ok) throw new Error(`tavily ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const json = (await res.json()) as { results?: { url: string; title?: string; content?: string }[] };
      for (const r of json.results ?? []) add(r.url, r.content || r.title || "");
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
    }
  }
  if (!out.size && errors.length) throw new Error(errors.join(" | "));
  return [...out.values()];
}
