// Shared drawing helpers: cached layers, the game's type and colours, and the
// harbour-signage panels used by the HUD and menus.

import { displayFont, monoFont, sansFont } from '@/games/shared/hud/canvasUi';
import type { Team } from '../content/teams';

export type Ctx = CanvasRenderingContext2D;
export { displayFont, monoFont, sansFont };

export const INK = {
  night: '#060c1a',
  navy: '#0b1730',
  navyLift: '#14264a',
  cream: '#f3ead7',
  creamDim: '#b9b3a4',
  outline: '#081122',
  ice: '#e4f0f8',
  /** The person's skater and everything that points at them. */
  you: '#b4ff39',
  red: '#e0434f',
  blue: '#2b77c9',
  lamp: '#fff3d6',
  bad: '#f87171',
  coin: '#f0b429',
} as const;

/** An offscreen canvas painted once. Drawn back with an explicit size. */
export function makeLayer(
  width: number,
  height: number,
  scale: number,
  paint: (ctx: Ctx) => void
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  paint(ctx);
  return canvas;
}

export function roundRect(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const k = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k);
  ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k);
  ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
}

/** An enamel sign: dark face, a thin cream inner rule. */
export function sign(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  options: { fill?: string; rule?: string; r?: number } = {}
): void {
  const r = options.r ?? 10;
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = options.fill ?? 'rgba(9, 19, 40, 0.93)';
  ctx.fill();
  roundRect(ctx, x + 3, y + 3, w - 6, h - 6, Math.max(2, r - 3));
  ctx.strokeStyle = options.rule ?? 'rgba(243, 234, 215, 0.34)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

export interface TextOptions {
  font: string;
  color?: string;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  /** Dark halo so the words read over ice or crowd. */
  halo?: number;
  haloColor?: string;
  max?: number;
}

export function text(
  ctx: Ctx,
  value: string,
  x: number,
  y: number,
  o: TextOptions
): void {
  ctx.font = o.font;
  ctx.textAlign = o.align ?? 'center';
  ctx.textBaseline = o.baseline ?? 'middle';
  if (o.halo) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = o.halo;
    ctx.strokeStyle = o.haloColor ?? INK.outline;
    ctx.strokeText(value, x, y, o.max);
  }
  ctx.fillStyle = o.color ?? INK.cream;
  ctx.fillText(value, x, y, o.max);
}

/** Break prose into lines no wider than `width` in the current font. */
export function wrap(ctx: Ctx, value: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of value.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

const channel = (hex: string, i: number): number =>
  parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);

export function shade(hex: string, amount: number): string {
  const to = amount < 0 ? 0 : 255;
  const t = Math.abs(amount);
  const c = [0, 1, 2].map(i =>
    Math.round(channel(hex, i) + (to - channel(hex, i)) * t)
  );
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

const distance = (a: string, b: string): number =>
  Math.hypot(
    channel(a, 0) - channel(b, 0),
    channel(a, 1) - channel(b, 1),
    channel(a, 2) - channel(b, 2)
  );

export interface Jersey {
  body: string;
  trim: string;
  helmet: string;
  /** Visitors wear hoops, so sides never differ by colour alone. */
  hoops: boolean;
  /** The keeper's number. */
  goalie: number;
}

export function jerseys(home: Team, away: Team): [Jersey, Jersey] {
  const clash = distance(home.primary, away.primary) < 120;
  return [
    {
      body: home.primary,
      trim: home.secondary,
      helmet: home.primary,
      hoops: false,
      goalie: home.goalie.number,
    },
    clash
      ? {
          body: '#f7f9fc',
          trim: away.primary,
          helmet: '#f7f9fc',
          hoops: true,
          goalie: away.goalie.number,
        }
      : {
          body: away.primary,
          trim: '#ffffff',
          helmet: '#ffffff',
          hoops: true,
          goalie: away.goalie.number,
        },
  ];
}

export const clockText = (seconds: number): string => {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
