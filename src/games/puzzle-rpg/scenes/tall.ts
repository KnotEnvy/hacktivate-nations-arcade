// What the upright pages share.

import { alpha, type Ctx } from '../render/paint';

/**
 * A 4:3 painting set into a taller page melts into the paper at an edge:
 * solid `color` at `y`, clear `reach` further down (or up, when negative).
 */
export function melt(g: Ctx, color: string, y: number, reach: number): void {
  const fade = g.createLinearGradient(0, y, 0, y + reach);
  fade.addColorStop(0, alpha(color, 1));
  fade.addColorStop(1, alpha(color, 0));
  g.fillStyle = fade;
  g.fillRect(0, Math.min(y, y + reach), 800, Math.abs(reach));
}
