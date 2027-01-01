// Mosslight's own sounds: soft wooden plucks, wet little pops, leaf rustle.
// Played with AudioManager.playSfx.

import type { SfxRecipe } from '@/services/sfxSynth';

export const SFX = {
  /** Off it goes: a rustle in the moss and two notes up. */
  start: {
    layers: [
      {
        wave: 'noise',
        attack: 0.03,
        decay: 0.16,
        gain: 0.16,
        filter: { type: 'bandpass', freq: 900, to: 2600, q: 1.2 },
      },
      { wave: 'triangle', freq: 330, decay: 0.1, gain: 0.24 },
      { wave: 'triangle', freq: 494, delay: 0.08, decay: 0.18, gain: 0.24 },
    ],
  },
  /** A turn taken in: one dry tick, like a scale on a leaf. */
  turn: {
    layers: [
      {
        wave: 'noise',
        decay: 0.018,
        gain: 0.2,
        filter: { type: 'bandpass', freq: 2100, q: 3 },
      },
      { wave: 'triangle', freq: 300, to: 240, decay: 0.03, gain: 0.16 },
    ],
  },
  /** An apple: the crunch through the skin, then a warm two-note pluck. */
  apple: {
    gain: 1.2,
    layers: [
      {
        wave: 'noise',
        decay: 0.045,
        gain: 0.3,
        filter: { type: 'highpass', freq: 2600 },
      },
      {
        wave: 'noise',
        delay: 0.02,
        decay: 0.07,
        gain: 0.2,
        filter: { type: 'bandpass', freq: 1100, to: 500, q: 1.6 },
      },
      { wave: 'triangle', freq: 392, to: 523, decay: 0.12, gain: 0.3 },
      { wave: 'sine', freq: 784, delay: 0.05, decay: 0.12, gain: 0.18 },
    ],
  },
  /** A coin: a tick of metal and two bright notes. */
  coin: {
    gain: 1.15,
    layers: [
      {
        wave: 'noise',
        decay: 0.02,
        gain: 0.12,
        filter: { type: 'highpass', freq: 5000 },
      },
      { wave: 'sine', freq: 1175, decay: 0.08, gain: 0.22 },
      { wave: 'sine', freq: 1760, delay: 0.06, decay: 0.18, gain: 0.2 },
    ],
  },
  /** A seed pod opening: it swells, then rings. */
  power: {
    gain: 1.15,
    layers: [
      { wave: 'sine', freq: 294, to: 880, decay: 0.3, gain: 0.24 },
      { wave: 'triangle', freq: 587, to: 1760, delay: 0.08, decay: 0.26, gain: 0.12 },
      { wave: 'sine', freq: 1175, delay: 0.28, decay: 0.24, gain: 0.14 },
      { wave: 'sine', freq: 1760, delay: 0.28, decay: 0.24, gain: 0.08 },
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
  /** A feast milestone: three notes and one more, ringing on. */
  feast: {
    gain: 1.15,
    layers: [
      { wave: 'sine', freq: 659, decay: 0.16, gain: 0.2 },
      { wave: 'sine', freq: 988, delay: 0.07, decay: 0.16, gain: 0.2 },
      { wave: 'sine', freq: 1319, delay: 0.14, decay: 0.3, gain: 0.18 },
      { wave: 'triangle', freq: 1976, delay: 0.21, decay: 0.34, gain: 0.1 },
    ],
  },
  /** Nose to glass, or to tail, with lives to spare: a thud and a ring. */
  bump: {
    gain: 1.15,
    layers: [
      { wave: 'sine', freq: 170, to: 70, decay: 0.18, gain: 0.5 },
      {
        wave: 'noise',
        decay: 0.09,
        gain: 0.26,
        filter: { type: 'lowpass', freq: 700 },
      },
      { wave: 'sine', freq: 1568, delay: 0.01, decay: 0.16, gain: 0.07 },
    ],
  },
  /** The last life: the hit, and the breath going out of it. */
  crash: {
    gain: 1.15,
    layers: [
      { wave: 'sine', freq: 160, to: 42, decay: 0.4, gain: 0.46 },
      { wave: 'sawtooth', freq: 220, to: 45, decay: 0.55, gain: 0.2 },
      {
        wave: 'noise',
        decay: 0.3,
        gain: 0.3,
        filter: { type: 'lowpass', freq: 1400, to: 200 },
      },
    ],
  },
  /** One segment bursting as the body goes. */
  pop: {
    layers: [
      { wave: 'sine', freq: 420, to: 140, decay: 0.07, gain: 0.32 },
      {
        wave: 'noise',
        decay: 0.025,
        gain: 0.12,
        filter: { type: 'highpass', freq: 3000 },
      },
    ],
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
