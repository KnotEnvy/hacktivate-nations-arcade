// Pond sounds: wet, woody and reedy. Nothing here borrows another cabinet's.

import type { SfxRecipe } from '@/services/sfxSynth';

const note = (freq: number, delay: number, gain = 0.3, decay = 0.22): SfxRecipe['layers'][number] => ({
  wave: 'triangle',
  freq,
  delay,
  decay,
  gain,
});

export const SFX = {
  hop: {
    repeats: true,
    layers: [
      { wave: 'sine', freq: 250, to: 520, decay: 0.08, gain: 0.34 },
      { wave: 'noise', decay: 0.025, gain: 0.07, filter: { type: 'highpass', freq: 3000 } },
    ],
  },
  ground: {
    repeats: true,
    layers: [{ wave: 'sine', freq: 170, to: 80, decay: 0.06, gain: 0.3 }],
  },
  wood: {
    repeats: true,
    layers: [
      { wave: 'triangle', freq: 210, to: 160, decay: 0.07, gain: 0.34 },
      { wave: 'noise', decay: 0.03, gain: 0.14, filter: { type: 'bandpass', freq: 900, q: 3 } },
    ],
  },
  water: {
    repeats: true,
    layers: [
      { wave: 'sine', freq: 620, to: 260, decay: 0.09, gain: 0.2 },
      { wave: 'noise', decay: 0.08, gain: 0.12, filter: { type: 'bandpass', freq: 1500, q: 1.5 } },
    ],
  },
  bonk: {
    layers: [{ wave: 'square', freq: 120, to: 90, decay: 0.08, gain: 0.16, filter: { type: 'lowpass', freq: 600 } }],
  },
  splash: {
    layers: [
      { wave: 'noise', attack: 0.004, decay: 0.42, gain: 0.55, filter: { type: 'lowpass', freq: 3200, to: 260 } },
      { wave: 'sine', freq: 300, to: 60, decay: 0.3, gain: 0.3 },
      // The spray coming back down, then the bubbles.
      { wave: 'noise', attack: 0.05, delay: 0.16, decay: 0.22, gain: 0.12, filter: { type: 'highpass', freq: 2800 } },
      { wave: 'sine', freq: 240, to: 520, delay: 0.34, decay: 0.07, gain: 0.14 },
      { wave: 'sine', freq: 330, to: 700, delay: 0.47, decay: 0.06, gain: 0.11 },
      { wave: 'sine', freq: 420, to: 880, delay: 0.57, decay: 0.05, gain: 0.08 },
    ],
  },
  splat: {
    layers: [
      { wave: 'noise', decay: 0.16, gain: 0.45, filter: { type: 'lowpass', freq: 1400, to: 300 } },
      { wave: 'square', freq: 190, to: 45, decay: 0.3, gain: 0.3, filter: { type: 'lowpass', freq: 900 } },
    ],
  },
  chomp: {
    layers: [
      { wave: 'noise', decay: 0.05, gain: 0.5, filter: { type: 'bandpass', freq: 700, q: 1 } },
      { wave: 'noise', delay: 0.09, decay: 0.07, gain: 0.45, filter: { type: 'bandpass', freq: 450, q: 1 } },
      { wave: 'sawtooth', freq: 110, to: 55, delay: 0.09, decay: 0.2, gain: 0.25, filter: { type: 'lowpass', freq: 500 } },
    ],
  },
  croak: {
    layers: [
      { wave: 'sawtooth', freq: 150, to: 128, hold: 0.05, decay: 0.08, gain: 0.22, filter: { type: 'bandpass', freq: 620, q: 5 } },
      { wave: 'sawtooth', freq: 170, to: 120, delay: 0.17, hold: 0.04, decay: 0.12, gain: 0.26, filter: { type: 'bandpass', freq: 780, q: 5 } },
    ],
  },
  home: {
    layers: [
      note(523, 0), note(659, 0.07), note(880, 0.14, 0.34, 0.35),
      note(1319, 0.22, 0.14, 0.4),
      { wave: 'noise', attack: 0.03, delay: 0.1, decay: 0.3, gain: 0.05, filter: { type: 'highpass', freq: 6000 } },
    ],
  },
  tongue: {
    layers: [
      { wave: 'sine', freq: 900, to: 1900, decay: 0.07, gain: 0.2 },
      { wave: 'sine', freq: 300, to: 110, delay: 0.1, decay: 0.12, gain: 0.3 },
    ],
  },
  coin: { layers: [note(1175, 0, 0.2, 0.08), note(1568, 0.06, 0.22, 0.2)] },
  power: { layers: [note(392, 0, 0.26), note(587, 0.05, 0.26), note(784, 0.1, 0.26), note(988, 0.15, 0.22, 0.3)] },
  shieldBreak: {
    layers: [
      { wave: 'sine', freq: 1400, to: 300, decay: 0.2, gain: 0.3 },
      { wave: 'noise', decay: 0.12, gain: 0.2, filter: { type: 'highpass', freq: 2400 } },
    ],
  },
  close: {
    layers: [
      { wave: 'noise', attack: 0.05, decay: 0.14, gain: 0.24, filter: { type: 'bandpass', freq: 700, to: 2600, q: 3 } },
    ],
  },
  ping: {
    layers: [
      { wave: 'sine', freq: 1320, delay: 0.07, decay: 0.16, gain: 0.16 },
      { wave: 'sine', freq: 1980, delay: 0.07, decay: 0.08, gain: 0.06 },
    ],
  },
  horn: {
    layers: [
      { wave: 'sawtooth', freq: 311, hold: 0.22, decay: 0.12, gain: 0.16, filter: { type: 'lowpass', freq: 1600 } },
      { wave: 'sawtooth', freq: 370, hold: 0.22, decay: 0.12, gain: 0.16, filter: { type: 'lowpass', freq: 1600 } },
      { wave: 'sawtooth', freq: 311, delay: 0.42, hold: 0.3, decay: 0.16, gain: 0.18, filter: { type: 'lowpass', freq: 1600 } },
      { wave: 'sawtooth', freq: 370, delay: 0.42, hold: 0.3, decay: 0.16, gain: 0.18, filter: { type: 'lowpass', freq: 1600 } },
    ],
  },
  rush: {
    layers: [
      { wave: 'noise', attack: 0.12, hold: 0.2, decay: 0.5, gain: 0.3, filter: { type: 'bandpass', freq: 260, to: 1100, q: 0.9 } },
    ],
  },
  heron: {
    layers: [
      { wave: 'sawtooth', freq: 720, to: 340, hold: 0.08, decay: 0.24, gain: 0.2, filter: { type: 'bandpass', freq: 1300, q: 3 } },
      { wave: 'sawtooth', freq: 610, to: 280, delay: 0.3, hold: 0.05, decay: 0.22, gain: 0.16, filter: { type: 'bandpass', freq: 1100, q: 3 } },
    ],
  },
  strike: {
    layers: [
      { wave: 'noise', attack: 0.02, decay: 0.12, gain: 0.34, filter: { type: 'bandpass', freq: 2400, to: 500, q: 1.4 } },
      { wave: 'triangle', freq: 140, to: 60, delay: 0.09, decay: 0.12, gain: 0.34 },
    ],
  },
  bubbles: {
    layers: [
      { wave: 'sine', freq: 280, to: 520, decay: 0.06, gain: 0.14 },
      { wave: 'sine', freq: 340, to: 660, delay: 0.08, decay: 0.05, gain: 0.12 },
      { wave: 'sine', freq: 420, to: 780, delay: 0.15, decay: 0.05, gain: 0.1 },
    ],
  },
  alert: { warning: true, layers: [note(880, 0, 0.2, 0.09), note(880, 0.16, 0.2, 0.09)] },
  tick: { layers: [{ wave: 'square', freq: 1320, decay: 0.035, gain: 0.12 }] },
  fanfare: {
    layers: [
      note(392, 0, 0.3), note(523, 0.11, 0.3), note(587, 0.22, 0.3),
      note(784, 0.33, 0.34, 0.3), note(659, 0.5, 0.3, 0.2), note(880, 0.62, 0.34, 0.6),
      { wave: 'sine', freq: 196, delay: 0.33, hold: 0.2, decay: 0.6, gain: 0.26 },
    ],
  },
  over: {
    layers: [note(440, 0, 0.3, 0.3), note(349, 0.22, 0.3, 0.3), note(262, 0.44, 0.3, 0.6), { wave: 'sine', freq: 131, delay: 0.44, decay: 0.8, gain: 0.3 }],
  },
} satisfies Record<string, SfxRecipe>;

export type SfxName = keyof typeof SFX;
