// Bullet shapes. Every enemy round goes through here, so speed scaling and the
// on-screen cap apply to all of them.
import type { FoeShot } from './types';
import type { World } from './world';

/** Above this the pattern stops being readable. */
const MAX_FOE_SHOTS = 220;

export function foeShot(
  w: World,
  x: number,
  y: number,
  angle: number,
  speed: number,
  style: FoeShot['style'] = 'orb'
): void {
  if (w.foeShots.length >= MAX_FOE_SHOTS) return;
  const v = speed * w.bulletPace;
  w.foeShots.push({
    x,
    y,
    vx: Math.cos(angle) * v,
    vy: Math.sin(angle) * v,
    r: style === 'heavy' ? 8 : style === 'orb' ? 5 : 4,
    style,
    t: 0,
  });
}

export const aimAt = (w: World, x: number, y: number): number =>
  Math.atan2(w.player.y - y, w.player.x - x);

export function fan(
  w: World,
  x: number,
  y: number,
  angle: number,
  count: number,
  spread: number,
  speed: number,
  style: FoeShot['style'] = 'orb'
): void {
  for (let i = 0; i < count; i++) {
    const k = count === 1 ? 0 : i / (count - 1) - 0.5;
    foeShot(w, x, y, angle + k * spread, speed, style);
  }
}

/** A ring with an opening `gapWidth` radians wide centred on `gap`. */
export function ring(
  w: World,
  x: number,
  y: number,
  count: number,
  speed: number,
  gap: number,
  gapWidth: number
): void {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const off = Math.atan2(Math.sin(a - gap), Math.cos(a - gap));
    if (Math.abs(off) < gapWidth / 2) continue;
    foeShot(w, x, y, a, speed);
  }
}

/** A falling line of shots with one opening at `gapX`. */
export function wall(
  w: World,
  y: number,
  gapX: number,
  gapWidth: number,
  speed: number
): void {
  for (let x = 30; x <= 770; x += 37) {
    if (Math.abs(x - gapX) < gapWidth / 2) continue;
    foeShot(w, x, y, Math.PI / 2, speed);
  }
}
