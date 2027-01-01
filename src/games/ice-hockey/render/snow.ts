// Snow drifting across the picture, in two depths. It has no state: each flake
// is wherever the clock puts it.

import { getPlayerSettings } from '@/lib/playerSettings';
import type { Ctx } from './kit';
import type { View } from './view';

/** Flakes on a 4:3 picture; a taller one gets its share more. */
const FLAKES = 96;

const wrap = (v: number, size: number): number => ((v % size) + size) % size;

export function drawSnow(ctx: Ctx, time: number, view: View): void {
  if (getPlayerSettings().reducedMotion) return;
  ctx.fillStyle = '#ffffff';
  const flakes = Math.round((FLAKES * view.height) / 600);
  for (let i = 0; i < flakes; i++) {
    const near = i % 6 === 0;
    const depth = near ? 0.55 : 0.25;
    const x = wrap(
      i * 173.3 +
        time * (near ? 19 : 10) +
        Math.sin(time * 0.8 + i) * 15 +
        view.tx * depth,
      820
    );
    const y = wrap(
      i * 97.7 + time * (near ? 44 : 23) + view.ty * depth,
      view.height + 20
    );
    const size = near ? 3 : 1.7;
    ctx.globalAlpha = near ? 0.62 : 0.4;
    ctx.fillRect(x - 10, y - 10, size, size);
  }
  ctx.globalAlpha = 1;
}
