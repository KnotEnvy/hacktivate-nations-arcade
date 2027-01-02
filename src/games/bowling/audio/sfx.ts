// The house sounds: hard maple, the crash of the deck, the pinsetter and a
// small crowd.

import type { Services } from '@/lib/types';
import type { LoopRecipe } from '@/services/sfxLoop';
import type { SfxLayer, SfxRecipe } from '@/services/sfxSynth';

/** A pin's hollow wooden knock. */
const clack = (freq: number, delay: number, gain: number): SfxLayer[] => [
  { wave: 'triangle', freq, to: freq * 0.82, delay, decay: 0.07, gain },
  { wave: 'sine', freq: freq * 2.3, delay, decay: 0.035, gain: gain * 0.45 },
  { wave: 'noise', delay, decay: 0.03, gain: gain * 0.7, filter: { type: 'bandpass', freq: freq * 3.4, q: 1.2 } },
];

const brass = (notes: Array<[number, number, number]>, gain = 0.22): SfxRecipe => ({
  layers: notes.flatMap(([freq, delay, decay]): SfxLayer[] => [
    { wave: 'sawtooth', freq, delay, attack: 0.012, decay, gain, filter: { type: 'lowpass', freq: freq * 4, q: 0.8 } },
    { wave: 'square', freq: freq * 0.5, delay, decay: decay * 0.8, gain: gain * 0.35 },
  ]),
});

/** The ball on its way, fed every frame while it rolls. */
export const LOOPS = {
  // Weight on hard maple: a low rumble, and the grain of the boards, with
  // only the slowest turning in it: any faster beat is heard as a flutter.
  roll: {
    layers: [
      { wave: 'noise', gain: 0.7, filter: { type: 'lowpass', freq: 210, q: 1 } },
      { wave: 'noise', gain: 0.6, filter: { type: 'lowpass', freq: 430, q: 0.9 }, throb: { hz: 1.7, depth: 0.1 } },
      { wave: 'sine', freq: 96, gain: 0.1, throb: { hz: 2.9, depth: 0.15 } },
    ],
  },
  // The same ball in a hard, hollow channel.
  trough: {
    layers: [
      { wave: 'noise', gain: 0.9, filter: { type: 'bandpass', freq: 310, q: 2.6 }, throb: { hz: 2.3, depth: 0.12 } },
      { wave: 'triangle', freq: 112, gain: 0.12, throb: { hz: 3.1, depth: 0.2 } },
    ],
  },
} satisfies Record<string, LoopRecipe>;

export const SFX = {
  release: {
    layers: [
      // The ball landing on the boards, and the air it pushes on the way.
      { wave: 'sine', freq: 130, to: 60, decay: 0.16, gain: 0.7 },
      { wave: 'noise', decay: 0.06, gain: 0.35, filter: { type: 'lowpass', freq: 900 } },
      { wave: 'noise', attack: 0.03, delay: 0.03, decay: 0.2, gain: 0.22, filter: { type: 'bandpass', freq: 500, to: 1500, q: 1.6 } },
      ...clack(190, 0.005, 0.22),
    ],
  },
  // The ball going through the pack: a deep thud, splintering wood, then the
  // last pins toppling ever further apart.
  crash: {
    layers: [
      { wave: 'sine', freq: 165, to: 44, decay: 0.34, gain: 0.8 },
      { wave: 'noise', decay: 0.2, gain: 0.7, filter: { type: 'bandpass', freq: 1500, to: 520, q: 0.5 } },
      { wave: 'noise', attack: 0.01, delay: 0.03, decay: 0.55, gain: 0.32, filter: { type: 'bandpass', freq: 760, to: 300, q: 0.8 } },
      ...clack(430, 0.008, 0.5),
      ...clack(520, 0.05, 0.36),
      ...clack(375, 0.1, 0.3),
      ...clack(585, 0.17, 0.22),
      ...clack(460, 0.27, 0.16),
      ...clack(545, 0.4, 0.1),
      ...clack(405, 0.56, 0.06),
    ],
  },
  /** Under a strike: the whole deck going over at once. */
  boom: {
    layers: [
      { wave: 'sine', freq: 95, to: 36, decay: 0.5, gain: 0.6 },
      { wave: 'noise', decay: 0.34, gain: 0.35, filter: { type: 'lowpass', freq: 700, to: 160 } },
      ...clack(470, 0.09, 0.3),
      ...clack(560, 0.15, 0.24),
      ...clack(390, 0.22, 0.2),
    ],
  },
  pin: { repeats: true, layers: clack(600, 0, 0.42) },
  pinLow: { repeats: true, layers: clack(440, 0, 0.42) },
  deck: { layers: clack(260, 0, 0.38) },
  gutter: {
    layers: [
      { wave: 'noise', decay: 0.3, gain: 0.5, filter: { type: 'bandpass', freq: 320, to: 150, q: 3 } },
      { wave: 'triangle', freq: 112, to: 70, decay: 0.34, gain: 0.45 },
    ],
  },
  post: {
    layers: [{ wave: 'sine', freq: 280, to: 120, decay: 0.14, gain: 0.55 }, { wave: 'triangle', freq: 610, decay: 0.05, gain: 0.2 }],
  },
  sweep: {
    layers: [
      { wave: 'sawtooth', freq: 62, to: 74, attack: 0.05, decay: 0.5, gain: 0.18, filter: { type: 'lowpass', freq: 420 } },
      { wave: 'noise', attack: 0.1, decay: 0.4, gain: 0.18, filter: { type: 'bandpass', freq: 700, q: 0.7 } },
    ],
  },
  setPins: { layers: [...clack(330, 0, 0.26), ...clack(300, 0.06, 0.22), ...clack(355, 0.11, 0.2)] },
  strike: brass([[392, 0, 0.16], [494, 0.09, 0.16], [587, 0.18, 0.16], [784, 0.29, 0.5]]),
  turkey: brass([[523, 0, 0.12], [523, 0.13, 0.12], [659, 0.26, 0.12], [880, 0.39, 0.55], [660, 0.39, 0.5]]),
  spare: brass([[440, 0, 0.16], [659, 0.12, 0.34]], 0.2),
  split: brass([[233, 0, 0.2], [220, 0.2, 0.42]], 0.2),
  cheer: {
    layers: [
      { wave: 'noise', attack: 0.16, decay: 0.9, gain: 0.34, filter: { type: 'bandpass', freq: 900, to: 1500, q: 0.6 } },
      { wave: 'noise', attack: 0.3, decay: 0.7, gain: 0.2, filter: { type: 'bandpass', freq: 2400, q: 1.4 } },
    ],
  },
  groan: {
    layers: [
      { wave: 'sawtooth', freq: 196, to: 130, attack: 0.12, decay: 0.55, gain: 0.12, filter: { type: 'lowpass', freq: 600 } },
      { wave: 'noise', attack: 0.1, decay: 0.45, gain: 0.16, filter: { type: 'bandpass', freq: 420, to: 260, q: 1.5 } },
    ],
  },
  select: { layers: [{ wave: 'triangle', freq: 660, decay: 0.07, gain: 0.3 }, { wave: 'triangle', freq: 990, delay: 0.05, decay: 0.09, gain: 0.24 }] },
  tick: { layers: [{ wave: 'square', freq: 880, decay: 0.025, gain: 0.1 }] },
  locked: { layers: [{ wave: 'square', freq: 150, decay: 0.14, gain: 0.2 }] },
  swing: { layers: [{ wave: 'sine', freq: 220, to: 440, decay: 0.18, gain: 0.2 }] },
  win: brass([[392, 0, 0.14], [392, 0.15, 0.14], [523, 0.3, 0.2], [659, 0.5, 0.2], [784, 0.7, 0.8], [523, 0.7, 0.7]]),
  lose: brass([[349, 0, 0.22], [294, 0.24, 0.22], [262, 0.48, 0.6]], 0.18),
  star: { layers: [{ wave: 'sine', freq: 1046, decay: 0.3, gain: 0.3 }, { wave: 'sine', freq: 1568, delay: 0.08, decay: 0.36, gain: 0.24 }] },
} satisfies Record<string, SfxRecipe>;

export type SoundId = keyof typeof SFX;

export function roll(services: Services, gutter: boolean, mph: number, volume: number, pan: number): void {
  services.audio?.playLoop?.(gutter ? LOOPS.trough : LOOPS.roll, {
    volume,
    pan: Math.max(-1, Math.min(1, pan)),
    rate: 0.45 + mph / 30,
  });
}

export function play(services: Services, id: SoundId, volume = 1, pan = 0, rate = 1): void {
  services.audio?.playSfx?.(SFX[id], { volume, pan: Math.max(-1, Math.min(1, pan)), rate });
}
