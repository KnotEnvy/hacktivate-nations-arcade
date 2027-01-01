// The course's own sounds: wooden knocks, felt, a ceramic cup and garden chimes.

import type { LoopRecipe } from '@/services/sfxLoop';
import type { SfxLayer, SfxRecipe } from '@/services/sfxSynth';
import type { Services } from '@/lib/types';

/** A struck wooden bar. */
const wood = (freq: number, delay = 0, gain = 0.4, decay = 0.09): SfxLayer[] => [
  { wave: 'triangle', freq, delay, decay, gain },
  { wave: 'sine', freq: freq * 2.76, delay, decay: decay * 0.4, gain: gain * 0.4 },
  { wave: 'noise', delay, decay: 0.014, gain: gain * 0.5, filter: { type: 'bandpass', freq: freq * 4, q: 1.6 } },
];

const chime = (freqs: number[], step: number, gain = 0.3): SfxRecipe => ({
  layers: freqs.flatMap((f, i): SfxLayer[] => [
    { wave: 'sine', freq: f, delay: i * step, decay: 0.42, gain },
    { wave: 'sine', freq: f * 3.01, delay: i * step, decay: 0.12, gain: gain * 0.22 },
  ]),
});

/** A small hard ball on felt, fed every frame while it rolls. */
export const ROLL: LoopRecipe = {
  layers: [
    { wave: 'noise', gain: 0.42, filter: { type: 'lowpass', freq: 380, q: 0.5 } },
    { wave: 'noise', gain: 0.4, filter: { type: 'lowpass', freq: 150, q: 0.8 }, throb: { hz: 4.3, depth: 0.15 } },
    { wave: 'sine', freq: 92, gain: 0.05 },
  ],
};

export const SFX = {
  putt: {
    layers: [
      { wave: 'noise', decay: 0.02, gain: 0.7, filter: { type: 'highpass', freq: 1800 } },
      ...wood(520, 0, 0.55, 0.07),
    ],
  },
  wall: { layers: wood(330, 0, 0.45) },
  bumper: {
    layers: [
      { wave: 'sine', freq: 640, to: 320, decay: 0.16, gain: 0.45 },
      { wave: 'square', freq: 1280, to: 640, decay: 0.06, gain: 0.12 },
    ],
  },
  mechanism: { layers: wood(190, 0, 0.55, 0.12) },
  sand: {
    layers: [{ wave: 'noise', attack: 0.02, decay: 0.2, gain: 0.45, filter: { type: 'bandpass', freq: 1500, to: 600, q: 0.6 } }],
  },
  splash: {
    layers: [
      { wave: 'noise', decay: 0.34, gain: 0.55, filter: { type: 'lowpass', freq: 3200, to: 340 } },
      { wave: 'sine', freq: 340, to: 900, delay: 0.1, decay: 0.08, gain: 0.22 },
      { wave: 'sine', freq: 280, to: 720, delay: 0.21, decay: 0.08, gain: 0.16 },
      // The plunge under the spray.
      { wave: 'sine', freq: 190, to: 62, decay: 0.22, gain: 0.34 },
      { wave: 'noise', delay: 0.16, decay: 0.2, gain: 0.14, filter: { type: 'highpass', freq: 3400 } },
    ],
  },
  jump: { layers: [{ wave: 'triangle', freq: 260, to: 720, decay: 0.2, gain: 0.3 }] },
  land: { layers: wood(150, 0, 0.5, 0.1) },
  lip: {
    layers: [
      { wave: 'sine', freq: 1480, decay: 0.07, gain: 0.3 },
      { wave: 'sine', freq: 1180, delay: 0.06, decay: 0.09, gain: 0.26 },
      { wave: 'sine', freq: 940, delay: 0.13, decay: 0.12, gain: 0.2 },
    ],
  },
  /** The ball against the flagstick: a thin, hollow rod that shivers. */
  stick: {
    layers: [
      { wave: 'sine', freq: 1240, decay: 0.16, gain: 0.34 },
      { wave: 'sine', freq: 1985, decay: 0.07, gain: 0.16 },
      { wave: 'triangle', freq: 415, decay: 0.05, gain: 0.3 },
      { wave: 'noise', decay: 0.012, gain: 0.3, filter: { type: 'bandpass', freq: 2600, q: 1.2 } },
      { wave: 'sine', freq: 1240, delay: 0.055, decay: 0.1, gain: 0.1 },
    ],
  },
  cup: {
    layers: [
      { wave: 'sine', freq: 760, to: 300, decay: 0.09, gain: 0.5 },
      ...wood(230, 0.09, 0.5, 0.12),
      ...wood(205, 0.19, 0.34, 0.1),
      // It rattles to rest at the bottom.
      ...wood(262, 0.27, 0.16, 0.05),
      ...wood(247, 0.32, 0.09, 0.04),
    ],
  },
  /** The weight behind a hard putt. */
  thump: {
    layers: [
      { wave: 'sine', freq: 170, to: 64, decay: 0.13, gain: 0.5 },
      { wave: 'noise', decay: 0.03, gain: 0.22, filter: { type: 'lowpass', freq: 500 } },
    ],
  },
  /** It stopped on the doorstep. */
  near: {
    layers: [
      { wave: 'sine', freq: 659, decay: 0.16, gain: 0.24 },
      { wave: 'sine', freq: 554, delay: 0.14, decay: 0.3, gain: 0.22 },
      { wave: 'triangle', freq: 277, delay: 0.14, decay: 0.24, gain: 0.12 },
    ],
  },
  tunnelIn: { layers: [{ wave: 'noise', attack: 0.04, decay: 0.3, gain: 0.4, filter: { type: 'bandpass', freq: 900, to: 220, q: 3 } }] },
  tunnelOut: { layers: [{ wave: 'noise', attack: 0.02, decay: 0.16, gain: 0.4, filter: { type: 'bandpass', freq: 300, to: 1100, q: 3 } }, ...wood(280, 0.12, 0.3)] },
  tick: { layers: [{ wave: 'sine', freq: 880, decay: 0.03, gain: 0.18 }] },
  tap: { layers: wood(587, 0, 0.3) },
  stamp: { layers: wood(147, 0, 0.6, 0.14) },
  nice: chime([587, 784, 988], 0.07),
  great: chime([523, 659, 784, 1047], 0.08),
  ace: chime([523, 659, 784, 1047, 784, 1047, 1319], 0.085, 0.34),
  oh: { layers: [{ wave: 'triangle', freq: 330, to: 220, decay: 0.26, gain: 0.3 }] },
} satisfies Record<string, SfxRecipe>;

export type SfxName = keyof typeof SFX;

export function play(services: Services, name: SfxName, volume = 1, pan = 0, pitch = 1): void {
  services.audio?.playSfx?.(SFX[name], {
    volume,
    rate: pitch * (0.96 + Math.random() * 0.08),
    pan,
  });
}
