export type Vec3 = [number, number, number];
export function beatFrame(beat: number, bpm: number, fps: number, offsetSeconds?: number): number;
export function samplePath(keys: { t: number; p: Vec3; v?: Vec3 }[], t: number): Vec3;
export function flight(u: number, from: Vec3, to: Vec3, opts?: { height?: number; side?: number; bounce?: number }): Vec3;
