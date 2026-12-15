import { describe, it, expect, vi, afterEach } from "vitest";
import { memeNews } from "@/lib/trends/sources";

const item = (title: string, source: string) =>
  `<item><title>${title} - ${source}</title><link>https://news.example/${encodeURIComponent(title)}</link><pubDate>${new Date(Date.now() - 3 * 36e5).toUTCString()}</pubDate><source url="https://x">${source}</source></item>`;

describe("meme news", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("turns 'memes flood X' headlines into trends, without the publisher, duplicates or listicles", async () => {
    const xml = `<rss><channel>${[
      item("Meta Down: Hilarious Memes Flood X As WhatsApp Goes Down", "NDTV"),
      item("Meta Down: Hilarious Memes Flood X As WhatsApp Goes Down", "NDTV"),
      item("52 Hilarious Memes The Internet Can't Get Enough Of Today", "BroBible"),
      item("#crazy #love #funny #memes #viral", "NewsBreak"),
    ].join("")}</channel></rss>`;
    vi.stubGlobal("fetch", vi.fn(async () => new Response(xml)));
    const r = await memeNews();
    expect(r.map((t) => t.title)).toEqual(["Meta Down: Hilarious Memes Flood X As WhatsApp Goes Down"]);
    expect(r[0]).toMatchObject({ source: "memes", summary: "Being memed right now (news: NDTV)" });
    expect(r[0].ageHours).toBeGreaterThan(2.9);
  });
});
