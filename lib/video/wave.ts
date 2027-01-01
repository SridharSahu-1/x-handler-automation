import type { Voice } from "./voice";
export function unpackVoice(bytes: Uint8Array, lengths: number[]): Voice {
  const { rate, pcm } = readWav(bytes);
  let at = 0;
  return { rate, lines: lengths.map((n) => pcm.slice(at, (at += n))) };
}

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
