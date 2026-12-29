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

export const inside = (r: Rect, x: number, y: number): boolean =>
  x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

/** The card at (x, y), or -1. */
export const cardAt = (x: number, y: number): number =>
  hangarRects.findIndex(r => inside(r, x, y));

export function moveSelection(current: number, dx: number, dy: number): number {
  if (current === LAUNCH) return dy < 0 ? LAUNCH - 2 : current;
  if (dx) return Math.max(0, Math.min(LAUNCH - 1, current + dx));
  const next = current + dy * 2;
  if (next >= LAUNCH) return LAUNCH;
  return next < 0 ? current : next;
}
