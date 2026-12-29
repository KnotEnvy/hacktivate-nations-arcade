const PITCH: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

const QUALITY: Record<string, number[]> = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  '5': [0, 7, 12],
  '6': [0, 4, 7, 9],
  m6: [0, 3, 7, 9],
  '7': [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  sus4: [0, 5, 7],
  sus2: [0, 2, 7],
  dim: [0, 3, 6],
};

export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
} as const;

export function pitchClass(name: string): number {
  const base = PITCH[name[0]];
  if (base === undefined) throw new Error(`Unknown pitch "${name}"`);
  const accidental = name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0;
  return (base + accidental + 12) % 12;
}

/** "C4" is MIDI 60. */
export function midiOf(note: string): number {
  const match = /^([A-G])([#b]?)(\d)$/.exec(note);
  if (!match) throw new Error(`Unknown note "${note}"`);
  const [, letter, accidental, octave] = match;
  const shift = accidental === '#' ? 1 : accidental === 'b' ? -1 : 0;
  return 12 * (Number(octave) + 1) + PITCH[letter] + shift;
}

export const frequencyOf = (midi: number): number =>
  440 * Math.pow(2, (midi - 69) / 12);

export interface Chord {
  name: string;
  /** Pitch class of the root. */
  root: number;
  /** Semitones above the root. */
  intervals: number[];
}

export function parseChord(name: string): Chord {
  const match = /^([A-G][#b]?)(.*)$/.exec(name);
  const intervals = match ? QUALITY[match[2]] : undefined;
  if (!match || !intervals) throw new Error(`Unknown chord "${name}"`);
  return { name, root: pitchClass(match[1]), intervals };
}

/** The chord's notes stacked upward from the first root at or above `floor`. */
export function chordTones(chord: Chord, floor: number): number[] {
  const root = floor + ((chord.root - (floor % 12) + 12) % 12);
  return chord.intervals.map(i => root + i);
}

export interface Token {
  /** MIDI note, or null for a rest. */
  midi: number | null;
  steps: number;
  accent: boolean;
  slide: boolean;
  tie: boolean;
}

export function parseBar(bar: string): Token[] {
  return bar
    .trim()
    .split(/\s+/)
    .map(word => {
      const match = /^([A-G][#b]?\d|r|\+):(\d+)([!~]*)$/.exec(word);
      if (!match) throw new Error(`Bad note "${word}" in "${bar}"`);
      const [, pitch, steps, flags] = match;
      return {
        midi: pitch === 'r' || pitch === '+' ? null : midiOf(pitch),
        steps: Number(steps),
        accent: flags.includes('!'),
        slide: flags.includes('~'),
        tie: pitch === '+',
      };
    });
}
