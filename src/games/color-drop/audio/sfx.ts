// Kitchen sounds: wet plucks for popping drops that climb with the chain, a
// copper knock for crust, and steam when things boil.

import type { SfxLayer, SfxRecipe } from '@/services/sfxSynth';

const bloop = (
  freq: number,
  to: number,
  gain: number,
  delay = 0,
  decay = 0.09
): SfxLayer => ({
  wave: 'sine',
  freq,
  to,
  delay,
  attack: 0.008,
  decay,
  gain,
});

const steam = (
  delay: number,
  decay: number,
  gain: number,
  from: number,
  to: number
): SfxLayer => ({
  wave: 'noise',
  delay,
  attack: 0.02,
  decay,
  gain,
  filter: { type: 'bandpass', freq: from, to, q: 0.8 },
});

const bell = (
  freq: number,
  delay: number,
  gain: number,
  decay = 0.4
): SfxLayer[] => [
  { wave: 'triangle', freq, delay, decay, gain },
  {
    wave: 'sine',
    freq: freq * 3.01,
    delay,
    decay: decay * 0.35,
    gain: gain * 0.3,
  },
];

export const SFX = {
  pick: { layers: [bloop(420, 640, 0.24)] },
  swap: { layers: [bloop(300, 460, 0.2), bloop(520, 340, 0.14, 0.05)] },
  deny: {
    layers: [bloop(220, 150, 0.35, 0, 0.11), bloop(200, 130, 0.3, 0.09, 0.12)],
  },
  /** Played once a wave, pitched up the chain. */
  pop: {
    layers: [
      bloop(392, 784, 0.4, 0, 0.12),
      bloop(587, 1174, 0.2, 0.025, 0.1),
      steam(0, 0.04, 0.12, 2400, 1200),
    ],
  },
  born: { layers: [...bell(1046.5, 0, 0.22), ...bell(1568, 0.07, 0.2)] },
  beam: {
    layers: [
      steam(0, 0.24, 0.34, 600, 5200),
      {
        wave: 'sawtooth',
        freq: 180,
        to: 900,
        decay: 0.2,
        gain: 0.1,
        filter: { type: 'lowpass', freq: 2400 },
      },
    ],
  },
  bomb: {
    layers: [
      bloop(150, 44, 0.8, 0, 0.32),
      steam(0, 0.3, 0.42, 1400, 200),
      steam(0.07, 0.22, 0.18, 3600, 1800),
    ],
  },
  prism: {
    layers: [
      ...[523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98].flatMap((f, i) =>
        bell(f, i * 0.05, 0.18, 0.55)
      ),
      steam(0.05, 0.6, 0.16, 2000, 7000),
    ],
  },
  land: { layers: [bloop(260, 190, 0.16, 0, 0.05)] },
  crust: {
    layers: [
      {
        wave: 'noise',
        decay: 0.05,
        gain: 0.35,
        filter: { type: 'highpass', freq: 2600 },
      },
      { wave: 'square', freq: 640, to: 380, decay: 0.04, gain: 0.1 },
    ],
  },
  boil: {
    layers: [steam(0, 0.55, 0.3, 500, 2600), bloop(180, 520, 0.2, 0.05, 0.4)],
  },
  level: {
    layers: [
      ...bell(659.25, 0, 0.28),
      ...bell(830.61, 0.1, 0.28),
      ...bell(987.77, 0.2, 0.28),
      ...bell(1318.5, 0.34, 0.3, 0.8),
    ],
  },
  out: {
    layers: [
      ...bell(493.88, 0, 0.25),
      ...bell(415.3, 0.2, 0.25),
      ...bell(329.63, 0.42, 0.28, 0.9),
      bloop(160, 60, 0.3, 0.42, 0.6),
    ],
  },
  stir: {
    layers: [steam(0, 0.35, 0.25, 900, 2200), bloop(240, 420, 0.2, 0.1, 0.2)],
  },
} satisfies Record<string, SfxRecipe>;

export type SfxName = keyof typeof SFX;
