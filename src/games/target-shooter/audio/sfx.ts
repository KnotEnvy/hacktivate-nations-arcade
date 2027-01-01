// The gallery's voice: rifle reports, tin, glass, clay and brass, and a little
// calliope pipe that climbs with the combo.

import type { AudioManager } from '@/services/AudioManager';
import type { SfxOptions, SfxRecipe } from '@/services/sfxSynth';
import type { RifleId } from '../content/rifles';
import type { TargetKind } from '../core/types';

const REPORTS: Record<RifleId, SfxRecipe> = {
  penny: {
    repeats: true,
    layers: [
      {
        wave: 'noise',
        decay: 0.13,
        gain: 0.62,
        filter: { type: 'lowpass', freq: 3100, to: 420 },
      },
      { wave: 'triangle', freq: 180, to: 52, decay: 0.12, gain: 0.55 },
      {
        wave: 'noise',
        delay: 0.07,
        decay: 0.22,
        gain: 0.1,
        filter: { type: 'bandpass', freq: 900, q: 0.8 },
      },
    ],
  },
  repeater: {
    repeats: true,
    gain: 0.85,
    layers: [
      {
        wave: 'noise',
        decay: 0.07,
        gain: 0.55,
        filter: { type: 'bandpass', freq: 1900, to: 800, q: 0.6 },
      },
      { wave: 'square', freq: 210, to: 90, decay: 0.05, gain: 0.3 },
    ],
  },
  longcase: {
    repeats: true,
    layers: [
      {
        wave: 'noise',
        decay: 0.2,
        gain: 0.66,
        filter: { type: 'lowpass', freq: 3900, to: 300 },
      },
      { wave: 'sine', freq: 130, to: 36, decay: 0.26, gain: 0.75 },
      {
        wave: 'noise',
        delay: 0.12,
        decay: 0.55,
        gain: 0.12,
        filter: { type: 'bandpass', freq: 620, q: 1.1 },
      },
    ],
  },
  salt: {
    repeats: true,
    layers: [
      {
        wave: 'noise',
        decay: 0.3,
        gain: 0.72,
        filter: { type: 'lowpass', freq: 2400, to: 220 },
      },
      { wave: 'sine', freq: 108, to: 30, decay: 0.3, gain: 0.8 },
      { wave: 'sawtooth', freq: 90, to: 40, decay: 0.09, gain: 0.25 },
    ],
  },
};

const tin: SfxRecipe = {
  layers: [
    { wave: 'triangle', freq: 1180, decay: 0.19, gain: 0.3 },
    { wave: 'sine', freq: 2870, decay: 0.09, gain: 0.16 },
    { wave: 'square', freq: 590, to: 560, decay: 0.05, gain: 0.12 },
    {
      wave: 'noise',
      decay: 0.03,
      gain: 0.25,
      filter: { type: 'highpass', freq: 3000 },
    },
  ],
};

const glass: SfxRecipe = {
  layers: [
    {
      wave: 'noise',
      decay: 0.26,
      gain: 0.4,
      filter: { type: 'highpass', freq: 3600 },
    },
    { wave: 'sine', freq: 3100, decay: 0.12, gain: 0.18 },
    { wave: 'sine', freq: 4180, delay: 0.04, decay: 0.14, gain: 0.13 },
    { wave: 'sine', freq: 2360, delay: 0.09, decay: 0.16, gain: 0.1 },
  ],
};

const clay: SfxRecipe = {
  layers: [
    {
      wave: 'noise',
      decay: 0.16,
      gain: 0.55,
      filter: { type: 'bandpass', freq: 1500, to: 500, q: 0.9 },
    },
    { wave: 'triangle', freq: 240, to: 110, decay: 0.08, gain: 0.3 },
  ],
};

const bell: SfxRecipe = {
  layers: [
    { wave: 'sine', freq: 660, decay: 1.1, gain: 0.34 },
    { wave: 'sine', freq: 1328, decay: 0.7, gain: 0.18 },
    { wave: 'sine', freq: 1785, decay: 0.45, gain: 0.12 },
    { wave: 'triangle', freq: 2640, decay: 0.12, gain: 0.12 },
  ],
};

const wood: SfxRecipe = {
  layers: [
    { wave: 'triangle', freq: 310, to: 180, decay: 0.07, gain: 0.45 },
    {
      wave: 'noise',
      decay: 0.04,
      gain: 0.3,
      filter: { type: 'bandpass', freq: 1100, q: 1.5 },
    },
  ],
};

const clank: SfxRecipe = {
  layers: [
    { wave: 'square', freq: 330, to: 300, decay: 0.09, gain: 0.2 },
    { wave: 'sine', freq: 1510, decay: 0.24, gain: 0.2 },
    { wave: 'sine', freq: 867, decay: 0.3, gain: 0.18 },
    {
      wave: 'noise',
      decay: 0.05,
      gain: 0.35,
      filter: { type: 'bandpass', freq: 2200, q: 1 },
    },
  ],
};

const pipe: SfxRecipe = {
  gain: 0.7,
  layers: [
    {
      wave: 'square',
      freq: 523,
      attack: 0.012,
      hold: 0.04,
      decay: 0.12,
      gain: 0.09,
      filter: { type: 'lowpass', freq: 2400 },
    },
    {
      wave: 'sine',
      freq: 1046,
      attack: 0.012,
      hold: 0.04,
      decay: 0.14,
      gain: 0.14,
    },
  ],
};

const RECIPES = {
  lever: {
    layers: [
      {
        wave: 'noise',
        decay: 0.04,
        gain: 0.3,
        filter: { type: 'bandpass', freq: 1800, q: 2 },
      },
      { wave: 'square', freq: 190, delay: 0.09, decay: 0.04, gain: 0.14 },
      {
        wave: 'noise',
        delay: 0.09,
        decay: 0.05,
        gain: 0.28,
        filter: { type: 'bandpass', freq: 1200, q: 2 },
      },
    ],
  },
  loaded: {
    layers: [
      { wave: 'square', freq: 240, decay: 0.05, gain: 0.18 },
      {
        wave: 'noise',
        decay: 0.06,
        gain: 0.34,
        filter: { type: 'bandpass', freq: 2400, q: 1.5 },
      },
    ],
  },
  clean: {
    layers: [
      { wave: 'triangle', freq: 1320, decay: 0.12, gain: 0.3 },
      { wave: 'triangle', freq: 1980, delay: 0.06, decay: 0.2, gain: 0.3 },
      {
        wave: 'noise',
        decay: 0.05,
        gain: 0.25,
        filter: { type: 'highpass', freq: 2500 },
      },
    ],
  },
  jam: {
    layers: [
      {
        wave: 'sawtooth',
        freq: 120,
        to: 70,
        decay: 0.22,
        gain: 0.34,
        filter: { type: 'lowpass', freq: 700 },
      },
      {
        wave: 'noise',
        decay: 0.07,
        gain: 0.3,
        filter: { type: 'bandpass', freq: 500, q: 2 },
      },
    ],
  },
  // The hammer falling on nothing.
  dry: {
    repeats: true,
    layers: [
      { wave: 'noise', decay: 0.03, gain: 0.6, filter: { type: 'bandpass', freq: 2500, q: 2 } },
      { wave: 'triangle', freq: 860, to: 610, decay: 0.035, gain: 0.26 },
      { wave: 'noise', delay: 0.055, decay: 0.03, gain: 0.3, filter: { type: 'bandpass', freq: 1300, q: 2 } },
    ],
  },
  casing: {
    layers: [
      { wave: 'sine', freq: 3900, decay: 0.07, gain: 0.09 },
      { wave: 'sine', freq: 5200, delay: 0.02, decay: 0.06, gain: 0.06 },
    ],
  },
  // Into the canvas at the back of the booth.
  miss: {
    repeats: true,
    layers: [
      { wave: 'noise', decay: 0.12, gain: 0.44, filter: { type: 'bandpass', freq: 760, to: 260, q: 0.9 } },
      { wave: 'sine', freq: 170, to: 72, decay: 0.12, gain: 0.24 },
      { wave: 'noise', delay: 0.05, decay: 0.12, gain: 0.12, filter: { type: 'bandpass', freq: 1700, to: 900, q: 0.8 } },
    ],
  },
  ricochet: {
    layers: [
      { wave: 'sine', freq: 2600, to: 700, decay: 0.32, gain: 0.2 },
      { wave: 'sawtooth', freq: 1300, to: 380, decay: 0.2, gain: 0.07 },
    ],
  },
  decoy: {
    layers: [
      {
        wave: 'sawtooth',
        freq: 196,
        to: 98,
        decay: 0.34,
        gain: 0.3,
        filter: { type: 'lowpass', freq: 1400 },
      },
      {
        wave: 'square',
        freq: 185,
        to: 92,
        delay: 0.02,
        decay: 0.34,
        gain: 0.14,
        filter: { type: 'lowpass', freq: 900 },
      },
    ],
  },
  gasp: {
    layers: [
      {
        wave: 'noise',
        attack: 0.18,
        decay: 0.34,
        gain: 0.2,
        filter: { type: 'bandpass', freq: 900, to: 1500, q: 1.4 },
      },
    ],
  },
  breathe: {
    layers: [
      {
        wave: 'noise',
        attack: 0.12,
        decay: 0.3,
        gain: 0.1,
        filter: { type: 'bandpass', freq: 1100, to: 500, q: 1.6 },
      },
    ],
  },
  pop: {
    layers: [
      { wave: 'sine', freq: 260, to: 520, decay: 0.07, gain: 0.2 },
      {
        wave: 'noise',
        decay: 0.03,
        gain: 0.12,
        filter: { type: 'lowpass', freq: 1500 },
      },
    ],
  },
  tell: {
    layers: [{ wave: 'sine', freq: 1560, decay: 0.08, gain: 0.12 }],
  },
  launch: {
    layers: [
      {
        wave: 'noise',
        attack: 0.03,
        decay: 0.2,
        gain: 0.18,
        filter: { type: 'bandpass', freq: 500, to: 1600, q: 1 },
      },
      { wave: 'square', freq: 95, decay: 0.05, gain: 0.14 },
    ],
  },
  star: {
    layers: [
      { wave: 'sine', freq: 1568, decay: 0.2, gain: 0.14 },
      { wave: 'sine', freq: 2093, delay: 0.07, decay: 0.2, gain: 0.14 },
      { wave: 'sine', freq: 2637, delay: 0.14, decay: 0.28, gain: 0.12 },
    ],
  },
  // A ratchet: six teeth, each a little higher.
  crank: {
    layers: [0, 1, 2, 3, 4, 5].flatMap(i => [
      {
        wave: 'noise' as const,
        delay: i * 0.085,
        decay: 0.045,
        gain: 0.62,
        filter: { type: 'bandpass' as const, freq: 900 + i * 120, q: 2.4 },
      },
      { wave: 'triangle' as const, freq: 300 + i * 22, to: 220 + i * 16, delay: i * 0.085, decay: 0.035, gain: 0.26 },
    ]),
  },
  cheer: {
    layers: [
      {
        wave: 'noise',
        attack: 0.25,
        hold: 0.35,
        decay: 0.8,
        gain: 0.22,
        filter: { type: 'bandpass', freq: 780, q: 0.7 },
      },
      {
        wave: 'noise',
        attack: 0.4,
        decay: 0.7,
        gain: 0.1,
        filter: { type: 'bandpass', freq: 1900, q: 0.8 },
      },
    ],
  },
  tick: {
    layers: [{ wave: 'square', freq: 1250, decay: 0.035, gain: 0.1 }],
  },
  clatter: {
    layers: [0, 1, 2, 3].map(i => ({
      wave: 'noise' as const,
      delay: i * 0.06 + (i % 2) * 0.02,
      decay: 0.07,
      gain: 0.24 - i * 0.04,
      filter: { type: 'bandpass' as const, freq: 2100 - i * 420, q: 3 },
    })),
  },
  steam: {
    layers: [
      {
        wave: 'noise',
        attack: 0.04,
        hold: 0.2,
        decay: 0.7,
        gain: 0.16,
        filter: { type: 'highpass', freq: 2200 },
      },
    ],
  },
  menu: {
    layers: [{ wave: 'triangle', freq: 760, decay: 0.06, gain: 0.2 }],
  },
  pick: {
    layers: [
      { wave: 'triangle', freq: 660, decay: 0.09, gain: 0.25 },
      { wave: 'triangle', freq: 990, delay: 0.07, decay: 0.12, gain: 0.25 },
    ],
  },
  deny: {
    layers: [{ wave: 'square', freq: 160, decay: 0.14, gain: 0.14 }],
  },
  stamp: {
    layers: [
      { wave: 'sine', freq: 140, to: 60, decay: 0.16, gain: 0.6 },
      { wave: 'sine', freq: 1760, delay: 0.02, decay: 0.5, gain: 0.16 },
      {
        wave: 'noise',
        decay: 0.05,
        gain: 0.3,
        filter: { type: 'lowpass', freq: 2000 },
      },
    ],
  },
} satisfies Record<string, SfxRecipe>;

export type SoundId = keyof typeof RECIPES;

/** Semitone offsets climbed as a combo grows: a major pentatonic. */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const semitone = (n: number): number => 2 ** (n / 12);

/** A short original calliope phrase for each medal. */
const FANFARES: ReadonlyArray<ReadonlyArray<number>> = [
  [-5, -9, -12],
  [0, 4, 7],
  [0, 4, 7, 12, 11],
  [0, 4, 7, 12, 9, 14, 16, 19],
];

export class GalleryAudio {
  private wobble = 0;

  constructor(private readonly audio: () => AudioManager | undefined) {}

  play(id: SoundId, options: SfxOptions = {}): void {
    this.send(RECIPES[id], options);
  }

  private send(recipe: SfxRecipe, options: SfxOptions): void {
    this.audio()?.playSfx?.(recipe, options);
  }

  /** Repeats never sound stamped out. */
  private vary(): number {
    this.wobble = (this.wobble + 5) % 11;
    return 0.965 + this.wobble * 0.007;
  }

  report(rifle: RifleId): void {
    this.send(REPORTS[rifle], { rate: this.vary() });
  }

  /** The target's own voice, and a pipe note for the combo. */
  struck(
    kind: TargetKind,
    x: number,
    combo: number,
    destroyed: boolean,
    when?: number
  ): void {
    const pan = (x - 400) / 520;
    const step = SCALE[Math.min(SCALE.length - 1, Math.max(0, combo - 1))];
    const recipe =
      kind === 'bottle'
        ? glass
        : kind === 'clay'
          ? clay
          : kind === 'bell' || kind === 'hub' || kind === 'star'
            ? bell
            : kind === 'rope' || kind === 'disc'
              ? wood
              : kind === 'gear' || kind === 'valve' || kind === 'vane'
                ? clank
                : tin;
    this.send(recipe, {
      pan,
      rate: this.vary() * (destroyed ? 1 : 0.82),
      volume: 0.9,
      when,
    });
    this.send(pipe, { pan, rate: semitone(step), volume: 0.75, when });
  }

  fanfare(medal: number, now: number): void {
    const notes = FANFARES[Math.max(0, Math.min(3, medal))];
    notes.forEach((n, i) => {
      this.send(pipe, {
        rate: semitone(n),
        volume: 1,
        when: now + 0.15 + i * 0.12,
      });
    });
  }
}
