// Engines, tyres and gunfire for the coast road. Synthwave-bright: saws,
// filtered noise and fast pitch slides.

import type { LoopRecipe } from '@/services/sfxLoop';
import type { SfxRecipe } from '@/services/sfxSynth';

type Layer = SfxRecipe['layers'][number];

const note = (freq: number, delay: number, wave: OscillatorType = 'square', gain = 0.16, decay = 0.16): Layer => ({
  wave,
  freq,
  delay,
  decay,
  gain,
});

const hiss = (decay: number, gain: number, type: BiquadFilterType, freq: number, to?: number, delay = 0): Layer => ({
  wave: 'noise',
  decay,
  gain,
  delay,
  filter: { type, freq, to, q: 1.4 },
});

/** Lasting sounds, fed every frame by the game. */
export const LOOPS = {
  // Two saws a hair apart behind a dark filter, pulsing with the strokes, over
  // the rush of the road.
  engine: {
    layers: [
      { wave: 'sawtooth', freq: 74, gain: 0.3, filter: { type: 'lowpass', freq: 560, q: 1.1 }, throb: { hz: 18.5, depth: 0.45 } },
      { wave: 'sawtooth', freq: 74.9, gain: 0.24, filter: { type: 'lowpass', freq: 680 } },
      { wave: 'triangle', freq: 148.5, gain: 0.2, throb: { hz: 37, depth: 0.3 } },
      { wave: 'noise', gain: 0.16, filter: { type: 'bandpass', freq: 620, q: 0.6 } },
    ],
  },
  // Rubber, not metal: a band of noise with two soft tones chattering inside it.
  skid: {
    layers: [
      { wave: 'noise', gain: 0.42, filter: { type: 'bandpass', freq: 1250, q: 3.2 }, throb: { hz: 27, depth: 0.35 } },
      { wave: 'triangle', freq: 690, gain: 0.1, throb: { hz: 27, depth: 0.6 } },
      { wave: 'triangle', freq: 833, gain: 0.07, throb: { hz: 31, depth: 0.6 } },
      { wave: 'noise', gain: 0.14, filter: { type: 'lowpass', freq: 420 } },
    ],
  },
} satisfies Record<string, LoopRecipe>;

export const SFX = {
  gun: {
    layers: [
      { wave: 'square', freq: 520, to: 130, decay: 0.05, gain: 0.1 },
      { wave: 'triangle', freq: 210, to: 78, decay: 0.085, gain: 0.34 },
      hiss(0.035, 0.1, 'bandpass', 2400),
      hiss(0.07, 0.16, 'lowpass', 700, 200),
    ],
  },
  hit: { layers: [{ wave: 'triangle', freq: 900, to: 300, decay: 0.05, gain: 0.2 }, hiss(0.04, 0.16, 'bandpass', 3200)] },
  // A crack, a body that drops through the floor and a tail of falling debris.
  explosion: {
    layers: [
      hiss(0.5, 0.5, 'lowpass', 1700, 110),
      { wave: 'sine', freq: 150, to: 36, decay: 0.5, gain: 0.62 },
      { wave: 'triangle', freq: 96, to: 41, attack: 0.01, decay: 0.6, gain: 0.36 },
      hiss(0.08, 0.2, 'highpass', 2400),
      hiss(0.55, 0.3, 'bandpass', 420, 130, 0.09),
    ],
  },
  bump: {
    layers: [{ wave: 'sine', freq: 130, to: 52, decay: 0.14, gain: 0.5 }, hiss(0.08, 0.3, 'bandpass', 1400)],
  },
  crunch: {
    layers: [
      hiss(0.28, 0.5, 'bandpass', 900, 260),
      { wave: 'sawtooth', freq: 180, to: 48, decay: 0.3, gain: 0.28 },
      note(1400, 0.02, 'square', 0.06, 0.06),
    ],
  },
  turbo: {
    layers: [
      hiss(0.34, 0.3, 'bandpass', 500, 3600),
      { wave: 'sawtooth', freq: 160, to: 620, decay: 0.28, gain: 0.18 },
    ],
  },
  boost: {
    layers: [
      hiss(0.7, 0.34, 'lowpass', 400, 4200),
      { wave: 'sawtooth', freq: 90, to: 340, attack: 0.05, decay: 0.55, gain: 0.24 },
      note(1320, 0.05, 'triangle', 0.1, 0.25),
    ],
  },
  near: { layers: [hiss(0.16, 0.26, 'bandpass', 700, 2800), note(1180, 0.03, 'triangle', 0.14, 0.09)] },
  dock: {
    layers: [
      { wave: 'square', freq: 220, to: 180, decay: 0.07, gain: 0.2 },
      hiss(0.06, 0.24, 'bandpass', 1100),
      note(523, 0.1), note(659, 0.18), note(784, 0.26), note(1046, 0.34, 'square', 0.16, 0.3),
    ],
  },
  missile: { layers: [hiss(0.42, 0.34, 'bandpass', 2400, 600), { wave: 'sawtooth', freq: 420, to: 90, decay: 0.36, gain: 0.16 }] },
  oil: { layers: [hiss(0.3, 0.34, 'lowpass', 700, 160), { wave: 'sine', freq: 300, to: 90, decay: 0.22, gain: 0.3 }] },
  smoke: { layers: [hiss(0.6, 0.3, 'highpass', 1200, 4200)] },
  warn: { warning: true, layers: [note(988, 0, 'square', 0.14, 0.07), note(988, 0.12, 'square', 0.14, 0.07)] },
  shot: { layers: [{ wave: 'sawtooth', freq: 520, to: 190, decay: 0.16, gain: 0.18 }] },
  bombFall: { layers: [{ wave: 'sine', freq: 1500, to: 420, attack: 0.02, decay: 0.9, gain: 0.14 }] },
  // Each blade pass is a slap of air over a low thud, loud enough to hear the
  // threat arrive over the engine.
  chopper: {
    layers: [0, 0.09, 0.18, 0.27, 0.36, 0.45, 0.54, 0.63].flatMap((delay): Layer[] => [
      hiss(0.055, 0.7, 'bandpass', 520, 300, delay),
      { wave: 'triangle', freq: 150, to: 62, delay, decay: 0.07, gain: 0.34 },
    ]),
  },
  tier: {
    layers: [note(1046, 0, 'triangle', 0.24, 0.12), note(1568, 0.05, 'triangle', 0.2, 0.16), hiss(0.09, 0.16, 'highpass', 3200)],
  },
  horn: {
    layers: [
      { wave: 'sawtooth', freq: 233, attack: 0.02, hold: 0.3, decay: 0.3, gain: 0.17, filter: { type: 'lowpass', freq: 1500 } },
      { wave: 'sawtooth', freq: 277, attack: 0.02, hold: 0.3, decay: 0.3, gain: 0.15, filter: { type: 'lowpass', freq: 1500 } },
      { wave: 'square', freq: 116, hold: 0.3, decay: 0.3, gain: 0.08 },
    ],
  },
  rivalDown: {
    layers: [hiss(0.8, 0.45, 'lowpass', 2400, 90), note(392, 0.25), note(523, 0.37), note(659, 0.49), note(1046, 0.61, 'square', 0.18, 0.55)],
  },
  section: { layers: [note(659, 0, 'triangle', 0.26), note(880, 0.1, 'triangle', 0.26), note(988, 0.2, 'triangle', 0.26), note(1319, 0.3, 'triangle', 0.26, 0.5)] },
  go: { layers: [note(880, 0, 'square', 0.18, 0.32), note(1760, 0, 'triangle', 0.12, 0.3)] },
  civilian: { layers: [note(392, 0, 'sawtooth', 0.18, 0.2), note(311, 0.18, 'sawtooth', 0.18, 0.42)] },
  life: { layers: [note(784, 0), note(988, 0.08), note(1175, 0.16), note(1568, 0.24, 'square', 0.16, 0.34)] },
  combo: { layers: [note(880, 0, 'triangle', 0.22, 0.1), note(1320, 0.05, 'triangle', 0.18, 0.12)] },
  over: {
    layers: [note(392, 0, 'triangle', 0.3, 0.3), note(330, 0.22, 'triangle', 0.3, 0.3), note(247, 0.44, 'triangle', 0.3, 0.7)],
  },
} satisfies Record<string, SfxRecipe>;

export type SfxName = keyof typeof SFX;
