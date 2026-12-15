import { and, desc, eq, gte, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { db, schema } from "../db";
import { hasMonid, xProfile } from "../research/monid";

/** The audience size where replies get noticed and followed back: big enough to be seen, small enough to be read. */
export const SWEET_SPOT = { min: 1_000, max: 50_000 };
const PROFILE_TTL_MS = 21 * 864e5;

export type Account = typeof schema.accounts.$inferSelect;

/** Records that the radar saw these handles (creates rows, bumps counts). */
export async function sawAccounts(handles: string[]) {
  const uniq = [...new Set(handles.filter(Boolean))];
  for (const h of uniq) {
    await db()
      .insert(schema.accounts)
      .values({ handle: h.toLowerCase(), displayHandle: h, seenCount: 1 })
      .onConflictDoUpdate({ target: schema.accounts.handle, set: { seenCount: sql`${schema.accounts.seenCount} + 1`, lastSeenAt: new Date() } });
  }
}

/**
 * Follower counts for these handles: from the cache, looking up at most `maxLookups` stale or
 * unknown ones (each lookup spends the free tier's shared budget). Unknown sizes are left out.
 */
export async function accountSizes(handles: string[], maxLookups = 10): Promise<Map<string, number>> {
  const keys = [...new Set(handles.map((h) => h.toLowerCase()))];
  const out = new Map<string, number>();
  if (!keys.length) return out;
  const rows = await db().select().from(schema.accounts).where(inArray(schema.accounts.handle, keys));
  const fresh = (r: Account) => r.checkedAt && Date.now() - r.checkedAt.getTime() < PROFILE_TTL_MS && r.followers !== null;
  for (const r of rows) if (fresh(r)) out.set(r.handle, r.followers!);
  if (!hasMonid()) return out;
  const stale = keys.filter((k) => !out.has(k)).slice(0, maxLookups);
  // A few at a time: each lookup takes a few seconds.
  for (let i = 0; i < stale.length; i += 5) {
    await Promise.all(
      stale.slice(i, i + 5).map(async (k) => {
        const p = await xProfile(k).catch(() => null);
        if (!p) return;
        out.set(k, p.followers);
        await db()
          .insert(schema.accounts)
          .values({ handle: k, displayHandle: p.handle || k, followers: p.followers, bio: p.bio?.slice(0, 300) ?? null, checkedAt: new Date() })
          .onConflictDoUpdate({ target: schema.accounts.handle, set: { followers: p.followers, bio: p.bio?.slice(0, 300) ?? null, checkedAt: new Date(), displayHandle: p.handle || k } });
      }),
    );
  }
  return out;
}

/** How much a reply under this author's post is worth for growing a small account. */
export function sizeFit(followers: number | undefined): number {
  if (followers === undefined) return 0;
  if (followers >= SWEET_SPOT.min && followers <= SWEET_SPOT.max) return 1;
  if (followers >= 300 && followers < SWEET_SPOT.min) return 0.3;
  if (followers > SWEET_SPOT.max && followers <= 150_000) return 0.3;
  if (followers > 500_000) return -1;
  return -0.3;
}

export async function regulars(): Promise<Account[]> {
  return db().select().from(schema.accounts).where(eq(schema.accounts.regular, true)).orderBy(schema.accounts.displayHandle);
}

export async function setRegular(handle: string, on: boolean) {
  const h = handle.replace(/^@/, "").trim();
  if (!/^\w{1,15}$/.test(h)) throw new Error(`"${handle}" isn't an X handle`);
  await db()
    .insert(schema.accounts)
    .values({ handle: h.toLowerCase(), displayHandle: h, regular: on })
    .onConflictDoUpdate({ target: schema.accounts.handle, set: { regular: on } });
  return h;
}

/**
 * Accounts worth following today: people the radar keeps running into, in the sweet spot, never
 * suggested before. Marks them as suggested so they don't repeat.
 */
export async function followSuggestions(n: number, me = ""): Promise<Account[]> {
  const rows = await db()
    .select()
    .from(schema.accounts)
    .where(
      and(
        isNull(schema.accounts.suggestedFollowAt),
        gte(schema.accounts.seenCount, 1),
        gte(schema.accounts.followers, 300),
        lt(schema.accounts.followers, 100_000),
        or(eq(schema.accounts.regular, true), gte(schema.accounts.lastSeenAt, new Date(Date.now() - 14 * 864e5))),
      ),
    )
    .orderBy(desc(schema.accounts.regular), desc(schema.accounts.seenCount), desc(schema.accounts.lastSeenAt))
    .limit(n + 1);
  const picked = rows.filter((r) => r.handle !== me.toLowerCase()).slice(0, n);
  if (picked.length)
    await db().update(schema.accounts).set({ suggestedFollowAt: new Date() }).where(inArray(schema.accounts.handle, picked.map((r) => r.handle)));
  return picked;
}
