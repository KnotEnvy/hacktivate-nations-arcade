// The torus the whole battle lives on.
import { VIEW } from '../data/constants';
import type { Body } from './types';

export const clamp = (v: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, v));

/** Leaves one side fully before appearing at the other. */
export function wrap(b: { x: number; y: number }, pad = 0): void {
  if (b.x < -pad) b.x += VIEW.w + pad * 2;
  else if (b.x > VIEW.w + pad) b.x -= VIEW.w + pad * 2;
  if (b.y < -pad) b.y += VIEW.h + pad * 2;
  else if (b.y > VIEW.h + pad) b.y -= VIEW.h + pad * 2;
}

export function drift(b: Body, dt: number, pad = 0): void {
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  wrap(b, pad);
}

export const near = (
  ax: number,
  ay: number,
  bx: number,
  by: number,
  reach: number
): boolean => (ax - bx) ** 2 + (ay - by) ** 2 < reach * reach;

export function limit(b: Body, max: number): void {
  const speed = Math.hypot(b.vx, b.vy);
  if (speed > max) {
    b.vx *= max / speed;
    b.vy *= max / speed;
  }
}
