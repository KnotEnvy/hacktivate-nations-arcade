// Drop sprites: one glossy lacquer shape per colour, painted once and cached.

import { withAlpha } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import { NO_COLOR, type Special } from '../logic/board';
import { CELL, FLAVOURS } from './layout';

type Ctx = CanvasRenderingContext2D;

export function layer(
  w: number,
  h: number,
  draw: (ctx: Ctx) => void
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w * 2;
  canvas.height = h * 2;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.save();
    ctx.scale(2, 2);
    draw(ctx);
    ctx.restore();
  }
  return canvas;
}

/** A polygon with softened corners. */
function soft(ctx: Ctx, points: [number, number][], radius: number): void {
  const n = points.length;
  ctx.beginPath();
  const mid = (a: [number, number], b: [number, number]): [number, number] => [
    (a[0] + b[0]) / 2,
    (a[1] + b[1]) / 2,
  ];
  ctx.moveTo(...mid(points[n - 1], points[0]));
  for (let i = 0; i < n; i++) {
    const p = points[i];
    const next = points[(i + 1) % n];
    ctx.arcTo(p[0], p[1], ...mid(p, next), radius);
    ctx.lineTo(...mid(p, next));
  }
  ctx.closePath();
}

/** The silhouette for a flavour, centred on the origin. `r` is about half a cell. */
export function shape(ctx: Ctx, color: number, r: number): void {
  if (color === 0 || color === NO_COLOR) {
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.94, 0, Math.PI * 2);
    ctx.closePath();
  } else if (color === 1) {
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.08);
    ctx.bezierCurveTo(
      r * 0.2,
      -r * 0.72,
      r * 0.86,
      -r * 0.16,
      r * 0.84,
      r * 0.3
    );
    ctx.bezierCurveTo(r * 0.82, r * 0.8, r * 0.45, r, 0, r);
    ctx.bezierCurveTo(-r * 0.45, r, -r * 0.82, r * 0.8, -r * 0.84, r * 0.3);
    ctx.bezierCurveTo(-r * 0.86, -r * 0.16, -r * 0.2, -r * 0.72, 0, -r * 1.08);
    ctx.closePath();
  } else if (color === 2) {
    const points: [number, number][] = Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const d = i % 2 ? r * 0.56 : r * 1.14;
      return [Math.cos(a) * d, Math.sin(a) * d + r * 0.06];
    });
    soft(ctx, points, r * 0.14);
  } else if (color === 3) {
    const s = r * 0.86;
    soft(
      ctx,
      [
        [-s, -s],
        [s, -s],
        [s, s],
        [-s, s],
      ],
      r * 0.36
    );
  } else if (color === 4) {
    soft(
      ctx,
      [
        [0, -r * 1.12],
        [r * 1.02, 0],
        [0, r * 1.12],
        [-r * 1.02, 0],
      ],
      r * 0.22
    );
  } else {
    soft(
      ctx,
      [
        [0, -r * 1.14],
        [r * 1.08, r * 0.78],
        [-r * 1.08, r * 0.78],
      ],
      r * 0.3
    );
  }
}

function lacquer(ctx: Ctx, color: number, r: number, strong: boolean): void {
  const f = FLAVOURS[color];
  // Contact shadow on the tray.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(1, r * 0.92, r * 0.78, r * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();

  shape(ctx, color, r);
  const body = ctx.createLinearGradient(-r, -r, r * 0.8, r);
  body.addColorStop(0, f.light);
  body.addColorStop(0.36, f.base);
  body.addColorStop(1, f.deep);
  ctx.fillStyle = body;
  ctx.fill();

  ctx.save();
  ctx.clip();
  // Light pooled low in the lacquer, the way a thick pour glows.
  const pool = ctx.createRadialGradient(
    r * 0.2,
    r * 0.55,
    0,
    r * 0.2,
    r * 0.55,
    r * 0.8
  );
  pool.addColorStop(0, withAlpha(f.light, 0.7));
  pool.addColorStop(1, withAlpha(f.light, 0));
  ctx.fillStyle = pool;
  ctx.fillRect(-r * 1.3, -r * 1.3, r * 2.6, r * 2.6);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
  ctx.beginPath();
  const high =
    color === 5 || color === 1 ? r * 0.16 : color === 2 ? r * 0.3 : r * 0.42;
  ctx.ellipse(-r * 0.3, -high, r * 0.3, r * 0.17, -0.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-r * 0.52, -high + r * 0.3, r * 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  shape(ctx, color, r);
  ctx.lineWidth = strong ? 3.5 : 1.6;
  ctx.strokeStyle = strong ? '#ffffff' : withAlpha(f.deep, 0.95);
  ctx.stroke();
}

function chevrons(ctx: Ctx, r: number, vertical: boolean): void {
  ctx.save();
  if (vertical) ctx.rotate(Math.PI / 2);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [width, style] of [
    [7.5, 'rgba(40, 6, 30, 0.85)'],
    [3.6, '#ffffff'],
  ] as const) {
    ctx.lineWidth = width;
    ctx.strokeStyle = style;
    ctx.beginPath();
    for (const side of [-1, 1]) {
      ctx.moveTo(side * r * 0.5, -r * 0.4);
      ctx.lineTo(side * r * 0.9, 0);
      ctx.lineTo(side * r * 0.5, r * 0.4);
    }
    ctx.moveTo(-r * 0.34, 0);
    ctx.lineTo(r * 0.34, 0);
    ctx.stroke();
  }
  ctx.restore();
}

function emberRing(ctx: Ctx, r: number): void {
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    ctx.fillStyle = 'rgba(40, 6, 30, 0.9)';
    ctx.beginPath();
    ctx.arc(
      Math.cos(a) * r * 1.02,
      Math.sin(a) * r * 1.02,
      4.6,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.fillStyle = i % 2 ? '#ffffff' : '#ffd9a8';
    ctx.beginPath();
    ctx.arc(
      Math.cos(a) * r * 1.02,
      Math.sin(a) * r * 1.02,
      2.8,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(40, 6, 30, 0.85)';
  ctx.beginPath();
  ctx.arc(0, 2, r * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff3d0';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const d = i % 2 ? r * 0.09 : r * 0.28;
    ctx.lineTo(Math.cos(a) * d, 2 + Math.sin(a) * d);
  }
  ctx.fill();
}

/** A black pearl with all six lacquers swirled through it. */
function pearl(ctx: Ctx, r: number): void {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(1, r * 0.92, r * 0.78, r * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1b0a22';
  shape(ctx, NO_COLOR, r);
  ctx.fill();
  FLAVOURS.forEach((f, i) => {
    const a = (i / FLAVOURS.length) * Math.PI * 2;
    ctx.fillStyle = f.base;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(
      Math.cos(a) * r * 0.95,
      Math.sin(a) * r * 0.95,
      Math.cos(a + 1) * r * 0.8,
      Math.sin(a + 1) * r * 0.8
    );
    ctx.quadraticCurveTo(
      Math.cos(a + 0.7) * r * 0.4,
      Math.sin(a + 0.7) * r * 0.4,
      0,
      0
    );
    ctx.fill();
  });
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-r * 0.36, -r * 0.48, r * 0.28, r * 0.15, -0.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#ffffff';
  shape(ctx, NO_COLOR, r);
  ctx.stroke();
}

const cache = new Map<string, HTMLCanvasElement>();
const BOX = CELL + 12;
export const DROP_RADIUS = CELL * 0.38;

function sprite(
  color: number,
  special: Special,
  strong: boolean
): HTMLCanvasElement {
  const key = `${color}:${special}:${strong}`;
  let art = cache.get(key);
  if (!art) {
    art = layer(BOX, BOX, ctx => {
      ctx.translate(BOX / 2, BOX / 2);
      if (special === 'prism') {
        pearl(ctx, DROP_RADIUS);
        return;
      }
      lacquer(ctx, color, DROP_RADIUS, strong);
      if (special === 'row') chevrons(ctx, DROP_RADIUS, false);
      if (special === 'col') chevrons(ctx, DROP_RADIUS, true);
      if (special === 'bomb') emberRing(ctx, DROP_RADIUS);
    });
    cache.set(key, art);
  }
  return art;
}

/** Draw a drop centred on (x, y), stretched by (sx, sy). */
export function drawDrop(
  ctx: Ctx,
  color: number,
  special: Special,
  x: number,
  y: number,
  sx = 1,
  sy = sx,
  angle = 0
): void {
  if (sx <= 0.02 || sy <= 0.02) return;
  const art = sprite(color, special, getPlayerSettings().highContrast);
  if (sx === 1 && sy === 1 && !angle) {
    ctx.drawImage(art, x - BOX / 2, y - BOX / 2, BOX, BOX);
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  if (angle) ctx.rotate(angle);
  ctx.scale(sx, sy);
  ctx.drawImage(art, -BOX / 2, -BOX / 2, BOX, BOX);
  ctx.restore();
}
