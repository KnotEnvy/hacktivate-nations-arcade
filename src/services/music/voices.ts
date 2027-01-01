// The band: every instrument and drum the scores can call for.

import type { DrumShape, EnsembleShape, KeyedShape, PluckShape, StruckShape } from './dsp';

interface Common {
  /** Seconds a note takes to die once it is let go. */
  release: number;
  /** Evens the instruments out against each other, in decibels. */
  trim?: number;
}

export interface OscillatorVoice extends Common {
  kind: 'osc';
  /** Loudness of each harmonic, first upward. */
  harmonics: readonly number[];
  attack: number;
  decay: number;
  sustain: number;
  /** Low-pass: resting cutoff as a multiple of the note, and where it starts. */
  filter?: { open: number; from?: number; settle?: number; q?: number };
  /** Hz and cents. */
  vibrato?: readonly [number, number];
  /** Seconds to slide from the note before. */
  glide?: number;
  /** Starts this many semitones away and arrives in so many seconds. */
  scoop?: readonly [semitones: number, seconds: number];
}

export type Voice =
  | OscillatorVoice
  | (Common & { kind: 'pluck'; shape: PluckShape })
  | (Common & { kind: 'struck'; shape: StruckShape })
  | (Common & { kind: 'keyed'; shape: KeyedShape })
  | (Common & {
      kind: 'ensemble';
      shape: EnsembleShape;
      attack: number;
      vibrato?: readonly [number, number];
    });

/** A pulse wave of the given width. */
const pulse = (width: number, count = 24): number[] =>
  Array.from({ length: count }, (_, i) => Math.abs(Math.sin(Math.PI * (i + 1) * width)) / (i + 1));
const saw = (count = 28, tilt = 1): number[] =>
  Array.from({ length: count }, (_, i) => 1 / Math.pow(i + 1, tilt));
/** A resonance around `hz`, as the mouth or a box gives. */
const near = (hz: number, centre: number, width: number): number =>
  Math.exp(-Math.pow((hz - centre) / width, 2));

export const VOICES = {
  // ---- basses
  upright: { kind: 'pluck', release: 0.12, trim: 1, shape: { ring: 1.1, bright: 0.28, pick: 0.3, body: 1.3 } },
  fingerBass: { kind: 'pluck', release: 0.08, shape: { ring: 1.8, bright: 0.45, pick: 0.25, body: 0.9 } },
  slapBass: { kind: 'keyed', release: 0.05, shape: { ratio: 1, index: 3.2, mellow: 0.09, ring: 1.3 } },
  subBass: {
    kind: 'osc', release: 0.08, attack: 0.008, decay: 0.2, sustain: 0.8,
    harmonics: [1, 0.32, 0.16, 0.07, 0.03],
  },
  synthBass: {
    kind: 'osc', release: 0.05, attack: 0.004, decay: 0.12, sustain: 0.6,
    harmonics: saw(24), filter: { open: 5, from: 16, settle: 0.09, q: 3 },
  },
  reese: {
    kind: 'ensemble', release: 0.1, attack: 0.012,
    shape: { spread: 22, harmonic: (h, hz) => (1 / h) * Math.exp(-hz / 520) },
  },
  tuba: {
    kind: 'osc', release: 0.06, attack: 0.022, decay: 0.12, sustain: 0.7,
    harmonics: [1, 0.72, 0.5, 0.34, 0.2, 0.12, 0.07, 0.04], filter: { open: 6, from: 9, settle: 0.08 },
  },
  bassClarinet: {
    kind: 'osc', release: 0.05, attack: 0.016, decay: 0.15, sustain: 0.78,
    harmonics: [1, 0.08, 0.7, 0.07, 0.42, 0.08, 0.24, 0.06, 0.13, 0.04, 0.07],
  },

  // ---- plucked
  nylon: { kind: 'pluck', release: 0.16, shape: { ring: 1.5, bright: 0.42, pick: 0.28 } },
  steel: { kind: 'pluck', release: 0.12, shape: { ring: 2.2, bright: 0.72, pick: 0.16 } },
  ukulele: { kind: 'pluck', release: 0.1, shape: { clean: true, ring: 0.9, bright: 0.5, pick: 0.32 } },
  banjo: { kind: 'pluck', release: 0.07, shape: { ring: 0.55, bright: 0.86, pick: 0.1 } },
  harp: { kind: 'pluck', release: 0.5, shape: { ring: 2.4, bright: 0.38, pick: 0.45 } },
  psaltery: { kind: 'pluck', release: 0.4, shape: { ring: 2.6, bright: 0.8, pick: 0.22 } },
  koto: { kind: 'pluck', release: 0.35, shape: { ring: 1.9, bright: 0.66, pick: 0.09 } },
  pizzicato: { kind: 'pluck', release: 0.09, trim: 1, shape: { ring: 0.42, bright: 0.32, pick: 0.35, body: 0.7 } },
  twang: { kind: 'pluck', release: 0.12, shape: { ring: 2, bright: 0.78, pick: 0.07 } },
  muted: { kind: 'pluck', release: 0.04, shape: { ring: 0.28, bright: 0.5, pick: 0.15 } },
  driven: { kind: 'pluck', release: 0.07, shape: { ring: 3, bright: 0.62, pick: 0.18 } },

  warmGuitar: { kind: 'pluck', release: 0.25, shape: { clean: true, ring: 2.4, bright: 0.5, pick: 0.24, body: 0.35 } },
  hollowBody: { kind: 'pluck', release: 0.14, shape: { clean: true, ring: 2, bright: 0.72, pick: 0.17, body: 0.3 } },

  // ---- struck
  parlourPiano: {
    kind: 'struck', release: 0.14,
    shape: { modes: [[1, 1, 2], [2.002, 0.5, 1.5], [3.006, 0.26, 1.1], [4.014, 0.15, 0.8], [5.03, 0.09, 0.55], [6.05, 0.05, 0.4]], knock: [0.12, 0.004] },
  },
  marimba: {
    kind: 'struck', release: 0.14,
    shape: { modes: [[1, 1, 0.75], [3.93, 0.3, 0.2], [9.2, 0.08, 0.07]], knock: [0.25, 0.004] },
  },
  xylophone: {
    kind: 'struck', release: 0.09,
    shape: { modes: [[1, 1, 0.42], [3, 0.5, 0.22], [6.1, 0.24, 0.1]], knock: [0.4, 0.003] },
  },
  vibraphone: {
    kind: 'struck', release: 0.3,
    shape: { modes: [[1, 1, 2.6], [3.98, 0.2, 0.9], [10.1, 0.04, 0.2]], tremolo: [0.3, 5] },
  },
  glass: {
    kind: 'struck', release: 0.5,
    shape: { modes: [[1, 1, 1.9], [2.32, 0.28, 1.1], [4.25, 0.14, 0.6], [6.63, 0.05, 0.3]] },
  },
  musicBox: {
    kind: 'struck', release: 0.5,
    shape: { modes: [[1, 1, 1.7], [2, 0.16, 1], [5.95, 0.16, 0.35], [11.4, 0.04, 0.1]], knock: [0.1, 0.002] },
  },
  celesta: {
    kind: 'struck', release: 0.35,
    shape: { modes: [[1, 1, 1.5], [3.01, 0.12, 0.7], [4.9, 0.15, 0.3]], knock: [0.12, 0.003] },
  },
  kalimba: {
    kind: 'struck', release: 0.22,
    shape: { modes: [[1, 1, 1.1], [5.4, 0.16, 0.16], [8.2, 0.06, 0.08]], knock: [0.35, 0.005] },
  },
  toyPiano: {
    kind: 'struck', release: 0.16,
    shape: { modes: [[1, 1, 0.9], [2.01, 0.34, 0.5], [3.9, 0.3, 0.3], [6.8, 0.12, 0.15]], knock: [0.45, 0.004] },
  },
  steelPan: {
    kind: 'struck', release: 0.18,
    shape: { modes: [[1, 1, 0.95], [1.006, 0.5, 0.7], [2.01, 0.62, 0.6], [3.02, 0.26, 0.35], [4.1, 0.1, 0.2]], knock: [0.15, 0.003] },
  },
  chime: {
    kind: 'struck', release: 1.2,
    shape: { modes: [[0.5, 0.35, 3], [1, 1, 2.6], [1.19, 0.4, 1.9], [1.5, 0.28, 1.4], [2, 0.5, 1.2], [2.74, 0.2, 0.7], [3.76, 0.1, 0.4]] },
  },
  anvilBell: {
    kind: 'struck', release: 0.3,
    shape: { modes: [[1, 1, 0.9], [2.76, 0.7, 0.6], [4.07, 0.4, 0.4], [5.4, 0.35, 0.3]], knock: [0.6, 0.003] },
  },

  // ---- keys
  rhodes: { kind: 'keyed', release: 0.18, shape: { ratio: 1, index: 1.2, mellow: 0.5, ring: 2.6, spread: 5 } },
  tines: { kind: 'keyed', release: 0.25, shape: { ratio: 7, index: 0.55, mellow: 0.16, ring: 2.4 } },
  clav: { kind: 'keyed', release: 0.04, shape: { ratio: 3, index: 2.2, mellow: 0.12, ring: 0.9 } },
  glassKeys: { kind: 'keyed', release: 0.3, shape: { ratio: 3.5, index: 1.1, mellow: 0.22, ring: 1.7, spread: 7 } },
  honkyTonk: { kind: 'keyed', release: 0.1, shape: { ratio: 1, index: 2.3, mellow: 0.3, ring: 1.5, spread: 13 } },

  // ---- held
  warmPad: {
    kind: 'ensemble', release: 0.7, attack: 0.35,
    shape: { spread: 16, harmonic: (h, hz) => Math.pow(h, -1.2) * Math.exp(-hz / 1100) },
  },
  strings: {
    kind: 'ensemble', release: 0.35, attack: 0.12,
    shape: { spread: 13, harmonic: (h, hz) => (1 / h) * (0.35 + near(hz, 900, 900)) * Math.exp(-hz / 3800) },
  },
  lowStrings: {
    kind: 'ensemble', release: 0.25, attack: 0.07,
    shape: { spread: 11, harmonic: (h, hz) => (1 / h) * (0.4 + near(hz, 420, 380)) * Math.exp(-hz / 2000) },
  },
  choir: {
    kind: 'ensemble', release: 0.6, attack: 0.28,
    shape: {
      spread: 17,
      harmonic: (h, hz) => Math.pow(h, -0.5) * (near(hz, 620, 260) + 0.55 * near(hz, 1080, 260) + 0.16 * near(hz, 2600, 500) + (h === 1 ? 0.35 : 0)),
    },
  },
  shout: {
    kind: 'ensemble', release: 0.08, attack: 0.02,
    shape: { spread: 24, harmonic: (h, hz) => Math.pow(h, -0.4) * (near(hz, 740, 260) + 0.7 * near(hz, 1250, 300) + 0.2 * near(hz, 2700, 500)) },
  },
  glassPad: {
    kind: 'ensemble', release: 0.9, attack: 0.5,
    shape: { spread: 7, harmonic: h => (h === 1 ? 1 : h === 2 ? 0.32 : h === 3 ? 0.06 : h === 5 ? 0.14 : 0) },
  },
  organ: {
    kind: 'osc', release: 0.03, attack: 0.006, decay: 0.05, sustain: 0.9,
    harmonics: [1, 0.7, 0.45, 0.4, 0, 0.16, 0, 0.3], vibrato: [6.2, 5],
  },
  hammond: {
    kind: 'osc', release: 0.05, attack: 0.01, decay: 0.08, sustain: 0.88,
    harmonics: [0.8, 1, 0.55, 0.2, 0, 0.06], vibrato: [6.4, 7],
  },
  hornSection: {
    kind: 'ensemble', release: 0.14, attack: 0.045, vibrato: [4.6, 5],
    shape: { spread: 6, harmonic: (h, hz) => Math.pow(h, -0.9) * (0.35 + near(hz, 480, 380)) * Math.exp(-hz / 1100) },
  },
  spiccato: {
    kind: 'ensemble', release: 0.09, attack: 0.012,
    shape: { spread: 10, harmonic: (h, hz) => (1 / h) * (0.4 + near(hz, 500, 500)) * Math.exp(-hz / 2200) },
  },
  reedOrgan: {
    kind: 'ensemble', release: 0.09, attack: 0.05,
    shape: { spread: 5, harmonic: (h, hz) => (h % 2 ? 1 : 0.55) * Math.pow(h, -0.9) * Math.exp(-hz / 2600) },
  },
  accordion: {
    kind: 'ensemble', release: 0.07, attack: 0.03,
    shape: { spread: 9, harmonic: (h, hz) => Math.pow(h, -0.7) * Math.exp(-hz / 2300) },
  },
  brass: {
    kind: 'osc', release: 0.08, attack: 0.022, decay: 0.16, sustain: 0.74,
    harmonics: saw(20, 0.95), filter: { open: 4.6, from: 1.6, settle: 0.05, q: 0.7 },
  },
  brassBand: {
    kind: 'ensemble', release: 0.1, attack: 0.03,
    shape: { spread: 9, harmonic: (h, hz) => Math.pow(h, -0.75) * (0.3 + near(hz, 1100, 900)) * Math.exp(-hz / 3200) },
  },

  // ---- solo lines
  flute: {
    kind: 'osc', release: 0.09, attack: 0.045, decay: 0.1, sustain: 0.88,
    harmonics: [1, 0.3, 0.12, 0.03, 0.015], vibrato: [5, 11],
  },
  breathFlute: {
    kind: 'ensemble', release: 0.22, attack: 0.07, vibrato: [4.6, 14],
    shape: { spread: 30, harmonic: h => [0, 1, 0.34, 0.2, 0.06, 0.04][h] ?? 0.006 },
  },
  ocarina: {
    kind: 'osc', release: 0.07, attack: 0.03, decay: 0.08, sustain: 0.9,
    harmonics: [1, 0.05, 0.13, 0.01, 0.03], vibrato: [5.6, 9],
  },
  recorder: {
    kind: 'osc', release: 0.06, attack: 0.025, decay: 0.08, sustain: 0.88,
    harmonics: [1, 0.12, 0.36, 0.06, 0.12, 0.02], vibrato: [4.8, 6],
  },
  whistle: {
    kind: 'osc', release: 0.08, attack: 0.035, decay: 0.06, sustain: 0.92,
    harmonics: [1, 0.045, 0.015], vibrato: [5.8, 16], glide: 0.045,
  },
  clarinet: {
    kind: 'osc', release: 0.06, attack: 0.024, decay: 0.1, sustain: 0.85,
    harmonics: [1, 0.04, 0.62, 0.05, 0.34, 0.07, 0.16, 0.05, 0.07], vibrato: [4.6, 5],
  },
  harmonica: {
    kind: 'osc', release: 0.06, attack: 0.03, decay: 0.1, sustain: 0.85,
    harmonics: [0.8, 0.7, 1, 0.5, 0.42, 0.3, 0.2, 0.15, 0.1, 0.06], vibrato: [5.4, 14],
  },
  fiddle: {
    kind: 'ensemble', release: 0.09, attack: 0.05, vibrato: [5.3, 13],
    shape: { spread: 4, harmonic: (h, hz) => Math.pow(h, -0.85) * (0.3 + near(hz, 950, 600) + 0.4 * near(hz, 2800, 800)) * Math.exp(-hz / 5000) },
  },
  cello: {
    kind: 'ensemble', release: 0.16, attack: 0.09, vibrato: [4.9, 11],
    shape: { spread: 4, harmonic: (h, hz) => Math.pow(h, -0.9) * (0.4 + near(hz, 350, 260) + 0.3 * near(hz, 1400, 500)) * Math.exp(-hz / 3200) },
  },
  theremin: {
    kind: 'osc', release: 0.18, attack: 0.09, decay: 0.1, sustain: 0.95,
    harmonics: [1, 0.22, 0.09, 0.03], vibrato: [5.2, 12], glide: 0.09,
  },
  chipLead: {
    kind: 'osc', release: 0.04, attack: 0.004, decay: 0.09, sustain: 0.72,
    harmonics: pulse(0.25), filter: { open: 9, q: 0.6 }, vibrato: [6, 8],
  },
  thinPulse: {
    kind: 'osc', release: 0.05, attack: 0.004, decay: 0.12, sustain: 0.55,
    harmonics: pulse(0.14), filter: { open: 8, q: 0.6 },
  },
  synthLead: {
    kind: 'osc', release: 0.09, attack: 0.012, decay: 0.16, sustain: 0.74,
    harmonics: saw(24, 1.05), filter: { open: 6, from: 11, settle: 0.14, q: 1.4 }, vibrato: [5.4, 10], glide: 0.035,
  },
  wideLead: {
    kind: 'ensemble', release: 0.14, attack: 0.02,
    shape: { spread: 15, harmonic: (h, hz) => (1 / h) * Math.exp(-hz / 3000) },
  },
  pluckSynth: {
    kind: 'osc', release: 0.06, attack: 0.003, decay: 0.16, sustain: 0.25,
    harmonics: saw(16, 1.2), filter: { open: 3, from: 9, settle: 0.07, q: 1 },
  },
  bloop: {
    kind: 'osc', release: 0.07, attack: 0.008, decay: 0.14, sustain: 0.45,
    harmonics: [1, 0.22, 0.06, 0.02], scoop: [-7, 0.045],
  },
  softLead: {
    kind: 'osc', release: 0.14, attack: 0.03, decay: 0.2, sustain: 0.75,
    harmonics: [1, 0.35, 0.22, 0.1, 0.06, 0.03], vibrato: [5, 9], glide: 0.03,
  },
} satisfies Record<string, Voice>;

export type VoiceName = keyof typeof VOICES;

const hat = (fade: number, hz = 7600): DrumShape => ({
  seconds: Math.min(0.5, fade * 5),
  tones: [[5230, 5230, 1, 0.1, fade], [7411, 7411, 1, 0.1, fade * 0.8]],
  noise: [{ pass: 'high', hz, q: 0.9, amp: 0.8, fade }],
  peak: 0.3,
});
const skin = (hz: number, fade: number, slap = 0.15): DrumShape => ({
  seconds: fade * 5,
  tones: [[hz * 1.5, hz, 0.018, 1, fade], [hz * 2.3, hz * 1.6, 0.012, 0.3, fade * 0.4]],
  noise: [{ pass: 'band', hz: hz * 7, q: 0.8, amp: slap, fade: 0.012 }],
  peak: 0.62,
});

export const DRUMS = {
  kick: {
    seconds: 0.34, peak: 0.95, drive: 0.5,
    tones: [[165, 50, 0.028, 1, 0.1], [420, 110, 0.008, 0.4, 0.02]],
    noise: [{ pass: 'band', hz: 2400, amp: 0.12, fade: 0.005 }],
  },
  kickSoft: { seconds: 0.3, peak: 0.75, tones: [[105, 54, 0.03, 1, 0.09]], noise: [{ pass: 'low', hz: 700, amp: 0.2, fade: 0.008 }] },
  kickDeep: { seconds: 0.6, peak: 0.95, drive: 0.3, tones: [[140, 44, 0.05, 1, 0.19], [330, 90, 0.01, 0.3, 0.02]] },
  snare: {
    seconds: 0.28, peak: 0.68,
    tones: [[240, 185, 0.02, 0.6, 0.05], [390, 330, 0.02, 0.3, 0.035]],
    noise: [{ pass: 'band', hz: 3600, q: 0.6, amp: 0.75, fade: 0.055 }],
  },
  snareTight: {
    seconds: 0.2, peak: 0.66,
    tones: [[330, 220, 0.015, 0.6, 0.035]],
    noise: [{ pass: 'band', hz: 4600, q: 0.7, amp: 0.8, fade: 0.032 }],
  },
  snareField: {
    seconds: 0.34, peak: 0.55,
    tones: [[215, 175, 0.02, 0.9, 0.06]],
    noise: [{ pass: 'band', hz: 1900, q: 0.5, amp: 0.55, fade: 0.06 }],
  },
  snareBig: {
    seconds: 0.5, peak: 0.75, drive: 0.6,
    tones: [[260, 175, 0.03, 0.8, 0.07]],
    noise: [{ pass: 'band', hz: 2700, q: 0.5, amp: 0.7, fade: 0.1 }],
  },
  brush: { seconds: 0.3, peak: 0.34, noise: [{ pass: 'band', hz: 3800, q: 0.5, amp: 1, fade: 0.06, attack: 0.025 }] },
  clap: {
    seconds: 0.32, peak: 0.55,
    noise: [{ pass: 'band', hz: 1700, q: 1.3, amp: 1, fade: 0.05, again: [0.011, 0.021, 0.033] }],
  },
  rim: { seconds: 0.1, peak: 0.42, tones: [[1720, 1690, 0.01, 1, 0.012], [520, 480, 0.01, 0.6, 0.014]] },
  hat: hat(0.02),
  hatOpen: hat(0.1, 6600),
  ride: {
    seconds: 0.8, peak: 0.24,
    tones: [[3120, 3120, 1, 0.3, 0.16], [4370, 4370, 1, 0.3, 0.2], [5890, 5890, 1, 0.2, 0.15]],
    noise: [{ pass: 'high', hz: 7000, amp: 0.3, fade: 0.12 }],
  },
  crash: { seconds: 1.3, peak: 0.34, noise: [{ pass: 'high', hz: 4300, q: 0.6, amp: 1, fade: 0.32 }] },
  shaker: { seconds: 0.12, peak: 0.24, noise: [{ pass: 'band', hz: 6400, q: 0.9, amp: 1, fade: 0.022, attack: 0.012 }] },
  tambourine: {
    seconds: 0.22, peak: 0.28,
    tones: [[6100, 6100, 1, 0.25, 0.05], [8300, 8300, 1, 0.25, 0.04]],
    noise: [{ pass: 'high', hz: 7000, amp: 0.7, fade: 0.045, again: [0.016] }],
  },
  woodblock: { seconds: 0.12, peak: 0.42, tones: [[980, 940, 0.01, 1, 0.02], [1710, 1650, 0.01, 0.5, 0.012]] },
  woodLow: { seconds: 0.14, peak: 0.45, tones: [[610, 585, 0.01, 1, 0.026], [1130, 1090, 0.01, 0.4, 0.014]] },
  clave: { seconds: 0.14, peak: 0.36, tones: [[2350, 2340, 0.01, 1, 0.026]] },
  tick: { seconds: 0.04, peak: 0.22, tones: [[3300, 2900, 0.004, 1, 0.005]], noise: [{ pass: 'high', hz: 5000, amp: 0.3, fade: 0.003 }] },
  cowbell: { seconds: 0.25, peak: 0.32, tones: [[562, 562, 1, 0.7, 0.05], [845, 845, 1, 0.9, 0.06], [1690, 1690, 1, 0.3, 0.03]] },
  congaLow: skin(178, 0.08),
  congaHigh: skin(262, 0.055, 0.2),
  congaSlap: { ...skin(330, 0.025, 0.7), peak: 0.5 },
  tomLow: skin(96, 0.12, 0.1),
  tomHigh: skin(152, 0.09, 0.12),
  taiko: {
    seconds: 0.9, peak: 0.95,
    tones: [[118, 64, 0.03, 1, 0.2], [210, 128, 0.02, 0.4, 0.09]],
    noise: [{ pass: 'low', hz: 900, amp: 0.35, fade: 0.02 }],
  },
  tabor: {
    seconds: 0.4, peak: 0.6, tones: [[190, 128, 0.02, 1, 0.07]],
    noise: [{ pass: 'band', hz: 2200, q: 0.7, amp: 0.35, fade: 0.035 }],
  },
  timpani: { seconds: 1.2, peak: 0.7, tones: [[102, 98, 0.04, 1, 0.3], [152, 147, 0.04, 0.45, 0.2], [205, 196, 0.04, 0.2, 0.13]] },
  anvil: {
    seconds: 0.5, peak: 0.36,
    tones: [[1240, 1240, 1, 0.8, 0.09], [2017, 2017, 1, 0.7, 0.07], [3391, 3391, 1, 0.5, 0.05], [4630, 4630, 1, 0.3, 0.03]],
  },
  pipe: { seconds: 0.35, peak: 0.4, tones: [[410, 405, 0.02, 1, 0.06], [1130, 1130, 1, 0.5, 0.05], [1985, 1985, 1, 0.3, 0.03]] },
  scrape: {
    seconds: 0.26, peak: 0.3,
    noise: [{ pass: 'band', hz: 2300, q: 2.4, amp: 1, fade: 0.012, again: [0.022, 0.044, 0.064, 0.082, 0.1, 0.116, 0.132] }],
  },
  croak: {
    seconds: 0.3, peak: 0.4,
    noise: [{ pass: 'band', hz: 620, q: 5, amp: 1, fade: 0.016, again: [0.026, 0.05, 0.072, 0.092, 0.11, 0.126] }],
  },
  noiseSnare: { seconds: 0.18, peak: 0.5, noise: [{ pass: 'band', hz: 5200, q: 0.5, amp: 1, fade: 0.04 }] },
  steam: { seconds: 0.5, peak: 0.26, noise: [{ pass: 'band', hz: 4800, q: 0.7, amp: 1, fade: 0.14, attack: 0.03 }] },
} satisfies Record<string, DrumShape>;

export type DrumName = keyof typeof DRUMS;
