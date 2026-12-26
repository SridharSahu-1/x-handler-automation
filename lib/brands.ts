import type { Look } from "./formats";

/**
 * The accounts this app posts for, one audience each. `tech` is the main one: it uses the settings page,
 * your voice and the trends. The others are fiction, with their own channels, times and style.
 * Safe to import in the browser.
 */
export const BRANDS = {
  tech: { name: "Tech & News", emoji: "💻", about: "AI, UPI, jobs and coding for developers", looks: ["classic", "sets", "film", "pixel"] },
  comedy: { name: "Desi Comedy", emoji: "😂", about: "Mummy, Boss and Simran skits about home and office", looks: ["pixel", "sets", "film"] },
} as const satisfies Record<string, { name: string; emoji: string; about: string; looks: readonly Look[] }>;
export type Brand = keyof typeof BRANDS;
export type SideBrand = Exclude<Brand, "tech">;

export const SIDE_BRANDS = (Object.keys(BRANDS) as Brand[]).filter((b): b is SideBrand => b !== "tech");
export const isBrand = (x: unknown): x is Brand => typeof x === "string" && Object.hasOwn(BRANDS, x);
export const isSideBrand = (x: unknown): x is SideBrand => isBrand(x) && x !== "tech";
export const brandName = (b: Brand) => `${BRANDS[b].emoji} ${BRANDS[b].name}`;
export const looksOf = (b: Brand): readonly Look[] => BRANDS[b].looks;

/** Buffer's names for the networks, in the order a post goes out. */
export const SERVICES = ["twitter", "threads", "instagram"] as const;
export type Service = (typeof SERVICES)[number];
export const SERVICE_NAMES: Record<Service, string> = { twitter: "X", threads: "Threads", instagram: "Instagram" };
export type Channels = Partial<Record<Service, string>>;

export type BrandSettings = {
  /** Whether it has its own reels in the daily plan. */
  on: boolean;
  perDay: number;
  /** Fixed times (HH:mm). Empty = the app picks and learns. */
  times: string[];
  look: Look;
  /** Shown on its videos, without the @. */
  handle: string;
  /** Buffer channel ids. Nothing is ever posted anywhere else for this brand. */
  channels: Channels;
};
export const BRAND_DEFAULTS: BrandSettings = { on: false, perDay: 1, times: [], look: "pixel", handle: "", channels: {} };

export const brandSettings = (s: { brands: Partial<Record<SideBrand, Partial<BrandSettings>>> }, b: SideBrand): BrandSettings => ({ ...BRAND_DEFAULTS, ...s.brands[b] });
export const isConnected = (b: BrandSettings) => SERVICES.some((x) => b.channels[x]);

/** What the writer is told, on top of the format's guide. */
export const BRAND_NOTES: Record<SideBrand, string> = {
  comedy: "THIS IS FOR A DIFFERENT ACCOUNT, NOT THE DEVELOPER'S: a comedy page for Indian families, students and office workers. Where this differs from anything else you were told, this wins. Always a skit between two characters, never an explainer, never news, no facts or numbers to check, no coding or developer jokes. Situations everybody in India has lived: home, relatives, office, neighbours, money at the end of the month. Warm: laugh with people, never at a religion, caste, region, body or language. Hinglish in Roman script. The caption is one short line that teases the scene without giving away the ending.",
};

/** Timeless situations. Fiction, so there's no news to look up and nothing goes out of date. */
export const BRAND_THEMES: Record<SideBrand, readonly string[]> = {
  comedy: [
    "Boss says 'just one small thing' at 5:58 pm", "asking Boss for leave for a cousin's wedding", "Mummy finds the food delivery bag in the dustbin",
    "Mummy on her first video call, camera on the ceiling", "Papa says 'paise ped pe nahi ugte' and then secretly transfers money", "Dadi gives savage marriage advice",
    "someone finished the last of the achaar", "the office birthday cake nobody is allowed to cut yet", "pretending to work when Boss walks past",
    "Mummy vs the AC remote", "a friend who says 'five minutes away' while still in bed", "splitting a ₹140 chai bill between friends", "Papa learning to send voice notes",
    "the guest who says 'bas chai' and stays for dinner", "Mummy asks who that girl in your photo is", "salary day vs the 25th of the month", "a friend who borrowed money and now has a new phone",
    "Boss calls on a Sunday, 'not urgent'", "the neighbour who knows your result before you do", "Mummy packs food for a two-hour journey", "Dadi discovers reels",
    "the shopkeeper gives a toffee instead of change", "asking Papa for the bike keys", "the office Secret Santa gift everyone gets again", "Mummy's phone storage is full of good morning pictures",
    "the group trip where only two people show up", "Boss wants everyone to 'be like a family'", "coming home late and Mummy is sitting in the dark", "the first day of the new diet at a chai stall", "Papa refuses to ask for directions",
  ],
};
