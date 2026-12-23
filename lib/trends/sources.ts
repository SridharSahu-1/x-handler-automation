export type RawTrend = { source: string; title: string; url: string; summary?: string; points: number; ageHours: number };

import { clip } from "../text";

const UA = { "user-agent": "x-handler/0.1 (personal dev account assistant)" };
const hoursSince = (d: Date | number | string) => (Date.now() - new Date(d).getTime()) / 36e5;

export async function hackerNews(): Promise<RawTrend[]> {
  const res = await fetch("https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=40", { headers: UA });
  const json = (await res.json()) as {
    hits: { title: string; url?: string; objectID: string; points: number; created_at: string }[];
  };
  return json.hits.map((h) => ({
    source: "hn",
    title: h.title,
    url: h.url ?? `https://news.ycombinator.com/item?id=${h.objectID}`,
    points: h.points,
    ageHours: hoursSince(h.created_at),
  }));
}

export async function githubTrending(): Promise<RawTrend[]> {
  const since = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  const headers: Record<string, string> = { ...UA, accept: "application/vnd.github+json" };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(
    `https://api.github.com/search/repositories?q=created:>${since}&sort=stars&order=desc&per_page=25`,
    { headers },
  );
  const json = (await res.json()) as {
    items?: { full_name: string; html_url: string; description: string | null; stargazers_count: number; created_at: string; language: string | null }[];
  };
  return (json.items ?? []).map((r) => ({
    source: "github",
    title: `${r.full_name}${r.language ? ` (${r.language})` : ""}`,
    url: r.html_url,
    summary: r.description ?? undefined,
    points: r.stargazers_count,
    ageHours: hoursSince(r.created_at),
  }));
}

export async function reddit(): Promise<RawTrend[]> {
  const subs = ["programming", "webdev", "LocalLLaMA", "javascript", "ExperiencedDevs", "developersIndia"];
  const out: RawTrend[] = [];
  for (const s of subs) {
    try {
      const res = await fetch(`https://www.reddit.com/r/${s}/top.json?t=day&limit=8`, { headers: UA });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        data: { children: { data: { title: string; permalink: string; url: string; ups: number; created_utc: number; selftext?: string } }[] };
      };
      for (const c of json.data.children) {
        out.push({
          source: `reddit/${s}`,
          title: c.data.title,
          url: c.data.url.startsWith("https://www.reddit.com") ? c.data.url : `https://www.reddit.com${c.data.permalink}`,
          summary: c.data.selftext ? clip(c.data.selftext, 300) : undefined,
          points: c.data.ups,
          ageHours: hoursSince(c.data.created_utc * 1000),
        });
      }
    } catch {
      // Reddit often blocks cloud IPs; it's a bonus source.
    }
  }
  return out;
}

export async function devto(): Promise<RawTrend[]> {
  const res = await fetch("https://dev.to/api/articles?top=1&per_page=20", { headers: UA });
  const json = (await res.json()) as {
    title: string; url: string; description: string; public_reactions_count: number; published_at: string;
  }[];
  return json.map((a) => ({
    source: "devto",
    title: a.title,
    url: a.url,
    summary: a.description,
    points: a.public_reactions_count,
    ageHours: hoursSince(a.published_at),
  }));
}

export async function lobsters(): Promise<RawTrend[]> {
  const res = await fetch("https://lobste.rs/hottest.json", { headers: UA });
  const json = (await res.json()) as { title: string; url: string; short_id_url: string; score: number; created_at: string; tags: string[] }[];
  return json.slice(0, 25).map((s) => ({
    source: "lobsters",
    title: `${s.title} [${s.tags.join(", ")}]`,
    url: s.url || s.short_id_url,
    points: s.score * 5, // lobsters scores run much lower than HN
    ageHours: hoursSince(s.created_at),
  }));
}

const decodeXml = (t: string) =>
  t.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").trim();

/**
 * What's trending on X right now, from trends24.in (a public mirror of X's trend lists; no X account
 * or API involved). Only the latest hour's list per country. Most entries aren't about tech: the
 * relevance scorer drops those, and the ones left (an outage, a launch, a big AI story) are exactly
 * what the account should jump on.
 */
export async function xTrends(): Promise<RawTrend[]> {
  const out: RawTrend[] = [];
  for (const [place, label] of [["united-states", "US"], ["india", "India"]] as const) {
    const res = await fetch(`https://trends24.in/${place}/`, { headers: { "user-agent": BROWSER_UA } });
    if (!res.ok) continue;
    const html = await res.text();
    const firstList = html.match(/<ol class=trend-card__list>([\s\S]*?)<\/ol>/)?.[1] ?? "";
    const names = [...firstList.matchAll(/class=trend-link>([^<]+)</g)].map((m) => decodeXml(m[1])).slice(0, 25);
    names.forEach((name, rank) =>
      out.push({
        source: "x",
        title: name,
        url: `https://x.com/search?q=${encodeURIComponent(name)}`,
        summary: `Trending on X (${label}) right now, #${rank + 1}`,
        points: 25 - rank,
        ageHours: 1,
      }),
    );
  }
  return out;
}

/** Google's daily search trends (India and US), each with the news story behind it. */
export async function googleTrends(): Promise<RawTrend[]> {
  const out: RawTrend[] = [];
  for (const geo of ["IN", "US"]) {
    try {
      out.push(...(await googleTrendsFor(geo)));
    } catch {
      // one country failing shouldn't drop the other
    }
  }
  return out;
}

async function googleTrendsFor(geo: string): Promise<RawTrend[]> {
  const res = await fetch(`https://trends.google.com/trending/rss?geo=${geo}`, { headers: { "user-agent": BROWSER_UA } });
  if (!res.ok) return [];
  const xml = await res.text();
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m, rank) => {
    const tag = (name: string) => decodeXml(m[1].match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`))?.[1] ?? "");
    const traffic = Number(tag("ht:approx_traffic").replace(/[^\d]/g, "")) || 100;
    const newsTitle = tag("ht:news_item_title");
    return {
      source: "google",
      title: tag("title"),
      url: tag("ht:news_item_url") || `https://www.google.com/search?q=${encodeURIComponent(tag("title"))}`,
      summary: `Trending on Google (${geo === "IN" ? "India" : geo})${newsTitle ? `: ${newsTitle}` : ""}`,
      points: traffic / (rank + 1),
      ageHours: hoursSince(tag("pubDate") || Date.now()),
    };
  });
}

/**
 * What the internet is memeing right now, from Google News India: headlines like "Memes flood X as
 * WhatsApp goes down" or "Netizens react to the King trailer" name the moment AND say it's being
 * memed. X search can't do this for free: viral meme posts are mostly images with no text.
 */
export async function memeNews(): Promise<RawTrend[]> {
  const out: RawTrend[] = [];
  const seen = new Set<string>();
  for (const q of ["memes when:2d", "memes flood when:2d", "netizens react when:2d", "internet reacts when:2d"]) {
    const res = await fetch(`https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-IN&gl=IN&ceid=IN:en`, { headers: { "user-agent": BROWSER_UA } });
    if (!res.ok) continue;
    const xml = await res.text();
    [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 15).forEach((m, rank) => {
      const tag = (name: string) => decodeXml(m[1].match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`))?.[1] ?? "");
      const publisher = tag("source");
      const title = tag("title").replace(new RegExp(`\\s+-\\s+${publisher.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`), "").trim();
      const key = title.toLowerCase().slice(0, 60);
      // Hashtag spam and listicles ("20 memes about cute animals") aren't a moment.
      if (!title || seen.has(key) || (title.match(/#/g) ?? []).length > 2 || /^\d+\s+(\S+\s+){0,3}(memes|jokes)\b/i.test(title)) return;
      seen.add(key);
      out.push({
        source: "memes",
        title,
        url: tag("link"),
        summary: `Being memed right now (news: ${publisher || "Google News"})`,
        points: 15 - rank,
        ageHours: hoursSince(tag("pubDate") || Date.now()),
      });
    });
  }
  return out;
}

/** <item>s of an RSS feed. */
async function rssItems(url: string): Promise<{ title: string; link: string; publisher: string; ageHours: number }[]> {
  const res = await fetch(url, { headers: { "user-agent": BROWSER_UA } });
  if (!res.ok) return [];
  const xml = await res.text();
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
    const tag = (name: string) => decodeXml(m[1].match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`))?.[1] ?? "");
    const publisher = tag("source");
    const title = tag("title");
    return {
      title: publisher && title.endsWith(` - ${publisher}`) ? title.slice(0, -(publisher.length + 3)).trim() : title,
      link: tag("link"),
      publisher,
      ageHours: hoursSince(tag("pubDate") || Date.now()),
    };
  });
}

/** Techmeme's front page: the tech stories its editors rank as the day's most important. */
export async function techmeme(): Promise<RawTrend[]> {
  const items = await rssItems("https://www.techmeme.com/feed.xml");
  return items.map((t, rank) => ({
    source: "techmeme",
    // Headlines end with the outlet: "... (Jane Doe/Bloomberg)".
    title: clip(t.title.replace(/\s*\([^()]*\)\s*$/, ""), 220),
    url: t.link,
    summary: `Techmeme front page, #${rank + 1}`,
    points: items.length - rank,
    ageHours: t.ageHours,
  }));
}

const INDIA_NEWS: [source: string, label: string, url: string][] = [
  ["news-tech", "Technology news, India", "https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=en-IN&gl=IN&ceid=IN:en"],
  ["news-it", "Indian IT, startups and jobs", `https://news.google.com/rss/search?q=${encodeURIComponent("(TCS OR Infosys OR Wipro OR layoffs OR UPI OR startup OR \"software engineers\") when:1d")}&hl=en-IN&gl=IN&ceid=IN:en`],
  ["news-culture", "Entertainment news, India", "https://news.google.com/rss/headlines/section/topic/ENTERTAINMENT?hl=en-IN&gl=IN&ceid=IN:en"],
];

/** Google News India: the tech, IT-jobs and pop-culture stories Indian readers are seeing today. */
export async function indiaNews(): Promise<RawTrend[]> {
  const feeds = await Promise.allSettled(INDIA_NEWS.map(([, , url]) => rssItems(url)));
  return feeds.flatMap((f, i) => {
    if (f.status !== "fulfilled") return [];
    const [source, label] = INDIA_NEWS[i];
    const items = f.value.slice(0, 25);
    return items.map((t, rank) => ({ source, title: t.title, url: t.link, summary: `${label} (${t.publisher || "Google News"})`, points: items.length - rank, ageHours: t.ageHours }));
  });
}

const BROWSER_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";

/** Sources that say what the wider internet (not just dev sites) is talking about right now. */
export const HOT_SOURCES = new Set(["x", "google", "memes", "news-culture"]);

export const ALL_SOURCES = { hackerNews, githubTrending, reddit, devto, lobsters, xTrends, googleTrends, memeNews, techmeme, indiaNews };
