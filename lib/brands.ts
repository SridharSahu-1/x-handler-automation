import type { Format, Look } from "./formats";

/**
 * The accounts this app posts for, one audience each. They are data (settings.brands), added and changed on
 * Dashboard > Accounts. `tech` is the main one: it uses the settings page, your voice and the trends.
 * Safe to import in the browser.
 */
export type Brand = string;
export const MAIN = "tech";

/** Buffer's names for the networks, in the order a post goes out. */
export const SERVICES = ["twitter", "threads", "instagram"] as const;
export type Service = (typeof SERVICES)[number];
export const SERVICE_NAMES: Record<Service, string> = { twitter: "X", threads: "Threads", instagram: "Instagram" };
export type Channels = Partial<Record<Service, string>>;
/** Kept in the main account's channels for a network it stays off, so its channel is free for another account. */
export const NO_CHANNEL = "none";

/** info: researched posts and reels about its topics. fiction: invented scenes, nothing looked up. */
export const KINDS = {
  info: { name: "Information & news", about: "researched posts and reels about topics you choose", looks: ["classic", "desk", "sets", "film", "pixel"] },
  fiction: { name: "Comedy & stories", about: "invented scenes between characters, no news", looks: ["pixel", "sets", "film"] },
} as const satisfies Record<string, { name: string; about: string; looks: readonly Look[] }>;
export type Kind = keyof typeof KINDS;
export const isKind = (x: unknown): x is Kind => typeof x === "string" && Object.hasOwn(KINDS, x);

/** The kinds of post an information account can be given. */
export const POST_FORMATS = {
  news: "News", story: "What happened and why", list: "Lists", "tip-code": "Coding tips", take: "Opinions",
  question: "Questions", trending: "What's trending", thread: "Threads", meme: "Memes",
} as const satisfies Partial<Record<Format, string>>;
export type PostFormat = keyof typeof POST_FORMATS;

export const LANGUAGES = { english: "English", hinglish: "Hinglish", mix: "Both" } as const;
export type Language = keyof typeof LANGUAGES;

export type BrandSettings = {
  name: string;
  emoji: string;
  /** Who it's for and what it's about, for you and for the writer. */
  about: string;
  kind: Kind;
  /** info: its subjects. fiction: situations to write scenes about. */
  topics: string[];
  /** info: the kinds of post it makes. */
  formats: PostFormat[];
  /** info: may also cover the day's biggest tech stories. */
  techNews: boolean;
  language: Language;
  /** Your own instructions for the writer. */
  notes: string;
  /** Whether it has its own slots in the daily plan. */
  on: boolean;
  postsPerDay: number;
  /** Reels per day. */
  perDay: number;
  /** Fixed times (HH:mm). Empty = the app picks and learns. */
  times: string[];
  look: Look;
  /** Shown on its videos, without the @. */
  handle: string;
  /** Buffer channel ids. Nothing is ever posted anywhere else for this brand. */
  channels: Channels;
  /** Which networks get its posts, and which its reels, unless you choose others for a draft. */
  posts: Service[];
  reels: Service[];
  /** Removed. Kept so its old posts still have a name. */
  archived: boolean;
};
export const BRAND_DEFAULTS: BrandSettings = {
  name: "", emoji: "📣", about: "", kind: "fiction", topics: [], formats: ["news", "story", "list"], techNews: false, language: "mix", notes: "",
  on: false, postsPerDay: 0, perDay: 3, times: [], look: "pixel", handle: "", channels: {}, posts: [...SERVICES], reels: [...SERVICES], archived: false,
};
/** What a new information account starts with. */
export const INFO_DEFAULTS = { kind: "info", look: "classic", postsPerDay: 2, perDay: 1 } as const satisfies Partial<BrandSettings>;

/** Accounts that are there from the start. What you save on the Accounts page goes on top. */
const PRESETS: Record<Brand, Partial<BrandSettings>> = {
  [MAIN]: { name: "Tech & News", emoji: "💻", about: "AI, UPI, jobs and coding for developers", kind: "info", look: "classic" },
  comedy: { name: "Desi Comedy", emoji: "😂", about: "Mummy, Boss and Simran skits about home and office", language: "hinglish" },
  whyclub: {
    ...INFO_DEFAULTS, name: "The Why Club", emoji: "🤔", about: "Curious people who want to know why things are the way they are: tech news and how the world works, explained simply",
    topics: ["Tech and AI news, and why it matters to ordinary people", "How everyday technology works", "Science and space", "Money, companies and the internet"],
    techNews: true, reels: ["instagram"],
  },
};

type Accounts = { brands: Record<Brand, Partial<BrandSettings>> };

export const brandSettings = (s: Accounts, b: Brand): BrandSettings => ({ ...BRAND_DEFAULTS, ...PRESETS[b], ...s.brands[b] });
/** Every account but the main one, without the removed ones. */
export const sideBrands = (s: Accounts): Brand[] => [...new Set([...Object.keys(PRESETS), ...Object.keys(s.brands)])].filter((b) => b !== MAIN && !brandSettings(s, b).archived);
export const allBrands = (s: Accounts): Brand[] => [MAIN, ...sideBrands(s)];
export const isBrand = (s: Accounts, x: unknown): x is Brand => typeof x === "string" && allBrands(s).includes(x);
/** Whether an id was ever used, so a new account can't inherit a removed one's posts. */
export const idTaken = (s: Accounts, id: string) => Object.hasOwn(PRESETS, id) || Object.hasOwn(s.brands, id);
export const brandName = (s: Accounts, b: Brand) => {
  const x = brandSettings(s, b);
  return `${x.emoji} ${x.name || b}`.trim();
};
export const looksOf = (s: Accounts, b: Brand): readonly Look[] => KINDS[brandSettings(s, b).kind].looks;
export const isConnected = (b: Pick<BrandSettings, "channels">) => SERVICES.some((x) => b.channels[x]);
/** The name its videos end with. The main account's is your X handle until you choose another. */
export const handleOf = (s: Accounts & { xHandle: string }, b: Brand): string => (b === MAIN ? (s.brands[MAIN]?.handle ?? s.xHandle) : brandSettings(s, b).handle);

/** Just what pickers in the browser need. */
export type AccountView = { id: Brand; name: string; about: string; kind: Kind; looks: readonly Look[] };
export const accountViews = (s: Accounts): AccountView[] => allBrands(s).map((id) => {
  const x = brandSettings(s, id);
  return { id, name: brandName(s, id), about: x.about, kind: x.kind, looks: looksOf(s, id) };
});

const LANGUAGE_NOTES: Record<Language, string> = {
  english: " LANGUAGE: plain, simple English everywhere, including every line said in a video. No Hindi words. This wins over anything about Hinglish.",
  hinglish: " LANGUAGE: Hinglish in Roman script.",
  mix: "",
};
const OTHER = "THIS IS FOR A DIFFERENT ACCOUNT, NOT THE DEVELOPER'S:";
const WINS = "Where this differs from anything else you were told, this wins.";

/** What the writer (and the critic) is told about an account, on top of the format's guide. */
export function brandNote(x: BrandSettings, id: Brand, reel: boolean): string {
  const own = x.notes.trim() ? ` THE OWNER'S INSTRUCTIONS: ${x.notes.trim()}` : "";
  if (x.kind === "info") {
    return `${OTHER} a page called "${x.name}". What it's about: ${x.about || x.topics.join(", ")}. ${WINS} It is a page, not a person: never "I", no stories about the author. Its readers are curious people, mostly not developers: no inside jokes about coding, explain any technical word in passing. Teach one true thing clearly: what happened or how it works, WHY, and what it means for the reader. Lead with the most surprising part. Every fact, number and name comes from the source pack; when the sources don't say why, don't guess.${LANGUAGE_NOTES[x.language]}${own}`;
  }
  const who = id === "comedy" ? "a comedy page for Indian families, students and office workers" : `a page called "${x.name}". What it's about: ${x.about || "funny everyday scenes"}`;
  return `${OTHER} ${who}. ${WINS} ${reel ? "Always a skit between two characters, never an explainer, never news" : "A joke about one everyday situation, never news"}, no facts or numbers to check, no coding or developer jokes. ${id === "comedy" ? "Situations everybody in India has lived: home, relatives, office, neighbours, money at the end of the month. " : ""}Warm: laugh with people, never at a religion, caste, region, body or language.${LANGUAGE_NOTES[x.language]}${reel ? " The caption is one short line that teases the scene without giving away the ending." : ""}${own}`;
}

/** Timeless situations. Fiction, so there's no news to look up and nothing goes out of date. */
export const COMEDY_THEMES: readonly string[] = [
    "Boss says 'just one small thing' at 5:58 pm", "asking Boss for leave for a cousin's wedding", "Mummy finds the food delivery bag in the dustbin",
    "Mummy on her first video call, camera on the ceiling", "Papa says 'paise ped pe nahi ugte' and then secretly transfers money", "Dadi gives savage marriage advice",
    "someone finished the last of the achaar", "the office birthday cake nobody is allowed to cut yet", "pretending to work when Boss walks past",
    "Mummy vs the AC remote", "a friend who says 'five minutes away' while still in bed", "splitting a ₹140 chai bill between friends", "Papa learning to send voice notes",
    "the guest who says 'bas chai' and stays for dinner", "Mummy asks who that girl in your photo is", "salary day vs the 25th of the month", "a friend who borrowed money and now has a new phone",
    "Boss calls on a Sunday, 'not urgent'", "the neighbour who knows your result before you do", "Mummy packs food for a two-hour journey", "Dadi discovers reels",
    "the shopkeeper gives a toffee instead of change", "asking Papa for the bike keys", "the office Secret Santa gift everyone gets again", "Mummy's phone storage is full of good morning pictures",
    "the group trip where only two people show up", "Boss wants everyone to 'be like a family'", "coming home late and Mummy is sitting in the dark", "the first day of the new diet at a chai stall", "Papa refuses to ask for directions",
  ];
export const themesOf = (x: BrandSettings): readonly string[] => (x.topics.length ? x.topics : COMEDY_THEMES);

/** Resolve account defaults against the channels available for this draft's media. */
export function defaultNetworks(s: Accounts & { crossPostThreads: boolean; crossPostInstagram: boolean }, brand: Brand, video: boolean, options: Service[]) {
  const account = brandSettings(s, brand);
  const usual = video ? account.reels : account.posts;
  return options.filter(n => brand === MAIN
    ? n === "twitter" || (n === "threads" ? s.crossPostThreads : video && s.crossPostInstagram)
    : usual.includes(n));
}
