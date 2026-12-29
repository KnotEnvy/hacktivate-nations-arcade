// Champions: a roster kit, bigger, with set pieces of their own.

import type { BossId, KindId, Script, Strike } from '../sim/types';

export interface BossSpec {
  id: BossId;
  kind: KindId;
  name: string;
  title: string;
  hp: number;
  scale: number;
  speed: number;
  poise: number;
  weight: number;
  /** Seconds between specials. */
  every: number;
  specials: Script[];
}

const ring = (
  at: number,
  r: number,
  dmg: number,
  extra: Partial<Strike> = {}
): Strike => ({
  at,
  dur: 0.14,
  warn: Math.min(at, 0.85),
  shape: { t: 'circle', r, off: 0 },
  anchor: 'self',
  hit: { dmg, poise: 40, push: 380, down: true, unblockable: true },
  ...extra,
});

export const BOSSES: Record<BossId, BossSpec> = {
  ironstag: {
    id: 'ironstag',
    kind: 'brugg',
    name: 'Ironstag',
    title: 'Warden of the Brass Yard',
    hp: 360,
    scale: 1.55,
    speed: 128,
    poise: 190,
    weight: 3,
    every: 5.5,
    specials: [
      {
        id: 'stampede',
        name: 'Stampede',
        duration: 2.1,
        motion: 'charge',
        travel: [0.85, 1.45],
        speed: 470,
        strikes: [
          {
            at: 0.85,
            dur: 0,
            warn: 0.85,
            shape: { t: 'line', len: 190, width: 52 },
            anchor: 'self',
            hit: { dmg: 0, poise: 0, push: 0 },
          },
          {
            at: 0.85,
            dur: 0.62,
            shape: { t: 'circle', r: 34, off: 6 },
            anchor: 'self',
            hit: {
              dmg: 20,
              poise: 60,
              push: 460,
              down: true,
              unblockable: true,
            },
          },
        ],
      },
      {
        id: 'antlerquake',
        name: 'Antler Quake',
        duration: 2.0,
        motion: 'stand',
        strikes: [ring(0.9, 62, 17), ring(1.35, 95, 12)],
      },
    ],
  },
  mirage: {
    id: 'mirage',
    kind: 'sable',
    name: 'The Mirage',
    title: 'Nobody has seen her stand still',
    hp: 330,
    scale: 1.35,
    speed: 205,
    poise: 140,
    weight: 1.7,
    every: 5,
    specials: [
      {
        id: 'shimmer',
        name: 'Heat Shimmer',
        duration: 2.4,
        motion: 'blink',
        strikes: [0.6, 1.0, 1.4, 1.8].map(at => ({
          at,
          dur: 0.1,
          warn: 0.34,
          shape: { t: 'circle' as const, r: 34, off: 0 },
          anchor: 'self' as const,
          hit: { dmg: 8, poise: 16, push: 170 },
        })),
      },
      {
        id: 'sandglass',
        name: 'Sandglass',
        duration: 1.9,
        motion: 'stand',
        strikes: [
          ring(1.15, 46, 16, { anchor: 'target' }),
          ring(1.25, 42, 16, { anchor: 'spread' }),
          ring(1.3, 42, 16, { anchor: 'spread' }),
          ring(1.35, 42, 16, { anchor: 'spread' }),
          ring(1.4, 42, 16, { anchor: 'spread' }),
        ],
      },
    ],
  },
  sunqueen: {
    id: 'sunqueen',
    kind: 'oryx',
    name: 'Solenne',
    title: 'The Sun-Crowned',
    hp: 460,
    scale: 1.45,
    speed: 165,
    poise: 210,
    weight: 2.5,
    every: 4.6,
    specials: [
      {
        id: 'lance',
        name: 'Solar Lance',
        duration: 2.1,
        motion: 'stand',
        strikes: [-0.55, 0.55, 0].map((turn, i) => ({
          at: 0.9 + i * 0.28,
          dur: 0.12,
          warn: 0.8,
          turn,
          shape: { t: 'line' as const, len: 230, width: 30 },
          anchor: 'self' as const,
          hit: { dmg: 14, poise: 30, push: 300, unblockable: true },
        })),
      },
      {
        id: 'sunfall',
        name: 'Sunfall',
        duration: 2.2,
        motion: 'stand',
        strikes: [
          ring(1.2, 50, 18, { anchor: 'target' }),
          ...[1.3, 1.38, 1.46, 1.54, 1.62, 1.7].map(at =>
            ring(at, 46, 16, { anchor: 'spread' })
          ),
        ],
      },
      {
        id: 'corona',
        name: 'Corona',
        duration: 1.5,
        motion: 'stand',
        strikes: [
          ring(0.85, 82, 17, {
            hit: { dmg: 17, poise: 40, push: 420, down: true },
          }),
        ],
      },
    ],
  },
};
