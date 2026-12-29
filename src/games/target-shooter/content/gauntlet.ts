// The two shows with no card to complete: a new three-drill gauntlet each day,
// the same for everyone, and the Midnight Run that only ends when the clock does.

import { createRng } from '@/games/shared/fx/juice';
import type { Modifiers } from '../core/drill';
import type { Depth } from '../core/types';
import { ALL_DRILLS } from './booths';
import type { DrillDef, Stream } from './streams';

export interface DailyPlan {
  date: string;
  seed: number;
  twist: string;
  modifiers: Modifiers;
  drills: DrillDef[];
}

const TWISTS: ReadonlyArray<{ name: string; modifiers: Modifiers }> = [
  {
    name: 'Stiff breeze',
    modifiers: { wind: 1.3, speed: 1, size: 1, decoys: 0 },
  },
  {
    name: 'Quick belts',
    modifiers: { wind: 0, speed: 1.2, size: 1, decoys: 0 },
  },
  {
    name: 'Small tin',
    modifiers: { wind: 0, speed: 1, size: 0.86, decoys: 0 },
  },
  {
    name: 'Crowded booth',
    modifiers: { wind: 0, speed: 1, size: 1, decoys: 0.14 },
  },
];

export const dateKey = (date: Date): string =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');

const hash = (text: string): number => {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
};

export function dailyPlan(date: string): DailyPlan {
  const seed = hash(`lantern-row:${date}`);
  const rng = createRng(seed);
  const twist = TWISTS[Math.floor(rng() * TWISTS.length) % TWISTS.length];
  const pool = ALL_DRILLS.filter(d => !d.boss);
  // One from the early booths, one from the middle, one from the far end.
  const bands = [
    pool.filter(d => d.booth <= 1),
    pool.filter(d => d.booth === 1 || d.booth === 2),
    pool.filter(d => d.booth >= 2),
  ];
  const drills: DrillDef[] = [];
  for (const band of bands) {
    const free = band.filter(d => !drills.includes(d));
    drills.push(free[Math.floor(rng() * free.length) % free.length]);
  }
  return {
    date,
    seed,
    twist: twist.name,
    modifiers: twist.modifiers,
    drills,
  };
}

export const ENDLESS_START = 40;
export const ENDLESS_WAVE_BONUS = 11;
export const ENDLESS_DECOY_COST = 4;
export const ENDLESS_MISS_COST = 1;

const slots = (
  y: number,
  depth: Depth,
  xs: readonly number[]
): Array<readonly [number, number, Depth]> =>
  xs.map(x => [x, y, depth] as const);

type Act = (heat: number, rng: () => number) => Stream[];

const ACTS: ReadonlyArray<{ name: string; wind?: number; act: Act }> = [
  {
    name: 'Belts',
    act: heat => [
      {
        type: 'rail',
        y: 400,
        depth: 1,
        speed: 85 * heat,
        gap: 125,
        kinds: ['plate', 'duck'],
        decoys: 0.14,
      },
      {
        type: 'rail',
        y: 290,
        depth: 2,
        speed: -75 * heat,
        gap: 115,
        kinds: ['duck', 'bottle'],
        decoys: 0.14,
      },
    ],
  },
  {
    name: 'Pop-ups',
    act: heat => [
      {
        type: 'popup',
        slots: [
          ...slots(245, 2, [165, 282, 400, 518, 635]),
          ...slots(390, 1, [200, 333, 467, 600]),
        ],
        every: 0.72 / heat,
        hold: 1.8 / Math.sqrt(heat),
        max: 3,
        kinds: ['plate', 'bottle', 'disc'],
        decoys: 0.18,
        tell: 0.25,
      },
    ],
  },
  {
    name: 'Swings',
    act: heat => [
      {
        type: 'swing',
        respawn: 0.6,
        items: [215, 400, 585].map((px, i) => ({
          kind: 'plate' as const,
          depth: (i === 1 ? 2 : 1) as Depth,
          px,
          py: 90,
          len: i === 1 ? 190 : 270,
          amp: 0.55,
          period: (3.1 - i * 0.2) / heat,
          phase: i * 2.1,
        })),
      },
    ],
  },
  {
    name: 'Clays',
    wind: 1.2,
    act: heat => [
      {
        type: 'launch',
        every: 1.25 / heat,
        depth: 1,
        from: 'both',
        kinds: ['clay'],
        decoys: 0.12,
      },
    ],
  },
  {
    name: 'Wheels',
    act: heat => [
      {
        type: 'orbit',
        cx: 400,
        cy: 270,
        r: 130,
        omega: 0.9 * heat,
        respawn: 1.2,
        items: Array.from({ length: 7 }, (_, i) => ({
          kind: 'bottle' as const,
          depth: 1 as const,
          decoy: i === 3,
        })),
      },
    ],
  },
];

export interface Wave {
  def: DrillDef;
  name: string;
}

export function endlessWave(wave: number, seed: number): Wave {
  const rng = createRng(seed + wave * 977);
  // Each run of five waves visits every act once, in a fresh order.
  const order = [0, 1, 2, 3, 4];
  const shuffle = createRng(seed + Math.floor((wave - 1) / 5) * 131);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(shuffle() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const { name, wind, act } = ACTS[order[(wave - 1) % 5]];
  const heat = 1 + Math.min(1.1, (wave - 1) * 0.055);
  return {
    name,
    def: {
      id: 'endless',
      name: `Wave ${wave}`,
      blurb: name,
      booth: Math.min(4, Math.floor((wave - 1) / 3)),
      goal: Math.min(14, 6 + Math.floor((wave - 1) / 2)),
      par: 999,
      limit: 999,
      shells: 9999,
      wind: wind ? { base: (rng() < 0.5 ? -wind : wind) * heat } : undefined,
      phases: [{ banner: '', streams: act(heat, rng) }],
    },
  };
}
