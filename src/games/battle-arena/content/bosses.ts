// Champions: a roster kit, bigger, with three phases of set pieces thrown in a
// fixed order, so that each can be learned and then beaten.

import type { BossId, Crest, KindId, Script, Strike } from '../sim/types';
import { ALTERNATES } from './alternates';
import { KITS } from './fighters';

export interface BossPhase {
  /** Seconds between set pieces. */
  every: number;
  pattern: Script[];
  /** Shouted across the arena when the phase begins. */
  call: string;
}

export interface BossSpec {
  id: BossId;
  kind: KindId;
  name: string;
  title: string;
  crest: Crest;
  hp: number;
  scale: number;
  speed: number;
  poise: number;
  weight: number;
  /** Raises shimmering copies of itself in its later phases. */
  mirrors?: boolean;
  phases: [BossPhase, BossPhase, BossPhase];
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

const STAMPEDE: Script = {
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
};

const ANTLERQUAKE: Script = {
  id: 'antlerquake',
  name: 'Antler Quake',
  duration: 2.0,
  motion: 'stand',
  strikes: [ring(0.9, 62, 17), ring(1.35, 95, 12)],
};

const SHIMMER: Script = {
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
};

const SANDGLASS: Script = {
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
};

const LANCE: Script = {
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
};

const SUNFALL: Script = {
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
};

const CORONA: Script = {
  id: 'corona',
  name: 'Corona',
  duration: 1.5,
  motion: 'stand',
  strikes: [
    ring(0.85, 82, 17, {
      hit: { dmg: 17, poise: 40, push: 420, down: true },
    }),
  ],
};

const TRIPLEQUAKE: Script = {
  id: 'triplequake',
  name: 'Three Quakes',
  duration: 2.6,
  motion: 'stand',
  strikes: [ring(0.9, 62, 17), ring(1.45, 100, 13), ring(2.0, 145, 13)],
};

/** What a champion does to someone who only drums on it. */
export const REPEL: Script = {
  id: 'repel',
  name: 'Shove Off',
  duration: 0.95,
  motion: 'stand',
  strikes: [ring(0.55, 68, 14)],
};

export const BOSSES: Record<BossId, BossSpec> = {
  ironstag: {
    id: 'ironstag',
    kind: 'brugg',
    name: 'Ironstag',
    title: 'Warden of the Brass Yard',
    crest: 'antlers',
    hp: 1500,
    scale: 1.55,
    speed: 128,
    poise: 170,
    weight: 3,
    phases: [
      { every: 4.2, pattern: [STAMPEDE, ANTLERQUAKE], call: '' },
      {
        every: 3.4,
        pattern: [STAMPEDE, STAMPEDE, ANTLERQUAKE],
        call: 'HE LOWERS HIS HORNS',
      },
      {
        every: 2.6,
        pattern: [TRIPLEQUAKE, STAMPEDE],
        call: 'THE WARDEN RAGES',
      },
    ],
  },
  mirage: {
    id: 'mirage',
    kind: 'sable',
    name: 'The Mirage',
    title: 'Nobody has seen her stand still',
    crest: 'shards',
    hp: 1350,
    scale: 1.35,
    speed: 205,
    poise: 130,
    weight: 1.7,
    mirrors: true,
    phases: [
      { every: 4, pattern: [SHIMMER], call: '' },
      {
        every: 3.4,
        pattern: [SANDGLASS, SHIMMER],
        call: 'ONLY ONE CASTS A SHADOW',
      },
      {
        every: 2.6,
        pattern: [SHIMMER, SANDGLASS, SHIMMER],
        call: 'THE AIR BREAKS APART',
      },
    ],
  },
  sunqueen: {
    id: 'sunqueen',
    kind: 'oryx',
    name: 'Solenne',
    title: 'The Sun-Crowned',
    crest: 'halo',
    hp: 1750,
    scale: 1.45,
    speed: 165,
    poise: 200,
    weight: 2.5,
    phases: [
      { every: 4, pattern: [LANCE, CORONA], call: '' },
      { every: 3.2, pattern: [SUNFALL, LANCE], call: 'THE SUN CLIMBS' },
      { every: 2.4, pattern: [CORONA, SUNFALL, LANCE], call: 'HIGH NOON' },
    ],
  },
  quarrylord: {
    id: 'quarrylord',
    kind: 'brugg',
    name: 'Harrow Vast',
    title: 'Who broke the quarry',
    crest: 'halo',
    hp: 1700,
    scale: 1.5,
    speed: 134,
    poise: 190,
    weight: 3,
    phases: [
      { every: 4, pattern: [KITS.brugg.script], call: '' },
      {
        every: 3.2,
        pattern: [ALTERNATES.brugg.special.script, KITS.brugg.script],
        call: 'THE ROCK COMES DOWN',
      },
      {
        every: 2.5,
        pattern: [TRIPLEQUAKE, STAMPEDE, KITS.brugg.script],
        call: 'HARROW BURIES ALL',
      },
    ],
  },
  palefox: {
    id: 'palefox',
    kind: 'sable',
    name: 'The Pale Fox',
    title: 'Taught you every trick but one',
    crest: 'shards',
    hp: 1500,
    scale: 1.35,
    speed: 210,
    poise: 140,
    weight: 1.7,
    mirrors: true,
    phases: [
      { every: 3.8, pattern: [SHIMMER], call: '' },
      {
        every: 3.2,
        pattern: [KITS.sable.script, SANDGLASS],
        call: 'MIND THE SHADOWS',
      },
      {
        every: 2.5,
        pattern: [SHIMMER, KITS.sable.script, SANDGLASS],
        call: 'THE LAST TRICK',
      },
    ],
  },
  firstspear: {
    id: 'firstspear',
    kind: 'oryx',
    name: 'Kesh Amaro',
    title: 'First Spear of your house',
    crest: 'antlers',
    hp: 1600,
    scale: 1.45,
    speed: 170,
    poise: 190,
    weight: 2.4,
    phases: [
      { every: 4, pattern: [LANCE], call: '' },
      {
        every: 3.2,
        pattern: [KITS.oryx.script, LANCE],
        call: 'THE SPEAR WHIRLS',
      },
      {
        every: 2.5,
        pattern: [ALTERNATES.oryx.special.script, LANCE, KITS.oryx.script],
        call: 'NO GROUND IS SAFE',
      },
    ],
  },
  breakwater: {
    id: 'breakwater',
    kind: 'juno',
    name: 'Rook Breakwater',
    title: 'Held the harbour alone',
    crest: 'halo',
    hp: 1100,
    scale: 1.45,
    speed: 150,
    poise: 200,
    weight: 2.8,
    phases: [
      { every: 4.6, pattern: [KITS.juno.script], call: '' },
      {
        every: 3.8,
        pattern: [ALTERNATES.juno.special.script, KITS.juno.script],
        call: 'THE TIDE TURNS',
      },
      {
        every: 3.2,
        pattern: [ALTERNATES.juno.special.script, SUNFALL, KITS.juno.script],
        call: 'ROOK CALLS THE STORM',
      },
    ],
  },
  oldthunder: {
    id: 'oldthunder',
    kind: 'pell',
    name: 'Old Thunder',
    title: 'The first drum',
    crest: 'antlers',
    hp: 1550,
    scale: 1.42,
    speed: 180,
    poise: 180,
    weight: 2.2,
    phases: [
      { every: 3.8, pattern: [KITS.pell.script], call: '' },
      {
        every: 3.1,
        pattern: [ALTERNATES.pell.special.script, KITS.pell.script],
        call: 'THE BEAT QUICKENS',
      },
      {
        every: 2.4,
        pattern: [KITS.pell.script, ANTLERQUAKE, CORONA],
        call: 'ROLLING THUNDER',
      },
    ],
  },
};
