import type { Format } from "../formats";

/** The command menu Telegram shows next to the message box. */
export const MENU = [
  { command: "drafts", description: "Review drafts by account and choose where to post" },
  { command: "worker", description: "Download the Cinematic Desk Mac worker" },
  { command: "devices", description: "Pair, select or pause rendering devices" },
  { command: "keys", description: "Configured API slots · no secrets" },
  { command: "usage", description: "API requests and tokens · /usage 123 for a draft" },
  { command: "reel", description: "Make a short video about a topic" },
  { command: "story", description: "A story reel in 3 parts" },
  { command: "add", description: "Save your own post for an account" },
  { command: "new", description: "Draft a post now" },
  { command: "meme", description: "An Indian meme" },
  { command: "thread", description: "Draft a thread about a topic" },
  { command: "accounts", description: "Your accounts and what's connected" },
  { command: "plan", description: "Today's posts and times" },
  { command: "today", description: "Today's growth plan" },
  { command: "recap", description: "How today went" },
  { command: "build", description: "Build-in-public post from what you did" },
  { command: "regulars", description: "People you reply to daily" },
  { command: "follow", description: "Accounts worth following" },
  { command: "login", description: "Get a dashboard sign-in link" },
  { command: "status", description: "Today's status" },
  { command: "trends", description: "Top trends" },
  { command: "comments", description: "Respond to comments without X API fees" },
  { command: "replies", description: "Reply ideas" },
  { command: "stats", description: "Last 7 days" },
  { command: "pause", description: "Stop all posting" },
  { command: "resume", description: "Resume posting" },
  { command: "profile", description: "Name/bio proposals" },
  { command: "dp", description: "Make a profile pic" },
  { command: "banner", description: "Banner proposal" },
  { command: "intro", description: "Pinned intro post" },
  { command: "help", description: "All commands" },
];

const JUNK = "[\\s\\-–—•*·>`'\"“”‘’]*";
const COMMAND = new RegExp(`^(${JUNK})\\/([A-Za-z]+)(@\\w+)?(?=[\\s\`'"”’]|$)`);
const NEXT_COMMAND = new RegExp(`\\n${JUNK}\\/[A-Za-z]+[\\s\\S]*$`);

/**
 * A command as Telegram expects it, from one that was pasted or typed on a phone: "- /reel x", "`/reel x`", "/Reel x".
 * Null when the text isn't a command. Several pasted commands count as the first one.
 */
export function cleanCommand(text: string): { text: string; length: number } | null {
  const m = text.match(COMMAND);
  if (!m) return null;
  let rest = text.slice(m[0].length);
  if (m[1].trim()) rest = rest.replace(NEXT_COMMAND, "").replace(/[`'"”’]+\s*$/, "").replace(/^[`'"”’]+/, "");
  const command = `/${m[2].toLowerCase()}${m[3] ?? ""}`;
  return { text: `${command}${rest}`.trimEnd(), length: command.length };
}

/** "reel UPI charges" without the slash. */
export function spokenCommand(text: string): { format: Format; topic: string } | null {
  const m = text.trim().match(/^(reel|video|meme|thread)\b[\s:,-]+(?:(?:about|on)\s+)?(\S[\s\S]*)$/i);
  if (!m) return null;
  const word = m[1].toLowerCase();
  return { format: (word === "video" ? "reel" : word) as Format, topic: m[2].trim() };
}
