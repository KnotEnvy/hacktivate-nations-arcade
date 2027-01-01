// The furniture of a page: vellum, gold leaf, diapered grounds, vines and the
// small drawn icons used in place of symbol characters.

import { createRng } from '@/games/shared/fx/juice';
import { roundRectPath } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import {
  BONE,
  GOLD,
  GOLD_DARK,
  GOLD_LIGHT,
  INK,
  LAPIS,
  MALACHITE,
  VELLUM,
  VERMILION,
} from './theme';

type Ctx = CanvasRenderingContext2D;

export function goldFill(c: Ctx, x: number, y: number, w: number, h: number): CanvasGradient {
  const g = c.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, '#fff0ad');
  g.addColorStop(0.18, '#d7a73c');
  g.addColorStop(0.38, '#f8df8b');
  g.addColorStop(0.58, '#a97a22');
  g.addColorStop(0.8, '#eac25a');
  g.addColorStop(1, '#8a5f18');
  return g;
}

/** Flecks and creases that make flat gold read as beaten leaf. */
function speckle(c: Ctx, x: number, y: number, w: number, h: number, seed: number, n: number) {
  const rng = createRng(seed);
  for (let i = 0; i < n; i++) {
    c.fillStyle = rng() < 0.5 ? 'rgba(255,248,210,0.55)' : 'rgba(110,70,10,0.4)';
    c.fillRect(x + rng() * w, y + rng() * h, 0.8 + rng() * 1.8, 0.6 + rng() * 1.2);
  }
}

/** A gold leaf border of thickness `t`, inked inside and out. */
export function goldBorder(c: Ctx, x: number, y: number, w: number, h: number, t: number): void {
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.rect(x + t, y + h - t, w - 2 * t, -(h - 2 * t));
  c.fillStyle = goldFill(c, x, y, w, h);
  c.fill();
  c.clip();
  speckle(c, x, y, w, h, Math.round(x * 7 + y * 13 + w), Math.round((w + h) * t * 0.04));
  c.restore();
  c.strokeStyle = INK;
  c.lineWidth = 1.2;
  c.strokeRect(x, y, w, h);
  c.strokeRect(x + t, y + t, w - 2 * t, h - 2 * t);
}

/** A leaf of vellum with mottling, a browned edge and a soft deckle. */
export function vellum(c: Ctx, x: number, y: number, w: number, h: number, seed: number, base = VELLUM): void {
  const rng = createRng(seed);
  const edge: Array<[number, number]> = [];
  const jag = () => (rng() - 0.5) * 3.2;
  for (let px = 0; px < w; px += 16) edge.push([x + px, y + jag()]);
  for (let py = 0; py < h; py += 16) edge.push([x + w + jag(), y + py]);
  for (let px = w; px > 0; px -= 16) edge.push([x + px, y + h + jag()]);
  for (let py = h; py > 0; py -= 16) edge.push([x + jag(), y + py]);
  const path = () => {
    c.beginPath();
    edge.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
    c.closePath();
  };
  c.save();
  path();
  c.fillStyle = base;
  c.fill();
  c.clip();
  for (let i = 0; i < (w * h) / 900; i++) {
    c.fillStyle = rng() < 0.5 ? 'rgba(150,110,50,0.05)' : 'rgba(255,250,225,0.14)';
    c.beginPath();
    c.ellipse(x + rng() * w, y + rng() * h, 3 + rng() * 22, 2 + rng() * 12, rng() * 3, 0, Math.PI * 2);
    c.fill();
  }
  for (let i = 0; i < (w * h) / 160; i++) {
    c.fillStyle = 'rgba(90,60,25,0.12)';
    c.fillRect(x + rng() * w, y + rng() * h, 1, 1);
  }
  for (let i = 0; i < 5; i++) {
    c.strokeStyle = `rgba(140,95,40,${0.16 - i * 0.03})`;
    c.lineWidth = 3 + i * 4;
    path();
    c.stroke();
  }
  c.restore();
  c.strokeStyle = 'rgba(80,50,20,0.8)';
  c.lineWidth = 1;
  path();
  c.stroke();
}

/** The lozenge lattice behind figures in a miniature. */
export function diaper(c: Ctx, x: number, y: number, w: number, h: number, ground: string, accent: string): void {
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  c.fillStyle = ground;
  c.fillRect(x, y, w, h);
  c.strokeStyle = 'rgba(245,215,125,0.34)';
  c.lineWidth = 1;
  const step = 18;
  for (let k = -h; k < w + h; k += step) {
    c.beginPath();
    c.moveTo(x + k, y);
    c.lineTo(x + k + h, y + h);
    c.moveTo(x + k, y);
    c.lineTo(x + k - h, y + h);
    c.stroke();
  }
  for (let row = 0; row * (step / 2) < h; row++) {
    for (let col = (row % 2) * 0.5; col * step < w + step; col++) {
      const px = x + col * step;
      const py = y + row * (step / 2);
      c.fillStyle = row % 4 === 1 ? accent : 'rgba(250,225,150,0.55)';
      c.beginPath();
      c.arc(px, py, row % 4 === 1 ? 2 : 1.1, 0, Math.PI * 2);
      c.fill();
    }
  }
  c.restore();
}

export function quatrefoil(c: Ctx, x: number, y: number, r: number, fill: string | CanvasGradient): void {
  c.fillStyle = fill;
  c.strokeStyle = INK;
  c.lineWidth = 1.2;
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
    c.beginPath();
    c.arc(x + dx * r * 0.62, y + dy * r * 0.62, r * 0.58, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }
  c.beginPath();
  c.arc(x, y, r * 0.6, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.arc(x, y, r * 0.3, 0, Math.PI * 2);
  c.fillStyle = VERMILION;
  c.fill();
  c.stroke();
}

/** A curling stem with leaves and gold berries, for margins. */
export function vine(c: Ctx, x0: number, y0: number, x1: number, y1: number, seed: number): void {
  const rng = createRng(seed);
  const dx = x1 - x0;
  const dy = y1 - y0;
  const length = Math.hypot(dx, dy);
  const nx = -dy / length;
  const ny = dx / length;
  const at = (t: number): [number, number] => {
    const wave = Math.sin(t * Math.PI * (length / 46)) * 5;
    return [x0 + dx * t + nx * wave, y0 + dy * t + ny * wave];
  };
  c.strokeStyle = '#3c5a2c';
  c.lineWidth = 1.3;
  c.lineCap = 'round';
  c.beginPath();
  for (let i = 0; i <= 60; i++) {
    const [px, py] = at(i / 60);
    if (i) c.lineTo(px, py);
    else c.moveTo(px, py);
  }
  c.stroke();
  const leaves = Math.floor(length / 17);
  for (let i = 1; i < leaves; i++) {
    const [px, py] = at(i / leaves);
    const side = i % 2 ? 1 : -1;
    const lx = px + nx * side * 6;
    const ly = py + ny * side * 6;
    if (i % 4 === 0) {
      c.fillStyle = rng() < 0.5 ? GOLD : VERMILION;
      c.beginPath();
      c.arc(lx, ly, 2.6, 0, Math.PI * 2);
      c.fill();
      c.lineWidth = 0.8;
      c.stroke();
    } else {
      c.fillStyle = i % 3 ? MALACHITE : LAPIS;
      c.beginPath();
      c.ellipse(lx, ly, 5, 2.6, Math.atan2(dy, dx) + side * 0.9, 0, Math.PI * 2);
      c.fill();
    }
  }
}

export type Icon =
  | 'sword'
  | 'crown'
  | 'candle'
  | 'purse'
  | 'quest'
  | 'skull'
  | 'heart'
  | 'shield'
  | 'flame'
  | 'venom'
  | 'gag'
  | 'daze'
  | 'fury'
  | 'hourglass'
  | 'coin'
  | 'book'
  | 'wyrm'
  | 'eye'
  | 'bolt';

/** Draws an icon about `s` pixels across, centred on (x, y). */
export function icon(c: Ctx, name: Icon, x: number, y: number, s: number, color = INK): void {
  c.save();
  c.translate(x, y);
  c.scale(s / 20, s / 20);
  c.fillStyle = color;
  c.strokeStyle = color;
  c.lineWidth = 2;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const poly = (pts: number[], fill = true) => {
    c.beginPath();
    for (let i = 0; i < pts.length; i += 2) {
      if (i) c.lineTo(pts[i], pts[i + 1]);
      else c.moveTo(pts[i], pts[i + 1]);
    }
    c.closePath();
    if (fill) c.fill();
    else c.stroke();
  };
  const dot = (px: number, py: number, r: number) => {
    c.beginPath();
    c.arc(px, py, r, 0, Math.PI * 2);
    c.fill();
  };
  const seg = (pts: number[]) => {
    c.beginPath();
    for (let i = 0; i < pts.length; i += 2) {
      if (i) c.lineTo(pts[i], pts[i + 1]);
      else c.moveTo(pts[i], pts[i + 1]);
    }
    c.stroke();
  };
  switch (name) {
    case 'sword':
      poly([9, -9, 9, -5, -3, 7, -7, 3, 5, -9]);
      seg([-8, 0, 0, 8]);
      seg([-4, 4, -8, 8]);
      break;
    case 'crown':
      poly([-9, 7, -9, -6, -4, 0, 0, -9, 4, 0, 9, -6, 9, 7]);
      break;
    case 'candle':
      // A wax stick with a drip, and a gold flame standing clear of it on its
      // wick: all one colour it read as a bottle.
      poly([-3.5, -1, 3.5, -1, 3.5, 10, -3.5, 10]);
      dot(3.4, 2.5, 1.6);
      seg([0, -1, 0, -3.5]);
      c.fillStyle = '#f2a516';
      c.beginPath();
      c.moveTo(0, -11.5);
      c.bezierCurveTo(4.5, -7, 3.5, -3, 0, -3);
      c.bezierCurveTo(-3.5, -3, -4.5, -7, 0, -11.5);
      c.fill();
      break;
    case 'purse':
      c.beginPath();
      c.moveTo(-3, -5);
      c.bezierCurveTo(-13, 2, -10, 9, 0, 9);
      c.bezierCurveTo(10, 9, 13, 2, 3, -5);
      c.closePath();
      c.fill();
      poly([-5, -10, 0, -8, 5, -10, 3, -5, -3, -5]);
      break;
    case 'quest':
      c.lineWidth = 3;
      c.beginPath();
      c.arc(0, -4, 5, Math.PI, Math.PI * 2.35);
      c.bezierCurveTo(1, 1, 0, 1, 0, 4);
      c.stroke();
      dot(0, 8.5, 2.2);
      break;
    case 'skull':
      dot(0, -2, 8);
      poly([-4.5, 2, 4.5, 2, 4.5, 9, -4.5, 9]);
      c.fillStyle = BONE;
      dot(-3.2, -2, 2.4);
      dot(3.2, -2, 2.4);
      poly([-2.4, 5, -1.2, 5, -1.2, 9, -2.4, 9]);
      poly([1.2, 5, 2.4, 5, 2.4, 9, 1.2, 9]);
      break;
    case 'heart':
      c.beginPath();
      c.moveTo(0, 9);
      c.bezierCurveTo(-14, 0, -9, -11, 0, -4);
      c.bezierCurveTo(9, -11, 14, 0, 0, 9);
      c.fill();
      break;
    case 'shield':
      c.beginPath();
      c.moveTo(-8, -8);
      c.lineTo(8, -8);
      c.lineTo(8, 0);
      c.bezierCurveTo(8, 5, 4, 8, 0, 10);
      c.bezierCurveTo(-4, 8, -8, 5, -8, 0);
      c.closePath();
      c.fill();
      break;
    case 'flame':
      c.beginPath();
      c.moveTo(1, -10);
      c.bezierCurveTo(2, -4, 9, -2, 7, 4);
      c.bezierCurveTo(6, 11, -7, 11, -7, 3);
      c.bezierCurveTo(-7, -2, -3, -2, -3, -6);
      c.bezierCurveTo(0, -3, 1, -5, 1, -10);
      c.fill();
      break;
    case 'venom':
      c.beginPath();
      c.moveTo(0, -10);
      c.bezierCurveTo(10, 3, 8, 10, 0, 10);
      c.bezierCurveTo(-8, 10, -10, 3, 0, -10);
      c.fill();
      break;
    case 'gag':
      c.beginPath();
      c.ellipse(0, 0, 9, 6, 0, 0, Math.PI * 2);
      c.stroke();
      seg([-9, -9, 9, 9]);
      break;
    case 'daze':
      for (const [px, py, r] of [[-5, -3, 5], [5, 3, 4], [4, -7, 3]]) {
        poly([px, py - r, px + r * 0.3, py - r * 0.3, px + r, py, px + r * 0.3, py + r * 0.3, px, py + r, px - r * 0.3, py + r * 0.3, px - r, py, px - r * 0.3, py - r * 0.3]);
      }
      break;
    case 'fury':
      seg([-8, -8, 8, 8]);
      seg([8, -8, -8, 8]);
      seg([-8, 3, -3, 8]);
      seg([8, 3, 3, 8]);
      break;
    case 'hourglass':
      poly([-7, -9, 7, -9, 1.5, 0, 7, 9, -7, 9, -1.5, 0], false);
      poly([-4, 7, 0, 2, 4, 7]);
      break;
    case 'coin':
      dot(0, 0, 9);
      c.strokeStyle = 'rgba(90,55,5,0.85)';
      c.lineWidth = 2.2;
      seg([0, -5, 0, 5]);
      seg([-5, 0, 5, 0]);
      break;
    case 'book':
      poly([-10, -7, -1, -4, -1, 9, -10, 6]);
      poly([10, -7, 1, -4, 1, 9, 10, 6]);
      break;
    case 'wyrm':
      c.lineWidth = 3.4;
      c.beginPath();
      c.moveTo(-9, 8);
      c.bezierCurveTo(8, 12, 9, 0, 0, 0);
      c.bezierCurveTo(-9, 0, -8, -11, 3, -7);
      c.stroke();
      poly([1, -10, 11, -6, 2, -3]);
      break;
    case 'eye':
      c.beginPath();
      c.moveTo(-10, 0);
      c.bezierCurveTo(-4, -8, 4, -8, 10, 0);
      c.bezierCurveTo(4, 8, -4, 8, -10, 0);
      c.stroke();
      dot(0, 0, 3.4);
      break;
    case 'bolt':
      poly([2, -10, -6, 2, -1, 2, -3, 10, 7, -3, 1, -3]);
      break;
  }
  c.restore();
}

/** A vellum button or card with a gold edge. */
export function plaque(
  c: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  focused: boolean,
  enabled = true,
  base = VELLUM,
  rest = '#b7a983'
): void {
  c.save();
  c.fillStyle = 'rgba(10,5,2,0.45)';
  roundRectPath(c, x + 2, y + 3, w, h, 7);
  c.fill();
  // High contrast: a card that cannot be used stays pale, so its red and brown
  // words read, and says so with a broken edge instead.
  const broken = !enabled && getPlayerSettings().highContrast;
  c.fillStyle = enabled ? (focused ? '#fbf3da' : base) : broken ? '#d8cca6' : rest;
  roundRectPath(c, x, y, w, h, 7);
  c.fill();
  c.lineWidth = focused ? 3.5 : 2;
  c.strokeStyle = focused ? GOLD_LIGHT : enabled ? GOLD_DARK : '#6d5f44';
  c.setLineDash?.(broken ? [9, 6] : []);
  c.stroke();
  c.setLineDash?.([]);
  c.lineWidth = 1;
  c.strokeStyle = focused ? VERMILION : 'rgba(60,35,15,0.55)';
  roundRectPath(c, x + 3.5, y + 3.5, w - 7, h - 7, 5);
  c.stroke();
  c.restore();
}
