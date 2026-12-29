// One storey of the tower. Each kind has its own silhouette details, so they
// read apart without relying on colour.

import { roundRectPath } from '@/games/shared/hud/canvasUi';
import type { BlockType } from '../core/types';
import { cutOut, disc, poly, SHADOW, type Ctx } from './paper';

const BRICK_TONES = [
  ['#d9705a', '#a94f45'],
  ['#e3a34e', '#b3762f'],
  ['#3f9a92', '#2b6d69'],
  ['#c86f8c', '#96495f'],
  ['#7a86b8', '#545f8e'],
];

export interface FloorLook {
  /** Which floor this is, for its colour. */
  index: number;
  /** 0 by day, 1 when the windows are lit. */
  lit?: number;
  perfect?: boolean;
}

/** Draw with the floor centred on x and its top edge at y. */
export function drawFloor(
  ctx: Ctx,
  type: BlockType,
  x: number,
  y: number,
  w: number,
  h: number,
  look: FloorLook
): void {
  const left = x - w / 2;
  const lit = (look.lit ?? 0) > 0.5;
  const [face, trim] =
    type === 'steel'
      ? ['#6c7f99', '#3f4c66']
      : type === 'glass'
        ? ['#9fdcec', '#e8fbff']
        : type === 'garden'
          ? ['#efe0b9', '#7a9a4c']
          : BRICK_TONES[look.index % BRICK_TONES.length];

  cutOut(ctx, () => roundRectPath(ctx, left, y, w, h, 3), face, 4, 4);

  if (type === 'brick') brick(ctx, left, y, w, h, trim, lit, look.index);
  else if (type === 'steel') steel(ctx, left, y, w, h, trim);
  else if (type === 'glass') glass(ctx, left, y, w, h, lit);
  else garden(ctx, left, y, w, h, lit);

  // Cornice along the top, sill along the bottom.
  ctx.fillStyle = SHADOW;
  ctx.fillRect(left, y + 5, w, 2);
  ctx.fillStyle = type === 'steel' ? '#a9bbd2' : '#fff1d4';
  ctx.fillRect(left - 2, y, w + 4, 5);
  ctx.fillStyle = trim;
  ctx.fillRect(left, y + h - 3, w, 3);

  if (look.perfect) {
    ctx.strokeStyle = '#ffd966';
    ctx.lineWidth = 2;
    roundRectPath(ctx, left - 1, y + 1, w + 2, h - 2, 3);
    ctx.stroke();
  }
}

function windows(
  left: number,
  w: number,
  size: number,
  gap: number,
  draw: (x: number) => void
): void {
  const n = Math.max(0, Math.floor((w - gap) / (size + gap)));
  const start = left + (w - (n * size + (n - 1) * gap)) / 2;
  for (let i = 0; i < n; i++) draw(start + i * (size + gap));
}

function brick(
  ctx: Ctx,
  left: number,
  y: number,
  w: number,
  h: number,
  trim: string,
  lit: boolean,
  index: number
): void {
  const arched = index % 3 === 1;
  windows(left, w, 13, 10, wx => {
    const top = y + 10;
    const height = h - 17;
    ctx.fillStyle = trim;
    ctx.beginPath();
    if (arched) {
      ctx.moveTo(wx - 1, top + height + 1);
      ctx.lineTo(wx - 1, top + 6);
      ctx.arc(wx + 6.5, top + 6, 7.5, Math.PI, 0);
      ctx.lineTo(wx + 14, top + height + 1);
    } else {
      ctx.rect(wx - 1.5, top - 1.5, 16, height + 3);
    }
    ctx.fill();
    ctx.fillStyle = lit && (Math.round(wx) + index) % 4 ? '#ffdf8e' : '#fff6e2';
    ctx.fillRect(wx + 1.5, top + 2, 10, height - 3);
    ctx.fillStyle = trim;
    ctx.fillRect(wx + 6, top + 2, 1.5, height - 3);
  });
}

function steel(
  ctx: Ctx,
  left: number,
  y: number,
  w: number,
  h: number,
  trim: string
): void {
  ctx.strokeStyle = trim;
  ctx.lineWidth = 4;
  const bays = Math.max(1, Math.round(w / 46));
  const bay = (w - 6) / bays;
  ctx.beginPath();
  for (let i = 0; i < bays; i++) {
    const a = left + 3 + i * bay;
    ctx.moveTo(a, y + 7);
    ctx.lineTo(a + bay, y + h - 4);
    ctx.moveTo(a + bay, y + 7);
    ctx.lineTo(a, y + h - 4);
    ctx.moveTo(a, y + 6);
    ctx.lineTo(a, y + h - 3);
  }
  ctx.moveTo(left + w - 3, y + 6);
  ctx.lineTo(left + w - 3, y + h - 3);
  ctx.stroke();
  for (let i = 0; i <= bays; i++) {
    const a = left + 3 + i * bay;
    disc(ctx, a, y + 10, 2.2, '#dbe6f5');
    disc(ctx, a, y + h - 7, 2.2, '#dbe6f5');
  }
}

function glass(
  ctx: Ctx,
  left: number,
  y: number,
  w: number,
  h: number,
  lit: boolean
): void {
  ctx.fillStyle = lit ? 'rgba(255,236,170,0.45)' : 'rgba(42,110,140,0.28)';
  ctx.fillRect(left, y + h * 0.55, w, h * 0.45);
  // Diagonal glints and thin mullions.
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, y, w, h);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (let gx = left - h; gx < left + w; gx += 56) {
    poly(ctx, [
      [gx, y + h],
      [gx + h, y],
      [gx + h + 10, y],
      [gx + 10, y + h],
    ]);
    ctx.fill();
  }
  ctx.fillStyle = '#4c93ab';
  for (let mx = left + 1; mx < left + w - 6; mx += 22) {
    ctx.fillRect(mx, y, 1.5, h);
  }
  ctx.fillRect(left + w - 2.5, y, 1.5, h);
  ctx.restore();
}

function garden(
  ctx: Ctx,
  left: number,
  y: number,
  w: number,
  h: number,
  lit: boolean
): void {
  windows(left, w, 16, 16, wx => {
    ctx.fillStyle = '#7b5a43';
    ctx.fillRect(wx - 1, y + 9, 18, 15);
    ctx.fillStyle = lit ? '#ffdf8e' : '#fff8e6';
    ctx.fillRect(wx + 1.5, y + 11, 13, 11);
    // Window box with three leaves and a bloom.
    ctx.fillStyle = '#a2603f';
    ctx.fillRect(wx - 3, y + h - 10, 22, 6);
    for (let k = 0; k < 3; k++) {
      disc(ctx, wx + 1 + k * 7, y + h - 11, 4.5, k % 2 ? '#5d9a48' : '#72b056');
    }
    disc(ctx, wx + 8, y + h - 14, 2.6, '#e2534a');
  });
  for (let lx = left + 5; lx < left + w - 4; lx += 13) {
    disc(ctx, lx, y - 2, 4 + ((lx | 0) % 3), '#6aa651');
  }
}
