import { AudioBufferSource, BufferTarget, canEncodeAudio, canEncodeVideo, CanvasSource, Mp4OutputFormat, Output, Quality } from "mediabunny";
const OUT_W = 720, OUT_H = 1280, FPS = 60;
import { captionChunks } from "../video/script";
import { trackOf } from "../video/tracks";
import { soundtrack, voiceTrack } from "../video/audio";
import { loadVoice, type Encode } from "./client";

const quality = new Quality({ bitrate: 8_000_000 });
export async function checkCodecs() {
  if (!await canEncodeVideo("avc", { width: OUT_W, height: OUT_H, quality }) || !await canEncodeAudio("aac"))
    throw new Error("This browser cannot encode H.264 and AAC. Try another browser or a Mac.");
}

export function browserEncoder(canvas: HTMLCanvasElement, signal: AbortSignal): Encode {
  return async (payload, progress) => {
    const { plan } = payload;
    if (plan.style !== "desk") throw new Error("Incompatible render job.");
    const { drawDesk } = await import("../../scripts/desk/live.mjs");
    const scene = plan;
    const frames = Math.round(scene.seconds * FPS);
    const captions = plan.stations.map(s => captionChunks(s.text).map(words => words.join(" ")));
    const voice = await loadVoice(payload);
    const mix = new OfflineAudioContext(2, Math.ceil(scene.seconds * 44100), 44100);
    const layer = async (bytes: Uint8Array, volume: number) => {
      const source = mix.createBufferSource(), gain = mix.createGain();
      source.buffer = await mix.decodeAudioData(new Uint8Array(bytes).buffer);
      gain.gain.value = volume;
      source.connect(gain).connect(mix.destination);
      source.start();
    };
    await layer(soundtrack(scene.stations, scene.seconds, plan.seed, scene.cues, trackOf(plan.spec.design?.track)), voice ? 0.38 : 1);
    if (voice) await layer(voiceTrack(scene.stations, scene.seconds, voice), 0.95);
    const audio = await mix.startRendering();
    canvas.width = OUT_W;
    canvas.height = OUT_H;
    const ctx = canvas.getContext("2d")!;
    const target = new BufferTarget(), output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
    const picture = new CanvasSource(canvas, { codec: "avc", quality });
    const sound = new AudioBufferSource({ codec: "aac", quality: new Quality("high") });
    output.addVideoTrack(picture, { frameRate: FPS });
    output.addAudioTrack(sound);
    let poster: Blob | null = null;

    try {
      await output.start();
      await sound.add(audio);
      for (let i = 0; i < frames; i++) {
        signal.throwIfAborted();
        const t = i / FPS;
        const index = Math.max(0, plan.stations.findLastIndex(s => t >= s.start));
        const { say } = plan.stations[index];
        const chunks = captions[index];
        const share = Math.max(0, Math.min(0.999, (t - say.start) / Math.max(.01, say.end - say.start)));
        ctx.drawImage(drawDesk(plan, t, chunks[Math.floor(share * chunks.length)]), 0, 0);
        await picture.add(i / FPS, 1 / FPS);
        if (i === Math.round(1.52 * FPS)) poster = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
        progress(Math.floor(95 * i / frames));
      }
      await output.finalize();
      if (!poster || !target.buffer) throw new Error("No video or cover produced.");
      return { video: new Blob([target.buffer], { type: "video/mp4" }), poster };
    } catch (e) {
      if (output.state !== "finalized") await output.cancel().catch(() => {});
      throw e;
    }
  };
}
