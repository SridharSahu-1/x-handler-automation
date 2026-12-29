import { asc, eq } from "drizzle-orm";
import { MAIN, type Brand } from "../brands";
import { db, schema } from "../db";
import { optionalEnv } from "../env";
import { seal, unseal } from "../secrets";
import { getSettings } from "../settings";

/**
 * The Buffer accounts this app posts through: any number, added on Dashboard > Accounts, next to the ones set as
 * env vars. `ref` names one: "env" (BUFFER_API_KEY), "env:COMEDY" (BUFFER_API_KEY_COMEDY) or a row's id.
 */
export type Connection = { ref: string; name: string; /** Null when the stored key can't be read any more. */ key: string | null; hint: string; stored: boolean };

/** Buffer said no, or was never asked: nothing was posted, so trying again is safe. */
export class BufferRefused extends Error {}

const ENV = "env";
const hintOf = (key: string) => `…${key.slice(-4)}`;
const hasDb = () => !!optionalEnv("DATABASE_URL");

export async function connections(): Promise<Connection[]> {
  const out: Connection[] = [];
  const main = optionalEnv("BUFFER_API_KEY");
  if (main) out.push({ ref: ENV, name: "Buffer", key: main, hint: hintOf(main), stored: false });
  for (const [k, key] of Object.entries(process.env).sort()) {
    const id = k.match(/^BUFFER_API_KEY_(\w+)$/)?.[1];
    if (id && key) out.push({ ref: `${ENV}:${id}`, name: `Buffer (${id.toLowerCase()})`, key, hint: hintOf(key), stored: false });
  }
  if (!hasDb()) return out;
  for (const r of await db().select().from(schema.bufferConnections).orderBy(asc(schema.bufferConnections.id))) {
    out.push({ ref: String(r.id), name: r.name, key: unseal(r.secret), hint: r.hint, stored: true });
  }
  return out;
}

export const hasBuffer = async () => (await connections()).length > 0;

export async function keyFor(ref: string): Promise<string> {
  const c = (await connections()).find((x) => x.ref === ref);
  if (!c) throw new BufferRefused("The Buffer account for this channel was removed. Pick the channel again in Dashboard > Accounts.");
  if (!c.key) throw new BufferRefused(`The key of "${c.name}" can't be read any more (SESSION_SECRET has changed). Paste it again in Dashboard > Accounts.`);
  return c.key;
}

/** Which Buffer account a channel lives in. One saved before this was recorded uses its account's env key, as it always did. */
export async function refFor(channelId: string | null, brand: Brand): Promise<string> {
  const home = channelId && hasDb() ? (await getSettings()).channelHome[channelId] : undefined;
  if (home) return home.ref;
  const own = `BUFFER_API_KEY_${brand.toUpperCase()}`;
  if (brand !== MAIN && optionalEnv(own)) return `${ENV}:${brand.toUpperCase()}`;
  return optionalEnv("BUFFER_API_KEY") ? ENV : ((await connections())[0]?.ref ?? ENV);
}

export async function addConnection(name: string, key: string): Promise<void> {
  await db().insert(schema.bufferConnections).values({ name, secret: seal(key), hint: hintOf(key) });
}
export async function changeConnection(ref: string, change: { name?: string; key?: string }): Promise<void> {
  await db().update(schema.bufferConnections)
    .set({ ...(change.name ? { name: change.name } : {}), ...(change.key ? { secret: seal(change.key), hint: hintOf(change.key) } : {}) })
    .where(eq(schema.bufferConnections.id, Number(ref)));
}
export async function dropConnection(ref: string): Promise<void> {
  await db().delete(schema.bufferConnections).where(eq(schema.bufferConnections.id, Number(ref)));
}
