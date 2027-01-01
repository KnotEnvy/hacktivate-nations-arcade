// Wood, pencil and clockwork. Every recipe is original; repeats are pitched a
// little apart and thinned so a busy wall never turns into noise.

import type { SfxOptions, SfxRecipe } from '@/services/sfxSynth';

const knock = (freq: number, gain = 0.5, delay = 0): SfxRecipe['layers'] => [
  {
    wave: 'triangle',
    freq,
    to: freq * 0.55,
    decay: 0.09,
    gain,
    delay,
  },
  {
    wave: 'noise',
    decay: 0.035,
    gain: gain * 0.7,
    delay,
    filter: { type: 'bandpass', freq: freq * 5, q: 2.5 },
  },
];

const note = (
  freq: number,
  delay: number,
  decay = 0.5,
  gain = 0.3
): SfxRecipe['layers'] => [
  { wave: 'sine', freq, decay, gain, delay },
  {
    wave: 'sine',
    freq: freq * 2.76,
    decay: decay * 0.4,
    gain: gain * 0.3,
    delay,
  },
];

/** One tooth of a clockwork key. */
const ratchet = (freq: number, delay: number): SfxRecipe['layers'] => [
  { wave: 'noise', decay: 0.028, gain: 0.5, delay, filter: { type: 'bandpass', freq, q: 2 } },
  { wave: 'triangle', freq: freq * 0.36, decay: 0.03, gain: 0.24, delay },
];

const WINDING = [0, 0.1, 0.19, 0.27, 0.34, 0.4];

export const RECIPES = {
  pick: { layers: knock(520, 0.3), gain: 0.7 },
  turn: {
    layers: [...knock(660, 0.25), ...knock(780, 0.2, 0.05)],
    gain: 0.6,
  },
  lay: {
    layers: [
      ...knock(210, 0.8),
      ...knock(165, 0.6, 0.045),
      {
        wave: 'noise',
        delay: 0.07,
        attack: 0.02,
        decay: 0.22,
        gain: 0.18,
        filter: { type: 'highpass', freq: 3200, to: 5200 },
      },
    ],
  },
  scratch: {
    layers: [
      {
        wave: 'noise',
        attack: 0.03,
        hold: 0.08,
        decay: 0.1,
        gain: 0.22,
        filter: { type: 'bandpass', freq: 2600, to: 4800, q: 1.4 },
      },
    ],
  },
  nope: {
    layers: [
      { wave: 'square', freq: 150, to: 110, decay: 0.12, gain: 0.18 },
      {
        wave: 'square',
        freq: 120,
        to: 90,
        decay: 0.12,
        gain: 0.18,
        delay: 0.09,
      },
    ],
  },
  build: {
    layers: [
      ...knock(330, 0.5),
      ...knock(440, 0.45, 0.07),
      {
        wave: 'square',
        freq: 1200,
        decay: 0.02,
        gain: 0.14,
        delay: 0.15,
      },
      {
        wave: 'square',
        freq: 1500,
        decay: 0.02,
        gain: 0.14,
        delay: 0.19,
      },
    ],
  },
  upgrade: {
    layers: [
      ...note(523, 0, 0.2),
      ...note(659, 0.07, 0.2),
      ...note(880, 0.14, 0.4),
    ],
    gain: 0.8,
  },
  sell: {
    layers: [...note(880, 0, 0.12), ...note(587, 0.06, 0.2)],
    gain: 0.7,
  },
  fuse: {
    layers: [
      ...knock(130, 0.9),
      {
        wave: 'noise',
        delay: 0.05,
        decay: 0.3,
        gain: 0.3,
        filter: { type: 'bandpass', freq: 900, q: 4 },
      },
      ...note(392, 0.12, 0.7, 0.28),
      ...note(523, 0.2, 0.7, 0.28),
      ...note(784, 0.28, 0.9, 0.3),
    ],
  },
  pegger: {
    layers: [
      { wave: 'triangle', freq: 900, to: 380, decay: 0.035, gain: 0.25 },
      {
        wave: 'noise',
        decay: 0.02,
        gain: 0.2,
        filter: { type: 'highpass', freq: 2500 },
      },
    ],
  },
  mallet: {
    layers: [
      { wave: 'sine', freq: 140, to: 60, decay: 0.16, gain: 0.6 },
      ...knock(250, 0.3),
    ],
  },
  glue: {
    layers: [
      { wave: 'sine', freq: 190, to: 420, decay: 0.09, gain: 0.3 },
      {
        wave: 'noise',
        delay: 0.05,
        decay: 0.09,
        gain: 0.16,
        filter: { type: 'lowpass', freq: 900 },
      },
    ],
  },
  chalk: {
    gain: 1.4,
    layers: [
      {
        wave: 'noise',
        attack: 0.01,
        decay: 0.09,
        gain: 0.24,
        filter: { type: 'bandpass', freq: 3600, to: 2400, q: 3 },
      },
    ],
  },
  longbow: {
    layers: [
      { wave: 'sawtooth', freq: 220, to: 95, decay: 0.13, gain: 0.18 },
      { wave: 'triangle', freq: 660, to: 330, decay: 0.08, gain: 0.22 },
    ],
  },
  dynamo: {
    layers: [
      { wave: 'sawtooth', freq: 1400, to: 300, decay: 0.09, gain: 0.12 },
      {
        wave: 'noise',
        decay: 0.11,
        gain: 0.2,
        filter: { type: 'bandpass', freq: 5200, to: 1800, q: 2 },
      },
    ],
  },
  clink: {
    layers: [
      { wave: 'triangle', freq: 1750, to: 1500, decay: 0.07, gain: 0.2 },
      { wave: 'sine', freq: 2630, decay: 0.05, gain: 0.1 },
    ],
  },
  /** A spring letting go: a toy comes apart. */
  sproing: {
    layers: [
      { wave: 'triangle', freq: 300, to: 900, decay: 0.07, gain: 0.3 },
      { wave: 'sine', freq: 900, to: 260, decay: 0.16, gain: 0.2, delay: 0.05 },
    ],
  },
  // The toy's fist on the lid of the chest, and the lid answering.
  leak: {
    layers: [
      ...knock(165, 0.8),
      ...knock(140, 0.7, 0.13),
      { wave: 'sine', freq: 92, to: 44, decay: 0.26, gain: 0.55, delay: 0.13 },
      { wave: 'triangle', freq: 233, to: 147, decay: 0.3, gain: 0.26, delay: 0.16 },
    ],
  },
  tick: {
    gain: 2.2,
    layers: [
      {
        wave: 'noise',
        decay: 0.018,
        gain: 0.3,
        filter: { type: 'bandpass', freq: 4200, q: 6 },
      },
    ],
  },
  tock: {
    gain: 2.4,
    layers: [
      {
        wave: 'noise',
        decay: 0.022,
        gain: 0.3,
        filter: { type: 'bandpass', freq: 2900, q: 6 },
      },
    ],
  },
  // A key wound in a clockwork back, faster and faster, then off they go.
  march: {
    layers: [
      ...WINDING.flatMap((delay, i) => ratchet(1250 + i * 90, delay)),
      ...knock(180, 0.6, 0.5),
      ...knock(180, 0.5, 0.64),
      ...knock(240, 0.7, 0.78),
      ...note(392, 0.8, 0.35, 0.2),
    ],
  },
  wave: {
    layers: [
      ...note(659, 0, 0.3),
      ...note(784, 0.1, 0.3),
      ...note(988, 0.2, 0.6),
    ],
  },
  boss: {
    layers: [
      {
        wave: 'sawtooth',
        freq: 82,
        to: 62,
        attack: 0.05,
        hold: 0.3,
        decay: 0.7,
        gain: 0.3,
      },
      { wave: 'sine', freq: 41, decay: 1.1, gain: 0.5 },
      ...note(196, 0.1, 1.1, 0.25),
      ...note(208, 0.5, 1, 0.25),
    ],
  },
  bell: { layers: [...note(1047, 0, 0.8, 0.3)], gain: 0.7 },
  tune: {
    layers: [
      ...note(1319, 0, 0.25, 0.2),
      ...note(1109, 0.14, 0.25, 0.2),
      ...note(1175, 0.28, 0.25, 0.2),
      ...note(880, 0.42, 0.5, 0.2),
    ],
  },
  wind: {
    layers: [
      ...knock(700, 0.3),
      ...knock(760, 0.3, 0.1),
      ...knock(820, 0.3, 0.2),
      ...knock(880, 0.3, 0.3),
    ],
  },
  dig: {
    layers: [
      {
        wave: 'noise',
        attack: 0.05,
        hold: 0.15,
        decay: 0.2,
        gain: 0.3,
        filter: { type: 'lowpass', freq: 500, to: 250 },
      },
    ],
  },
  crush: {
    layers: [
      ...knock(120, 1),
      ...knock(95, 0.8, 0.06),
      {
        wave: 'noise',
        decay: 0.4,
        gain: 0.35,
        filter: { type: 'lowpass', freq: 1800, to: 300 },
      },
    ],
  },
  star: { layers: [...note(1047, 0, 0.5), ...note(1568, 0.06, 0.6)] },
  win: {
    layers: [
      ...note(523, 0, 0.3),
      ...note(659, 0.16, 0.3),
      ...note(784, 0.32, 0.3),
      ...note(1047, 0.48, 0.9),
      ...note(784, 0.64, 0.2),
      ...note(1319, 0.8, 1.2),
    ],
  },
  lose: {
    layers: [
      ...note(392, 0, 0.4),
      ...note(370, 0.3, 0.4),
      ...note(294, 0.6, 1.2),
      {
        wave: 'triangle',
        freq: 220,
        to: 70,
        delay: 0.7,
        attack: 0.1,
        decay: 1,
        gain: 0.25,
      },
    ],
  },
} satisfies Record<string, SfxRecipe>;

export type SfxName = keyof typeof RECIPES;

/** Shortest gap between two of the same sound, in seconds. */
const GAPS: Partial<Record<SfxName, number>> = {
  pegger: 0.09,
  mallet: 0.14,
  glue: 0.16,
  chalk: 0.18,
  longbow: 0.12,
  dynamo: 0.14,
  clink: 0.07,
  sproing: 0.09,
  leak: 0.2,
  nope: 0.2,
  bell: 0.4,
  crush: 0.2,
};

interface Player {
  playSfx?: (recipe: SfxRecipe, options?: SfxOptions) => void;
}

export class SiegeAudio {
  private clock = 0;
  private readonly last = new Map<SfxName, number>();
  private tickIn = 0;
  private tock = false;

  constructor(private readonly player: () => Player | undefined) {}

  reset(): void {
    this.last.clear();
    this.clock = 0;
    this.tickIn = 0;
  }

  update(dt: number): void {
    this.clock += dt;
  }

  play(name: SfxName, volume = 1, pan = 0, rate = 1): void {
    const gap = GAPS[name] ?? 0.03;
    const last = this.last.get(name);
    if (last !== undefined && this.clock - last < gap) return;
    this.last.set(name, this.clock);
    this.player()?.playSfx?.(RECIPES[name], {
      volume,
      pan,
      rate: rate * (0.96 + Math.random() * 0.08),
    });
  }

  /** The workshop clock: quicker and louder as toys near the box. */
  heartbeat(dt: number, danger: number): void {
    this.tickIn -= dt;
    if (this.tickIn > 0) return;
    this.tickIn = 0.95 - 0.73 * danger;
    this.tock = !this.tock;
    this.play(this.tock ? 'tock' : 'tick', 0.18 + 0.55 * danger);
  }
}
