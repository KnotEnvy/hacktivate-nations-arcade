// The Lamplit Parlour's own sounds: card stock, a dealer's brass bell, soft
// felt. Played with AudioManager.playSfx.

import type { SfxRecipe } from '@/services/sfxSynth';

export const SFX = {
  /** A card landing on the baize. */
  deal: {
    gain: 1.3,
    layers: [
      {
        wave: 'noise',
        decay: 0.045,
        gain: 0.24,
        filter: { type: 'bandpass', freq: 1700, q: 0.9 },
      },
    ],
  },
  /** A card turned over: the stock bending, then its face slapping down. */
  flip: {
    gain: 1.3,
    layers: [
      {
        wave: 'noise',
        attack: 0.02,
        decay: 0.07,
        gain: 0.22,
        filter: { type: 'bandpass', freq: 900, to: 3000, q: 1.2 },
      },
      { wave: 'sine', freq: 300, to: 210, delay: 0.05, decay: 0.07, gain: 0.2 },
      {
        wave: 'noise',
        delay: 0.085,
        decay: 0.022,
        gain: 0.16,
        filter: { type: 'highpass', freq: 4200 },
      },
    ],
  },
  /** A won pair's small card dropping into the tray. */
  tuck: {
    layers: [
      { wave: 'triangle', freq: 1320, to: 940, decay: 0.045, gain: 0.16 },
      {
        wave: 'noise',
        decay: 0.03,
        gain: 0.12,
        filter: { type: 'bandpass', freq: 2400, q: 1.5 },
      },
    ],
  },
  /** Not a pair: two low felt knocks. */
  miss: {
    layers: [
      { wave: 'sine', freq: 220, to: 180, decay: 0.1, gain: 0.34 },
      {
        wave: 'sine',
        freq: 175,
        to: 140,
        delay: 0.12,
        decay: 0.14,
        gain: 0.34,
      },
    ],
  },
  /**
   * A pair: a warm chord rising from the felt, root to octave, each note
   * rung over the last. It lasts long enough to count as a stinger, so the
   * music steps back for it.
   */
  match: {
    gain: 1.3,
    layers: [
      { wave: 'sine', freq: 196, to: 150, decay: 0.09, gain: 0.14 },
      { wave: 'sine', freq: 261.63, decay: 0.42, gain: 0.15 },
      { wave: 'triangle', freq: 523.25, decay: 0.4, gain: 0.2 },
      { wave: 'triangle', freq: 659.25, delay: 0.065, decay: 0.42, gain: 0.19 },
      { wave: 'triangle', freq: 783.99, delay: 0.13, decay: 0.46, gain: 0.19 },
      { wave: 'sine', freq: 1046.5, delay: 0.195, decay: 0.6, gain: 0.18 },
      { wave: 'sine', freq: 2093, delay: 0.195, decay: 0.2, gain: 0.035 },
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
    gain: 1.2,
    layers: [
      { wave: 'triangle', freq: 523, decay: 0.14, gain: 0.22 },
      { wave: 'triangle', freq: 659, delay: 0.08, decay: 0.14, gain: 0.22 },
      { wave: 'triangle', freq: 880, delay: 0.16, decay: 0.34, gain: 0.24 },
      { wave: 'sine', freq: 1319, delay: 0.24, decay: 0.5, gain: 0.12 },
      { wave: 'sine', freq: 262, delay: 0.16, decay: 0.4, gain: 0.14 },
    ],
  },
  /** The sand ran out. */
  timeUp: {
    layers: [
      {
        wave: 'sawtooth',
        freq: 196,
        to: 98,
        hold: 0.1,
        decay: 0.4,
        gain: 0.16,
      },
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
