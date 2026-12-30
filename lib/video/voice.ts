import { createGoogleGenerativeAI, type GoogleSpeechModelOptions } from "@ai-sdk/google";
import { generateSpeech } from "ai";
import type { ReelSpec } from "../db/schema";
import { optionalEnv } from "../env";
import { z } from "zod";
import { cooldownFor, llmObject } from "../llm";
import { isMock } from "../llm/mock";
import { log } from "../log";
import { wav } from "./audio";
import { spokenLines, type SpokenLine } from "./script";

/** One clip per spoken line, in script order. */
export type Voice = { rate: number; lines: Float32Array[]; /** The words as they were read, Hindi in Hindi script. */ said?: string[] };

/**
 * Free tiers allow only a few requests a day per model, so a whole reel is one request, and the
 * second model is extra daily quota as well as a backup.
 */
const DEFAULT_MODELS = "gemini-3.8-flash-tts,gemini-3.8-flash-lite-tts";
const VOICES = { female: "Sulafat", male: "Achird" } as const;
const TIMEOUT_MS = 60_000;
/** No new take is started after this long: the whole step has 5 minutes. */
const TAKES_MS = 120_000;
const GOOD_TAKE = 7;

const styleFor = (l: SpokenLine) =>
  `${l.who ? `Playing ${l.who}. ` : ""}${l.mood ? `${l.mood}. ` : ""}A real person from India talking to a friend, natural Indian accent, conversational and expressive, brisk pace. Hindi words sound like everyday Hindi, English words like an Indian says them. Not an announcer.`;

/** A voice as one file plus the length of each line, so it can be recorded in one step and used in the next. */
export function packVoice(v: Voice): { bytes: Uint8Array; lengths: number[] } {
  const all = new Float32Array(v.lines.reduce((n, l) => n + l.length, 0));
  let at = 0;
  for (const l of v.lines) { all.set(l, at); at += l.length; }
  return { bytes: wav(all, v.rate), lengths: v.lines.map((l) => l.length) };
}
export function unpackVoice(bytes: Uint8Array, lengths: number[]): Voice {
  const { rate, pcm } = readWav(bytes);
  let at = 0;
  return { rate, lines: lengths.map((n) => pcm.slice(at, (at += n))) };
}

const DEVANAGARI = /[\u0900-\u097f]/;

/**
 * The lines as a voice should read them: Hindi words in Hindi script, amounts in words. Written in Roman letters,
 * "main" and "to" are English words to the model, and it guesses differently every time.
 */
export async function forTheEar(lines: string[]): Promise<string[]> {
  try {
    const { spoken } = await llmObject({
      temperature: 0,
      schema: z.object({ spoken: z.array(z.string()).describe("one per line, same order") }),
      system: "You prepare Hinglish scripts for a text-to-speech voice. You never translate, add or drop a word.",
      prompt: `Rewrite each line exactly as it is said: every Hindi word in Devanagari with its correct spelling (zaroorat → ज़रूरत), every English word left in English letters, numbers, amounts and symbols written out as an Indian would say them (₹2,000 → दो हज़ार रुपये, 40% → 40 percent). Abbreviations said letter by letter get spaces (UPI → U P I). A line that is all English stays as it is. Keep the punctuation.\n\n${lines.map((l, i) => `${i + 1}. ${l}`).join("\n")}`,
    });
    const clean = spoken.map((l) => l.replace(/^\d+\.\s*/, "").trim());
    const words = (l: string) => l.split(/\s+/).length;
    // Far more or fewer words means it was translated or cut, not transcribed.
    if (clean.length === lines.length && clean.every((l, i) => l && words(l) >= words(lines[i]) * 0.6 && words(l) <= words(lines[i]) * 2 + 6)) return clean;
    throw new Error("the lines came back changed");
  } catch (e) {
    await log("voice", `reading the script as written: ${(e instanceof Error ? e.message : String(e)).slice(0, 200)}`, { level: "warn" });
    return lines;
  }
}

/** A model listens to the take, like a sound engineer would. Null when nobody could listen. */
async function rate(take: { rate: number; pcm: Float32Array }, script: string[]): Promise<{ score: number; notes: string } | null> {
  try {
    return await llmObject({
      temperature: 0,
      files: [{ data: wav(take.pcm, take.rate), mediaType: "audio/wav" }],
      schema: z.object({ notes: z.string().describe("the worst problem you hear, short"), score: z.number().min(0).max(10).describe("10 = a real person from India telling a friend; 7 = good enough to publish; 4 = robotic, flat, rushed, or several words said wrong; 0 = noise, wrong words or missing lines") }),
      system: "You are a strict sound engineer for Hindi and Hinglish videos. Judge only what you hear.",
      prompt: `Listen to this voice-over. It should say:\n${script.join("\n")}\n\nJudge pronunciation of the Hindi and English words, natural rhythm and feeling, missing or repeated words, and any noise or change of voice in the middle of a line.`,
    });
  } catch {
    return null;
  }
}

/** Speaks the script and keeps the best take, or returns null (the reel then has music only). A missing voice never costs you the reel. */
export async function speak(spec: ReelSpec): Promise<Voice | null> {
  const apiKey = optionalEnv("GOOGLE_GENERATIVE_AI_API_KEY");
  if (isMock() || !apiKey) return null;
  const written = spokenLines(spec);
  const said = await forTheEar(written.map((l) => l.text));
  const lines = written.map((l, i) => ({ ...l, text: said[i] }));
  const google = createGoogleGenerativeAI({ apiKey });
  const names = spec.design?.voices ?? VOICES;
  const speakers = [...new Set(lines.map((l) => l.voice))];
  const models = (optionalEnv("GEMINI_TTS_MODEL") ?? DEFAULT_MODELS).split(",").map((x) => x.trim()).filter(Boolean);
  // The best model gets a second try before the lighter one is used: it's where the good takes come from.
  const takes = [models[0], ...models];
  const spent = new Set<string>();
  const started = Date.now();
  let best: { voice: Voice; score: number } | null = null;
  for (const id of takes) {
    if (spent.has(id) || (Date.now() - started > TAKES_MS && (best || id === models[0]))) continue;
    try {
      const { audio } = await generateSpeech({
        model: google.speech(id),
        maxRetries: 0,
        abortSignal: AbortSignal.timeout(TIMEOUT_MS),
        ...(speakers.length > 1
          ? {
              text: "",
              providerOptions: {
                google: {
                  multiSpeakerVoiceConfig: { speakerVoiceConfigs: speakers.map((x) => ({ speaker: x, voiceConfig: { prebuiltVoiceConfig: { voiceName: names[x] } } })) },
                  turns: lines.map((l) => ({ text: `${l.text} <short pause>`, speechMetadata: { speaker: l.voice, style: styleFor(l) } })),
                } satisfies GoogleSpeechModelOptions,
              },
            }
          : { text: lines.map((l) => l.text).join(" <short pause>\n"), voice: names[speakers[0]], instructions: styleFor({ ...lines[0], who: undefined, mood: "Telling a short story with changing energy" }) }),
      });
      const take = readWav(audio.uint8Array);
      const cut = splitLines(take.pcm, take.rate, written.map((l) => l.text));
      if (!cut) throw new Error(`audio doesn't match the script (${(take.pcm.length / take.rate).toFixed(1)}s for ${lines.length} lines)`);
      const heard = await rate(take, said);
      const score = heard?.score ?? GOOD_TAKE;
      await log("voice", `${id}: ${(take.pcm.length / take.rate).toFixed(1)}s for ${lines.length} lines, ${heard ? `${heard.score}/10 (${heard.notes.slice(0, 160)})` : "not rated"}${said.some((l) => DEVANAGARI.test(l)) ? "" : ", no Hindi script"}`);
      if (!best || score > best.score) best = { voice: { rate: take.rate, lines: cut, said }, score };
      if (score >= GOOD_TAKE) break;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const pause = cooldownFor(msg);
      if (pause) spent.add(id);
      await log("voice", `${id} failed${pause ? " (free limit reached or busy)" : ""}: ${msg.slice(0, 300)}`, { level: "warn" });
    }
  }
  return best?.voice ?? null;
}

/** 16-bit PCM WAV → mono samples in -1..1. */
export function readWav(bytes: Uint8Array): { rate: number; pcm: Float32Array } {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o: number) => String.fromCharCode(...bytes.subarray(o, o + 4));
  if (bytes.length < 44 || tag(0) !== "RIFF" || tag(8) !== "WAVE") throw new Error("voice model didn't return a WAV file");
  let rate = 0, channels = 1, bits = 16;
  for (let o = 12; o + 8 <= bytes.length; ) {
    // Streamed WAVs carry a placeholder size: never trust it past the end of the file.
    const size = Math.min(v.getUint32(o + 4, true), bytes.length - o - 8);
    if (tag(o) === "fmt ") {
      channels = v.getUint16(o + 10, true); rate = v.getUint32(o + 12, true); bits = v.getUint16(o + 22, true);
    } else if (tag(o) === "data") {
      if (bits !== 16 || !rate) throw new Error(`unsupported WAV (${bits}-bit, ${rate} Hz)`);
      const pcm = new Float32Array(Math.floor(size / 2 / channels));
      for (let i = 0; i < pcm.length; i++) pcm[i] = v.getInt16(o + 8 + i * 2 * channels, true) / 32768;
      return { rate, pcm };
    }
    o += 8 + size + (size % 2);
  }
  throw new Error("WAV has no audio data");
}

const HOP = 0.02;

/** Loudness every 20 ms, against the clip's own loud parts. */
export function envelope(pcm: Float32Array, rate: number, hop = HOP): Float32Array {
  const n = Math.round(rate * hop);
  const out = new Float32Array(Math.ceil(pcm.length / n));
  for (let i = 0; i < out.length; i++) {
    let sum = 0;
    const end = Math.min(pcm.length, (i + 1) * n);
    for (let k = i * n; k < end; k++) sum += pcm[k] * pcm[k];
    out[i] = Math.sqrt(sum / Math.max(1, end - i * n));
  }
  const loud = [...out].sort((a, b) => a - b)[Math.floor(out.length * 0.95)] || 1;
  return out.map((x) => Math.min(1, x / loud));
}

/**
 * Cuts one recording into its lines. The model gives no timings, so each cut goes in a pause:
 * the set of pauses that are long and close to where each line should end, judged by its length.
 */
export function splitLines(pcm: Float32Array, rate: number, texts: string[]): Float32Array[] | null {
  const env = envelope(pcm, rate);
  const QUIET = 0.06;
  let a = 0, b = env.length - 1;
  while (a < b && env[a] < QUIET) a++;
  while (b > a && env[b] < QUIET) b--;
  const spoken = (b - a) * HOP;
  const letters = texts.map((t) => t.replace(/[^\p{L}\p{N}]/gu, "").length + 2);
  const total = letters.reduce((x, y) => x + y, 0);
  // Speech runs at roughly 8-25 letters a second: anything far outside isn't this script.
  if (spoken < total / 32 || spoken > total / 4 + texts.length * 1.5) return null;
  const gaps: { from: number; to: number }[] = [];
  for (let i = a; i <= b; i++) {
    if (env[i] >= QUIET) continue;
    const from = i;
    while (i <= b && env[i] < QUIET) i++;
    if ((i - from) * HOP >= 0.08) gaps.push({ from, to: i });
  }
  const cuts = texts.length - 1;
  if (gaps.length < cuts) return null;
  let sum = 0;
  const expected = letters.slice(0, cuts).map((l) => a + ((sum += l) / total) * (b - a));
  // best[g] = lowest cost of placing the cuts so far with the latest one in gap g.
  const cost = (c: number, g: number) => Math.abs((gaps[g].from + gaps[g].to) / 2 - expected[c]) * HOP - 2.5 * Math.min(0.8, (gaps[g].to - gaps[g].from) * HOP);
  let best = gaps.map((_, g) => ({ c: cost(0, g), path: [g] }));
  for (let c = 1; c < cuts; c++) {
    best = gaps.map((_, g) => {
      let prev: { c: number; path: number[] } | null = null;
      for (let p = 0; p < g; p++) if (Number.isFinite(best[p].c) && (!prev || best[p].c < prev.c)) prev = best[p];
      return prev ? { c: prev.c + cost(c, g), path: [...prev.path, g] } : { c: Infinity, path: [] };
    });
  }
  const path = cuts ? best.reduce((x, y) => (y.c < x.c ? y : x)).path : [];
  const pad = 2; // keep 40 ms of breath around each line, so nothing sounds clipped
  const at = (frame: number) => Math.round(Math.max(0, frame) * HOP * rate);
  return texts.map((_, i) => pcm.slice(at((i ? gaps[path[i - 1]].to : a) - pad), at((i < cuts ? gaps[path[i]].from : b + 1) + pad)));
}
