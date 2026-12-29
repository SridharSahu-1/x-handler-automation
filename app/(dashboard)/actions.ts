"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { start } from "workflow/api";
import { SESSION_COOKIE, verifySession, createSession, safeEqual } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { setSetting, getSettings, type Settings } from "@/lib/settings";
import { addContent, decide, editDraft, deletePost, setDestinations } from "@/lib/actions/drafts";
import { moveDraft } from "@/lib/actions/move";
import { allTopics } from "@/lib/content/pipeline";
import { applyProfileChange, proposeProfile, proposeBanner } from "@/lib/actions/profile";
import { collectTrends } from "@/lib/trends";
import { llmText } from "@/lib/llm";
import { WRITER_SYSTEM, FORMAT_GUIDES } from "@/lib/content/prompts";
import { writerContext } from "@/lib/content/voice";
import { FORMATS, type Format } from "@/lib/settings";
import { allBrands, brandName, brandSettings, handleOf, idTaken, INFO_DEFAULTS, isBrand, isConnected, isKind, KINDS, LANGUAGES, MAIN, NO_CHANNEL, POST_FORMATS, SERVICES, SERVICE_NAMES, sideBrands, type BrandSettings, type Channels, type Language, type PostFormat } from "@/lib/brands";
import { claimMain, lookAround, lookInside, mainIds, rememberHomes } from "@/lib/publisher/buffer";
import { addConnection, changeConnection, connections, dropConnection, hasBuffer } from "@/lib/publisher/connections";
import { retryPublication } from "@/lib/actions/publications";
import { EXTRA_FORMATS, isFormat, isLook, type Look } from "@/lib/formats";
import { dailyPost } from "@/workflows/daily-post";
import { replySuggestions } from "@/workflows/replies";

async function guard() {
  const ok = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!ok) throw new Error("unauthorized");
}

export async function passwordLogin(formData: FormData) {
  const pw = String(formData.get("password") ?? "");
  const expected = process.env.DASHBOARD_PASSWORD;
  if (!expected || !safeEqual(pw, expected)) redirect("/login?error=password");
  (await cookies()).set(SESSION_COOKIE, await createSession("password"), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 30 * 86400,
  });
  redirect(String(formData.get("next") || "/"));
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

export async function decideAction(draftId: number, decision: Parameters<typeof decide>[1]) {
  await guard();
  const msg = await decide(draftId, decision);
  revalidatePath("/", "layout");
  return msg;
}

export async function pickVariant(draftId: number, i: number) {
  await guard();
  await db().update(schema.drafts).set({ chosen: i, editedText: null }).where(eq(schema.drafts.id, draftId));
  revalidatePath("/drafts");
}

export async function saveEdit(draftId: number, text: string) {
  await guard();
  const msg = await editDraft(draftId, text);
  revalidatePath("/drafts");
  return msg;
}

export async function moveDraftAction(draftId: number, brand: string) {
  await guard();
  const { message } = await moveDraft(draftId, brand);
  revalidatePath("/drafts");
  return message;
}

export async function setDestinationsAction(draftId: number, services: string[] | null) {
  await guard();
  const message = await setDestinations(draftId, services && SERVICES.filter((x) => services.includes(x)));
  revalidatePath("/drafts");
  return message;
}

export async function saveContent(brand: string, text: string) {
  await guard();
  if (!isBrand(await getSettings(), brand)) return "Unknown account.";
  const message = await addContent(brand, text);
  revalidatePath("/drafts");
  return message;
}

export async function newDraft(topic?: string, format?: string, look?: string, brand?: string) {
  await guard();
  const side = brand !== MAIN && isBrand(await getSettings(), brand) ? brand : undefined;
  const run = await start(dailyPost, [{ manual: true, forceTopic: topic || undefined, format: isFormat(format) ? format : undefined, ...(isLook(look) ? { look } : {}), ...(side ? { brand: side } : {}) }]);
  revalidatePath("/drafts");
  return run.runId;
}

export async function runReplies() {
  await guard();
  await start(replySuggestions, []);
}

export async function setPaused(paused: boolean) {
  await guard();
  await setSetting("paused", paused);
  revalidatePath("/", "layout");
}

export async function deletePostAction(postId: number) {
  await guard();
  const msg = await deletePost(postId);
  revalidatePath("/posts");
  return msg;
}

export async function saveSettings(formData: FormData) {
  await guard();
  const s = await getSettings();
  const lines = (k: string) => String(formData.get(k) ?? "").split("\n").map((x) => x.trim()).filter(Boolean);
  const num = (k: string, d: number) => (formData.has(k) ? Number(formData.get(k)) : d);
  const next: Partial<Settings> = {
    pillars: lines("pillars").length ? lines("pillars") : s.pillars,
    fixedSlots: [...new Set(String(formData.get("fixedSlots") ?? "").match(/\b([01]\d|2[0-3]):[0-5]\d\b/g) ?? [])].sort().filter((t) => t >= "07:00").slice(0, 3),
    timezone: String(formData.get("timezone") || s.timezone),
    jitterMinutes: num("jitterMinutes", s.jitterMinutes),
    approvalTimeoutMinutes: num("approvalTimeoutMinutes", s.approvalTimeoutMinutes),
    autoPostThreshold: num("autoPostThreshold", s.autoPostThreshold),
    postsPerDay: Math.min(3, Math.max(1, num("postsPerDay", s.postsPerDay))),
    reelsPerDay: Math.min(3, Math.max(0, num("reelsPerDay", s.reelsPerDay))),
    reelLook: isLook(formData.get("reelLook")) ? (formData.get("reelLook") as Look) : s.reelLook,
    crossPostInstagram: formData.get("crossPostInstagram") === "on",
    dailyXReadBudget: num("dailyXReadBudget", s.dailyXReadBudget),
    replySuggestionsPerDay: num("replySuggestionsPerDay", s.replySuggestionsPerDay),
    crossPostThreads: formData.get("crossPostThreads") === "on",
    linkPlacement: formData.get("linkPlacement") === "reply" ? "reply" : formData.get("linkPlacement") === "post" ? "post" : "none",
    personalShare: Math.min(100, Math.max(0, num("personalShare", s.personalShare * 100))) / 100,
    hinglishShare: Math.min(100, Math.max(0, num("hinglishShare", s.hinglishShare * 100))) / 100,
    mix: normalizeMix(Object.fromEntries(EXTRA_FORMATS.map((f) => [f, Math.min(100, Math.max(0, num(`mix_${f}`, (s.mix[f] ?? 0) * 100))) / 100])) as Settings["mix"]),
    bannedPhrases: lines("bannedPhrases"),
    llmOrder: String(formData.get("llmOrder") || s.llmOrder.join(",")).split(",").map((x) => x.trim()) as Settings["llmOrder"],
    searchOrder: String(formData.get("searchOrder") || s.searchOrder.join(",")).split(",").map((x) => x.trim()) as Settings["searchOrder"],
  };
  for (const [k, v] of Object.entries(next)) await setSetting(k as keyof Settings, v as never);
  revalidatePath("/", "layout");
}

/** Adds an account, switched off and not connected: its card on the page has the rest. */
export async function addAccount(_: string, formData: FormData): Promise<string> {
  await guard();
  const name = String(formData.get("name") ?? "").trim().slice(0, 40), kind = formData.get("kind");
  if (!name || !isKind(kind)) return "Give the account a name.";
  const s = await getSettings();
  if (allBrands(s).some((b) => brandSettings(s, b).name.toLowerCase() === name.toLowerCase())) return "There is already an account with that name.";
  // Short and plain: it travels in Telegram buttons, commands and env names.
  const base = name.toLowerCase().replace(/^the\s+/, "").replace(/[^a-z0-9]/g, "").slice(0, 14) || "account";
  let id = base;
  for (let n = 2; id === "default" || idTaken(s, id); n++) id = `${base}${n}`;
  await setSetting("brands", { ...s.brands, [id]: { ...(kind === "info" ? INFO_DEFAULTS : {}), name, kind } });
  revalidatePath("/", "layout");
  return `${name} added. Set it up below.`;
}

/** Takes an account off the app and frees its channels. What it already posted stays listed under its name. */
export async function removeAccount(brand: string): Promise<void> {
  await guard();
  const s = await getSettings();
  if (!sideBrands(s).includes(brand)) return;
  await setSetting("brands", { ...s.brands, [brand]: { ...s.brands[brand], archived: true, on: false, channels: {} } });
  revalidatePath("/", "layout");
}

/** Saves an account's channels, content, times and style. Says what's wrong instead of saving half of it. */
export async function saveBrand(_: string, formData: FormData): Promise<string> {
  await guard();
  const brand = formData.get("brand"), s = await getSettings();
  if (!isBrand(s, brand)) return "Unknown account.";
  const text = (k: string, max: number) => String(formData.get(k) ?? "").trim().slice(0, max);
  const lines = (k: string) => [...new Set(text(k, 4000).split("\n").map((x) => x.trim().slice(0, 200)).filter(Boolean))].slice(0, 40);
  const count = (k: string) => Math.min(3, Math.max(0, Math.floor(Number(formData.get(k))) || 0));
  const typed = text("handle", 60).replace(/^@/, "");
  if (typed && !/^[\w.]{1,40}$/.test(typed)) return "Not saved: a handle has only letters, numbers, dots and underscores.";
  const inside = await lookAround(), list = inside.flatMap((x) => x.channels), down = inside.find((x) => x.problem);
  const had: Channels = brand === MAIN ? s.mainChannels : brandSettings(s, brand).channels;
  const channels: Channels = {};
  for (const service of SERVICES) {
    const id = String(formData.get(service) ?? "");
    if (!id) continue;
    if (brand === MAIN && service !== "twitter" && id === NO_CHANNEL) {
      channels[service] = id;
      continue;
    }
    const listed = list.some((c) => c.id === id && c.service === service);
    // A channel it already has may stay while its Buffer account can't be reached.
    if (!listed && down && had[service] !== id) return `Not saved: couldn't ask Buffer (${down.connection.name}: ${down.problem}).`;
    if (!listed && !down) return `Not saved: that ${SERVICE_NAMES[service]} channel isn't connected in Buffer any more. Reload this page.`;
    channels[service] = id;
  }
  for (const other of sideBrands(s)) {
    if (other !== brand && Object.values(brandSettings(s, other).channels).some((id) => Object.values(channels).includes(id))) return `Not saved: another account already uses that channel (${brandName(s, other)}).`;
  }
  const homes = list.filter((c) => Object.values(channels).includes(c.id));
  if (brand === MAIN) {
    await rememberHomes(homes);
    await setSetting("mainChannels", channels);
    // Untouched, it keeps following your X handle.
    if (formData.has("handle") && typed !== handleOf(s, MAIN)) await setSetting("brands", { ...s.brands, [MAIN]: { ...s.brands[MAIN], handle: typed } });
    revalidatePath("/", "layout");
    return "Saved.";
  }
  if (isConnected({ channels })) {
    const unclear = (await hasBuffer()) ? await claimMain() : null;
    if (unclear) return `Not saved. ${unclear}.`;
  }
  const main = await mainIds();
  const mine = Object.entries(channels).find(([, id]) => main.has(id));
  if (mine) return `Not saved: that ${SERVICE_NAMES[mine[0] as keyof Channels]} channel belongs to ${brandName(s, MAIN)}. Set it to "Not used" there first.`;
  const before = brandSettings(s, brand);
  const look = formData.get("look"), language = formData.get("language");
  const kind = isKind(formData.get("kind")) ? (formData.get("kind") as BrandSettings["kind"]) : before.kind;
  const looks: readonly Look[] = KINDS[kind].looks;
  // A channel is usually called by its handle, so that is what an empty field means.
  const named = (["instagram", "threads", "twitter"] as const).flatMap((k) => list.find((c) => c.id === channels[k])?.name.replace(/^@/, "") ?? []).find((n) => /^[\w.]{1,40}$/.test(n));
  const next: BrandSettings = {
    ...before,
    name: text("name", 40) || before.name,
    emoji: text("emoji", 8) || before.emoji,
    about: text("about", 400),
    kind,
    topics: lines("topics"),
    formats: formData.has("formats") ? (Object.keys(POST_FORMATS) as PostFormat[]).filter((f) => formData.getAll("formats").includes(f)) : before.formats,
    techNews: formData.get("techNews") === "on",
    language: Object.hasOwn(LANGUAGES, String(language)) ? (language as Language) : before.language,
    notes: text("notes", 1500),
    on: formData.get("on") === "on",
    postsPerDay: count("postsPerDay"),
    perDay: count("perDay"),
    times: [...new Set(String(formData.get("times") ?? "").match(/\b([01]\d|2[0-3]):[0-5]\d\b/g) ?? [])].sort().filter((t) => t >= "07:00").slice(0, 3),
    look: isLook(look) && looks.includes(look) ? look : looks.includes(before.look) ? before.look : looks[0],
    handle: typed || named || "",
    channels,
    posts: SERVICES.filter((x) => formData.getAll("posts").includes(x)),
    reels: SERVICES.filter((x) => formData.getAll("reels").includes(x)),
  };
  if (next.postsPerDay + next.perDay > 3) return "Not saved: 3 posts and reels a day is the most, together. More compete with each other and use up the free AI limits.";
  const reaches = (services: readonly (keyof Channels)[]) => services.some((x) => channels[x]);
  if (next.on) {
    if (!isConnected(next)) return "Not saved: pick at least one channel before turning on daily posting.";
    if (!next.postsPerDay && !next.perDay) return "Not saved: choose how many posts or reels a day.";
    if (next.postsPerDay && !reaches(next.posts)) return "Not saved: its posts go to no connected channel. Tick a network for posts, or set posts per day to 0.";
    if (next.perDay && !reaches(next.reels)) return "Not saved: its reels go to no connected channel. Tick a network for reels, or set reels per day to 0.";
  }
  await rememberHomes(homes);
  await setSetting("brands", { ...s.brands, [brand]: next });
  revalidatePath("/", "layout");
  return next.on ? "Saved. Daily posting starts with tomorrow's plan." : "Saved.";
}

const said = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 160);

/** Who posts through a Buffer account: these would stop working without it. */
async function usersOf(ref: string): Promise<{ names: string[]; ids: string[] }> {
  const s = await getSettings();
  const mine = (c: Channels) => Object.values(c).filter((id) => s.channelHome[id]?.ref === ref);
  const used = allBrands(s).map((b) => ({ name: brandName(s, b), ids: mine(b === MAIN ? s.mainChannels : brandSettings(s, b).channels) })).filter((x) => x.ids.length);
  return { names: used.map((x) => x.name), ids: used.flatMap((x) => x.ids) };
}

/** Connects another Buffer account. The key is tried before it is stored. */
export async function addBuffer(_: string, formData: FormData): Promise<string> {
  await guard();
  const key = String(formData.get("key") ?? "").trim(), name = String(formData.get("name") ?? "").trim().slice(0, 40);
  if (!name || !key) return "Give it a name and paste its API key.";
  if (/\s/.test(key) || key.length > 500) return "That doesn't look like an API key.";
  const all = await connections();
  if (all.some((c) => c.name.toLowerCase() === name.toLowerCase())) return "There is already a Buffer account with that name.";
  const twin = all.find((c) => c.key === key);
  if (twin) return `That key is already here, as "${twin.name}".`;
  let found: Awaited<ReturnType<typeof lookInside>>;
  try {
    found = await lookInside(key);
  } catch (e) {
    return `Not added: ${said(e)}`;
  }
  const same = (await lookAround()).find((x) => x.orgs.some((o) => found.orgs.includes(o)));
  if (same) return `That Buffer account is already here, as "${same.connection.name}".`;
  await addConnection(name, key);
  revalidatePath("/", "layout");
  return `${name} added with ${found.channels.length} channel${found.channels.length === 1 ? "" : "s"} this app can post to.`;
}

/** Renames a Buffer account, or gives it a new key. */
export async function changeBuffer(_: string, formData: FormData): Promise<string> {
  await guard();
  const ref = String(formData.get("ref")), key = String(formData.get("key") ?? "").trim(), name = String(formData.get("name") ?? "").trim().slice(0, 40);
  const all = await connections(), own = all.find((c) => c.ref === ref && c.stored);
  if (!own) return "This one is set in Vercel, so it can't be changed here.";
  if (name && all.some((c) => c.ref !== ref && c.name.toLowerCase() === name.toLowerCase())) return "There is already a Buffer account with that name.";
  if (key) {
    try {
      const { channels } = await lookInside(key);
      const { ids, names } = await usersOf(ref);
      if (ids.some((id) => !channels.some((c) => c.id === id))) return `Not changed: that key can't reach the channels ${names.join(", ")} posts to. It may be from another Buffer account.`;
    } catch (e) {
      return `Not changed: ${said(e)}`;
    }
  }
  await changeConnection(ref, { name, key });
  revalidatePath("/", "layout");
  return "Saved.";
}

export async function removeBuffer(ref: string): Promise<string> {
  await guard();
  if (!(await connections()).some((c) => c.ref === ref && c.stored)) return "This one is set in Vercel, so it can't be removed here.";
  const { names } = await usersOf(ref);
  if (names.length) return `Not removed: ${names.join(", ")} post${names.length === 1 ? "s" : ""} through it. Choose other channels there first.`;
  await dropConnection(ref);
  revalidatePath("/", "layout");
  return "Removed.";
}

export async function retryNetwork(id: number): Promise<string> {
  await guard();
  const message = await retryPublication(id);
  revalidatePath("/posts");
  return message;
}

/** Shares can't add up to more than 100%: scale them down proportionally if they do. */
function normalizeMix(mix: Settings["mix"]): Settings["mix"] {
  const total = Object.values(mix).reduce((t, v) => t + v, 0);
  if (total <= 1) return mix;
  return Object.fromEntries(Object.entries(mix).map(([k, v]) => [k, Math.round((v / total) * 100) / 100])) as Settings["mix"];
}

export async function saveStyleCard(formData: FormData) {
  await guard();
  await setSetting("styleCard", String(formData.get("styleCard") ?? ""));
  if (formData.get("markOnboarded")) await setSetting("onboarded", true);
  revalidatePath("/voice");
}

export async function addVoiceSample(formData: FormData) {
  await guard();
  const text = String(formData.get("text") ?? "").trim();
  if (!text) return;
  // Paste many samples separated by blank lines.
  const parts = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  await db().insert(schema.voiceSamples).values(parts.map((p) => ({ kind: "sample", text: p })));
  revalidatePath("/voice");
}

export async function deleteVoiceSample(id: number) {
  await guard();
  await db().delete(schema.voiceSamples).where(eq(schema.voiceSamples.id, id));
  revalidatePath("/voice");
}

export async function playground(format: string, topic: string) {
  await guard();
  const f = (FORMATS as readonly string[]).includes(format) ? (format as Format) : "take";
  return llmText({
    system: WRITER_SYSTEM,
    prompt: `${await writerContext(false)}\n\nFORMAT: ${f}: ${FORMAT_GUIDES[f]}\nTOPIC: ${topic}\n\nWrite one post. Output only the post text.`,
    temperature: 0.9,
  });
}

export async function refreshTrends() {
  await guard();
  await collectTrends(allTopics(await getSettings()));
  revalidatePath("/trends");
}

export async function profileAction(kind: "propose" | "banner" | "apply", id?: number) {
  await guard();
  if (kind === "propose") await proposeProfile();
  else if (kind === "banner") await proposeBanner();
  else if (id) {
    const msg = await applyProfileChange(id, true);
    revalidatePath("/profile");
    return msg;
  }
  revalidatePath("/profile");
}

export async function addReplyTarget(formData: FormData) {
  await guard();
  const handles = String(formData.get("handles") ?? "").split(/[\s,]+/).map((h) => h.replace(/^@/, "").trim()).filter(Boolean);
  if (handles.length) await db().insert(schema.replyTargets).values(handles.map((handle) => ({ handle }))).onConflictDoNothing();
  revalidatePath("/replies");
}

export async function toggleReplyTarget(id: number, active: boolean) {
  await guard();
  await db().update(schema.replyTargets).set({ active }).where(eq(schema.replyTargets.id, id));
  revalidatePath("/replies");
}

export async function markReply(id: number, status: "used" | "dismissed") {
  await guard();
  await db().update(schema.replySuggestions).set({ status }).where(eq(schema.replySuggestions.id, id));
  revalidatePath("/replies");
}
