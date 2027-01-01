// Where the hangar's cards sit, and which one a key or a finger means.
import { UPGRADES } from '../data/upgrades';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const LAUNCH = UPGRADES.length;

export const hangarRects: Rect[] = [
  ...UPGRADES.map((_, i) => ({
    x: i % 2 ? 406 : 30,
    y: 118 + Math.floor(i / 2) * 96,
    w: 364,
    h: 88,
  })),
  { x: 250, y: 514, w: 300, h: 58 },
];

export const debriefButton: Rect = { x: 270, y: 508, w: 260, h: 56 };

const tallRects = new Map<number, Rect[]>();

/**
 * The hangar on a canvas this tall: the same two columns, so the arrow keys
 * move as they always did, with taller cards and a launch bar a thumb can hit.
 */
export function hangarRectsFor(height: number): Rect[] {
  if (height <= 600) return hangarRects;
  let rects = tallRects.get(height);
  if (rects) return rects;
  const head = 130;
  const foot = 144;
  const gap = 10;
  const rows = Math.ceil(UPGRADES.length / 2);
  const room = height - head - foot - (rows - 1) * gap;
  const h = Math.max(110, Math.min(210, Math.floor(room / rows)));
  const spare = height - head - foot - rows * h - (rows - 1) * gap;
  const top = head + Math.max(0, Math.floor(spare / 2));
  rects = [
    ...UPGRADES.map((_, i) => ({
      x: i % 2 ? 405 : 11,
      y: top + Math.floor(i / 2) * (h + gap),
      w: 384,
      h,
    })),
    { x: 150, y: height - 128, w: 500, h: 112 },
  ];
  tallRects.set(height, rects);
  return rects;
}

export const debriefButtonFor = (height: number): Rect =>
  height <= 600 ? debriefButton : { x: 180, y: height - 136, w: 440, h: 112 };

export const inside = (r: Rect, x: number, y: number): boolean =>
  x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

/** The card at (x, y) on a canvas this tall, or -1. */
export const cardAt = (x: number, y: number, height = 600): number =>
  hangarRectsFor(height).findIndex(r => inside(r, x, y));

export function moveSelection(current: number, dx: number, dy: number): number {
  if (current === LAUNCH) return dy < 0 ? LAUNCH - 2 : current;
  if (dx) return Math.max(0, Math.min(LAUNCH - 1, current + dx));
  const next = current + dy * 2;
  if (next >= LAUNCH) return LAUNCH;
  return next < 0 ? current : next;
}
