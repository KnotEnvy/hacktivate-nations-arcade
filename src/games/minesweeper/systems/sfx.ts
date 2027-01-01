// Fieldmark's own sounds: enamel keys, a stake driven into soft ground, a
// relay switch, survey chimes. Played with AudioManager.playSfx.

import type { SfxRecipe } from '@/services/sfxSynth';

export const SFX = {
  /** A tile opening: a small enamel tick. */
  open: {
    repeats: true,
    layers: [
      { wave: 'triangle', freq: 1850, to: 1400, decay: 0.03, gain: 0.3 },
      // The key's body under the tick, so a lone tile has some weight.
      { wave: 'sine', freq: 620, to: 430, decay: 0.035, gain: 0.16 },
      {
        wave: 'noise',
        decay: 0.018,
        gain: 0.12,
        filter: { type: 'highpass', freq: 3800 },
      },
    ],
  },
  /** The player's own press going home: a key bottoming on the plate. */
  press: {
    layers: [
      { wave: 'sine', freq: 250, to: 150, decay: 0.07, gain: 0.42 },
      {
        wave: 'noise',
        decay: 0.03,
        gain: 0.2,
        filter: { type: 'bandpass', freq: 1300, q: 1.4 },
      },
    ],
  },
  /** A button on the instrument. */
  key: {
    layers: [
      { wave: 'square', freq: 520, to: 340, decay: 0.035, gain: 0.14 },
      {
        wave: 'noise',
        decay: 0.025,
        gain: 0.16,
        filter: { type: 'bandpass', freq: 2200, q: 2 },
      },
    ],
  },
  /** A flag stake seating. */
  flag: {
    layers: [
      // The latch: a crisp mechanical click ahead of the stake going in.
      { wave: 'square', freq: 2500, to: 1700, decay: 0.012, gain: 0.2 },
      {
        wave: 'noise',
        decay: 0.012,
        gain: 0.26,
        filter: { type: 'highpass', freq: 4500 },
      },
      { wave: 'sine', freq: 210, to: 90, decay: 0.12, gain: 0.45 },
      {
        wave: 'noise',
        decay: 0.06,
        gain: 0.2,
        filter: { type: 'lowpass', freq: 900 },
      },
      { wave: 'triangle', freq: 880, delay: 0.015, decay: 0.05, gain: 0.14 },
      // The tape snapping taut.
      {
        wave: 'noise',
        delay: 0.03,
        decay: 0.035,
        gain: 0.12,
        filter: { type: 'bandpass', freq: 3200, q: 2 },
      },
    ],
  },
  /** Lifting one: the latch letting go, then the stake coming free. */
  unflag: {
    layers: [
      { wave: 'square', freq: 1900, to: 2600, decay: 0.012, gain: 0.18 },
      {
        wave: 'noise',
        decay: 0.014,
        gain: 0.22,
        filter: { type: 'highpass', freq: 4000 },
      },
      {
        wave: 'sine',
        freq: 300,
        to: 620,
        delay: 0.012,
        decay: 0.07,
        gain: 0.26,
      },
      {
        wave: 'noise',
        delay: 0.05,
        decay: 0.02,
        gain: 0.1,
        filter: { type: 'bandpass', freq: 2400, q: 2 },
      },
    ],
  },
  /** The flag-mode relay: two clacks. */
  switch: {
    repeats: true,
    layers: [
      { wave: 'noise', decay: 0.025, gain: 0.6, filter: { type: 'bandpass', freq: 1500, q: 2 } },
      { wave: 'triangle', freq: 392, to: 340, decay: 0.045, gain: 0.3 },
      { wave: 'noise', delay: 0.05, decay: 0.035, gain: 0.55, filter: { type: 'bandpass', freq: 2500, q: 2 } },
      { wave: 'triangle', freq: 588, to: 520, delay: 0.05, decay: 0.05, gain: 0.26 },
    ],
  },
  /** A wide cascade: air sweeping up across the field. */
  cascade: {
    layers: [
      {
        wave: 'noise',
        attack: 0.04,
        decay: 0.26,
        gain: 0.2,
        filter: { type: 'bandpass', freq: 500, to: 3600, q: 1.6 },
      },
      // Ground opening up under it: a soft swell that rises with the air.
      { wave: 'sine', freq: 196, to: 392, attack: 0.03, decay: 0.3, gain: 0.2 },
      {
        wave: 'triangle',
        freq: 784,
        to: 1175,
        delay: 0.1,
        decay: 0.2,
        gain: 0.07,
      },
    ],
  },
  /** A chord that cannot open yet: a dull knock. */
  peek: {
    layers: [
      { wave: 'sine', freq: 180, to: 130, decay: 0.09, gain: 0.4 },
      { wave: 'triangle', freq: 260, delay: 0.07, decay: 0.08, gain: 0.2 },
    ],
  },
  /** The last safe tile: a survey chime. */
  clear: {
    layers: [
      { wave: 'sine', freq: 784, decay: 0.18, gain: 0.22 },
      { wave: 'sine', freq: 1175, delay: 0.07, decay: 0.22, gain: 0.2 },
      { wave: 'sine', freq: 1568, delay: 0.14, decay: 0.42, gain: 0.18 },
      { wave: 'triangle', freq: 392, decay: 0.3, gain: 0.14 },
      { wave: 'sine', freq: 2349, delay: 0.21, decay: 0.5, gain: 0.08 },
    ],
  },
  boom: {
    layers: [
      // The crack before the thump.
      {
        wave: 'noise',
        decay: 0.05,
        gain: 0.4,
        filter: { type: 'highpass', freq: 1800 },
      },
      { wave: 'square', freq: 96, to: 38, decay: 0.24, gain: 0.16 },
      { wave: 'sine', freq: 130, to: 32, decay: 0.6, gain: 0.55 },
      {
        wave: 'noise',
        decay: 0.42,
        gain: 0.42,
        filter: { type: 'lowpass', freq: 2600, to: 180 },
      },
    ],
  },
  /** The close of a cleared field. */
  fanfare: {
    layers: [
      { wave: 'triangle', freq: 523, decay: 0.14, gain: 0.24 },
      { wave: 'triangle', freq: 659, delay: 0.11, decay: 0.14, gain: 0.24 },
      { wave: 'triangle', freq: 784, delay: 0.22, decay: 0.14, gain: 0.24 },
      { wave: 'triangle', freq: 1047, delay: 0.33, decay: 0.5, gain: 0.26 },
      { wave: 'sine', freq: 1568, delay: 0.33, decay: 0.5, gain: 0.12 },
    ],
  },
  /** The close of a lost one. */
  over: {
    layers: [
      { wave: 'triangle', freq: 392, decay: 0.2, gain: 0.26 },
      { wave: 'triangle', freq: 311, delay: 0.17, decay: 0.2, gain: 0.26 },
      {
        wave: 'triangle',
        freq: 208,
        to: 175,
        delay: 0.34,
        decay: 0.55,
        gain: 0.3,
      },
    ],
  },
} satisfies Record<string, SfxRecipe>;

export type SfxName = keyof typeof SFX;
