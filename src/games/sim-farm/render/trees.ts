// Trees, bushes and grass tufts, dressed for the season.

import { brushLine, dab, paintBlob, rng, type Ctx } from './brush';
import type { Palette } from './palette';

/** A round orchard tree; `s` is roughly the crown radius. */
export function tree(
  ctx: Ctx,
  x: number,
  y: number,
  s: number,
  season: number,
  palette: Palette,
  seed: number
): void {
  const r = rng(seed);
  paintBlob(ctx, x + s * 0.15, y + 2, s * 0.9, s * 0.22, '#3c4a2c', seed, {
    alpha: 0.1,
    rim: null,
    light: '#46562f',
  });
  brushLine(ctx, x, y, x - 1, y - s * 1.1, s * 0.26, palette.trunk, 2);
  if (season === 3) {
    // Bare limbs holding a little snow.
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i - 2) * 0.5 + (r() - 0.5) * 0.2;
      const len = s * (0.8 + r() * 0.5);
      const ex = x + Math.cos(a) * len;
      const ey = y - s * 1.05 + Math.sin(a) * len;
      brushLine(ctx, x - 1, y - s * 0.9, ex, ey, s * 0.09, palette.trunk, 3);
      brushLine(
        ctx,
        (x + ex) / 2,
        (y - s * 0.9 + ey) / 2 - 2,
        ex,
        ey - 2,
        s * 0.08,
        '#f6f8fb'
      );
    }
    return;
  }
  const cy = y - s * 1.45;
  const base = palette.crowns[seed % 2];
  const alt = palette.crowns[2 + (seed % 2)];
  const clumps: Array<[number, number, number, string]> = [
    [-0.55, 0.25, 0.62, alt],
    [0.55, 0.2, 0.62, alt],
    [0, -0.35, 0.78, base],
    [-0.3, 0.05, 0.6, base],
    [0.35, -0.05, 0.6, base],
  ];
  clumps.forEach(([dx, dy, k, color], i) => {
    paintBlob(ctx, x + dx * s, cy + dy * s, k * s, k * s * 0.86, color, seed + i * 7, {
      wobble: 0.16,
    });
  });
  for (let i = 0; i < s * 0.7; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * s;
    dab(
      ctx,
      x + Math.cos(a) * d,
      cy + Math.sin(a) * d * 0.8,
      2.6,
      2.2,
      0,
      palette.speck[i % palette.speck.length],
      season === 1 ? 0.35 : 0.85
    );
  }
}

export function pine(
  ctx: Ctx,
  x: number,
  y: number,
  s: number,
  palette: Palette,
  seed: number
): void {
  brushLine(ctx, x, y, x, y - s * 0.5, s * 0.18, palette.trunk);
  const green = palette.snow ? '#3f6658' : '#47734a';
  for (let tier = 0; tier < 3; tier++) {
    const top = y - s * (1.1 + tier * 0.55);
    const wide = s * (0.72 - tier * 0.15);
    const bottom = y - s * (0.35 + tier * 0.52);
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.quadraticCurveTo(x + wide * 0.4, bottom - 4, x + wide, bottom);
    ctx.quadraticCurveTo(x, bottom + 4, x - wide, bottom);
    ctx.quadraticCurveTo(x - wide * 0.4, bottom - 4, x, top);
    ctx.fillStyle = green;
    ctx.fill();
    dab(ctx, x - wide * 0.3, bottom - 7, wide * 0.8, 4, -0.7, '#6d9470', 0.55);
    if (palette.snow) {
      dab(ctx, x - wide * 0.15, top + 8, wide * 0.7, 4, -0.5, '#f4f7fb', 0.95);
      dab(ctx, x + wide * 0.35, bottom - 3, wide * 0.6, 3, 0.2, '#e3ebf4', 0.9);
    }
  }
  void seed;
}

export function bush(
  ctx: Ctx,
  x: number,
  y: number,
  s: number,
  season: number,
  palette: Palette,
  seed: number
): void {
  const color =
    season === 3 ? '#7c8d86' : season === 2 ? '#b4683a' : palette.hillNear;
  paintBlob(ctx, x - s * 0.5, y, s * 0.7, s * 0.55, color, seed);
  paintBlob(ctx, x + s * 0.5, y, s * 0.7, s * 0.55, color, seed + 3);
  paintBlob(ctx, x, y - s * 0.35, s * 0.75, s * 0.6, color, seed + 5);
  if (season === 3) {
    dab(ctx, x - s * 0.2, y - s * 0.75, s, s * 0.3, 0, '#f4f7fb', 0.95);
  } else if (season === 0 || season === 2) {
    const r = rng(seed);
    for (let i = 0; i < 6; i++) {
      dab(
        ctx,
        x + (r() - 0.5) * s * 2,
        y - r() * s * 0.6,
        3,
        3,
        0,
        palette.speck[i % palette.speck.length]
      );
    }
  }
}

/** A sprig of grass, or a poke of dry stubble under snow. */
export function tuft(
  ctx: Ctx,
  x: number,
  y: number,
  s: number,
  color: string,
  seed: number
): void {
  const r = rng(seed);
  for (let i = 0; i < 3; i++) {
    const lean = (i - 1) * s * 0.45 + (r() - 0.5) * 2;
    brushLine(ctx, x, y, x + lean, y - s * (0.7 + r() * 0.5), 1.5, color, lean * 0.4);
  }
}
