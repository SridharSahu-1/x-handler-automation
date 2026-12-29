"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { start } from "workflow/api";
import { SESSION_COOKIE, verifySession, createSession, safeEqual } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { setSetting, getSettings, type Settings } from "@/lib/settings";
import { addContent, decide, editDraft, deletePost } from "@/lib/actions/drafts";
import { applyProfileChange, proposeProfile, proposeBanner } from "@/lib/actions/profile";
import { collectTrends } from "@/lib/trends";
import { llmText } from "@/lib/llm";
import { WRITER_SYSTEM, FORMAT_GUIDES } from "@/lib/content/prompts";
import { writerContext } from "@/lib/content/voice";
import { FORMATS, type Format } from "@/lib/settings";
import { BRAND_DEFAULTS, brandName, brandSettings, isBrand, isConnected, isSideBrand, looksOf, SERVICES, SERVICE_NAMES, type BrandSettings, type Channels } from "@/lib/brands";
import { bufferChannels, claimMain, hasBuffer, mainIds } from "@/lib/publisher/buffer";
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

export async function saveContent(brand: string, text: string) {
  await guard();
  if (!isBrand(brand)) return "Unknown account.";
  const message = await addContent(brand, text);
  revalidatePath("/drafts");
  return message;
}

export async function newDraft(topic?: string, format?: string, look?: string, brand?: string) {
  await guard();
  const run = await start(dailyPost, [{ manual: true, forceTopic: topic || undefined, format: isFormat(format) ? format : undefined, ...(isLook(look) ? { look } : {}), ...(isSideBrand(brand) ? { brand } : {}) }]);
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

/** Saves another account's channels, times and style. Says what's wrong instead of saving half of it. */
export async function saveBrand(_: string, formData: FormData): Promise<string> {
  await guard();
  const brand = formData.get("brand");
  if (!isBrand(brand)) return "Unknown account.";
  const s = await getSettings();
  let list: Awaited<ReturnType<typeof bufferChannels>>;
  try {
    list = hasBuffer(brand) ? await bufferChannels(brand) : [];
  } catch (e) {
    return `Not saved: couldn't ask Buffer (${e instanceof Error ? e.message.slice(0, 120) : e}).`;
  }
  const channels: Channels = {};
  for (const service of SERVICES) {
    const id = String(formData.get(service) ?? "");
    if (!id) continue;
    if (!list.some((c) => c.id === id && c.service === service)) return `Not saved: that ${SERVICE_NAMES[service]} channel isn't connected in Buffer any more. Reload this page.`;
    channels[service] = id;
  }
  if (!isSideBrand(brand)) {
    const theirs = Object.values(s.brands).flatMap((b) => Object.values(b?.channels ?? {}));
    if (Object.values(channels).some((id) => theirs.includes(id))) return "Not saved: another account already uses that channel.";
    await setSetting("mainChannels", channels);
    revalidatePath("/accounts");
    return "Saved.";
  }
  if (isConnected({ ...BRAND_DEFAULTS, channels })) {
    const unclear = hasBuffer() ? await claimMain() : null;
    if (unclear) return `Not saved. ${unclear}.`;
  }
  const main = await mainIds();
  const mine = Object.entries(channels).find(([, id]) => main.has(id));
  if (mine) return `Not saved: that ${SERVICE_NAMES[mine[0] as keyof Channels]} channel belongs to ${brandName("tech")}.`;
  const look = formData.get("look");
  const next: BrandSettings = {
    ...brandSettings(s, brand),
    on: formData.get("on") === "on",
    perDay: Math.min(3, Math.max(1, Math.floor(Number(formData.get("perDay"))) || 3)),
    times: [...new Set(String(formData.get("times") ?? "").match(/\b([01]\d|2[0-3]):[0-5]\d\b/g) ?? [])].sort().filter((t) => t >= "07:00").slice(0, 3),
    ...(isLook(look) && looksOf(brand).includes(look) ? { look } : {}),
    handle: String(formData.get("handle") ?? "").trim().replace(/^@/, "").slice(0, 40),
    channels,
  };
  if (next.on && !isConnected(next)) return "Not saved: pick at least one channel before turning on daily reels.";
  await setSetting("brands", { ...s.brands, [brand]: next });
  revalidatePath("/", "layout");
  return next.on ? "Saved. Daily reels start with tomorrow's plan." : "Saved.";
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
  await collectTrends((await getSettings()).pillars);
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
