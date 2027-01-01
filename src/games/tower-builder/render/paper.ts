// The paper-cut kit: cached layers, cut edges with drop shadows, grain and
// this cabinet's lettering.

import { cardInk } from '@/games/shared/fx/comfort';
import { createRng } from '@/games/shared/fx/juice';
import { roundRectPath, sansFont } from '@/games/shared/hud/canvasUi';

export type Ctx = CanvasRenderingContext2D;

export const INK = '#2a1e2c';
export const CREAM = '#fff4dd';
export const PAPER = '#f4e3c1';
export const PAPER_SHADE = '#d9c19a';
export const AMBER = '#f0b429';
export const RED = '#e2534a';
export const TEAL = '#2f8f8a';
export const LEAF = '#4f9a52';
export const SHADOW = 'rgba(30, 16, 40, 0.28)';

export interface Layer {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
}

export function makeLayer(
  w: number,
  h: number,
  draw: (ctx: Ctx) => void,
  scale = 2
): Layer {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.save();
    ctx.scale(scale, scale);
    draw(ctx);
    ctx.restore();
  }
  return { canvas, w, h };
}

export function blit(ctx: Ctx, layer: Layer, x: number, y: number): void {
  ctx.drawImage(layer.canvas, x, y, layer.w, layer.h);
}

export function poly(ctx: Ctx, points: ReadonlyArray<[number, number]>): void {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

/** Fill the current-path maker twice: once offset as its own shadow. */
export function cutOut(
  ctx: Ctx,
  path: () => void,
  fill: string,
  dx = 3,
  dy = 4
): void {
  ctx.save();
  ctx.translate(dx, dy);
  path();
  ctx.fillStyle = SHADOW;
  ctx.fill();
  ctx.restore();
  path();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function box(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  r = 3,
  shadow = 4
): void {
  cutOut(
    ctx,
    () => roundRectPath(ctx, x, y, w, h, r),
    fill,
    shadow * 0.75,
    shadow
  );
}

export function disc(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  fill: string
): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** A strip of paper with torn top and bottom edges. */
export function torn(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  seed = 1
): void {
  const rng = createRng(seed);
  const points: Array<[number, number]> = [];
  const steps = Math.max(4, Math.round(w / 12));
  for (let i = 0; i <= steps; i++) {
    points.push([x + (w * i) / steps, y + (rng() - 0.5) * 3.5]);
  }
  for (let i = steps; i >= 0; i--) {
    points.push([x + (w * i) / steps, y + h + (rng() - 0.5) * 3.5]);
  }
  cutOut(ctx, () => poly(ctx, points), fill);
}

/** A rolling paper hill or cloud bank across the whole width. */
export function ridge(
  ctx: Ctx,
  width: number,
  baseline: number,
  amplitude: number,
  bottom: number,
  fill: string,
  seed: number
): void {
  const rng = createRng(seed);
  const points: Array<[number, number]> = [[0, bottom]];
  for (let x = 0; x <= width + 40; x += 40) {
    points.push([x, baseline - rng() * amplitude]);
  }
  points.push([width + 40, bottom]);
  cutOut(ctx, () => poly(ctx, points), fill, 0, -4);
}

/** The cards' quieter inks, each with the deep one high contrast writes in. */
const DEEP_INK: Record<string, string> = {
  '#7b5a6a': '#4a3340',
  '#2f6f86': '#164a5c',
  '#b3551f': '#7a3506',
};

export const deepInk = (color: string): string =>
  cardInk(color, DEEP_INK[color] ?? color);

export function label(
  ctx: Ctx,
  value: string,
  x: number,
  y: number,
  size: number,
  color: string = INK,
  align: CanvasTextAlign = 'left',
  weight = 800
): void {
  ctx.font = sansFont(size, weight);
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = deepInk(color);
  ctx.fillText(value, x, y);
}

/** Lettering cut from its own sheet: a dark offset behind the face. */
export function cutText(
  ctx: Ctx,
  value: string,
  x: number,
  y: number,
  size: number,
  color: string,
  align: CanvasTextAlign = 'center',
  outline = Math.max(3, size * 0.16)
): void {
  label(ctx, value, x + 2.5, y + 3, size, INK, align, 900);
  ctx.strokeStyle = INK;
  ctx.lineWidth = outline;
  ctx.lineJoin = 'round';
  ctx.strokeText(value, x, y);
  label(ctx, value, x, y, size, color, align, 900);
}

/** Speckled fibre tile laid over everything to make it read as paper. */
export function grainTile(): Layer {
  return makeLayer(
    256,
    256,
    ctx => {
      const rng = createRng(97);
      for (let i = 0; i < 2400; i++) {
        ctx.fillStyle =
          rng() < 0.5 ? 'rgba(255,255,255,0.14)' : 'rgba(40,20,30,0.12)';
        ctx.fillRect(rng() * 256, rng() * 256, 1 + rng() * 2, 1);
      }
    },
    1
  );
}
