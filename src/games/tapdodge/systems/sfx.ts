// The night highway's own sounds: thrusters, sign chimes, a lorry horn for a
// RUSH. Played with AudioManager.playSfx.

import type { SfxRecipe } from '@/services/sfxSynth';

export const SFX = {
  /** The run begins: the thruster catches. */
  start: {
    layers: [
      {
        wave: 'noise',
        attack: 0.05,
        decay: 0.3,
        gain: 0.2,
        filter: { type: 'bandpass', freq: 500, to: 2600, q: 1.1 },
      },
      { wave: 'sawtooth', freq: 110, to: 220, decay: 0.26, gain: 0.1 },
    ],
  },
  /** One lane over. */
  hop: {
    layers: [
      {
        wave: 'noise',
        attack: 0.008,
        decay: 0.07,
        gain: 0.22,
        filter: { type: 'bandpass', freq: 2400, to: 1100, q: 1.6 },
      },
    ],
  },
  jump: {
    layers: [
      { wave: 'triangle', freq: 260, to: 720, decay: 0.16, gain: 0.26 },
      {
        wave: 'noise',
        attack: 0.02,
        decay: 0.14,
        gain: 0.14,
        filter: { type: 'highpass', freq: 1800 },
      },
    ],
  },
  duck: {
    layers: [
      { wave: 'triangle', freq: 420, to: 150, decay: 0.15, gain: 0.26 },
      {
        wave: 'noise',
        decay: 0.1,
        gain: 0.18,
        filter: { type: 'lowpass', freq: 700 },
      },
    ],
  },
  /** Fever climbs a level. */
  level: {
    layers: [
      { wave: 'triangle', freq: 587, decay: 0.12, gain: 0.2 },
      { wave: 'triangle', freq: 880, delay: 0.07, decay: 0.2, gain: 0.2 },
    ],
  },
  /** A close pass: the hazard whips by. */
  close: {
    layers: [
      {
        wave: 'noise',
        attack: 0.015,
        decay: 0.16,
        gain: 0.24,
        filter: { type: 'bandpass', freq: 3200, to: 600, q: 2.4 },
      },
      { wave: 'sine', freq: 1320, to: 1760, delay: 0.03, decay: 0.09, gain: 0.16 },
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
  /** A hull plate gone. */
  hit: {
    layers: [
      { wave: 'sine', freq: 150, to: 58, decay: 0.24, gain: 0.5 },
      {
        wave: 'noise',
        decay: 0.18,
        gain: 0.34,
        filter: { type: 'lowpass', freq: 1900, to: 300 },
      },
    ],
  },
  coin: {
    layers: [
      { wave: 'sine', freq: 1046, decay: 0.07, gain: 0.2 },
      { wave: 'sine', freq: 1568, delay: 0.045, decay: 0.1, gain: 0.18 },
    ],
  },
  gem: {
    layers: [
      { wave: 'sine', freq: 1175, decay: 0.12, gain: 0.2 },
      { wave: 'sine', freq: 1480, delay: 0.06, decay: 0.12, gain: 0.18 },
      { wave: 'sine', freq: 2349, delay: 0.12, decay: 0.24, gain: 0.14 },
    ],
  },
  /** A power capsule taken. */
  power: {
    layers: [
      { wave: 'sawtooth', freq: 220, to: 880, decay: 0.22, gain: 0.11 },
      { wave: 'triangle', freq: 440, to: 1320, delay: 0.04, decay: 0.2, gain: 0.18 },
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
  /** The ship breaks up. */
  crash: {
    layers: [
      {
        wave: 'noise',
        decay: 0.55,
        gain: 0.4,
        filter: { type: 'lowpass', freq: 2600, to: 120 },
      },
      { wave: 'sine', freq: 120, to: 34, decay: 0.5, gain: 0.45 },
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
