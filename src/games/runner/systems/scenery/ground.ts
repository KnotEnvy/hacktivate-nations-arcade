// The road and the earth under it, shared by the stages.
//
// A strip of earth is painted with the ground line at y = 24. The walked-on
// top of the road is seen a little from above: it runs from its back edge at
// y = 13 to its lip at y = 38, and the cut face falls from there.

import { alpha, Ctx, disc, hash, mix, poly, ridge, shade } from './kit';

export const ROAD_BACK = 13;
export const ROAD_LIP = 38;

/** The cut face of the ground: soil falling into shadow, in two beds. */
export function soil(ctx: Ctx, w: number, h: number, body: string, deep: string): void {
  const g = ctx.createLinearGradient(0, 24, 0, h);
  g.addColorStop(0, body);
  g.addColorStop(0.55, mix(body, deep, 0.75));
  g.addColorStop(1, shade(deep, -0.35));
  ctx.fillStyle = g;
  ctx.fillRect(0, 13, w, h - 13);

  // A darker bed lower down, with an uneven top.
  ctx.fillStyle = alpha(shade(deep, -0.4), 0.55);
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w + 8; x += 8) {
    ctx.lineTo(x, 84 + ridge(x / w, [[3, 7, 0.4], [8, 3, 2.1]]));
  }
  ctx.lineTo(w + 8, h);
  ctx.closePath();
  ctx.fill();
}

/**
 * The walked-on top of the ground, seen a little from above: a lit face from
 * the back edge to the lip, bands that race past underfoot, and grass hanging
 * over the cut.
 */
export function turf(
  ctx: Ctx,
  w: number,
  top: string,
  grass: string,
  dry: string,
  line: string,
  flowers: readonly string[] | null,
  fringe: 'grass' | 'chips' = 'grass'
): void {
  const face = ctx.createLinearGradient(0, 13, 0, 40);
  face.addColorStop(0, shade(top, 0.12));
  face.addColorStop(1, shade(top, -0.12));
  ctx.fillStyle = face;
  ctx.fillRect(0, 13, w, 25);

  // Mown bands: the cue that the ground is moving.
  ctx.fillStyle = alpha('#FFFFFF', 0.09);
  const bands = Math.round(w / 64);
  for (let i = 0; i < bands; i++) {
    const x = (i / bands) * w;
    poly(ctx, [x, 13, x + 30, 13, x + 18, 38, x - 12, 38]);
  }

  // The lip, and grass (or broken stone) hanging over the cut face.
  const blades = Math.round(w / (fringe === 'grass' ? 7 : 15));
  for (let i = 0; i < blades; i++) {
    const x = (i / blades) * w;
    const drop = 4 + hash(i + 3) * (fringe === 'grass' ? 9 : 6);
    ctx.fillStyle = hash(i + 11) > 0.72 ? dry : grass;
    if (fringe === 'grass') poly(ctx, [x - 1, 36, x + 8, 36, x + 3.5, 38 + drop]);
    else poly(ctx, [x, 36, x + 15, 36, x + 12, 38 + drop, x + 4, 38 + drop * 0.6]);
  }
  ctx.fillStyle = shade(top, -0.2);
  ctx.fillRect(0, 36, w, 2);

  // The back edge, with tufts standing against the scenery.
  ctx.fillStyle = line;
  ctx.fillRect(0, 12, w, 2.5);
  const tufts = fringe === 'grass' ? Math.round(w / 26) : 0;
  for (let i = 0; i < tufts; i++) {
    if (hash(i + 41) < 0.3) continue;
    const x = (i / tufts) * w + hash(i + 43) * 12;
    ctx.strokeStyle = hash(i + 47) > 0.6 ? dry : grass;
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    const count = 3 + Math.floor(hash(i + 53) * 3);
    for (let b = 0; b < count; b++) {
      const bx = x + b * 3.5;
      const tall = 5 + hash(i * 7 + b) * 8;
      ctx.beginPath();
      ctx.moveTo(bx, 13);
      ctx.quadraticCurveTo(bx + 2, 13 - tall * 0.6, bx + (b - 1) * 2, 13 - tall);
      ctx.stroke();
    }
    if (flowers && hash(i + 59) > 0.66) {
      ctx.fillStyle = flowers[Math.floor(hash(i + 61) * flowers.length)];
      disc(ctx, x + 5, 8 - hash(i + 67) * 4, 2.2);
    }
  }
}
