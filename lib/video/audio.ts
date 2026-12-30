import type { Station } from "./script";
import { trackOf, type Track } from "./tracks";
import type { Voice } from "./voice";

const RATE = 44_100;

/**
 * An original backing track, synthesised here so there's never a copyright claim: warm pads, a soft
 * plucked melody with echo, a light pulse, a whoosh into each scene and a lift on the ending. `cues` are the small
 * sounds of what happens on screen: a card landing, a key press, a marker, good or bad news.
 */
export type Cue = { at: number; sound: "pop" | "ding" | "key" | "swipe" | "good" | "bad" | "hop" | "knock" };

export function soundtrack(stations: Station[], seconds: number, seed: number, cues: Cue[] = [], track: Track = trackOf(undefined)): Uint8Array {
  const BEAT = 60 / track.bpm;
  const n = Math.ceil(seconds * RATE);
  const mix = new Float32Array(n);
  let rnd = (seed * 2654435761) >>> 0 || 1;
  const noise = () => {
    rnd ^= rnd << 13; rnd ^= rnd >>> 17; rnd ^= rnd << 5;
    return (rnd >>> 0) / 2 ** 31 - 1;
  };
  const add = (at: number, len: number, fn: (t: number) => number) => {
    const from = Math.round(at * RATE);
    const count = Math.min(Math.round(len * RATE), n - from);
    for (let i = Math.max(0, -from); i < count; i++) mix[from + i] += fn(i / RATE);
  };
  const TAU = 2 * Math.PI;
  // The same few notes repeat all through the track: each is synthesised once.
  const notes = new Map<string, Float32Array>();
  const note = (key: string, len: number, fn: (t: number) => number) => {
    let buf = notes.get(key);
    if (!buf) {
      buf = new Float32Array(Math.round(len * RATE));
      for (let i = 0; i < buf.length; i++) buf[i] = fn(i / RATE);
      notes.set(key, buf);
    }
    return buf;
  };
  const lay = (at: number, buf: Float32Array, gain: number) => {
    const from = Math.round(at * RATE);
    for (let i = 0; i < buf.length && from + i < n; i++) mix[from + i] += buf[i] * gain;
  };
  const pad = (at: number, len: number, hz: number, gain: number) =>
    lay(at, note(`pad ${hz} ${len}`, len, (t) => Math.min(1, t / 0.5) * Math.min(1, (len - t) / 0.5) * (Math.sin(TAU * hz * t) + Math.sin(TAU * hz * 1.004 * t) + 0.25 * Math.sin(TAU * hz * 2 * t))), gain);
  const pluck = (at: number, hz: number, gain: number) => {
    const buf = note(`pluck ${hz}`, 0.9, (t) => Math.min(1, t * 400) * LEADS[track.lead](t, TAU * hz));
    // Two echoes, each softer: space without a reverb.
    for (const [delay, g] of [[0, 1], [BEAT * 0.75, 0.35], [BEAT * 1.5, 0.14]]) {
      lay(at + delay, buf, gain * g);
    }
  };

  const root = [130.81, 146.83, 116.54, 123.47][seed % 4];
  const hz = (semi: number) => root * 2 ** (semi / 12);
  const punch = stations.at(-1)!.start;
  for (let b = 0; b * BEAT < seconds; b++) {
    const at = b * BEAT;
    const chord = track.chords[Math.floor(b / 4) % track.chords.length];
    if (b % 4 === 0) {
      chord.forEach((s) => pad(at, Math.min(4 * BEAT + 0.4, seconds - at), hz(s), 0.045));
      pad(at, Math.min(4 * BEAT + 0.4, seconds - at), hz(chord[0] - 12), 0.07);
    }
    // Everything rhythmic drops out just before the ending, so the punchline has room.
    if (at >= punch - 2 * BEAT && at < punch) continue;
    const bar = b % 4;
    if (track.kick.includes(bar)) add(at, 0.3, (t) => 0.3 * Math.exp(-t * 16) * Math.sin(TAU * (46 * t + 2 * (1 - Math.exp(-t * 28)))));
    // A hand drum: a low note that bends up, and a dry high one between beats.
    if (track.drum) {
      if (bar === 0 || bar === 2) add(at, 0.4, (t) => 0.2 * Math.min(1, t * 300) * Math.exp(-t * 9) * Math.sin(TAU * (78 * t + 30 * t * t)));
      for (const d of bar === 1 ? [0, 0.5] : bar === 3 ? [0, 0.5, 0.75] : [0.5]) add(at + d * BEAT, 0.12, (t) => 0.09 * Math.exp(-t * 42) * (Math.sin(TAU * 330 * t) + 0.5 * Math.sin(TAU * 540 * t)));
    }
    if (track.clap && bar % 2 === 1) add(at, 0.14, (t) => 0.06 * Math.exp(-t * 30) * noise());
    for (const d of track.hats) add(at + d * BEAT, 0.06, (t) => 0.02 * Math.min(1, t * 200) * Math.exp(-t * 60) * noise());
    if (track.bass) for (const d of [0, 0.5]) add(at + d * BEAT, BEAT * 0.45, (t) => 0.09 * Math.min(1, t * 200) * Math.exp(-t * 5) * Math.tanh(2 * Math.sin(TAU * hz(chord[0] - 12) * t)));
    const semi = track.melody[(b + (seed % 3)) % track.melody.length];
    if (semi !== null) pluck(at, hz(semi + (track === trackOf(undefined) && chord[0] === -7 && bar === 3 ? 2 : 0)), 0.075);
  }
  let low = 0;
  stations.forEach((s, i) => {
    if (i) add(s.start - 0.4, 0.6, (t) => {
      low += (0.04 + 0.22 * Math.min(1, t / 0.4)) * (noise() - low);
      return 0.16 * low * (t < 0.4 ? (t / 0.4) ** 2 : Math.max(0, 1 - (t - 0.4) / 0.2));
    });
    if (s.kind === "end") track.ending.forEach((semi, k) => pluck(s.start + k * 0.06, hz(semi), 0.11));
  });

  const root2 = root * 4; // effects are in the music's own key
  for (const { at, sound } of cues) {
    if (sound === "pop") add(at, 0.12, (t) => 0.16 * Math.min(1, t * 500) * Math.exp(-t * 38) * Math.sin(TAU * (420 * t + 9 * (1 - Math.exp(-t * 40)))));
    else if (sound === "hop") add(at, 0.16, (t) => 0.13 * Math.min(1, t * 300) * Math.exp(-t * 26) * Math.sin(TAU * (150 * t + 3 * (1 - Math.exp(-t * 30)))));
    else if (sound === "knock") add(at, 0.18, (t) => 0.5 * Math.min(1, t * 900) * Math.exp(-t * 34) * (Math.sin(TAU * 170 * t) + 0.5 * Math.sin(TAU * 390 * t) + 0.25 * noise()));
    else if (sound === "key") add(at, 0.03, (t) => 0.07 * Math.exp(-t * 190) * noise());
    else if (sound === "swipe") add(at, 0.3, (t) => 0.035 * Math.sin((Math.PI * t) / 0.3) ** 2 * noise());
    else if (sound === "ding") [0, 0.09].forEach((d, k) => add(at + d, 0.5, (t) => 0.07 * Math.min(1, t * 400) * Math.exp(-t * 9) * Math.sin(TAU * root2 * (k ? 2 : 1.5) * t)));
    else if (sound === "good") [1, 1.25, 1.5, 2].forEach((m, k) => add(at + k * 0.055, 0.6, (t) => 0.06 * Math.min(1, t * 400) * Math.exp(-t * 7) * Math.sin(TAU * root2 * m * t)));
    else [1, 0.84].forEach((m, k) => add(at + k * 0.14, 0.32, (t) => 0.1 * Math.min(1, t * 200) * Math.exp(-t * 9) * Math.tanh(2 * Math.sin((TAU * root2 * m * t) / 4))));
  }

  const fade = Math.round(0.8 * RATE);
  for (let i = 0; i < n; i++) mix[i] = Math.tanh(mix[i] * 1.4) * Math.min(1, (n - i) / fade);
  return wav(mix, RATE);
}

const LEADS: Record<Track["lead"], (t: number, w: number) => number> = {
  pluck: (t, w) => Math.exp(-t * 6) * (Math.sin(w * t) + 0.35 * Math.exp(-t * 10) * Math.sin(w * 3 * t)),
  bell: (t, w) => Math.exp(-t * 3.5) * (0.8 * Math.sin(w * t) + 0.35 * Math.exp(-t * 5) * Math.sin(w * 2.76 * t)),
  marimba: (t, w) => Math.exp(-t * 11) * (1.2 * Math.sin(w * t) + 0.4 * Math.exp(-t * 30) * Math.sin(w * 4 * t)),
  square: (t, w) => Math.exp(-t * 9) * 0.5 * Math.tanh(3 * Math.sin(w * t)),
  strings: (t, w) => Math.exp(-t * 4) * 0.45 * (Math.sin(w * t) + 0.5 * Math.sin(w * 2 * t) + 0.33 * Math.sin(w * 3 * t) + 0.25 * Math.sin(w * 4 * t)),
};

/** Average level of the parts where someone is speaking. */
function loudness(clip: Float32Array): number {
  let sum = 0, n = 0;
  for (const x of clip) if (Math.abs(x) > 0.02) { sum += x * x; n++; }
  return n ? Math.sqrt(sum / n) : 0;
}

/** The voice clips laid at the moment each scene says its line, as one track. */
export function voiceTrack(stations: Station[], seconds: number, voice: Voice): Uint8Array {
  const out = new Float32Array(Math.ceil(seconds * voice.rate));
  const edge = Math.round(0.008 * voice.rate); // 8 ms fades: cuts never click
  // The model drifts louder and softer between lines: each is brought to the loudness of the middle one.
  const levels = voice.lines.map(loudness);
  const middle = [...levels].sort((a, b) => a - b)[levels.length >> 1];
  voice.lines.forEach((clip, i) => {
    const gain = levels[i] ? Math.min(2, Math.max(0.5, middle / levels[i])) : 1;
    const from = Math.round(stations[i].say.start * voice.rate);
    for (let k = 0; k < clip.length && from + k < out.length; k++) out[from + k] += gain * clip[k] * Math.min(1, k / edge, (clip.length - 1 - k) / edge);
  });
  return wav(out, voice.rate);
}

export function wav(samples: Float32Array, rate: number): Uint8Array {
  const n = samples.length;
  const out = new DataView(new ArrayBuffer(44 + n * 2));
  const str = (o: number, s: string) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF"); out.setUint32(4, 36 + n * 2, true); str(8, "WAVEfmt ");
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
  out.setUint32(24, rate, true); out.setUint32(28, rate * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true);
  str(36, "data"); out.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32_000, true);
  return new Uint8Array(out.buffer);
}
