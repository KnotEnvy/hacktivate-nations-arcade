// The Trick Cellar: iron grilles hide the marks. Angle plates and bells send
// the shot round, and one good round can do the work of five.

import type { Depth, Screen } from '../core/types';
import type { DrillDef, FixedItem } from './streams';

const BOOTH = 4;
const LEFT = Math.PI;
const RIGHT = 0;
const UP = -Math.PI / 2;

const grille = (
  x: number,
  y: number,
  w: number,
  h: number,
  depth: Depth = 1
): Screen => ({ x, y, w, h, depth, style: 'grille' });

const mark = (
  x: number,
  y: number,
  kind: FixedItem['kind'] = 'plate'
): FixedItem => ({ kind, depth: 2, x, y });

const angle = (x: number, y: number, a: number): FixedItem => ({
  kind: 'deflector',
  depth: 1,
  x,
  y,
  angle: a,
});

export const TRICK_CELLAR: readonly DrillDef[] = [
  {
    id: 'angle-irons',
    name: 'Angle Irons',
    blurb: 'Shoot the plate to hit behind.',
    tip: 'Only bounced shots count: aim at a plate',
    booth: BOOTH,
    goal: 28,
    par: 32,
    limit: 75,
    shells: 62,
    banksOnly: true,
    phases: [
      {
        banner: '',
        screens: [
          grille(100, 190, 200, 90),
          grille(500, 300, 210, 110),
          grille(585, 130, 100, 90),
        ],
        streams: [
          {
            type: 'fixed',
            respawn: 0.9,
            set: true,
            items: [
              mark(150, 235),
              mark(245, 235),
              mark(555, 355, 'duck'),
              mark(650, 355, 'duck'),
              mark(635, 175, 'bottle'),
            ],
          },
          {
            type: 'fixed',
            respawn: 0,
            items: [
              angle(410, 235, LEFT),
              angle(390, 355, RIGHT),
              angle(635, 262, UP),
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'bell-banks',
    name: 'Bell Banks',
    blurb: 'Hit a bell off-centre to bank.',
    tip: 'Only bounces count: clip the edge of a bell',
    booth: BOOTH,
    goal: 18,
    par: 32,
    limit: 80,
    shells: 52,
    banksOnly: true,
    bellsBank: true,
    phases: [
      {
        banner: '',
        screens: [
          grille(85, 270, 110, 100),
          grille(605, 270, 110, 100),
          grille(230, 135, 100, 80),
          grille(470, 135, 100, 80),
        ],
        streams: [
          {
            type: 'fixed',
            respawn: 0.8,
            set: true,
            items: [
              mark(140, 320),
              mark(660, 320),
              mark(280, 175, 'bottle'),
              mark(520, 175, 'bottle'),
            ],
          },
          {
            type: 'fixed',
            respawn: 0,
            items: [
              { kind: 'bell', depth: 1, x: 280, y: 320, size: 1.3 },
              { kind: 'bell', depth: 1, x: 520, y: 320, size: 1.3 },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'chain-reaction',
    name: 'Chain Reaction',
    blurb: 'Few shells. Cut the ropes.',
    tip: 'Shells are short: cut the ropes first',
    booth: BOOTH,
    goal: 72,
    par: 30,
    limit: 75,
    shells: 52,
    phases: [
      {
        banner: '',
        streams: [
          ...[180, 400, 620].map((x, i) => ({
            type: 'fixed' as const,
            respawn: 2.4,
            set: true,
            items: [
              {
                kind: 'rope' as const,
                depth: 2 as const,
                x,
                y: 150 + (i % 2) * 40,
                group: `rig-${i}`,
              },
              ...[-48, -16, 16, 48].map(dx => ({
                kind: 'bottle' as const,
                depth: 2 as const,
                x: x + dx,
                y: 300 + (i % 2) * 34,
                group: `rig-${i}`,
                size: 0.9,
              })),
            ],
          })),
          {
            type: 'swing',
            respawn: 99,
            items: [
              {
                kind: 'disc',
                depth: 1,
                decoy: true,
                px: 290,
                py: 90,
                len: 200,
                amp: 0.55,
                period: 3,
              },
              {
                kind: 'disc',
                depth: 1,
                decoy: true,
                px: 510,
                py: 90,
                len: 200,
                amp: 0.55,
                period: 3.4,
                phase: 2,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'needle-work',
    name: 'Needle Work',
    blurb: 'Tiny marks. Hold your breath.',
    tip: 'Tiny marks: steady your aim before firing',
    booth: BOOTH,
    goal: 16,
    par: 32,
    limit: 115,
    shells: 60,
    phases: [
      {
        banner: '',
        streams: [
          {
            type: 'rail',
            y: 385,
            depth: 2,
            speed: 45,
            gap: 135,
            kinds: ['disc', 'plate'],
            size: 0.82,
          },
          {
            type: 'rail',
            y: 280,
            depth: 3,
            speed: -38,
            gap: 140,
            kinds: ['bottle'],
            size: 1,
          },
          {
            type: 'drift',
            respawn: 0.8,
            items: [
              {
                kind: 'disc',
                depth: 2,
                x: 400,
                y: 190,
                ax: 160,
                ay: 26,
                period: 8,
                size: 0.55,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'grand-trick',
    name: 'The Grand Trick',
    blurb: 'Plates, ropes and pop-ups.',
    tip: 'Cut a rope for quick hits; spare the crosses',
    booth: BOOTH,
    goal: 54,
    par: 40,
    limit: 85,
    shells: 100,
    phases: [
      {
        banner: '',
        screens: [grille(95, 290, 180, 90)],
        streams: [
          {
            type: 'fixed',
            respawn: 1.6,
            set: true,
            items: [mark(140, 335), mark(230, 335, 'duck')],
          },
          {
            type: 'fixed',
            respawn: 0,
            items: [angle(355, 335, LEFT)],
          },
          {
            type: 'fixed',
            respawn: 2,
            set: true,
            items: [
              { kind: 'rope', depth: 1, x: 620, y: 160, group: 'sack' },
              ...[-34, 0, 34].map(dx => ({
                kind: 'bottle' as const,
                depth: 2 as const,
                x: 620 + dx,
                y: 325,
                group: 'sack',
              })),
            ],
          },
          {
            type: 'popup',
            slots: [
              [415, 405, 1],
              [520, 405, 1],
              [310, 190, 2],
              [460, 190, 2],
            ],
            every: 0.8,
            hold: 1.6,
            max: 2,
            kinds: ['plate', 'bottle'],
            decoys: 0.2,
            tell: 0.25,
          },
          { type: 'stars', every: 7.5, hold: 2 },
        ],
      },
    ],
  },
  {
    id: 'steam-organ',
    name: 'The Steam Organ',
    blurb: 'The grand finale of the pier.',
    tip: 'Every stage changes: follow the banner',
    booth: BOOTH,
    boss: true,
    goal: 0,
    par: 50,
    limit: 105,
    shells: 120,
    phases: [
      {
        banner: 'Silence the pipes',
        streams: [
          {
            type: 'fixed',
            respawn: 0,
            items: [160, 240, 320, 400, 480, 560, 640].map((x, i) => ({
              kind: 'disc' as const,
              depth: 2 as const,
              x,
              y: 190 + Math.abs(i - 3) * 34,
              hp: 2,
              key: true,
              size: 0.9,
              shutter: { period: 3.2, open: 1.6, phase: i * 0.46 },
            })),
          },
        ],
      },
      {
        banner: 'Bank into the valves',
        screens: [grille(100, 240, 130, 120), grille(570, 240, 130, 120)],
        streams: [
          {
            type: 'fixed',
            respawn: 0,
            items: [
              { kind: 'valve', depth: 2, x: 165, y: 300, hp: 4, key: true },
              { kind: 'valve', depth: 2, x: 635, y: 300, hp: 4, key: true },
              angle(320, 300, LEFT),
              angle(480, 300, RIGHT),
            ],
          },
          {
            type: 'popup',
            slots: [
              [240, 415, 1],
              [400, 415, 1],
              [560, 415, 1],
            ],
            every: 1.1,
            hold: 1.5,
            max: 2,
            kinds: ['bottle'],
            decoys: 0.3,
          },
        ],
      },
      {
        banner: 'Crack the boiler!',
        streams: [
          {
            type: 'fixed',
            respawn: 0,
            items: [
              {
                kind: 'hub',
                depth: 2,
                x: 400,
                y: 275,
                hp: 18,
                key: true,
                size: 1.35,
                shutter: { period: 2.8, open: 1.8, phase: 0 },
              },
            ],
          },
          {
            type: 'orbit',
            cx: 400,
            cy: 275,
            r: 108,
            omega: 1.35,
            respawn: 99,
            items: [
              { kind: 'bell', depth: 1, decoy: true },
              { kind: 'bell', depth: 1, decoy: true },
              { kind: 'bell', depth: 1, decoy: true },
            ],
          },
          { type: 'stars', every: 5, hold: 2 },
        ],
      },
    ],
  },
];
