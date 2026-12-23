import { BEAT, type Station } from "./script";

const RATE = 44_100;

/**
 * An original backing track, synthesised here so there's never a copyright claim: soft kick, hats and
 * a bass line on the beat grid, a pop when each scene lands and a small chord on the ending.
 */
export function soundtrack(stations: Station[], seconds: number, seed: number): Uint8Array {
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
    for (let i = 0; i < count; i++) mix[from + i] += fn(i / RATE);
  };
  const tone = (at: number, len: number, hz: number, gain: number, decay: number) =>
    add(at, len, (t) => gain * Math.min(1, t * 200) * Math.exp(-t * decay) * (Math.sin(2 * Math.PI * hz * t) + 0.3 * Math.sin(4 * Math.PI * hz * t)));

  const root = [110, 98, 123.47, 130.81][seed % 4];
  const line = [0, 0, 3, 5, 0, 0, 7, 5].map((s) => root * 2 ** (s / 12));
  const punch = stations.at(-1)!.start;
  for (let b = 0; b * BEAT < seconds; b++) {
    const at = b * BEAT;
    // The beat drops out just before the ending so the punchline has room.
    const rest = at >= punch - BEAT && at < punch;
    if (!rest) {
      if (b % 2 === 0) add(at, 0.22, (t) => 0.5 * Math.exp(-t * 22) * Math.sin(2 * Math.PI * (48 * t + 3.2 * (1 - Math.exp(-t * 32)))));
      tone(at, 0.4, line[b % line.length], 0.13, 7);
    }
    add(at + BEAT / 2, 0.05, (t) => 0.06 * Math.exp(-t * 90) * noise());
  }
  stations.forEach((s, i) => {
    if (s.kind === "end") for (const semi of [12, 16, 19, 24]) tone(s.start, 1.6, root * 2 ** (semi / 12), 0.1, 2.6);
    else if (i) add(s.start, 0.09, (t) => 0.32 * Math.exp(-t * 45) * Math.sin(2 * Math.PI * (520 * t + 2600 * t * t)));
  });

  const fade = Math.round(0.4 * RATE);
  const out = new DataView(new ArrayBuffer(44 + n * 2));
  const str = (o: number, s: string) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF"); out.setUint32(4, 36 + n * 2, true); str(8, "WAVEfmt ");
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
  out.setUint32(24, RATE, true); out.setUint32(28, RATE * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true);
  str(36, "data"); out.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) out.setInt16(44 + i * 2, Math.tanh(mix[i] * 1.3) * Math.min(1, (n - i) / fade) * 30_000, true);
  return new Uint8Array(out.buffer);
}
