// Tin Alley: belts carry plates and ducks past at a steady pace. Teaches the
// shot, the reload, decoys and reading depth.

import type { DrillDef } from './streams';

const BOOTH = 0;

export const TIN_ALLEY: readonly DrillDef[] = [
  {
    id: 'warm-up',
    name: 'Warm-Up Row',
    blurb: 'Knock the plates off the belt.',
    booth: BOOTH,
    goal: 22,
    par: 32,
    limit: 75,
    shells: 40,
    phases: [
      {
        banner: '',
        streams: [
          {
            type: 'rail',
            y: 205,
            depth: 3,
            speed: -62,
            gap: 160,
            kinds: ['plate', 'disc'],
          },
          {
            type: 'rail',
            y: 325,
            depth: 1,
            speed: 78,
            gap: 108,
            kinds: ['plate'],
          },
        ],
      },
    ],
  },
  {
    id: 'duck-parade',
    name: 'Duck Parade',
    blurb: 'Two belts, two ways.',
    tip: 'Ducks cross both ways: aim just ahead',
    booth: BOOTH,
    goal: 32,
    par: 30,
    limit: 75,
    shells: 68,
    phases: [
      {
        banner: '',
        streams: [
          {
            type: 'rail',
            y: 195,
            depth: 3,
            speed: 56,
            gap: 150,
            kinds: ['duck'],
          },
          {
            type: 'rail',
            y: 405,
            depth: 1,
            speed: 80,
            gap: 130,
            kinds: ['duck'],
          },
          {
            type: 'rail',
            y: 290,
            depth: 2,
            speed: -68,
            gap: 115,
            kinds: ['duck'],
          },
        ],
      },
    ],
  },
  {
    id: 'china',
    name: 'Mind the Marks',
    blurb: 'Spare anything with a cross.',
    tip: 'A white cross means leave it alone',
    booth: BOOTH,
    goal: 30,
    par: 30,
    limit: 75,
    shells: 62,
    phases: [
      {
        banner: '',
        streams: [
          {
            type: 'rail',
            y: 195,
            depth: 3,
            speed: 60,
            gap: 140,
            kinds: ['plate', 'duck'],
            decoys: 0.2,
          },
          {
            type: 'rail',
            y: 400,
            depth: 1,
            speed: 85,
            gap: 115,
            kinds: ['plate', 'duck'],
            decoys: 0.26,
          },
          {
            type: 'rail',
            y: 285,
            depth: 2,
            speed: -85,
            gap: 105,
            kinds: ['duck', 'plate'],
            decoys: 0.26,
          },
        ],
      },
    ],
  },
  {
    id: 'three-decks',
    name: 'Three Decks',
    blurb: 'Far targets pay more.',
    tip: 'The far belt is small, but pays more',
    booth: BOOTH,
    goal: 40,
    par: 40,
    limit: 85,
    shells: 82,
    phases: [
      {
        banner: '',
        streams: [
          {
            type: 'rail',
            y: 410,
            depth: 1,
            speed: 95,
            gap: 150,
            kinds: ['plate'],
          },
          {
            type: 'rail',
            y: 305,
            depth: 2,
            speed: -105,
            gap: 130,
            kinds: ['duck'],
          },
          {
            type: 'rail',
            y: 212,
            depth: 3,
            speed: 80,
            gap: 115,
            kinds: ['plate', 'disc'],
          },
        ],
      },
    ],
  },
  {
    id: 'rush-hour',
    name: 'Rush Hour',
    blurb: 'The belts keep speeding up.',
    tip: 'The belts speed up. Grab the stars.',
    booth: BOOTH,
    goal: 46,
    par: 46,
    limit: 100,
    shells: 94,
    phases: [
      {
        banner: '',
        streams: [
          {
            type: 'rail',
            y: 195,
            depth: 3,
            speed: 95,
            gap: 135,
            kinds: ['bottle', 'plate'],
            decoys: 0.1,
          },
          {
            type: 'rail',
            y: 400,
            depth: 1,
            speed: 100,
            accel: 0.012,
            gap: 125,
            kinds: ['plate', 'duck', 'bottle'],
            decoys: 0.1,
          },
          {
            type: 'rail',
            y: 290,
            depth: 2,
            speed: -100,
            accel: 0.012,
            gap: 115,
            kinds: ['duck', 'plate'],
            decoys: 0.1,
          },
          { type: 'stars', every: 7, hold: 2.2 },
        ],
      },
    ],
  },
  {
    id: 'mill-wheel',
    name: 'The Mill Wheel',
    blurb: 'Wreck the machine, part by part.',
    tip: 'Read each banner: it names the part to break',
    booth: BOOTH,
    boss: true,
    goal: 0,
    par: 42,
    limit: 95,
    shells: 90,
    phases: [
      {
        banner: 'Break the spokes',
        streams: [
          {
            type: 'orbit',
            cx: 400,
            cy: 265,
            r: 138,
            omega: 0.65,
            respawn: 0,
            items: Array.from({ length: 12 }, () => ({
              kind: 'plate' as const,
              depth: 1 as const,
              key: true,
            })),
          },
        ],
      },
      {
        banner: 'Cut the drive gears',
        streams: [
          {
            type: 'fixed',
            respawn: 0,
            items: [
              { kind: 'gear', depth: 1, x: 165, y: 390, hp: 5, key: true },
              { kind: 'gear', depth: 1, x: 635, y: 390, hp: 5, key: true },
              { kind: 'gear', depth: 2, x: 400, y: 160, hp: 4, key: true },
            ],
          },
          {
            type: 'orbit',
            cx: 400,
            cy: 285,
            r: 128,
            omega: 1.15,
            respawn: 2.5,
            items: [
              { kind: 'duck', depth: 2 },
              { kind: 'duck', depth: 2 },
              { kind: 'plate', depth: 2, decoy: true },
              { kind: 'duck', depth: 2 },
              { kind: 'duck', depth: 2 },
              { kind: 'plate', depth: 2, decoy: true },
            ],
          },
        ],
      },
      {
        banner: 'Strike the hub when open',
        streams: [
          {
            type: 'fixed',
            respawn: 0,
            items: [
              {
                kind: 'hub',
                depth: 2,
                x: 400,
                y: 270,
                hp: 14,
                key: true,
                shutter: { period: 2.6, open: 1.6, phase: 0 },
                size: 1.15,
              },
            ],
          },
          {
            type: 'orbit',
            cx: 400,
            cy: 270,
            r: 92,
            omega: -1.25,
            respawn: 99,
            items: [
              { kind: 'plate', depth: 1, decoy: true, size: 0.85 },
              { kind: 'plate', depth: 1, decoy: true, size: 0.85 },
            ],
          },
        ],
      },
    ],
  },
];
