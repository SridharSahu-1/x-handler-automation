import type { ReelSpec } from "../db/schema";

// Who appears in a reel. The host is the thing the story is about; skit characters look like who they are.

export const HOSTS = ["robot", "phone", "laptop", "coin", "bag", "document", "globe", "lock", "car", "chip", "rocket", "ball", "cloud", "gamepad", "chai"] as const;
export type Host = (typeof HOSTS)[number];
export const ROLES = ["mummy", "papa", "elder-woman", "elder-man", "boss", "hr", "client", "woman", "man"] as const;
export type Role = (typeof ROLES)[number];
export type Character = Host | Role;

// Checked in order, on whole words: the more telling subjects first.
const SUBJECTS: [Host, RegExp][] = [
  ["lock", /\b(scams?|fraud|hack(ed|ers?|ing)?|password|otp|privacy|leak(ed|s)?|breach|security|malware|phishing|deepfakes?)\b/],
  ["ball", /\b(cricket|ipl|match|wicket|kohli|dhoni|world cup|football|fifa|bcci)\b/],
  ["rocket", /\b(isro|nasa|spacex|rocket|satellite|chandrayaan|gaganyaan|orbit)\b/],
  ["car", /\b(cars?|ev|evs|tesla|ola|uber|rapido|traffic|petrol|diesel|scooters?|bikes?|driving|cab|auto|metro|train|flight)\b/],
  ["gamepad", /\b(games?|gaming|gta|playstation|ps5|ps6|xbox|bgmi|steam)\b/],
  ["chip", /\b(chips?|nvidia|gpus?|cpus?|semiconductors?|processor|intel|amd|ram)\b/],
  ["robot", /\b(ai|a\.i\.|chatgpt|gpt|gemini|claude|copilot|openai|anthropic|llms?|robots?|chatbots?|bot|agents?|models?|grok|deepseek)\b/],
  ["coin", /\b(upi|bank|banks|paisa|paise|rupees?|salary|loan|emi|tax|gst|price|prices|mehnga|sasta|money|share market|stocks?|sensex|crypto|bitcoin|gold|budget|rbi|refund|fees?|charges?|funding|ipo)\b|₹/],
  ["bag", /\b(amazon|flipkart|zomato|swiggy|blinkit|zepto|meesho|shopping|delivery|order|sale|offers?|discount)\b/],
  ["document", /\b(sarkar|government|govt|law|rules?|court|bill|policy|aadhaar|pan card|passport|visa|exam|results?|resume|cv|offer letter|appraisal|form)\b/],
  ["phone", /\b(phones?|mobile|iphone|android|whatsapp|instagram|reels?|calls?|recharge|jio|airtel|sim|apps?|youtube|telegram|screen time)\b/],
  ["cloud", /\b(cloud|servers?|aws|azure|vercel|outage|downtime|weather|rain|baarish|monsoon|garmi)\b/],
  ["globe", /\b(internet|websites?|browser|chrome|google|wifi|wi-fi|network|world|global|search)\b/],
  ["laptop", /\b(laptop|coding|code|coders?|developers?|devs?|deploy|github|javascript|python|bugs?|software|office|meetings?|wfh|job|jobs|layoffs?|computer|windows|macbook|engineers?)\b/],
  ["chai", /\b(chai|tea|coffee|breakfast|food|khana|kitchen|lunch|dinner)\b/],
];
const guess = (text: string) => SUBJECTS.find(([, re]) => re.test(text.toLowerCase()))?.[0];

/**
 * The host of a reel. The writer names it; a chai glass (or nothing) is only believed when the story really
 * is about chai, because that's what a model picks when it hasn't thought about it.
 */
export function hostOf(spec: ReelSpec): Host {
  if (spec.host && spec.host !== "chai" && (HOSTS as readonly string[]).includes(spec.host)) return spec.host as Host;
  // The hook says what it's about; the rest only counts when the hook doesn't.
  return guess(spec.hook) ?? guess(spec.scenes.map((s) => [s.title, s.text, ...(s.show?.items ?? [])].join(" ")).join(" ")) ?? guess(spec.end) ?? (spec.host === "chai" ? "chai" : "laptop");
}

const PEOPLE: [Role, RegExp][] = [
  ["elder-woman", /\b(dadi|nani|grandma|grandmother)\b/],
  ["elder-man", /\b(dada|nana|grandpa|grandfather|dadaji|nanaji)\b/],
  ["mummy", /\b(mummy|mumma|mom|maa|mother|aunty|auntie|chachi|bua|mausi|saas|padosan)\b/],
  ["papa", /\b(papa|dad|father|uncle|chacha|mama|fufa|sasur|sharma ?ji|padosi|landlord)\b/],
  ["hr", /\b(hr|recruiter|interviewer)\b/],
  ["boss", /\b(boss|manager|ceo|cto|founder|sir|madam|lead|tech lead|pm|principal|teacher|banker|officer)\b/],
  ["client", /\b(client|customer|buyer|investor)\b/],
];
const THINGS: [Host, RegExp][] = [
  ["robot", /\b(ai|chatgpt|gpt|gemini|claude|copilot|siri|alexa|bot|chatbot|robot|agent)\b/],
  ["phone", /\b(phone|app|whatsapp|instagram)\b/], ["laptop", /\b(laptop|computer|code|compiler|github)\b/],
  ["coin", /\b(bank|upi|wallet|salary|paisa)\b/], ["cloud", /\b(server|cloud|aws|production|prod)\b/], ["globe", /\b(internet|wifi|google|browser)\b/],
];

/** A skit's two characters in order of appearance, and who has each scene (the ending goes to whoever's voice it is, ideally not the last speaker). */
export function castOf(spec: ReelSpec): { cast: { label?: string; look: Character }[]; speaker: number[] } {
  const key = (s: ReelSpec["scenes"][number]) => s.label?.trim().toLowerCase() || s.voice;
  const names = [...new Set(spec.scenes.map(key))].slice(0, 2);
  const cast = names.map((n) => { const s = spec.scenes.find((z) => key(z) === n)!; return { label: s.label, look: characterOf(s.label, s.voice), voice: s.voice }; });
  // Two people who'd look the same get different looks.
  if (cast[1] && cast[0].look === cast[1].look) cast[1].look = cast[1].voice === "female" ? (cast[1].look === "woman" ? "hr" : "woman") : cast[1].look === "man" ? "client" : "man";
  const speaker = spec.scenes.map((s) => Math.max(0, names.indexOf(key(s))));
  const fits = cast.map((c, k) => (c.voice === spec.endVoice ? k : -1)).filter((k) => k >= 0);
  const end = fits.find((k) => k !== speaker.at(-1)) ?? fits[0] ?? 0;
  return { cast: cast.map(({ label, look }) => ({ label, look })), speaker: [0, ...speaker, end] };
}

/** What a skit character looks like, from the name the script gives them. */
export function characterOf(label: string | undefined, voice: "female" | "male"): Character {
  const name = (label ?? "").toLowerCase();
  return PEOPLE.find(([, re]) => re.test(name))?.[0] ?? THINGS.find(([, re]) => re.test(name))?.[0] ?? (voice === "female" ? "woman" : "man");
}
