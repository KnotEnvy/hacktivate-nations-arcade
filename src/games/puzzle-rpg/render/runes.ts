// Rune tiles: a wet ink stone carrying a brush glyph. Each element has its own
// shape as well as its colour.

import { ELEMENT_INFO, type Element } from '../content/elements';
import type { Tile } from '../battle/types';
import { alpha, blot, brush, circle, poly, sheet, text, type Ctx, type Point, sheetDensity } from './paint';

/** Draws an element's glyph centred on (x, y) at radius r, from a cached sheet. */
export function glyph(
  ctx: Ctx,
  e: Element,
  x: number,
  y: number,
  r: number,
  color = ELEMENT_INFO[e].color
): void {
  const pad = Math.ceil(r * 1.5);
  const side = pad * 2;
  const cached = sheet(`glyph:${e}:${r}:${color}:${sheetDensity()}`, side, side, g =>
    paintGlyph(g, e, pad, pad, r, color)
  );
  ctx.drawImage(cached, x - pad, y - pad, side, side);
}

function paintGlyph(
  ctx: Ctx,
  e: Element,
  x: number,
  y: number,
  r: number,
  color: string
): void {
  const p = (dx: number, dy: number): Point => [x + dx * r, y + dy * r];
  const w = r * 0.3;
  switch (e) {
    case 'ember':
      poly(ctx, [p(0.06, -1.05), p(0.5, -0.38), p(0.74, 0.22), p(0.52, 0.72), p(0, 0.95), p(-0.55, 0.72), p(-0.72, 0.2), p(-0.42, -0.34), p(-0.26, 0.04)], color);
      poly(ctx, [p(0.02, -0.06), p(0.3, 0.38), p(0.2, 0.68), p(0, 0.78), p(-0.24, 0.6), p(-0.22, 0.3)], '#ffe6b8');
      break;
    case 'tide':
      for (let k = -1; k <= 1; k++) {
        brush(ctx, [p(-0.9, k * 0.55 + 0.1), p(-0.45, k * 0.55 - 0.2), p(0, k * 0.55 + 0.1), p(0.45, k * 0.55 - 0.2), p(0.9, k * 0.55 + 0.02)], w * 0.9, color, 7 + k, 0.2);
      }
      break;
    case 'bough':
      poly(ctx, [p(0.82, -0.85), p(0.78, 0.02), p(0.34, 0.6), p(-0.45, 0.66), p(-0.58, -0.12), p(-0.1, -0.64)], color);
      brush(ctx, [p(-0.9, 0.98), p(-0.34, 0.44), p(0.55, -0.55)], w * 0.6, ELEMENT_INFO.bough.deep, 9, 0);
      break;
    case 'stone':
      poly(ctx, [p(-0.98, 0.62), p(-0.38, -0.48), p(-0.08, -0.04), p(0.3, -0.82), p(0.98, 0.62)], color);
      brush(ctx, [p(-1, 0.86), p(0, 0.8), p(1, 0.86)], w, color, 11, 0.4);
      break;
    case 'wind': {
      const pts: Point[] = [];
      for (let i = 0; i <= 26; i++) {
        const a = i * 0.34 - 0.5;
        const k = 0.12 + (i / 26) * 0.86;
        pts.push(p(Math.cos(a) * k, Math.sin(a) * k));
      }
      brush(ctx, pts, w * 1.05, color, 13, 0.25);
      break;
    }
    case 'moon':
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r * 0.95, Math.PI * 0.32, Math.PI * 1.68, false);
      ctx.quadraticCurveTo(x - r * 0.45, y, x + Math.cos(Math.PI * 0.32) * r * 0.95, y + Math.sin(Math.PI * 0.32) * r * 0.95);
      ctx.fill();
      circle(ctx, x + r * 0.5, y - r * 0.05, r * 0.14, color);
      break;
  }
}

const SIZE = 64;

function stone(ctx: Ctx, rim: string, seed: number): void {
  blot(ctx, 32, 35, 28, 27, 'rgba(0,0,0,0.5)', seed, 0.05);
  blot(ctx, 32, 32, 28.5, 28, rim, seed + 1, 0.055);
  blot(ctx, 32, 31.5, 25.6, 25, '#17131f', seed + 2, 0.05);
  blot(ctx, 27, 25, 14, 11, 'rgba(255,240,220,0.06)', seed + 3, 0.25);
}

export function runeSheet(
  tile: Pick<Tile, 'e' | 'k'>,
  contrast: boolean,
  size = SIZE
): HTMLCanvasElement {
  const res = (sheetDensity() * size) / SIZE;
  const key = `rune:${tile.k === 'blot' || tile.k === 'dark' || tile.k === 'lamp' ? '' : tile.e}:${tile.k}:${contrast}:${res.toFixed(3)}`;
  return sheet(key, SIZE, SIZE, g => {
    const info = ELEMENT_INFO[tile.e];
    if (tile.k === 'blot') {
      blot(g, 32, 33, 24, 23, '#030205', 5, 0.3);
      blot(g, 32, 32, 16, 15, '#0d0a14', 6, 0.35);
      for (const [x, y, r] of [[10, 14, 4], [54, 20, 3], [50, 54, 5], [13, 50, 2.5]]) circle(g, x, y, r, '#030205');
      brush(g, [[20, 20], [44, 44]], 4, '#4a3f66', 7, 0.4);
      brush(g, [[44, 20], [20, 44]], 4, '#4a3f66', 8, 0.4);
      return;
    }
    if (tile.k === 'dark') {
      stone(g, '#342d48', 15);
      const swirl: Point[] = [];
      for (let i = 0; i <= 22; i++) {
        const a = i * 0.42;
        swirl.push([32 + Math.cos(a) * (3 + i * 0.66), 32 + Math.sin(a) * (3 + i * 0.6)]);
      }
      brush(g, swirl, 5.5, '#05030a', 16, 0.8);
      return;
    }
    if (tile.k === 'lamp') {
      stone(g, '#ffd9a0', 25);
      blot(g, 32, 32, 14, 17, '#ffb85f', 26, 0.03);
      blot(g, 32, 33, 8, 12, '#ffeec4', 27, 0.04);
      brush(g, [[23, 15], [41, 15]], 5, '#2a1c14', 28, 0);
      brush(g, [[23, 49], [41, 49]], 5, '#2a1c14', 29, 0);
      brush(g, [[19, 32], [32, 36], [45, 32]], 1.6, 'rgba(122,52,20,0.7)', 30, 0);
      return;
    }
    stone(g, contrast ? info.color : alpha(info.color, 0.78), tile.e.length * 11);
    blot(g, 32, 32, 18, 17, alpha(info.color, 0.13), 40, 0.2);
    paintGlyph(g, tile.e, 32, contrast ? 28 : 32, contrast ? 12.5 : 15.5, info.color);
    if (contrast) {
      text(g, info.letter, 32, 54, { size: 13, weight: 800, align: 'center' });
    }
    if (tile.k === 'cinder') {
      brush(g, [[8, 40], [16, 50], [30, 57], [46, 53], [57, 40]], 5, '#ff7a2a', 33, 0.7);
      for (const [x, y] of [[12, 34], [52, 30], [22, 55]]) circle(g, x, y, 2.4, '#ffd27a');
    }
    if (tile.k === 'chain') {
      for (const [x, y] of [[10, 10], [21, 21], [43, 43], [54, 54]]) {
        g.strokeStyle = '#cfc3a4';
        g.lineWidth = 3;
        g.beginPath();
        g.arc(x, y, 6.5, 0, Math.PI * 2);
        g.stroke();
      }
    }
  }, res);
}
