// The Jack-Box Saloon: things spring up and drop again. The rhythm is bursts
// and reflexes, with lamps that warn you where to look.

import type { Depth } from '../core/types';
import type { DrillDef } from './streams';

const BOOTH = 1;

type Slot = readonly [number, number, Depth];
const row = (y: number, depth: Depth, xs: readonly number[]): Slot[] =>
  xs.map(x => [x, y, depth] as const);

const UPPER = row(245, 2, [165, 282, 400, 518, 635]);
const LOWER = row(390, 1, [200, 333, 467, 600]);
const BARRELS = row(385, 1, [145, 272, 400, 528, 655]);
const RAFTERS = row(175, 3, [220, 340, 460, 580]);

export const JACK_BOX: readonly DrillDef[] = [
  {
    id: 'shutter-row',
    name: 'Shutter Row',
    blurb: 'They pop up. Catch them up.',
    tip: 'Shoot the pop-ups as they rise',
    booth: BOOTH,
    goal: 30,
    par: 34,
    limit: 75,
    shells: 62,
    phases: [
      {
        banner: '',
        streams: [
          {
            type: 'rail',
            y: 160,
            depth: 3,
            speed: 60,
            gap: 170,
            kinds: ['duck'],
          },
          {
            type: 'popup',
            slots: [...UPPER, ...LOWER],
            every: 0.75,
            hold: 2.1,
            max: 3,
            kinds: ['plate', 'disc'],
            tell: 0.25,
          },
        ],
      },
    ],
  },
  {
    id: 'barrel-bobbers',
    name: 'Barrel Bobbers',
    blurb: 'Bottles bob out of barrels.',
    tip: 'Watch a barrel and wait for its bottle',
    booth: BOOTH,
    goal: 30,
    par: 40,
    limit: 130,
    shells: 76,
    phases: [
      {
        banner: '',
        streams: [
          {
            type: 'rail',
            y: 160,
            depth: 3,
            speed: 60,
            gap: 170,
            kinds: ['duck'],
          },
          {
            type: 'popup',
            slots: [...BARRELS, ...UPPER],
            every: 0.65,
            hold: 1.7,
            max: 3,
            kinds: ['bottle'],
            tell: 0.2,
          },
        ],
      },
    ],
  },
  {
    id: 'mind-the-lamps',
    name: 'Crossed Lines',
    blurb: 'Half of these are decoys.',
    tip: 'Half wear a cross: look, then shoot',
    booth: BOOTH,
    goal: 28,
    par: 38,
    limit: 85,
    shells: 58,
    phases: [
      {
        banner: '',
        streams: [
          {
            type: 'rail',
            y: 160,
            depth: 3,
            speed: -64,
            gap: 160,
            kinds: ['duck', 'plate'],
            decoys: 0.3,
          },
          {
            type: 'popup',
            slots: [...UPPER, ...LOWER],
            every: 0.55,
            hold: 1.9,
            max: 4,
            kinds: ['plate', 'disc', 'bottle'],
            decoys: 0.4,
          },
        ],
      },
    ],
  },
  {
    id: 'double-take',
    name: 'Double Take',
    blurb: 'Two at a time, twice as quick.',
    tip: 'Two at once: take one, then swing over',
    booth: BOOTH,
    goal: 36,
    par: 55,
    limit: 140,
    shells: 78,
    phases: [
      {
        banner: '',
        streams: [
          {
            type: 'rail',
            y: 160,
            depth: 3,
            speed: 60,
            gap: 170,
            kinds: ['duck', 'plate'],
          },
          {
            type: 'popup',
            slots: [...UPPER, ...LOWER],
            every: 1.15,
            hold: 1.5,
            max: 4,
            kinds: ['plate', 'duck'],
            decoys: 0.12,
            pairs: true,
          },
        ],
      },
    ],
  },
  {
    id: 'lights-out',
    name: 'Lights Out',
    blurb: 'Watch the lamps, then strike.',
    tip: 'A lamp glows just before a target pops up',
    booth: BOOTH,
    goal: 26,
    par: 45,
    limit: 120,
    shells: 66,
    phases: [
      {
        banner: '',
        streams: [
          {
            type: 'popup',
            slots: [...RAFTERS, ...UPPER, ...LOWER],
            every: 0.55,
            hold: 1.5,
            max: 3,
            kinds: ['plate', 'bottle', 'duck'],
            decoys: 0.16,
            tell: 0.45,
          },
          { type: 'stars', every: 6.5, hold: 1.8 },
        ],
      },
    ],
  },
  {
    id: 'cuckoo',
    name: 'The Cuckoo Cabinet',
    blurb: 'A clock that fights back.',
    tip: 'Shoot the doors only while they are open',
    booth: BOOTH,
    boss: true,
    goal: 0,
    par: 45,
    limit: 95,
    shells: 90,
    phases: [
      {
        banner: 'Catch the doors open',
        streams: [
          {
            type: 'fixed',
            respawn: 0,
            items: [
              [230, 215],
              [400, 215],
              [570, 215],
              [230, 385],
              [400, 385],
              [570, 385],
            ].map(([x, y], i) => ({
              kind: 'plate' as const,
              depth: (y < 300 ? 2 : 1) as Depth,
              x,
              y,
              hp: 2,
              key: true,
              shutter: { period: 3.4, open: 1.5, phase: i * 0.57 },
            })),
          },
        ],
      },
      {
        banner: 'Snap the pendulum weights',
        streams: [
          {
            type: 'swing',
            respawn: 0,
            items: [
              {
                kind: 'gear',
                depth: 2,
                px: 250,
                py: 100,
                len: 240,
                amp: 0.55,
                period: 2.8,
                hp: 6,
                key: true,
              },
              {
                kind: 'gear',
                depth: 2,
                px: 550,
                py: 100,
                len: 240,
                amp: 0.55,
                period: 2.8,
                phase: Math.PI,
                hp: 6,
                key: true,
              },
            ],
          },
          {
            type: 'swing',
            respawn: 99,
            items: [
              {
                kind: 'disc',
                depth: 1,
                decoy: true,
                px: 400,
                py: 90,
                len: 270,
                amp: 0.7,
                period: 2.3,
              },
            ],
          },
        ],
      },
      {
        banner: 'Ring the hours in order',
        streams: [
          {
            type: 'fixed',
            respawn: 0,
            items: [
              { kind: 'bell', depth: 2, x: 400, y: 150, order: 0, key: true },
              { kind: 'bell', depth: 2, x: 530, y: 270, order: 1, key: true },
              { kind: 'bell', depth: 2, x: 400, y: 390, order: 2, key: true },
              { kind: 'bell', depth: 2, x: 270, y: 270, order: 3, key: true },
            ],
          },
        ],
      },
      {
        banner: 'The spring bell!',
        streams: [
          {
            type: 'fixed',
            respawn: 0,
            items: [
              {
                kind: 'hub',
                depth: 2,
                x: 400,
                y: 250,
                hp: 12,
                key: true,
                shutter: { period: 2.4, open: 1.4, phase: 0 },
                size: 1.15,
              },
            ],
          },
          {
            type: 'popup',
            slots: LOWER,
            every: 0.9,
            hold: 1.4,
            max: 2,
            kinds: ['bottle'],
            decoys: 0.4,
          },
        ],
      },
    ],
  },
];
