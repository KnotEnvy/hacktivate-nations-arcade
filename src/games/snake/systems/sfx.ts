// Mosslight's own sounds: soft wooden plucks, wet little pops, leaf rustle.
// Played with AudioManager.playSfx.

import type { SfxRecipe } from '@/services/sfxSynth';

export const SFX = {
  /** An apple: a crisp bite and a warm two-note pluck. */
  apple: {
    layers: [
      {
        wave: 'noise',
        decay: 0.05,
        gain: 0.22,
        filter: { type: 'highpass', freq: 2400 },
      },
      { wave: 'triangle', freq: 392, to: 523, decay: 0.12, gain: 0.3 },
      { wave: 'sine', freq: 784, delay: 0.05, decay: 0.1, gain: 0.16 },
    ],
  },
  coin: {
    layers: [
      { wave: 'sine', freq: 1175, decay: 0.08, gain: 0.22 },
      { wave: 'sine', freq: 1760, delay: 0.06, decay: 0.16, gain: 0.2 },
    ],
  },
  /** A seed pod opening. */
  power: {
    layers: [
      { wave: 'sine', freq: 294, to: 880, decay: 0.3, gain: 0.24 },
      { wave: 'triangle', freq: 587, to: 1760, delay: 0.08, decay: 0.26, gain: 0.12 },
    ],
  },
  /** The last two seconds of a power-up. */
  tick: {
    layers: [{ wave: 'triangle', freq: 1320, to: 990, decay: 0.035, gain: 0.3 }],
  },
  /** A new pace tier: a rush of leaves upward. */
  tier: {
    layers: [
      {
        wave: 'noise',
        attack: 0.06,
        decay: 0.25,
        gain: 0.22,
        filter: { type: 'bandpass', freq: 600, to: 3200, q: 1.4 },
      },
      { wave: 'triangle', freq: 330, to: 660, decay: 0.28, gain: 0.2 },
    ],
  },
  grow: {
    layers: [
      { wave: 'triangle', freq: 523, decay: 0.14, gain: 0.22 },
      { wave: 'triangle', freq: 659, delay: 0.09, decay: 0.14, gain: 0.22 },
      { wave: 'triangle', freq: 880, delay: 0.18, decay: 0.24, gain: 0.22 },
    ],
  },
  feast: {
    layers: [
      { wave: 'sine', freq: 659, decay: 0.16, gain: 0.2 },
      { wave: 'sine', freq: 988, delay: 0.07, decay: 0.16, gain: 0.2 },
      { wave: 'sine', freq: 1319, delay: 0.14, decay: 0.3, gain: 0.18 },
    ],
  },
  /** Nose to glass, or to tail, with lives to spare. */
  bump: {
    layers: [
      { wave: 'sine', freq: 170, to: 70, decay: 0.18, gain: 0.5 },
      {
        wave: 'noise',
        decay: 0.09,
        gain: 0.24,
        filter: { type: 'lowpass', freq: 700 },
      },
    ],
  },
  /** The last life. */
  crash: {
    layers: [
      { wave: 'sawtooth', freq: 220, to: 45, decay: 0.55, gain: 0.2 },
      {
        wave: 'noise',
        decay: 0.3,
        gain: 0.3,
        filter: { type: 'lowpass', freq: 1200, to: 200 },
      },
    ],
  },
  /** One segment bursting as the body goes. */
  pop: {
    layers: [{ wave: 'sine', freq: 420, to: 140, decay: 0.07, gain: 0.3 }],
  },
  /** An eggshell cracks and the hatchling is out. */
  hatch: {
    layers: [
      {
        wave: 'noise',
        decay: 0.04,
        gain: 0.3,
        filter: { type: 'bandpass', freq: 3000, q: 2 },
      },
      {
        wave: 'noise',
        delay: 0.09,
        decay: 0.05,
        gain: 0.26,
        filter: { type: 'bandpass', freq: 2200, q: 2 },
      },
      { wave: 'sine', freq: 520, to: 1040, delay: 0.14, decay: 0.16, gain: 0.2 },
    ],
  },
  over: {
    layers: [
      { wave: 'triangle', freq: 392, decay: 0.22, gain: 0.22 },
      { wave: 'triangle', freq: 311, delay: 0.16, decay: 0.22, gain: 0.22 },
      { wave: 'triangle', freq: 233, delay: 0.32, decay: 0.5, gain: 0.22 },
    ],
  },
} satisfies Record<string, SfxRecipe>;
