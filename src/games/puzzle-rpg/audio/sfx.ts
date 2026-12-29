// The sound of the road: plucked string, soft wood, breath through bamboo and
// bristles on paper.

import type { SfxRecipe } from '@/services/sfxSynth';
import type { Services } from '@/lib/types';

const PLUCK: SfxRecipe = {
  layers: [
    { wave: 'triangle', freq: 294, decay: 0.42, gain: 0.5, filter: { type: 'lowpass', freq: 2600, to: 500 } },
    { wave: 'sawtooth', freq: 294.8, decay: 0.16, gain: 0.12, filter: { type: 'lowpass', freq: 3200, to: 700 } },
    { wave: 'sine', freq: 588, decay: 0.2, gain: 0.14 },
    { wave: 'noise', decay: 0.02, gain: 0.12, filter: { type: 'bandpass', freq: 2400, q: 1 } },
  ],
};

export const SFX = {
  pluck: PLUCK,
  brush: {
    layers: [
      { wave: 'noise', attack: 0.04, decay: 0.22, gain: 0.3, filter: { type: 'bandpass', freq: 900, to: 3400, q: 0.8 } },
    ],
  },
  lift: {
    layers: [
      { wave: 'noise', attack: 0.01, decay: 0.09, gain: 0.16, filter: { type: 'highpass', freq: 2800 } },
    ],
  },
  wood: {
    layers: [
      { wave: 'sine', freq: 240, to: 150, decay: 0.11, gain: 0.55 },
      { wave: 'noise', decay: 0.025, gain: 0.2, filter: { type: 'bandpass', freq: 1500, q: 2 } },
    ],
  },
  knock: {
    layers: [
      { wave: 'sine', freq: 170, to: 80, decay: 0.16, gain: 0.7 },
      { wave: 'noise', decay: 0.07, gain: 0.35, filter: { type: 'lowpass', freq: 900 } },
    ],
  },
  hurt: {
    layers: [
      { wave: 'sawtooth', freq: 130, to: 58, decay: 0.26, gain: 0.35, filter: { type: 'lowpass', freq: 700 } },
      { wave: 'noise', decay: 0.18, gain: 0.3, filter: { type: 'lowpass', freq: 520 } },
    ],
  },
  flute: {
    layers: [
      { wave: 'sine', freq: 587, to: 590, attack: 0.08, hold: 0.18, decay: 0.3, gain: 0.3 },
      { wave: 'triangle', freq: 1174, attack: 0.1, hold: 0.1, decay: 0.2, gain: 0.05 },
      { wave: 'noise', attack: 0.05, hold: 0.14, decay: 0.24, gain: 0.07, filter: { type: 'bandpass', freq: 1180, q: 6 } },
    ],
  },
  ward: {
    layers: [
      { wave: 'triangle', freq: 196, attack: 0.02, decay: 0.34, gain: 0.34 },
      { wave: 'sine', freq: 392, delay: 0.04, decay: 0.3, gain: 0.2 },
    ],
  },
  bell: {
    layers: [
      { wave: 'sine', freq: 523, decay: 1.4, gain: 0.32 },
      { wave: 'sine', freq: 1318, decay: 0.8, gain: 0.12 },
      { wave: 'sine', freq: 2093, decay: 0.4, gain: 0.06 },
    ],
  },
  drip: {
    layers: [{ wave: 'sine', freq: 420, to: 920, decay: 0.09, gain: 0.35 }],
  },
  stone: {
    layers: [
      { wave: 'noise', attack: 0.02, hold: 0.1, decay: 0.12, gain: 0.25, filter: { type: 'lowpass', freq: 640 } },
      { wave: 'sine', freq: 110, to: 70, delay: 0.18, decay: 0.12, gain: 0.5 },
    ],
  },
  lamp: {
    layers: [
      { wave: 'noise', attack: 0.06, decay: 0.34, gain: 0.2, filter: { type: 'bandpass', freq: 500, to: 2200, q: 0.9 } },
      { wave: 'sine', freq: 392, delay: 0.08, attack: 0.04, decay: 0.7, gain: 0.22 },
      { wave: 'sine', freq: 587, delay: 0.14, attack: 0.04, decay: 0.7, gain: 0.18 },
    ],
  },
  gloom: {
    layers: [
      { wave: 'sine', freq: 146, to: 98, attack: 0.08, decay: 0.7, gain: 0.4 },
      { wave: 'triangle', freq: 155, to: 104, attack: 0.08, decay: 0.7, gain: 0.18 },
    ],
  },
} satisfies Record<string, SfxRecipe>;

export type SfxName = keyof typeof SFX;

/** A pentatonic ladder, so any stroke plays in tune as it grows. */
const LADDER = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26];

export class Sounds {
  constructor(private readonly services: () => Services | undefined) {}

  play(name: SfxName, volume = 1, rate = 1): void {
    // A hair of pitch drift keeps repeats from sounding stamped.
    const drift = 1 + (Math.random() - 0.5) * 0.04;
    this.services()?.audio?.playSfx?.(SFX[name], {
      volume,
      rate: rate * drift,
    });
  }

  /** The note for the nth rune of a stroke. */
  step(n: number): void {
    const semis = LADDER[Math.min(LADDER.length - 1, Math.max(0, n - 1))];
    this.services()?.audio?.playSfx?.(SFX.pluck, {
      volume: 0.75,
      rate: Math.pow(2, semis / 12),
    });
  }
}
