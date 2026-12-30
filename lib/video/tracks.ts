/** The backing tracks, all synthesised in audio.ts. Tempos are ones where a beat is a whole number of frames at 30 fps. */
export type Track = {
  bpm: 90 | 100 | 120 | 150; lead: "pluck" | "bell" | "marimba" | "square" | "strings";
  /** Semitones from the root; one chord a bar. */ chords: number[][]; /** One note a beat; null rests. */ melody: (number | null)[]; ending: number[];
  /** Beats of the bar with a kick. */ kick: number[]; /** Where in each beat a hi-hat ticks. */ hats: number[];
  drum?: boolean; clap?: boolean; bass?: boolean;
};
const MAJOR = [12, 16, 19, 24, 28], MINOR = [12, 15, 19, 24, 27];

export const TRACKS = {
  bounce: { bpm: 120, lead: "pluck", chords: [[0, 7, 16], [-3, 4, 12], [-7, 0, 9], [-5, 2, 11]], melody: [12, 19, 16, 23, 19, 16, 24, 19], ending: MAJOR, kick: [0, 2], hats: [0.5] },
  bazaar: { bpm: 100, lead: "marimba", chords: [[0, 7, 12], [0, 7, 12], [-2, 5, 10], [0, 7, 12]], melody: [12, 13, 16, 17, 19, 17, 16, 13], ending: [12, 13, 16, 19, 24], kick: [], hats: [], drum: true },
  suspense: { bpm: 90, lead: "bell", chords: [[0, 7, 15], [0, 7, 15], [-4, 3, 12], [-1, 6, 11]], melody: [24, null, 27, null, 26, null, null, 23], ending: MINOR, kick: [0], hats: [0, 0.5] },
  chase: { bpm: 150, lead: "square", chords: [[0, 7, 15], [-4, 3, 12], [-2, 5, 10], [-5, 2, 11]], melody: [12, 15, 19, 15, 22, 19, 15, 19], ending: MINOR, kick: [0, 1, 2, 3], hats: [0.5], bass: true },
  warm: { bpm: 90, lead: "bell", chords: [[0, 7, 16], [5, 12, 21], [-3, 4, 12], [-5, 2, 11]], melody: [16, null, 19, 24, null, 23, 19, null], ending: MAJOR, kick: [0], hats: [] },
  proud: { bpm: 120, lead: "strings", chords: [[0, 7, 16], [-5, 2, 11], [-3, 4, 12], [5, 12, 21]], melody: [12, 12, 19, null, 16, 19, 24, null], ending: MAJOR, kick: [0, 2], hats: [0.5], clap: true },
  sneaky: { bpm: 100, lead: "marimba", chords: [[0, 7, 15], [5, 12, 20], [0, 7, 15], [-5, 2, 11]], melody: [0, null, 3, 5, 6, 5, 3, null], ending: MINOR, kick: [0], hats: [0.5], bass: true },
  party: { bpm: 120, lead: "square", chords: [[0, 7, 16], [5, 12, 21], [-5, 2, 11], [-3, 4, 12]], melody: [12, 16, 19, 16, 21, 19, 16, 14], ending: MAJOR, kick: [0, 1, 2, 3], hats: [0.5], clap: true, bass: true },
} satisfies Record<string, Track>;

export const trackOf = (name: string | undefined): Track => (name && Object.hasOwn(TRACKS, name) ? TRACKS[name as keyof typeof TRACKS] : TRACKS.bounce);
