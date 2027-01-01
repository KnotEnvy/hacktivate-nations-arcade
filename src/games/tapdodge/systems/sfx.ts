// The night highway's own sounds: thrusters, sign chimes, a lorry horn for a
// RUSH. Played with AudioManager.playSfx.

import type { SfxRecipe } from '@/services/sfxSynth';

export const SFX = {
  /** The run begins: the thruster catches, then two rising pips. */
  start: {
    layers: [
      {
        wave: 'noise',
        attack: 0.05,
        decay: 0.34,
        gain: 0.24,
        filter: { type: 'bandpass', freq: 400, to: 2800, q: 1.1 },
      },
      { wave: 'sawtooth', freq: 110, to: 330, decay: 0.3, gain: 0.12 },
      { wave: 'triangle', freq: 660, delay: 0.16, decay: 0.12, gain: 0.18 },
      { wave: 'triangle', freq: 990, delay: 0.25, decay: 0.2, gain: 0.16 },
    ],
  },
  /** One lane over: a puff of thruster, a tick, a little weight. */
  hop: {
    gain: 1.2,
    layers: [
      {
        wave: 'noise',
        attack: 0.006,
        decay: 0.07,
        gain: 0.24,
        filter: { type: 'bandpass', freq: 2600, to: 1200, q: 1.6 },
      },
      { wave: 'triangle', freq: 620, to: 440, decay: 0.05, gain: 0.2 },
      { wave: 'sine', freq: 180, to: 120, decay: 0.05, gain: 0.16 },
    ],
  },
  /** Up off the road: a spring. */
  jump: {
    gain: 1.15,
    layers: [
      { wave: 'triangle', freq: 260, to: 780, decay: 0.18, gain: 0.28 },
      { wave: 'sine', freq: 520, to: 1560, delay: 0.02, decay: 0.14, gain: 0.12 },
      {
        wave: 'noise',
        attack: 0.02,
        decay: 0.16,
        gain: 0.14,
        filter: { type: 'highpass', freq: 1800 },
      },
    ],
  },
  /** Flat to the road: a dive and the belly touching down. */
  duck: {
    gain: 1.15,
    layers: [
      { wave: 'triangle', freq: 440, to: 130, decay: 0.17, gain: 0.28 },
      { wave: 'sine', freq: 110, to: 60, decay: 0.14, gain: 0.3 },
      {
        wave: 'noise',
        decay: 0.1,
        gain: 0.18,
        filter: { type: 'lowpass', freq: 800 },
      },
    ],
  },
  /** Fever climbs a level. */
  level: {
    layers: [
      { wave: 'triangle', freq: 587, decay: 0.12, gain: 0.2 },
      { wave: 'triangle', freq: 880, delay: 0.07, decay: 0.2, gain: 0.2 },
      { wave: 'sine', freq: 1174, delay: 0.14, decay: 0.22, gain: 0.12 },
    ],
  },
  /** A close pass: the hazard whips by and the hull rings. */
  close: {
    gain: 1.2,
    layers: [
      {
        wave: 'noise',
        attack: 0.012,
        decay: 0.17,
        gain: 0.3,
        filter: { type: 'bandpass', freq: 3400, to: 500, q: 2.6 },
      },
      { wave: 'sine', freq: 1320, to: 1980, delay: 0.03, decay: 0.11, gain: 0.2 },
      { wave: 'triangle', freq: 660, delay: 0.03, decay: 0.06, gain: 0.1 },
    ],
  },
  /** Jumped a LOW beam clean: two notes up. */
  over_beam: {
    gain: 1.15,
    layers: [
      { wave: 'triangle', freq: 784, decay: 0.08, gain: 0.24 },
      { wave: 'triangle', freq: 1175, delay: 0.07, decay: 0.18, gain: 0.24 },
      {
        wave: 'noise',
        attack: 0.03,
        decay: 0.12,
        gain: 0.1,
        filter: { type: 'highpass', freq: 2500 },
      },
    ],
  },
  /** Ducked a HIGH beam clean: the same two notes, down. */
  under: {
    gain: 1.15,
    layers: [
      { wave: 'triangle', freq: 1175, decay: 0.08, gain: 0.24 },
      { wave: 'triangle', freq: 784, delay: 0.07, decay: 0.18, gain: 0.24 },
      {
        wave: 'noise',
        attack: 0.03,
        decay: 0.12,
        gain: 0.12,
        filter: { type: 'lowpass', freq: 900 },
      },
    ],
  },
  /** The shield takes the hit. */
  shield: {
    layers: [
      { wave: 'sine', freq: 932, decay: 0.26, gain: 0.22 },
      { wave: 'sine', freq: 1397, decay: 0.2, gain: 0.14 },
      { wave: 'square', freq: 233, decay: 0.07, gain: 0.1 },
    ],
  },
  /** A hull plate gone: a thump, the crunch, and metal ringing off. */
  hit: {
    gain: 1.2,
    layers: [
      { wave: 'sine', freq: 150, to: 52, decay: 0.26, gain: 0.5 },
      {
        wave: 'noise',
        decay: 0.18,
        gain: 0.36,
        filter: { type: 'lowpass', freq: 2200, to: 300 },
      },
      { wave: 'square', freq: 392, to: 196, delay: 0.02, decay: 0.12, gain: 0.08 },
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
      { wave: 'sine', freq: 1046, decay: 0.07, gain: 0.22 },
      { wave: 'sine', freq: 1568, delay: 0.045, decay: 0.13, gain: 0.2 },
    ],
  },
  /** A gem: three rising notes and a shimmer left in the air. */
  gem: {
    gain: 1.15,
    layers: [
      { wave: 'sine', freq: 1175, decay: 0.12, gain: 0.2 },
      { wave: 'sine', freq: 1480, delay: 0.06, decay: 0.12, gain: 0.18 },
      { wave: 'sine', freq: 2349, delay: 0.12, decay: 0.3, gain: 0.16 },
      {
        wave: 'noise',
        delay: 0.12,
        attack: 0.02,
        decay: 0.26,
        gain: 0.06,
        filter: { type: 'highpass', freq: 6000 },
      },
    ],
  },
  /** A power capsule taken: it charges, then locks in. */
  power: {
    gain: 1.15,
    layers: [
      { wave: 'sawtooth', freq: 220, to: 880, decay: 0.22, gain: 0.11 },
      { wave: 'triangle', freq: 440, to: 1320, delay: 0.04, decay: 0.2, gain: 0.18 },
      { wave: 'sine', freq: 1320, delay: 0.22, decay: 0.22, gain: 0.16 },
      { wave: 'sine', freq: 1760, delay: 0.22, decay: 0.22, gain: 0.1 },
    ],
  },
  /** The drone's bolt breaks a crate. */
  zap: {
    layers: [
      { wave: 'square', freq: 1900, to: 320, decay: 0.08, gain: 0.1 },
      {
        wave: 'noise',
        decay: 0.05,
        gain: 0.16,
        filter: { type: 'highpass', freq: 2400 },
      },
    ],
  },
  /** A new zone: the overhead sign flips. */
  zone: {
    layers: [
      { wave: 'sine', freq: 659, decay: 0.3, gain: 0.22 },
      { wave: 'sine', freq: 988, delay: 0.12, decay: 0.36, gain: 0.2 },
    ],
  },
  /** RUSH inbound: two blasts of a horn. */
  warn: {
    warning: true,
    layers: [
      { wave: 'sawtooth', freq: 233, hold: 0.12, decay: 0.08, gain: 0.13 },
      { wave: 'sawtooth', freq: 294, hold: 0.12, decay: 0.08, gain: 0.1 },
      {
        wave: 'sawtooth',
        freq: 233,
        delay: 0.26,
        hold: 0.18,
        decay: 0.1,
        gain: 0.13,
      },
      {
        wave: 'sawtooth',
        freq: 294,
        delay: 0.26,
        hold: 0.18,
        decay: 0.1,
        gain: 0.1,
      },
    ],
  },
  /** The RUSH begins. */
  rush: {
    layers: [
      {
        wave: 'noise',
        attack: 0.12,
        decay: 0.4,
        gain: 0.3,
        filter: { type: 'bandpass', freq: 250, to: 3400, q: 1.1 },
      },
    ],
  },
  /** Flew the RUSH out. */
  clear: {
    layers: [
      { wave: 'triangle', freq: 523, decay: 0.12, gain: 0.22 },
      { wave: 'triangle', freq: 784, delay: 0.09, decay: 0.12, gain: 0.22 },
      { wave: 'triangle', freq: 1046, delay: 0.18, decay: 0.3, gain: 0.22 },
    ],
  },
  /** The ship breaks up: the blast, the drop, and pieces coming down. */
  crash: {
    gain: 1.2,
    layers: [
      {
        wave: 'noise',
        decay: 0.6,
        gain: 0.42,
        filter: { type: 'lowpass', freq: 3000, to: 110 },
      },
      { wave: 'sine', freq: 130, to: 32, decay: 0.55, gain: 0.48 },
      { wave: 'sawtooth', freq: 300, to: 60, decay: 0.3, gain: 0.1 },
      {
        wave: 'noise',
        delay: 0.22,
        decay: 0.09,
        gain: 0.14,
        filter: { type: 'bandpass', freq: 1800, q: 2 },
      },
      {
        wave: 'noise',
        delay: 0.38,
        decay: 0.12,
        gain: 0.1,
        filter: { type: 'bandpass', freq: 1100, q: 2 },
      },
    ],
  },
  /** The report is dismissed. */
  tap: {
    layers: [{ wave: 'sine', freq: 620, decay: 0.05, gain: 0.2 }],
  },
  /** End of the run. */
  over: {
    layers: [
      { wave: 'triangle', freq: 523, decay: 0.18, gain: 0.22 },
      { wave: 'triangle', freq: 392, delay: 0.15, decay: 0.2, gain: 0.22 },
      { wave: 'triangle', freq: 262, delay: 0.31, decay: 0.45, gain: 0.24 },
    ],
  },
} satisfies Record<string, SfxRecipe>;

export type SfxName = keyof typeof SFX;
