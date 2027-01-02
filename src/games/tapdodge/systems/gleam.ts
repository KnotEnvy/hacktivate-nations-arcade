// ===== src/games/tapdodge/systems/gleam.ts =====
//
// What makes a reward look like one: a pool of its own light on the road
// under it, and a glint that catches as it turns. Only pickups get these.
// Hazards never glow, so on this road light means "take it".

import { withAlpha } from '@/games/shared/hud/canvasUi';

const POOLS = new Map<string, HTMLCanvasElement | null>();
const POOL_PX = 96;

function paintPool(color: string): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = POOL_PX;
  canvas.height = POOL_PX;
  const g = canvas.getContext('2d');
  if (!g || typeof g.createRadialGradient !== 'function') return null;
  const c = POOL_PX / 2;
  const light = g.createRadialGradient(c, c, 0, c, c, c);
  light.addColorStop(0, withAlpha(color, 0.7));
  light.addColorStop(0.32, withAlpha(color, 0.36));
  light.addColorStop(0.7, withAlpha(color, 0.11));
  light.addColorStop(1, withAlpha(color, 0));
  g.fillStyle = light;
  g.fillRect(0, 0, POOL_PX, POOL_PX);
  return canvas;
}

/** A soft pool of `color` light, `r` across each way, painted once a colour. */
export function lightPool(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string
): void {
  let art = POOLS.get(color);
  if (art === undefined) {
    art = paintPool(color);
    POOLS.set(color, art);
  }
  if (art) ctx.drawImage(art, x - r, y - r, r * 2, r * 2);
}

/** A four-point glint, `r` from centre to tip. */
export function glint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  alpha: number
): void {
  if (alpha <= 0.02 || r <= 0.5) return;
  ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(1, alpha).toFixed(3)})`;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
}
