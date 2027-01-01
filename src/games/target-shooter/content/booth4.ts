// Gust Pier: clay discs, long shelves and a wind you read off the ribbons.
// Far shots drift and fall, so the sights go beside and above the mark.

import type { DrillDef, FixedItem } from './streams';

const BOOTH = 3;

const shelf = (
  y: number,
  xs: readonly number[],
  kind: FixedItem['kind'],
  depth: FixedItem['depth']
): FixedItem[] => xs.map(x => ({ kind, depth, x, y }));

export const GUST_PIER: readonly DrillDef[] = [
  {
    id: 'clay-launch',
    name: 'Clay Launch',
    blurb: 'Lead the flying discs.',
    tip: 'Clays arc: aim ahead of their flight',
    booth: BOOTH,
    goal: 26,
    par: 42,
    limit: 90,
    shells: 60,
    falls: true,
    phases: [
      {
        banner: '',
        streams: [
          {
            type: 'rail',
            y: 318,
            depth: 3,
            speed: -46,
            gap: 150,
            kinds: ['duck'],
          },
          {
            type: 'launch',
            every: 1.3,
            depth: 1,
            from: 'both',
            kinds: ['clay'],
          },
        ],
      },
    ],
  },
  {
    id: 'breeze',
    name: 'Ribbon Breeze',
    blurb: 'Aim upwind of the target.',
    tip: 'Ribbons show the wind: aim into it',
    booth: BOOTH,
    goal: 28,
    par: 36,
    limit: 80,
    shells: 62,
    falls: true,
    wind: { base: 1.5, gust: 0.3, period: 11 },
    phases: [
      {
        banner: '',
        streams: [
          {
            type: 'rail',
            y: 222,
            depth: 3,
            speed: -58,
            gap: 170,
            kinds: ['duck'],
          },
          {
            type: 'launch',
            every: 1.9,
            depth: 1,
            from: 'both',
            kinds: ['clay'],
          },
          {
            type: 'rail',
            y: 345,
            depth: 2,
            speed: 55,
            gap: 150,
            kinds: ['plate'],
          },
        ],
      },
    ],
  },
  {
    id: 'far-shelf',
    name: 'The Far Shelf',
    blurb: 'Long range: aim a touch high.',
    tip: 'Far shots drop: aim a touch high',
    booth: BOOTH,
    goal: 24,
    par: 32,
    limit: 105,
    shells: 112,
    falls: true,
    wind: { base: -0.8 },
    phases: [
      {
        banner: '',
        streams: [
          {
            type: 'fixed',
            respawn: 1.3,
            items: shelf(215, [180, 268, 356, 444, 532, 620], 'bottle', 3).map(
              item => ({ ...item, size: 1.15 })
            ),
          },
          {
            type: 'fixed',
            respawn: 1.3,
            items: shelf(345, [220, 340, 460, 580], 'plate', 2),
          },
        ],
      },
    ],
  },
  {
    id: 'squall',
    name: 'Squall',
    blurb: 'The wind turns. Watch the cloth.',
    tip: 'Check the ribbons before every shot',
    booth: BOOTH,
    goal: 28,
    par: 32,
    limit: 95,
    shells: 90,
    falls: true,
    wind: { base: 0, gust: 2.3, period: 12 },
    phases: [
      {
        banner: '',
        streams: [
          {
            type: 'drift',
            respawn: 0.9,
            items: [
              {
                kind: 'plate',
                depth: 2,
                x: 230,
                y: 320,
                ax: 90,
                ay: 10,
                period: 5,
              },
              {
                kind: 'plate',
                depth: 2,
                x: 570,
                y: 360,
                ax: 90,
                ay: 10,
                period: 5.6,
                phase: 3,
              },
              {
                kind: 'disc',
                depth: 3,
                x: 250,
                y: 215,
                ax: 70,
                ay: 8,
                period: 6,
                phase: 1,
              },
              {
                kind: 'disc',
                depth: 3,
                x: 550,
                y: 215,
                ax: 70,
                ay: 8,
                period: 6.4,
                phase: 4,
              },
              {
                kind: 'bottle',
                depth: 1,
                x: 400,
                y: 405,
                ax: 180,
                ay: 0,
                period: 7,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'kite-line',
    name: 'Kite Line',
    blurb: 'Moving marks in a hard wind.',
    tip: 'Allow for the wind and the movement',
    booth: BOOTH,
    goal: 22,
    par: 30,
    limit: 105,
    shells: 104,
    falls: true,
    wind: { base: -1.5, gust: 0.4, period: 9 },
    phases: [
      {
        banner: '',
        streams: [
          {
            type: 'drift',
            respawn: 0.8,
            items: [
              {
                kind: 'duck',
                depth: 3,
                x: 270,
                y: 190,
                ax: 110,
                ay: 22,
                period: 6,
              },
              {
                kind: 'duck',
                depth: 3,
                x: 540,
                y: 240,
                ax: 110,
                ay: 22,
                period: 7,
                phase: 2,
              },
              {
                kind: 'plate',
                depth: 2,
                x: 400,
                y: 325,
                ax: 210,
                ay: 26,
                period: 7.5,
                phase: 4,
              },
              {
                kind: 'disc',
                depth: 2,
                decoy: true,
                x: 380,
                y: 300,
                ax: 150,
                ay: 45,
                period: 6.3,
                phase: 1,
              },
            ],
          },
          {
            type: 'launch',
            every: 2.4,
            depth: 1,
            from: 'both',
            kinds: ['clay'],
          },
          { type: 'stars', every: 8, hold: 2.2 },
        ],
      },
    ],
  },
  {
    id: 'windmill',
    name: 'The Windmill',
    blurb: 'Stop the sails. Turn the vane.',
    tip: 'Strip the sails, aiming into the wind',
    booth: BOOTH,
    boss: true,
    goal: 0,
    par: 50,
    limit: 130,
    shells: 120,
    falls: true,
    wind: { base: 2 },
    phases: [
      {
        banner: 'Strip the sails',
        streams: [
          {
            type: 'orbit',
            cx: 400,
            cy: 275,
            r: 135,
            omega: 0.75,
            respawn: 0,
            items: Array.from({ length: 4 }, () => ({
              kind: 'disc' as const,
              depth: 2 as const,
              hp: 5,
              key: true,
              size: 1.15,
            })),
          },
          {
            type: 'launch',
            every: 2.6,
            depth: 1,
            from: 'both',
            kinds: ['clay'],
          },
        ],
      },
      {
        banner: 'Spin the vane, bust the cogs',
        streams: [
          {
            type: 'fixed',
            respawn: 0,
            items: [
              { kind: 'vane', depth: 3, x: 400, y: 150, hp: 3, key: true },
              { kind: 'gear', depth: 3, x: 190, y: 225, hp: 2, key: true },
              { kind: 'gear', depth: 3, x: 610, y: 225, hp: 2, key: true },
              { kind: 'gear', depth: 2, x: 230, y: 385, hp: 3, key: true },
              { kind: 'gear', depth: 2, x: 570, y: 385, hp: 3, key: true },
            ],
          },
        ],
      },
      {
        banner: 'The millstone!',
        streams: [
          {
            type: 'fixed',
            respawn: 0,
            items: [
              {
                kind: 'hub',
                depth: 3,
                x: 400,
                y: 250,
                hp: 14,
                key: true,
                size: 1.45,
                shutter: { period: 3.2, open: 2.1, phase: 0 },
              },
            ],
          },
          {
            type: 'launch',
            every: 2,
            depth: 1,
            from: 'both',
            kinds: ['clay'],
            decoys: 0.45,
          },
        ],
      },
    ],
  },
];
