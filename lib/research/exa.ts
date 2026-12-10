import { optionalEnv } from "../env";
import type { SearchProvider } from "./types";

export const exa: SearchProvider | null = optionalEnv("EXA_API_KEY")
  ? async (query, { days = 7, max = 6 }) => {
      const res = await fetch("https://api.exa.ai/search", {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": process.env.EXA_API_KEY! },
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

/**
 * Recent posts on X about a subject, from Exa's own index of X (its "tweet" category). No X API,
 * no X login: Exa is a search engine that indexes public posts. Returns [] without an Exa key.
 */
export async function exaPosts(query: string, opts: { hours?: number; max?: number } = {}): Promise<FoundPost[]> {
  const key = optionalEnv("EXA_API_KEY");
  if (!key) return [];
  const hours = opts.hours ?? 24;
  const res = await fetch("https://api.exa.ai/search", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": key },
    body: JSON.stringify({
      query,
      category: "tweet",
      numResults: opts.max ?? 10,
      startPublishedDate: new Date(Date.now() - hours * 36e5).toISOString(),
      contents: { text: { maxCharacters: 600 } },
    }),
  });
  if (!res.ok) throw new Error(`exa ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const json = (await res.json()) as { results?: { url: string; title?: string; text?: string; author?: string; publishedDate?: string }[] };
  const out: FoundPost[] = [];
  for (const r of json.results ?? []) {
    const m = r.url.match(/(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/status(?:es)?\/(\d+)/);
    const text = (r.text || r.title || "").trim();
    if (!m || !text) continue;
    const ageH = r.publishedDate ? (Date.now() - new Date(r.publishedDate).getTime()) / 36e5 : hours;
    out.push({ handle: m[1], id: m[2], text, url: r.url, ageH });
  }
  return out;
}
