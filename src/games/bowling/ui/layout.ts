// Where every button sits, screen by screen. `h` is the canvas height: above
// 600 it is an upright phone, and every target there is 110 units (44 CSS px on
// a 320 px phone) or more each way.

import { BALL_ORDER } from '../content/balls';
import { RIVALS } from '../content/rivals';
import { TRICKS } from '../content/tricks';
import type { Button } from './buttons';

const box = (id: string, x: number, y: number, w: number, h: number, disabled = false): Button => ({ id, x, y, w, h, disabled });
const upright = (h: number): boolean => h > 600;

/** Where the upright title's buttons begin. */
export const titleTop = (h: number): number => h - 650;

export const titleButtons = (lanes: number, h = 600): Button[] => {
  if (upright(h)) {
    const top = titleTop(h);
    const more = lanes > 1;
    return [
      box('quick', more ? 144 : 80, top, more ? 512 : 640, 124),
      box('league', 80, top + 140, 640, 124),
      box('tricks', 80, top + 280, 640, 124),
      box('rack', 80, top + 420, 640, 124),
      ...(more ? [box('lane-', 20, top, 112, 124), box('lane+', 668, top, 112, 124)] : []),
    ];
  }
  return [
    box('quick', 252, 270, 296, 60),
    box('league', 252, 342, 296, 60),
    box('tricks', 252, 414, 296, 60),
    box('rack', 252, 486, 296, 60),
    ...(lanes > 1 ? [box('lane-', 198, 270, 44, 60), box('lane+', 558, 270, 44, 60)] : []),
  ];
};

/** Height of a rival's row on the upright ladder. */
export const rungHeight = (h: number): number => Math.min(190, Math.floor((h - 240) / RIVALS.length) - 10);

export const ladderButtons = (beaten: number, h = 600): Button[] => {
  if (upright(h)) {
    const tall = rungHeight(h);
    return [
      ...RIVALS.map((r, i) => box(`rival${i}`, 14, 100 + i * (tall + 10), 772, tall, i > beaten)),
      box('back', 220, h - 130, 360, 116),
    ];
  }
  return [
    ...RIVALS.map((r, i) => box(`rival${i}`, 24 + (i % 2) * 388, 84 + Math.floor(i / 2) * 142, 364, 130, i > beaten)),
    box('back', 315, 522, 170, 60),
  ];
};

export const introButtons = (h = 600): Button[] =>
  upright(h)
    ? [box('back', 14, h - 150, 370, 130), box('play', 416, h - 150, 370, 130)]
    : [box('back', 70, 508, 210, 66), box('play', 520, 508, 210, 66)];

/** Height of a card on the upright trick board. */
export const trickHeight = (h: number): number => Math.min(236, Math.floor((h - 310) / 4) - 10);

export const trickButtons = (open: (index: number) => boolean, canFinish: boolean, h = 600): Button[] => {
  if (upright(h)) {
    const tall = trickHeight(h);
    return [
      ...TRICKS.map((_, i) => box(`trick${i}`, 10 + (i % 3) * 264, 120 + Math.floor(i / 3) * (tall + 10), 252, tall, !open(i))),
      box('back', 14, h - 140, 370, 124),
      ...(canFinish ? [box('finish', 416, h - 140, 370, 124)] : []),
    ];
  }
  return [
    ...TRICKS.map((_, i) => box(`trick${i}`, 22 + (i % 4) * 190, 84 + Math.floor(i / 4) * 142, 180, 132, !open(i))),
    box('back', 22, 522, 170, 60),
    ...(canFinish ? [box('finish', 608, 522, 170, 60)] : []),
  ];
};

/** Height of a ball's card on the upright rack. */
export const rackHeight = (h: number): number => Math.min(232, Math.floor((h - 360) / 4) - 10);

export const rackButtons = (unlocked: (index: number) => boolean, h = 600): Button[] => {
  if (upright(h)) {
    const tall = rackHeight(h);
    return [
      ...BALL_ORDER.map((id, i) =>
        box(id, 12 + (i % 2) * 394, 96 + Math.floor(i / 2) * (tall + 10), 382, tall, !unlocked(i))
      ),
      box('back', 220, h - 130, 360, 116),
    ];
  }
  return [
    ...BALL_ORDER.map((id, i) =>
      box(id, i < 4 ? 22 + i * 190 : 117 + (i - 4) * 190, i < 4 ? 76 : 282, 180, 198, !unlocked(i))
    ),
    box('back', 315, 524, 170, 58),
  ];
};

export const resultButtons = (h = 600): Button[] =>
  upright(h) ? [box('continue', 80, h - 160, 640, 136)] : [box('continue', 290, 510, 220, 66)];

export const trickResultButtons = (hasNext: boolean, h = 600): Button[] => {
  if (upright(h)) {
    return [
      box('retry', 80, h - 466, 640, 130),
      box('next', 80, h - 320, 640, 130, !hasNext),
      box('list', 80, h - 174, 640, 130),
    ];
  }
  return [
    box('retry', 122, 420, 176, 64),
    box('list', 312, 420, 176, 64),
    box('next', 502, 420, 176, 64, !hasNext),
  ];
};

/**
 * STAND, AIM and HOOK with a pair of arrows each. On a touch screen they are
 * stacked taller, so every arrow is 44 CSS px on a 390 px phone.
 */
export const SETUP_ROWS = {
  mouse: { top: 410, step: 64, header: 0, x: [10, 146], w: 54, h: 54 },
  touch: { top: 252, step: 116, header: 22, x: [8, 108], w: 94, h: 92 },
} as const;

/** The upright deck: the three pairs side by side over the meter and BOWL. */
const tallSetup = (deck: number): Button[] => [
  ...['stand', 'aim', 'spin'].flatMap((id, i) =>
    ['-', '+'].map((sign, side) => box(`${id}${sign}`, 8 + i * 264 + side * 130, deck + 50, 126, 112))
  ),
  box('ball', 12, deck + 226, 372, 146),
  box('bowl', 396, deck + 226, 392, 146),
];

export const setupButtons = (touch = false, deck?: number): Button[] => {
  if (deck !== undefined) return tallSetup(deck);
  const at = SETUP_ROWS[touch ? 'touch' : 'mouse'];
  return [
    ...['stand', 'aim', 'spin'].flatMap((id, i) =>
      ['-', '+'].map((sign, side) =>
        box(
          `${id}${sign}`,
          at.x[side],
          at.top + i * at.step + at.header,
          at.w,
          at.h
        )
      )
    ),
    box('ball', 610, 298, 180, 96),
    box('bowl', 650, 464, 140, 126),
  ];
};
