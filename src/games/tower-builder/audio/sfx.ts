// Paper, wood and street-band sounds. All original recipes.

import type { SfxRecipe } from '@/services/sfxSynth';

const paper = (freq: number, decay: number, gain: number, delay = 0) => ({
  wave: 'noise' as const,
  decay,
  gain,
  delay,
  filter: { type: 'bandpass' as const, freq, q: 1.4 },
});

const wood = (freq: number, decay: number, gain: number, delay = 0) => ({
  wave: 'triangle' as const,
  freq,
  to: freq * 0.6,
  decay,
  gain,
  delay,
});

const bell = (freq: number, decay: number, gain: number, delay = 0) => ({
  wave: 'sine' as const,
  freq,
  decay,
  gain,
  delay,
});

export const SFX = {
  release: {
    repeats: true,
    layers: [
      wood(480, 0.07, 0.6),
      wood(210, 0.08, 0.4),
      {
        wave: 'noise',
        attack: 0.05,
        decay: 0.24,
        gain: 0.32,
        filter: { type: 'bandpass', freq: 1400, to: 320, q: 2 },
      },
    ],
  },
  thud: {
    layers: [
      { wave: 'sine', freq: 130, to: 48, decay: 0.18, gain: 0.7 },
      paper(420, 0.1, 0.35),
    ],
  },
  heavy: {
    layers: [
      { wave: 'sine', freq: 96, to: 36, decay: 0.3, gain: 0.8 },
      { wave: 'square', freq: 420, to: 390, decay: 0.12, gain: 0.08 },
      paper(260, 0.16, 0.4),
    ],
  },
  good: {
    layers: [wood(330, 0.12, 0.45), bell(660, 0.18, 0.18, 0.02)],
  },
  perfect: {
    layers: [
      wood(392, 0.08, 0.4),
      bell(784, 0.3, 0.3, 0.01),
      bell(1175, 0.34, 0.2, 0.06),
      bell(1568, 0.3, 0.12, 0.11),
    ],
  },
  rip: {
    layers: [paper(2600, 0.09, 0.4), paper(1700, 0.12, 0.3, 0.03)],
  },
  shatter: {
    layers: [
      bell(2350, 0.12, 0.2),
      bell(3120, 0.1, 0.16, 0.03),
      bell(1870, 0.18, 0.14, 0.06),
      paper(5200, 0.14, 0.25),
    ],
  },
  grow: {
    layers: [
      { wave: 'triangle', freq: 260, to: 620, decay: 0.24, gain: 0.3 },
      bell(930, 0.2, 0.16, 0.14),
    ],
  },
  hold: {
    layers: [paper(1900, 0.06, 0.3), wood(440, 0.07, 0.25, 0.03)],
  },
  power: {
    layers: [
      bell(523, 0.14, 0.3),
      bell(784, 0.14, 0.3, 0.07),
      bell(1047, 0.26, 0.3, 0.14),
    ],
  },
  balloon: {
    layers: [{ wave: 'sine', freq: 420, to: 700, decay: 0.16, gain: 0.18 }],
  },
  job: {
    layers: [
      wood(392, 0.16, 0.4),
      wood(494, 0.16, 0.4, 0.11),
      wood(587, 0.16, 0.4, 0.22),
      bell(1175, 0.5, 0.25, 0.33),
    ],
  },
  biome: {
    layers: [
      { wave: 'sine', freq: 220, attack: 0.2, decay: 0.7, gain: 0.24 },
      { wave: 'sine', freq: 330, attack: 0.25, decay: 0.7, gain: 0.2 },
      { wave: 'sine', freq: 440, attack: 0.3, decay: 0.8, gain: 0.18 },
    ],
  },
  creak: {
    layers: [
      { wave: 'sawtooth', freq: 92, to: 70, decay: 0.34, gain: 0.12 },
      paper(700, 0.3, 0.12),
    ],
  },
  groan: {
    layers: [
      {
        wave: 'sawtooth',
        freq: 120,
        to: 48,
        hold: 0.25,
        decay: 0.8,
        gain: 0.3,
      },
      { wave: 'sine', freq: 70, to: 40, decay: 0.9, gain: 0.5 },
      paper(380, 0.6, 0.3, 0.1),
      wood(150, 0.12, 0.35, 0.35),
    ],
  },
  rescue: {
    layers: [bell(587, 0.2, 0.28), bell(880, 0.4, 0.28, 0.12)],
  },
  gustWarn: {
    gain: 2.8,
    layers: [
      {
        wave: 'noise',
        attack: 0.5,
        decay: 0.6,
        gain: 0.14,
        filter: { type: 'bandpass', freq: 500, to: 900, q: 3 },
      },
    ],
  },
  gust: {
    layers: [
      {
        wave: 'noise',
        attack: 0.3,
        hold: 0.9,
        decay: 0.7,
        gain: 0.24,
        filter: { type: 'bandpass', freq: 900, to: 380, q: 1.5 },
      },
    ],
  },
  cheer: {
    layers: [
      {
        wave: 'noise',
        attack: 0.08,
        hold: 0.12,
        decay: 0.4,
        gain: 0.18,
        filter: { type: 'bandpass', freq: 1100, q: 0.9 },
      },
      bell(700, 0.12, 0.08, 0.05),
      bell(920, 0.12, 0.08, 0.14),
    ],
  },
  gasp: {
    layers: [{ wave: 'triangle', freq: 340, to: 190, decay: 0.3, gain: 0.22 }],
  },
  miss: {
    layers: [
      { wave: 'sine', freq: 880, to: 160, decay: 0.7, gain: 0.3 },
      paper(600, 0.3, 0.3, 0.55),
    ],
  },
  collapse: {
    gain: 0.45,
    layers: [
      { wave: 'sine', freq: 90, to: 30, hold: 0.3, decay: 0.9, gain: 0.7 },
      {
        wave: 'noise',
        attack: 0.02,
        hold: 0.4,
        decay: 0.9,
        gain: 0.45,
        filter: { type: 'lowpass', freq: 900, to: 160 },
      },
      wood(180, 0.14, 0.4, 0.2),
      wood(140, 0.14, 0.4, 0.45),
      wood(110, 0.2, 0.4, 0.75),
    ],
  },
  net: {
    layers: [
      { wave: 'triangle', freq: 180, to: 540, decay: 0.3, gain: 0.45 },
      bell(660, 0.3, 0.2, 0.18),
    ],
  },
} satisfies Record<string, SfxRecipe>;

export type SfxName = keyof typeof SFX;
