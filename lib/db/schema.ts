import type { Brand, Service } from "../brands";
import type { Look } from "../formats";
import type { Direction } from "../video/pixel/board";
import type { LookConfig, StudioKind } from "../studio/types";
import {
  pgTable,
  customType,
  primaryKey,
  serial,
  text,
  integer,
  real,
  boolean,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export type SourceRef = { title: string; url: string; excerpt?: string; body?: string };
export type Variant = {
  text: string;
  /** Follow-up posts of a thread, in order (the first post is `text`). */
  thread?: string[];
  selfReply?: string;
  asset?: AssetSpec | null;
  assetUrl?: string | null;
  /** The rendered reel (MP4); assetUrl is then its poster image. */
  videoUrl?: string | null;
  /** The name the reel ends with ("" = none). Unset when its style shows none, or it is older than this field. */
  handle?: string;
  /** True when no voice model was available, so the reel has music only. */
  voiceless?: boolean;
  /** The recorded voice: every line in one WAV, and how many samples each takes. Null once tried without luck. */
  voice?: { url: string; rate: number; lengths: number[]; /** The lines as the voice read them. */ said?: string[] } | null;
  /** Stories: the 3D film, still without words or music. Null once tried without luck. */
  film?: { videoUrl: string; voiceUrl: string; lines: [number, number][]; views: [number, string, "mummy" | "son" | null][]; frames: number; cost: number; knock: number | null } | null;
  /** Pixel stories: who plays it, where, and what everyone does. Null when it is told another way. */
  pixel?: Direction | null;
  /** Stories: the AI clip for each scene, in order; null where our own animation steps in. */
  shots?: (string | null)[];
  /** True once the opening and ending have been through the script doctor. */
  polished?: boolean;
  scores?: GateScores;
  problems?: string[];
};
/** Who speaks a line of a reel. Two voices per reel: that's what one free voice request can hold. */
export type ReelVoice = "female" | "male";
/** What a scene shows while its line is spoken. `items` are the few words that appear inside it. */
export type ReelShow = { type: "icon" | "source" | "photo" | "cards" | "flow" | "chat" | "terminal" | "alerts" | "versus" | "chart-up" | "chart-down" | ClassicPicture; items: string[]; tone: "good" | "bad" | "neutral"; /** photo (classic look only): who took it and where it came from, once one is found. */ photo?: { credit: string; page: string } };
/** Pictures only the classic look can draw (lib/video/classic/shows.ts). */
export type ClassicPicture = "giant" | "map" | "timeline" | "split" | "screen" | "quote" | "bars" | "checklist";
/** Someone in a classic reel, drawn from this description. */
export type ReelPerson = { label: string; voice: ReelVoice; age: "child" | "young" | "adult" | "elder"; hair: "short" | "spiky" | "curly" | "bald" | "parted" | "long" | "bun" | "ponytail"; wears: "tshirt" | "shirt" | "kurta" | "saree" | "suit" | "uniform" | "hoodie"; extra: "none" | "glasses" | "sunglasses" | "moustache" | "beard" | "cap" | "helmet" | "turban" | "headphones" | "bindi" };
/** How one classic reel looks and sounds. Decided once, so drawing it again gives the same reel. */
export type ReelDesign = {
  palette: string; backdrop: string; captions: string; titles: string; opening: string; ending: string; staging: string; numbers: string; photos: string; /** How one scene gives way to the next. */ cuts?: string; track: string;
  voices: Record<ReelVoice, string>;
};
/** What a story's character does while a line is said. */
export type ReelAct = "show-phone" | "accuse" | "shrug" | "plead" | "shock" | "knock";
/** A short vertical video. skit: characters talking · explainer: a story in a few points · story: one part of a longer one, in AI shots. */
export type ReelSpec = {
  kind: "reel";
  style: "skit" | "explainer" | "story";
  /** Stories: which part this is. */
  part?: { n: number; of: number };
  /** Stories: what is seen happening during the opening and the ending. */
  hookShot?: string;
  endShot?: string;
  hookAct?: ReelAct;
  endAct?: ReelAct;
  /** Classic look: how the story is told (lib/video/classic/shapes.ts), how it feels, who presents it, and who is in it. */
  shape?: string;
  feel?: string;
  presenter?: "person" | "thing" | "none";
  people?: ReelPerson[];
  design?: ReelDesign;
  hook: string;
  /** Icon names come from lib/video/icons.ts. */
  hookIcon: string;
  /** The thing the story is about, as the character that presents it (lib/video/cast.ts). */
  host?: string;
  /** The word or two of the hook (and of the ending) that get the marker. */
  hookEmphasis?: string;
  /** Reads the hook. */
  narrator: ReelVoice;
  scenes: { label?: string; icon: string; text: string; voice: ReelVoice; mood?: string; show?: ReelShow; /** Explainers: a few words above the picture. */ title?: string; emphasis?: string; /** Stories: what is seen happening. */ shot?: string; act?: ReelAct }[];
  end: string;
  endIcon: string;
  endVoice: ReelVoice;
  endMood?: string;
  endEmphasis?: string;
};
export type AssetSpec = ImageSpec | ReelSpec;
export type ImageSpec =
  | { kind: "code"; language: string; code: string; title?: string }
  | { kind: "list"; title: string; items: string[] }
  | { kind: "compare"; title: string; left: string; right: string; rows: [string, string, string][] }
  | { kind: "headline"; kicker: string; title: string; points: string[]; source?: string }
  | { kind: "meme"; layout: MemeLayout; title?: string; panels: { label: string; text: string }[] };
/** approve: ❌/✅ rows · versus: expectation vs reality columns · dialogue: "PM: … / Me: …" chat. */
export type MemeLayout = "approve" | "versus" | "dialogue";
export type GateScores = {
  human: number;
  specificity: number;
  value: number;
  reportRisk: number;
  originality?: number;
  /** 0-10: how much the post is about the author's own life/habits rather than the topic. */
  personal?: number;
  /** 0-10: how funny it is to developers (memes and random posts). */
  humor?: number;
  /** 0-10: how credible it makes the author look (casual tone doesn't lower it). */
  professional?: number;
  /** 0-10: how much it reads like a know-it-all lecturing or correcting people. */
  smug?: number;
  /** 0-10: how current the joke or reference feels (10 = this week, 0 = a meme from years ago). */
  fresh?: number;
  notes?: string;
};

export type PostStats = { impressions: number; likes: number; replies: number; reposts: number; quotes: number; bookmarks: number; profileClicks: number };

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const trends = pgTable(
  "trends",
  {
    id: serial("id").primaryKey(),
    source: text("source").notNull(),
    title: text("title").notNull(),
    url: text("url").notNull(),
    summary: text("summary"),
    score: real("score").default(0).notNull(),
    /** 0-10: how much followers would miss it if you never mentioned it (separate from how well it fits). */
    importance: real("importance").default(0).notNull(),
    pillar: text("pillar"),
    usedAt: timestamp("used_at"),
    collectedAt: timestamp("collected_at").defaultNow().notNull(),
  },
  (t) => [index("trends_collected_idx").on(t.collectedAt)],
);

export const drafts = pgTable("drafts", {
  id: serial("id").primaryKey(),
  /** Which account it is for (lib/brands.ts). */
  brand: text("brand").$type<Brand>().notNull().default("tech"),
  destinations: jsonb("destinations").$type<Service[]>(),
  status: text("status").notNull().default("generating"),
  // Whether this draft may draw on the author's own work experience (see settings.personalShare).
  personal: boolean("personal").notNull().default(false),
  // generating | pending | approved | skipped | posted | failed | expired
  kind: text("kind").notNull().default("daily"), // daily | intro | manual
  pillar: text("pillar"),
  format: text("format"),
  topic: text("topic"),
  /** Reels: which look it is made in (LOOKS in lib/formats.ts). */
  look: text("look").$type<Look>(),
  trendId: integer("trend_id"),
  variants: jsonb("variants").$type<Variant[]>().notNull().default([]),
  chosen: integer("chosen").default(0).notNull(),
  editedText: text("edited_text"),
  sources: jsonb("sources").$type<SourceRef[]>().notNull().default([]),
  assetUrl: text("asset_url"),
  scheduledFor: timestamp("scheduled_for"),
  runId: text("run_id"),
  hookToken: text("hook_token"),
  telegramMessageId: integer("telegram_message_id"),
  error: text("error"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const posts = pgTable("posts", {
  id: serial("id").primaryKey(),
  brand: text("brand").$type<Brand>().notNull().default("tech"),
  /** Where it can be seen, when that isn't X (tweetId covers X). */
  link: text("link"),
  draftId: integer("draft_id"),
  provider: text("provider").notNull().default("xapi"), // xapi | buffer | manual
  tweetId: text("tweet_id"), // null until known (buffer still sending, or manual and you haven't sent the link)
  replyTweetId: text("reply_tweet_id"),
  externalId: text("external_id"), // Buffer post id
  /** The Buffer account it went through (lib/publisher/connections.ts). */
  connection: text("connection"),
  text: text("text").notNull(),
  pillar: text("pillar"),
  format: text("format"),
  hasMedia: boolean("has_media").default(false).notNull(),
  embedding: jsonb("embedding").$type<number[]>(),
  deleted: boolean("deleted").default(false).notNull(),
  postedAt: timestamp("posted_at").defaultNow().notNull(),
});

/** One network a post went to. A post has one for each, the first included. */
export const publications = pgTable(
  "publications",
  {
    id: serial("id").primaryKey(),
    postId: integer("post_id").notNull(),
    service: text("service").$type<Service>().notNull(),
    /** The Buffer channel and the Buffer account it is in (lib/publisher/connections.ts). Null when it didn't go through Buffer. */
    channelId: text("channel_id"),
    connection: text("connection"),
    externalId: text("external_id"), // Buffer post id
    /** unsure: no clear answer came back, so it may be out. */
    status: text("status").$type<"sending" | "sent" | "failed" | "unsure">().notNull().default("sending"),
    link: text("link"),
    error: text("error"),
    stats: jsonb("stats").$type<PostStats>(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("publications_post_service_idx").on(t.postId, t.service)],
);

/** Buffer accounts added on the dashboard. `secret` is encrypted (lib/secrets.ts). */
export const bufferConnections = pgTable("buffer_connections", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  secret: text("secret").notNull(),
  hint: text("hint").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const metrics = pgTable("metrics", {
  id: serial("id").primaryKey(),
  postId: integer("post_id").notNull(),
  checkpoint: text("checkpoint").notNull(), // 1h | 6h | 24h | 72h | rating
  impressions: integer("impressions").default(0).notNull(),
  likes: integer("likes").default(0).notNull(),
  replies: integer("replies").default(0).notNull(),
  reposts: integer("reposts").default(0).notNull(),
  quotes: integer("quotes").default(0).notNull(),
  bookmarks: integer("bookmarks").default(0).notNull(),
  profileClicks: integer("profile_clicks").default(0).notNull(),
  score: real("score").default(0).notNull(),
  fetchedAt: timestamp("fetched_at").defaultNow().notNull(),
});

// Voice: interview answers, imported writing, and (draft -> your edit) pairs.
export const voiceSamples = pgTable("voice_samples", {
  id: serial("id").primaryKey(),
  kind: text("kind").notNull(), // interview | sample | edit
  prompt: text("prompt"), // interview question, or original draft for edits
  text: text("text").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const feedback = pgTable("feedback", {
  id: serial("id").primaryKey(),
  draftId: integer("draft_id"),
  reason: text("reason").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const profileChanges = pgTable("profile_changes", {
  id: serial("id").primaryKey(),
  field: text("field").notNull(), // bio | name | avatar | banner | location | url
  value: text("value").notNull(),
  status: text("status").notNull().default("proposed"), // proposed | applied | rejected
  createdAt: timestamp("created_at").defaultNow().notNull(),
  appliedAt: timestamp("applied_at"),
});

export const replyTargets = pgTable("reply_targets", {
  id: serial("id").primaryKey(),
  handle: text("handle").notNull().unique(),
  userId: text("user_id"),
  pillar: text("pillar"),
  active: boolean("active").default(true).notNull(),
});

export const replySuggestions = pgTable("reply_suggestions", {
  id: serial("id").primaryKey(),
  handle: text("handle").notNull(),
  tweetId: text("tweet_id").notNull(),
  tweetText: text("tweet_text").notNull(),
  suggestion: text("suggestion").notNull(),
  /** appreciate | relate | funny | add | ask | pushback (null for older rows and comment replies) */
  mode: text("mode"),
  status: text("status").notNull().default("new"), // new | used | dismissed
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const runLogs = pgTable("run_logs", {
  id: serial("id").primaryKey(),
  runId: text("run_id"),
  step: text("step").notNull(),
  level: text("level").notNull().default("info"),
  message: text("message").notNull(),
  costUsd: real("cost_usd").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Conversation state for the Telegram bot (onboarding interview, pending edits).
export const botState = pgTable("bot_state", {
  chatId: text("chat_id").primaryKey(),
  mode: text("mode").notNull().default("idle"),
  data: jsonb("data").$type<Record<string, unknown>>().notNull().default({}),
});

/**
 * Accounts the radar has seen, with their size (cached: the free profile lookup is rate limited).
 * Regulars are people you reply to almost daily; follow suggestions come from here too.
 */
export const accounts = pgTable("accounts", {
  handle: text("handle").primaryKey(), // lowercase
  displayHandle: text("display_handle").notNull(),
  followers: integer("followers"),
  bio: text("bio"),
  checkedAt: timestamp("checked_at"),
  regular: boolean("regular").default(false).notNull(),
  seenCount: integer("seen_count").default(0).notNull(),
  lastSeenAt: timestamp("last_seen_at").defaultNow().notNull(),
  suggestedFollowAt: timestamp("suggested_follow_at"),
});

/** Your own follower count once a day, for deltas in the coach messages. */
export const growthSnapshots = pgTable("growth_snapshots", {
  day: text("day").primaryKey(), // YYYY-MM-DD in your timezone
  followers: integer("followers").notNull(),
  following: integer("following").notNull(),
  posts: integer("posts").notNull(),
  takenAt: timestamp("taken_at").defaultNow().notNull(),
});

/** The day's posting plan: one row per slot. The unique (brand, day, idx) stops a repeated cron from posting twice. */
export const postSlots = pgTable(
  "post_slots",
  {
    id: serial("id").primaryKey(),
    brand: text("brand").$type<Brand>().notNull().default("tech"),
    day: text("day").notNull(), // YYYY-MM-DD in your timezone
    idx: integer("idx").notNull(),
    role: text("role").notNull(), // news | mix | reel
    slotAt: timestamp("slot_at").notNull(),
    status: text("status").notNull().default("planned"), // planned | started | cancelled
    runId: text("run_id"),
    draftId: integer("draft_id"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("post_slots_brand_day_idx").on(t.brand, t.day, t.idx)],
);

/** Calls to rate-limited free APIs per hour, so the app stays under their caps. */
export const apiUsage = pgTable(
  "api_usage",
  {
    api: text("api").notNull(),
    hour: text("hour").notNull(), // YYYY-MM-DDTHH (UTC)
    count: integer("count").default(0).notNull(),
  },
  (t) => [primaryKey({ columns: [t.api, t.hour] })],
);

/** Files you upload for the 3D studio: characters, dresses, hair, movements and backgrounds. */
export const studioFiles = pgTable("studio_files", {
  id: serial("id").primaryKey(),
  kind: text("kind").$type<StudioKind>().notNull(),
  name: text("name").notNull(),
  url: text("url").notNull(),
  size: integer("size").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/** A character with everything it wears, saved to use again. */
export const studioLooks = pgTable("studio_looks", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  characterId: integer("character_id").notNull(),
  config: jsonb("config").$type<LookConfig>().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const renderDevices = pgTable("render_devices", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  kind: text("kind").notNull(),
  credential: text("credential").notNull().unique(),
  pairUntil: timestamp("pair_until"),
  enabled: boolean("enabled").notNull().default(true),
  seen: timestamp("seen"),
});

export const renderJobs = pgTable("render_jobs", {
  id: serial("id").primaryKey(),
  request: text("request").notNull().unique(),
  draftId: integer("draft_id").notNull().references(() => drafts.id, { onDelete: "cascade" }),
  fingerprint: text("fingerprint").notNull(),
  payload: jsonb("payload").$type<import("../render/protocol").Payload>(),
  device: integer("device"),
  lease: text("lease"),
  until: timestamp("until"),
  deadline: timestamp("deadline").notNull(),
  attempts: integer("attempts").notNull().default(0),
  percent: integer("percent").notNull().default(0),
  result: jsonb("result").$type<import("../render/protocol").Result>(),
  finished: timestamp("finished"),
});

const binary = customType<{ data: Uint8Array }>({ dataType: () => "bytea" });

export const workerPackages = pgTable("worker_packages", {
  sha256: text("sha256").primaryKey(),
  archive: binary("archive").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
