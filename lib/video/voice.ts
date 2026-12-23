import { createGoogleGenerativeAI, type GoogleSpeechModelOptions } from "@ai-sdk/google";
import { generateSpeech } from "ai";
import type { ReelSpec } from "../db/schema";
import { optionalEnv } from "../env";
import { cooldownFor } from "../llm";
import { isMock } from "../llm/mock";
import { log } from "../log";
import { spokenLines, type SpokenLine } from "./script";

/** One clip per spoken line, in script order. */
export type Voice = { rate: number; lines: Float32Array[] };

/**
 * Free tiers allow only a few requests a day per model, so a whole reel is one request, and the
 * second model is extra daily quota as well as a backup.
 */
const DEFAULT_MODELS = "gemini-3.8-flash-tts,gemini-3.8-flash-lite-tts";
const VOICES = { female: "Sulafat", male: "Achird" } as const;
const TIMEOUT_MS = 60_000;

const styleFor = (l: SpokenLine) =>
  `${l.who ? `Playing ${l.who}. ` : ""}${l.mood ? `${l.mood}. ` : ""}A real person from India talking to a friend, natural Indian accent, conversational and expressive, brisk pace. Romanised Hindi words are pronounced as everyday spoken Hindi, never read like English. Not an announcer.`;

/** Speaks the script, or returns null (the reel then has music only). A missing voice never costs you the reel. */
export async function speak(spec: ReelSpec): Promise<Voice | null> {
  const apiKey = optionalEnv("GOOGLE_GENERATIVE_AI_API_KEY");
  if (isMock() || !apiKey) return null;
  const lines = spokenLines(spec);
  const google = createGoogleGenerativeAI({ apiKey });
  const speakers = [...new Set(lines.map((l) => l.voice))];
  for (const id of (optionalEnv("GEMINI_TTS_MODEL") ?? DEFAULT_MODELS).split(",").map((s) => s.trim()).filter(Boolean)) {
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
                  multiSpeakerVoiceConfig: { speakerVoiceConfigs: speakers.map((s) => ({ speaker: s, voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICES[s] } } })) },
                  turns: lines.map((l) => ({ text: `${l.text} <short pause>`, speechMetadata: { speaker: l.voice, style: styleFor(l) } })),
                } satisfies GoogleSpeechModelOptions,
              },
            }
          : { text: lines.map((l) => l.text).join(" <short pause>\n"), voice: VOICES[speakers[0]], instructions: styleFor({ ...lines[0], who: undefined, mood: "Telling a short story with changing energy" }) }),
      });
      const { rate, pcm } = readWav(audio.uint8Array);
      const cut = splitLines(pcm, rate, lines.map((l) => l.text));
      if (!cut) throw new Error(`audio doesn't match the script (${(pcm.length / rate).toFixed(1)}s for ${lines.length} lines)`);
      await log("voice", `${id}: ${(pcm.length / rate).toFixed(1)}s for ${lines.length} lines`);
      return { rate, lines: cut };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await log("voice", `${id} failed${cooldownFor(msg) ? " (free limit reached or busy)" : ""}: ${msg.slice(0, 300)}`, { level: "warn" });
    }
  }
  return null;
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
