// Soap, water and brass. All original recipes.

import type { SfxRecipe } from '@/services/sfxSynth';

const blip = (
  freq: number,
  to: number,
  decay: number,
  gain: number,
  delay = 0
) => ({ wave: 'sine' as const, freq, to, decay, gain, delay });

const hiss = (freq: number, decay: number, gain: number, delay = 0) => ({
  wave: 'noise' as const,
  decay,
  gain,
  delay,
  filter: { type: 'bandpass' as const, freq, q: 1.2 },
});

export const SFX = {
  fire: {
    layers: [
      blip(240, 520, 0.12, 0.3),
      {
        wave: 'noise',
        attack: 0.02,
        decay: 0.14,
        gain: 0.18,
        filter: { type: 'lowpass', freq: 2200, to: 600 },
      },
    ],
  },
  bounce: { repeats: true, layers: [blip(760, 520, 0.065, 0.3), blip(300, 220, 0.05, 0.2)] },
  stick: { repeats: true, layers: [blip(300, 170, 0.1, 0.35), hiss(900, 0.03, 0.12)] },
  pop: {
    layers: [blip(520, 1250, 0.07, 0.34), hiss(3400, 0.035, 0.22, 0.01)],
  },
  splash: {
    layers: [
      blip(360, 140, 0.14, 0.2),
      {
        wave: 'noise',
        decay: 0.18,
        gain: 0.16,
        filter: { type: 'bandpass', freq: 1500, to: 500, q: 1 },
      },
    ],
  },
  slip: {
    layers: [blip(520, 390, 0.09, 0.22), blip(390, 240, 0.14, 0.22, 0.08)],
  },
  swap: {
    layers: [blip(520, 660, 0.06, 0.22), blip(660, 520, 0.06, 0.18, 0.06)],
  },
  ready: {
    layers: [
      blip(880, 880, 0.14, 0.22),
      blip(1320, 1320, 0.14, 0.2, 0.08),
      blip(1760, 1760, 0.24, 0.16, 0.16),
    ],
  },
  bomb: {
    layers: [
      blip(150, 40, 0.35, 0.7),
      {
        wave: 'noise',
        decay: 0.45,
        gain: 0.4,
        filter: { type: 'lowpass', freq: 1800, to: 200 },
      },
    ],
  },
  rainbow: {
    layers: [
      blip(523, 523, 0.18, 0.24),
      blip(659, 659, 0.18, 0.24, 0.06),
      blip(784, 784, 0.18, 0.24, 0.12),
      blip(1047, 1047, 0.18, 0.24, 0.18),
      blip(1319, 1319, 0.34, 0.24, 0.24),
    ],
  },
  lightning: {
    layers: [
      { wave: 'sawtooth', freq: 1800, to: 90, decay: 0.2, gain: 0.22 },
      hiss(5200, 0.18, 0.4),
      blip(110, 50, 0.3, 0.4, 0.05),
    ],
  },
  freeze: {
    layers: [
      blip(2093, 2093, 0.3, 0.14),
      blip(2637, 2637, 0.3, 0.12, 0.07),
      blip(3136, 3136, 0.45, 0.1, 0.14),
      hiss(6000, 0.4, 0.12),
    ],
  },
  star: {
    layers: [
      { wave: 'triangle', freq: 660, to: 1980, decay: 0.3, gain: 0.3 },
      hiss(4200, 0.2, 0.2, 0.08),
    ],
  },
  warn: {
    warning: true,
    layers: [
      { wave: 'sawtooth', freq: 120, to: 96, decay: 0.3, gain: 0.14 },
      { wave: 'square', freq: 900, decay: 0.06, gain: 0.06, delay: 0.16 },
    ],
  },
  ceiling: {
    layers: [
      { wave: 'square', freq: 196, to: 180, decay: 0.16, gain: 0.14 },
      blip(98, 55, 0.32, 0.6),
      hiss(2400, 0.3, 0.22, 0.05),
    ],
  },
  fever: {
    layers: [
      { wave: 'triangle', freq: 440, to: 880, decay: 0.2, gain: 0.3 },
      blip(1175, 1175, 0.3, 0.2, 0.12),
    ],
  },
  clear: {
    layers: [
      blip(523, 523, 0.22, 0.3),
      blip(659, 659, 0.22, 0.3, 0.12),
      blip(784, 784, 0.22, 0.3, 0.24),
      blip(1047, 1047, 0.6, 0.34, 0.36),
      blip(1568, 1568, 0.6, 0.18, 0.42),
    ],
  },
  star1: { layers: [blip(988, 1480, 0.18, 0.28)] },
  over: {
    layers: [
      { wave: 'triangle', freq: 392, to: 370, decay: 0.28, gain: 0.35 },
      {
        wave: 'triangle',
        freq: 294,
        to: 277,
        decay: 0.3,
        gain: 0.35,
        delay: 0.24,
      },
      {
        wave: 'triangle',
        freq: 196,
        to: 98,
        decay: 0.8,
        gain: 0.4,
        delay: 0.5,
      },
    ],
  },
  move: { layers: [blip(440, 520, 0.05, 0.2)] },
  confirm: {
    layers: [blip(440, 880, 0.14, 0.3), blip(660, 1320, 0.18, 0.2, 0.06)],
  },
} satisfies Record<string, SfxRecipe>;

export type SfxName = keyof typeof SFX;
