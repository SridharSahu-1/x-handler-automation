const STOP = new Set("the and for with that this from your what when have will just about into than then them they their more most over also only some like after before here there were been being does how why who you are was not but all new now one can our out use using says said say amid its has had his her get gets make makes could would may might day today india indian report reports sources first big top best vs via".split(" "));

export const storyWords = (s: string) =>
  new Set((s.toLowerCase().replace(/[’']s\b/g, "").match(/[\p{L}\p{N}][\p{L}\p{N}.+#-]*[\p{L}\p{N}+#]/gu) ?? []).filter((w) => w.length > 2 && !STOP.has(w)));

/**
 * Whether two headlines are about the same story. Outlets word it differently, so this compares the
 * meaningful words: at least 3 shared (2 for very short titles), covering 40% of the shorter one.
 */
export function sameStory(a: string, b: string): boolean {
  const x = storyWords(a);
  const y = storyWords(b);
  if (!x.size || !y.size) return a.trim().toLowerCase() === b.trim().toLowerCase();
  return overlaps(x, y);
}

function overlaps(x: Set<string>, y: Set<string>): boolean {
  const small = Math.min(x.size, y.size);
  let shared = 0;
  for (const w of x) if (y.has(w)) shared++;
  if (small <= 2) return shared === small && Math.max(x.size, y.size) <= 3;
  return shared >= Math.min(3, small) && shared / small >= 0.4;
}

/** How many different sources carry each story: a story on HN, Techmeme and the Indian press matters. */
export function coverage(items: { source: string; title: string }[]): number[] {
  const words = items.map((t) => storyWords(t.title));
  return items.map((_, i) => new Set(items.filter((_, j) => i === j || (words[i].size > 0 && words[j].size > 0 && overlaps(words[i], words[j]))).map((b) => b.source.split("/")[0])).size);
}
