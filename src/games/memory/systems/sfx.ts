// The Lamplit Parlour's own sounds: card stock, a dealer's brass bell, soft
// felt. Played with AudioManager.playSfx.

import type { SfxRecipe } from '@/services/sfxSynth';

export const SFX = {
  /** A card landing on the baize. */
  deal: {
    layers: [
      {
        wave: 'noise',
        decay: 0.045,
        gain: 0.24,
        filter: { type: 'bandpass', freq: 1700, q: 0.9 },
      },
    ],
  },
  /** A card turned over. */
  flip: {
    layers: [
      {
        wave: 'noise',
        attack: 0.02,
        decay: 0.07,
        gain: 0.22,
        filter: { type: 'bandpass', freq: 900, to: 3000, q: 1.2 },
      },
      { wave: 'sine', freq: 300, delay: 0.05, decay: 0.05, gain: 0.14 },
    ],
  },
  /** Not a pair: two low felt knocks. */
  miss: {
    layers: [
      { wave: 'sine', freq: 220, to: 180, decay: 0.1, gain: 0.34 },
      { wave: 'sine', freq: 175, to: 140, delay: 0.12, decay: 0.14, gain: 0.34 },
    ],
  },
  /** A pair: the little brass bell. */
  match: {
    layers: [
      { wave: 'sine', freq: 1047, decay: 0.3, gain: 0.22 },
      { wave: 'sine', freq: 1568, delay: 0.07, decay: 0.36, gain: 0.18 },
      { wave: 'sine', freq: 2637, delay: 0.07, decay: 0.12, gain: 0.05 },
    ],
  },
  /** Every card lifts at once. */
  peek: {
    layers: [
      {
        wave: 'noise',
        attack: 0.08,
        decay: 0.3,
        gain: 0.2,
        filter: { type: 'bandpass', freq: 400, to: 2600, q: 1.4 },
      },
      { wave: 'triangle', freq: 392, to: 523, decay: 0.3, gain: 0.14 },
    ],
  },
  /** The lamp lit for a hint. */
  hint: {
    layers: [
      { wave: 'triangle', freq: 784, decay: 0.12, gain: 0.22 },
      { wave: 'triangle', freq: 988, delay: 0.09, decay: 0.22, gain: 0.22 },
    ],
  },
  /** The last five seconds. */
  tick: {
    layers: [{ wave: 'square', freq: 1500, decay: 0.025, gain: 0.12 }],
  },
  /** A table cleared. */
  clear: {
    layers: [
      { wave: 'triangle', freq: 523, decay: 0.14, gain: 0.22 },
      { wave: 'triangle', freq: 659, delay: 0.08, decay: 0.14, gain: 0.22 },
      { wave: 'triangle', freq: 880, delay: 0.16, decay: 0.34, gain: 0.24 },
    ],
  },
  /** The sand ran out. */
  timeUp: {
    layers: [
      { wave: 'sawtooth', freq: 196, to: 98, hold: 0.1, decay: 0.4, gain: 0.16 },
    ],
  },
  /** All five tables. */
  fanfare: {
    layers: [
      { wave: 'sine', freq: 523, decay: 0.2, gain: 0.22 },
      { wave: 'sine', freq: 659, delay: 0.12, decay: 0.2, gain: 0.22 },
      { wave: 'sine', freq: 784, delay: 0.24, decay: 0.2, gain: 0.22 },
      { wave: 'sine', freq: 1047, delay: 0.36, decay: 0.7, gain: 0.26 },
      { wave: 'triangle', freq: 1568, delay: 0.36, decay: 0.6, gain: 0.1 },
    ],
  },
  /** The night ends early. */
  over: {
    layers: [
      { wave: 'triangle', freq: 440, decay: 0.24, gain: 0.24 },
      { wave: 'triangle', freq: 349, delay: 0.2, decay: 0.24, gain: 0.24 },
      { wave: 'triangle', freq: 262, delay: 0.4, decay: 0.6, gain: 0.26 },
    ],
  },
} satisfies Record<string, SfxRecipe>;
