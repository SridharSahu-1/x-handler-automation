import { PROVIDERS, type ProviderName } from "./llm/providers";
import { eq } from "drizzle-orm";
import { db, schema } from "./db";

import { DEFAULT_MIX, type Look, type Mix } from "./formats";
import { brandName, type Brand, type BrandSettings, type Channels } from "./brands";

export { FORMATS, CORE_FORMATS, type Format } from "./formats";

export type Settings = {
  paused: boolean;
  renderMode?: "server" | "auto" | "paused" | number;
  pillars: string[];
  /** Fixed posting times (HH:mm, your timezone). Empty = the app picks the best times and keeps learning. */
  fixedSlots: string[];
  timezone: string;
  jitterMinutes: number;
  approvalTimeoutMinutes: number;
  autoPostThreshold: number; // min critic "human" score to auto-post on timeout
  postsPerDay: number;
  /** How many of the day's posts are reels (short vertical videos). */
  reelsPerDay: number;
  /** The look of a reel when you didn't pick one (the daily plan's reels). */
  reelLook: Look;
  styleCard: string;
  bannedPhrases: string[];
  llmOrder: ProviderName[];
  searchOrder: ("tavily" | "exa" | "serper")[];
  dailyXReadBudget: number;
  replySuggestionsPerDay: number;
  personalShare: number;
  /** Share (0-1) of casual posts (memes, random, trending, takes, questions) written in Hinglish. */
  hinglishShare: number;
  /** Where the source link goes: nowhere (default), end of the post, or the first reply. */
  linkPlacement: "none" | "post" | "reply";
  onboarded: boolean;
  bandit: Record<string, { a: number; b: number }>; // `${pillar}|${format}` -> Beta(a,b)
  /** Share (0-1) of posts that are threads, trending takes, memes and random thoughts; the rest are research posts. */
  mix: Mix;
  /** Also publish every post to Meta Threads (needs a Threads channel in Buffer). */
  crossPostThreads: boolean;
  /** Also publish reels to Instagram (needs an Instagram channel in Buffer). Off until you turn it on. */
  crossPostInstagram: boolean;
  /** Keyword searches the reply radar runs on X (Google syntax: OR, quotes). */
  radarQueries: string[];
  /** Your X handle, learned from your own posts; used to tell your replies from other people's. */
  xHandle: string;
  /** What you changed about each account (lib/brands.ts has the rest). Everything above is the main account's. */
  brands: Record<Brand, Partial<BrandSettings>>;
  /** Which Buffer channels are the main account's. Filled in the first time there is only one it can be. */
  mainChannels: Channels;
  /** Which Buffer account (lib/publisher/connections.ts) and organisation each channel in use belongs to. */
  channelHome: Record<string, { ref: string; org: string }>;
};

export const DEFAULT_SETTINGS: Settings = {
  paused: false,
  pillars: [
    "AI/LLM tooling for developers",
    "Web & TypeScript craft",
    "Dev career and real-world lessons",
    "Dev news takes",
  ],
  fixedSlots: [],
  timezone: "Asia/Kolkata",
  jitterMinutes: 12,
  approvalTimeoutMinutes: 180,
  autoPostThreshold: 8,
  postsPerDay: 3,
  reelsPerDay: 1,
  reelLook: "classic",
  styleCard: "",
  bannedPhrases: [],
  llmOrder: [...PROVIDERS],
  searchOrder: ["tavily", "exa", "serper"],
  dailyXReadBudget: 30,
  replySuggestionsPerDay: 20,
  personalShare: 0.15,
  hinglishShare: 0.4,
  linkPlacement: "none",
  onboarded: false,
  bandit: {},
  mix: DEFAULT_MIX,
  crossPostThreads: true,
  crossPostInstagram: false,
  radarQueries: [
    "AI coding agents", "TypeScript OR React OR Next.js", "\"software engineer\" India", "\"build in public\" India",
    "developersIndia OR \"indian developers\"", "\"frontend developer\" OR \"backend developer\" India", "leetcode OR DSA OR placement",
    "\"notice period\" OR appraisal \"software engineer\"", "indie hacker OR SaaS founder India",
  ],
  xHandle: "",
  brands: {},
  mainChannels: {},
  channelHome: {},
};

export async function getSettings(): Promise<Settings> {
  const rows = await db().select().from(schema.settings);
  const out = { ...DEFAULT_SETTINGS } as Record<string, unknown>;
  for (const r of rows) out[r.key] = r.value;
  return out as Settings;
}

export async function setSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
  await db()
    .insert(schema.settings)
    .values({ key, value: value as unknown as object })
    .onConflictDoUpdate({
      target: schema.settings.key,
      set: { value: value as unknown as object, updatedAt: new Date() },
    });
}

export async function getSetting<K extends keyof Settings>(key: K): Promise<Settings[K]> {
  const [row] = await db().select().from(schema.settings).where(eq(schema.settings.key, key));
  return (row?.value as Settings[K]) ?? DEFAULT_SETTINGS[key];
}

/** An account's name for a message. Never throws: a message must not fail over a name. */
export async function accountName(b: Brand): Promise<string> {
  return brandName(await getSettings().catch(() => DEFAULT_SETTINGS), b);
}
