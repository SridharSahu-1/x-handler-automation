// Postgres jsonb rejects NUL and lone UTF-16 surrogates. Slicing page text at a fixed length can cut an
// emoji in half and leave one behind, and the whole draft update then fails.
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

export function wellFormed(s: string): string {
  return s.replace(/\u0000/g, "").replace(LONE_SURROGATE, "");
}

/** Cuts to at most `n` UTF-16 units without leaving half an emoji behind. */
export function clip(s: string, n: number): string {
  return wellFormed(s.slice(0, n));
}
