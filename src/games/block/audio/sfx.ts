// The cabinet's sound: small glass on wood. Ticks and clinks while steering,
// a felt thud on landing, and struck panes for every row that goes out.

import type { SfxLayer, SfxRecipe } from '@/services/sfxSynth';

/** A struck pane: a clear note with two quickly dying overtones. */
const pane = (
  freq: number,
  gain: number,
  delay = 0,
  decay = 0.35
): SfxLayer[] => [
  { wave: 'sine', freq, delay, decay, gain },
  {
    wave: 'sine',
    freq: freq * 2.42,
    delay,
    decay: decay * 0.4,
    gain: gain * 0.35,
  },
  {
    wave: 'triangle',
    freq: freq * 4.6,
    delay,
    decay: decay * 0.18,
    gain: gain * 0.15,
  },
];

const thud = (delay: number, gain: number): SfxLayer[] => [
  { wave: 'sine', freq: 130, to: 52, delay, decay: 0.16, gain },
  {
    wave: 'noise',
    delay,
    decay: 0.05,
    gain: gain * 0.45,
    filter: { type: 'lowpass', freq: 900 },
  },
];

const hum = (
  freq: number,
  to: number,
  delay: number,
  decay: number,
  gain: number
): SfxLayer => ({
  wave: 'sawtooth',
  freq,
  to,
  delay,
  attack: 0.08,
  decay,
  gain,
  filter: { type: 'lowpass', freq: 500, to: 2200, q: 3 },
});

/** D, F#, A, B: a warm chord the clears climb through. */
const STEP = [587.33, 739.99, 880, 987.77];

export const SFX = {
  move: {
    repeats: true,
    layers: [
      { wave: 'triangle', freq: 1250, to: 980, decay: 0.03, gain: 0.18 },
      { wave: 'sine', freq: 420, to: 360, decay: 0.035, gain: 0.19 },
    ],
  },
  turn: { layers: pane(1174.66, 0.14, 0, 0.09) },
  soft: { repeats: true, layers: [{ wave: 'sine', freq: 640, to: 560, decay: 0.032, gain: 0.19 }] },
  slam: { layers: [...thud(0, 0.7), ...pane(440, 0.14, 0.01, 0.12)] },
  lock: {
    layers: [
      { wave: 'triangle', freq: 320, to: 210, decay: 0.05, gain: 0.3 },
      {
        wave: 'noise',
        decay: 0.025,
        gain: 0.16,
        filter: { type: 'bandpass', freq: 2400, q: 1.2 },
      },
    ],
  },
  hold: {
    layers: [
      {
        wave: 'noise',
        attack: 0.03,
        decay: 0.09,
        gain: 0.16,
        filter: { type: 'bandpass', freq: 900, to: 3800, q: 1.4 },
      },
      ...pane(784, 0.12, 0.05, 0.12),
    ],
  },
  deny: {
    layers: [{ wave: 'square', freq: 120, to: 96, decay: 0.09, gain: 0.16 }],
  },
  row1: { layers: [...pane(STEP[0], 0.3), ...pane(STEP[2], 0.22, 0.06)] },
  row2: {
    layers: [
      ...pane(STEP[0], 0.3),
      ...pane(STEP[1], 0.26, 0.055),
      ...pane(STEP[2], 0.24, 0.11),
    ],
  },
  row3: {
    layers: [
      ...pane(STEP[0], 0.28),
      ...pane(STEP[1], 0.26, 0.05),
      ...pane(STEP[2], 0.25, 0.1),
      ...pane(STEP[3], 0.24, 0.15),
    ],
  },
  prism: {
    layers: [
      ...thud(0, 0.6),
      ...STEP.flatMap((f, i) => pane(f, 0.24, i * 0.045, 0.7)),
      ...pane(STEP[0] * 2, 0.22, 0.2, 0.9),
      {
        wave: 'noise',
        delay: 0.04,
        attack: 0.1,
        decay: 0.5,
        gain: 0.14,
        filter: { type: 'highpass', freq: 3000, to: 8000 },
      },
    ],
  },
  twist: {
    layers: [
      hum(180, 720, 0, 0.2, 0.14),
      ...pane(1318.5, 0.24, 0.1, 0.3),
      ...pane(1760, 0.2, 0.17, 0.4),
    ],
  },
  afterglow: {
    layers: [...pane(2349, 0.14, 0.24, 0.5), ...pane(2960, 0.1, 0.3, 0.5)],
  },
  perfect: {
    layers: [587.33, 739.99, 880, 1174.66, 1479.98, 1760].flatMap((f, i) =>
      pane(f, 0.2, i * 0.07, 0.8)
    ),
  },
  levelUp: {
    layers: [
      hum(98, 392, 0, 0.5, 0.2),
      ...pane(880, 0.22, 0.3, 0.6),
      ...pane(1318.5, 0.2, 0.4, 0.7),
    ],
  },
  tick: { layers: [{ wave: 'sine', freq: 990, decay: 0.05, gain: 0.2 }] },
  go: { layers: pane(1480, 0.24, 0, 0.3) },
  choose: { layers: pane(988, 0.16, 0, 0.14) },
  heartbeat: {
    layers: [
      { wave: 'sine', freq: 72, to: 50, decay: 0.11, gain: 0.45 },
      { wave: 'sine', freq: 66, to: 46, delay: 0.16, decay: 0.12, gain: 0.35 },
    ],
  },
  /** The lamps going out one after another. */
  topOut: {
    layers: [
      ...[659.25, 523.25, 392, 261.63].flatMap((f, i) =>
        pane(f, 0.22, i * 0.17, 0.45)
      ),
      {
        wave: 'sawtooth',
        freq: 220,
        to: 40,
        delay: 0.1,
        decay: 1.1,
        gain: 0.14,
        filter: { type: 'lowpass', freq: 700, to: 120 },
      },
    ],
  },
  finish: {
    layers: [
      [587.33, 0],
      [880, 0.12],
      [739.99, 0.24],
      [1174.66, 0.36],
    ].flatMap(([f, at]) => pane(f, 0.26, at, 0.6)),
  },
} satisfies Record<string, SfxRecipe>;

export type SfxName = keyof typeof SFX;
