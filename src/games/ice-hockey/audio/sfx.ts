// The rink's sounds: steel on ice, rubber on wood, an air horn across the
// water and a few hundred cold people.

import type { SfxRecipe } from '@/services/sfxSynth';

export const SFX = {
  // The blade biting, then carving out.
  stride: {
    layers: [
      { wave: 'noise', attack: 0.02, decay: 0.15, gain: 0.34, filter: { type: 'bandpass', freq: 2500, to: 1400, q: 1.1 } },
      { wave: 'noise', attack: 0.01, decay: 0.07, gain: 0.3, filter: { type: 'bandpass', freq: 780, to: 420, q: 0.9 } },
    ],
  },
  stop: {
    gain: 0.35,
    layers: [
      {
        wave: 'noise',
        attack: 0.01,
        hold: 0.06,
        decay: 0.24,
        gain: 0.4,
        filter: { type: 'highpass', freq: 2600, to: 5200 },
      },
    ],
  },
  stick: {
    layers: [
      { wave: 'triangle', freq: 250, to: 130, decay: 0.065, gain: 0.58 },
      { wave: 'sine', freq: 540, to: 430, decay: 0.035, gain: 0.2 },
      { wave: 'noise', decay: 0.032, gain: 0.44, filter: { type: 'bandpass', freq: 1900, q: 1.6 } },
    ],
  },
  pass: {
    layers: [
      { wave: 'triangle', freq: 310, to: 150, decay: 0.06, gain: 0.4 },
      {
        wave: 'noise',
        delay: 0.01,
        decay: 0.13,
        gain: 0.14,
        filter: { type: 'bandpass', freq: 2600, to: 1400, q: 1.2 },
      },
    ],
  },
  shot: {
    layers: [
      {
        wave: 'noise',
        decay: 0.07,
        gain: 0.55,
        filter: { type: 'highpass', freq: 1500 },
      },
      { wave: 'sine', freq: 170, to: 60, decay: 0.12, gain: 0.55 },
    ],
  },
  slapshot: {
    layers: [
      {
        wave: 'noise',
        decay: 0.1,
        gain: 0.75,
        filter: { type: 'highpass', freq: 1100 },
      },
      { wave: 'sine', freq: 140, to: 44, decay: 0.2, gain: 0.8 },
      { wave: 'square', freq: 420, to: 90, decay: 0.05, gain: 0.18 },
    ],
  },
  boards: {
    layers: [
      { wave: 'sine', freq: 96, to: 52, decay: 0.19, gain: 0.7 },
      {
        wave: 'noise',
        decay: 0.09,
        gain: 0.35,
        filter: { type: 'lowpass', freq: 700 },
      },
    ],
  },
  post: {
    layers: [
      { wave: 'sine', freq: 1720, decay: 0.7, gain: 0.4 },
      { wave: 'sine', freq: 2590, decay: 0.45, gain: 0.22 },
      { wave: 'triangle', freq: 860, decay: 0.2, gain: 0.18 },
    ],
  },
  pad: {
    layers: [
      { wave: 'sine', freq: 165, to: 64, decay: 0.15, gain: 0.95 },
      { wave: 'triangle', freq: 330, to: 170, decay: 0.06, gain: 0.3 },
      { wave: 'noise', decay: 0.075, gain: 0.66, filter: { type: 'bandpass', freq: 900, q: 0.9 } },
    ],
  },
  glove: {
    layers: [
      {
        wave: 'noise',
        decay: 0.045,
        gain: 0.6,
        filter: { type: 'bandpass', freq: 1500, q: 1.6 },
      },
      { wave: 'sine', freq: 200, to: 110, decay: 0.07, gain: 0.35 },
    ],
  },
  hit: {
    layers: [
      { wave: 'sine', freq: 120, to: 36, decay: 0.23, gain: 0.85 },
      {
        wave: 'sawtooth',
        freq: 190,
        to: 80,
        decay: 0.11,
        gain: 0.16,
        filter: { type: 'lowpass', freq: 600 },
      },
      {
        wave: 'noise',
        decay: 0.13,
        gain: 0.35,
        filter: { type: 'lowpass', freq: 1500, to: 300 },
      },
    ],
  },
  whistle: {
    layers: [
      {
        wave: 'square',
        freq: 2040,
        attack: 0.01,
        hold: 0.22,
        decay: 0.08,
        gain: 0.1,
      },
      {
        wave: 'square',
        freq: 2160,
        attack: 0.01,
        hold: 0.22,
        decay: 0.08,
        gain: 0.1,
      },
      {
        wave: 'noise',
        attack: 0.01,
        hold: 0.2,
        decay: 0.08,
        gain: 0.14,
        filter: { type: 'bandpass', freq: 2100, q: 6 },
      },
    ],
  },
  horn: {
    layers: [
      {
        wave: 'sawtooth',
        freq: 116,
        attack: 0.05,
        hold: 1.25,
        decay: 0.45,
        gain: 0.3,
        filter: { type: 'lowpass', freq: 1100 },
      },
      {
        wave: 'sawtooth',
        freq: 147,
        attack: 0.05,
        hold: 1.25,
        decay: 0.45,
        gain: 0.26,
        filter: { type: 'lowpass', freq: 1300 },
      },
      {
        wave: 'sawtooth',
        freq: 174.5,
        attack: 0.07,
        hold: 1.2,
        decay: 0.45,
        gain: 0.22,
        filter: { type: 'lowpass', freq: 1500 },
      },
      {
        wave: 'square',
        freq: 58,
        attack: 0.05,
        hold: 1.2,
        decay: 0.45,
        gain: 0.14,
        filter: { type: 'lowpass', freq: 500 },
      },
    ],
  },
  buzzer: {
    layers: [
      {
        wave: 'sawtooth',
        freq: 140,
        attack: 0.02,
        hold: 0.55,
        decay: 0.2,
        gain: 0.3,
        filter: { type: 'lowpass', freq: 1500 },
      },
      {
        wave: 'square',
        freq: 94,
        attack: 0.02,
        hold: 0.55,
        decay: 0.2,
        gain: 0.18,
        filter: { type: 'lowpass', freq: 900 },
      },
    ],
  },
  roar: {
    layers: [
      {
        wave: 'noise',
        attack: 0.18,
        hold: 0.9,
        decay: 1.4,
        gain: 0.45,
        filter: { type: 'bandpass', freq: 820, to: 560, q: 0.8 },
      },
      {
        wave: 'noise',
        attack: 0.35,
        hold: 0.7,
        decay: 1.1,
        gain: 0.22,
        filter: { type: 'bandpass', freq: 1900, q: 1.1 },
      },
    ],
  },
  groan: {
    layers: [
      {
        wave: 'noise',
        attack: 0.12,
        hold: 0.2,
        decay: 0.55,
        gain: 0.32,
        filter: { type: 'bandpass', freq: 620, to: 300, q: 1.1 },
      },
    ],
  },
  murmur: {
    layers: [
      {
        wave: 'noise',
        attack: 0.35,
        hold: 0.45,
        decay: 0.55,
        gain: 0.2,
        filter: { type: 'bandpass', freq: 460, q: 0.7 },
      },
    ],
  },
  cheer: {
    layers: [
      {
        wave: 'noise',
        attack: 0.3,
        hold: 0.35,
        decay: 0.5,
        gain: 0.22,
        filter: { type: 'bandpass', freq: 1100, q: 0.9 },
      },
    ],
  },
  drop: {
    layers: [{ wave: 'sine', freq: 660, to: 880, decay: 0.09, gain: 0.3 }],
  },
  tick: {
    layers: [{ wave: 'sine', freq: 440, decay: 0.06, gain: 0.22 }],
  },
  menuMove: {
    layers: [{ wave: 'triangle', freq: 520, to: 620, decay: 0.05, gain: 0.2 }],
  },
  menuPick: {
    layers: [
      { wave: 'triangle', freq: 440, decay: 0.08, gain: 0.3 },
      { wave: 'triangle', freq: 660, delay: 0.06, decay: 0.14, gain: 0.3 },
    ],
  },
  menuBack: {
    layers: [{ wave: 'triangle', freq: 420, to: 260, decay: 0.1, gain: 0.25 }],
  },
  reward: {
    layers: [
      { wave: 'triangle', freq: 392, decay: 0.2, gain: 0.3 },
      { wave: 'triangle', freq: 494, delay: 0.12, decay: 0.2, gain: 0.3 },
      { wave: 'triangle', freq: 587, delay: 0.24, decay: 0.2, gain: 0.3 },
      { wave: 'triangle', freq: 784, delay: 0.36, decay: 0.55, gain: 0.34 },
    ],
  },
} satisfies Record<string, SfxRecipe>;

export type SfxId = keyof typeof SFX;
