// Where every button sits, screen by screen.

import { BALL_ORDER } from '../content/balls';
import { RIVALS } from '../content/rivals';
import { TRICKS } from '../content/tricks';
import type { Button } from './buttons';

const box = (id: string, x: number, y: number, w: number, h: number, disabled = false): Button => ({ id, x, y, w, h, disabled });

export const titleButtons = (lanes: number): Button[] => [
  box('quick', 252, 270, 296, 60),
  box('league', 252, 342, 296, 60),
  box('tricks', 252, 414, 296, 60),
  box('rack', 252, 486, 296, 60),
  ...(lanes > 1 ? [box('lane-', 198, 270, 44, 60), box('lane+', 558, 270, 44, 60)] : []),
];

export const ladderButtons = (beaten: number): Button[] => [
  ...RIVALS.map((r, i) => box(`rival${i}`, 24 + (i % 2) * 388, 84 + Math.floor(i / 2) * 142, 364, 130, i > beaten)),
  box('back', 315, 522, 170, 60),
];

export const introButtons = (): Button[] => [box('back', 70, 508, 210, 66), box('play', 520, 508, 210, 66)];

export const trickButtons = (open: (index: number) => boolean, canFinish: boolean): Button[] => [
  ...TRICKS.map((_, i) => box(`trick${i}`, 22 + (i % 4) * 190, 84 + Math.floor(i / 4) * 142, 180, 132, !open(i))),
  box('back', 22, 522, 170, 60),
  ...(canFinish ? [box('finish', 608, 522, 170, 60)] : []),
];

export const rackButtons = (unlocked: (index: number) => boolean): Button[] => [
  ...BALL_ORDER.map((id, i) =>
    box(id, i < 4 ? 22 + i * 190 : 117 + (i - 4) * 190, i < 4 ? 76 : 282, 180, 198, !unlocked(i))
  ),
  box('back', 315, 524, 170, 58),
];

export const resultButtons = (): Button[] => [box('continue', 290, 510, 220, 66)];

export const trickResultButtons = (hasNext: boolean): Button[] => [
  box('retry', 122, 420, 176, 64),
  box('list', 312, 420, 176, 64),
  box('next', 502, 420, 176, 64, !hasNext),
];

export const setupButtons = (): Button[] => [
  box('stand-', 10, 410, 54, 54),
  box('stand+', 146, 410, 54, 54),
  box('aim-', 10, 474, 54, 54),
  box('aim+', 146, 474, 54, 54),
  box('spin-', 10, 538, 54, 54),
  box('spin+', 146, 538, 54, 54),
  box('ball', 610, 298, 180, 96),
  box('bowl', 650, 464, 140, 126),
];
