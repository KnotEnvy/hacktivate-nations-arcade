// The people and machines: tower crane, its operator, the street crowd, the
// supply balloon and the windsock.

import { idleTime, mark } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { roundRectPath } from '@/games/shared/hud/canvasUi';
import { createRng } from '@/games/shared/fx/juice';
import * as C from '../core/constants';
import { POWERUPS } from '../content/blocks';
import type { PowerUpType, Wind } from '../core/types';
import {
  box,
  cutOut,
  disc,
  INK,
  makeLayer,
  poly,
  type Ctx,
  type Layer,
} from './paper';

export type Mood = 'idle' | 'cheer' | 'wince' | 'panic' | 'sad';

const JIB_Y = 96;
const MAST_X = 34;
const STEEL = '#e9a93a';
const STEEL_DARK = '#a8701f';

function lattice(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  bay: number
): void {
  const flat = w > h;
  ctx.strokeStyle = STEEL_DARK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let d = 0; d < (flat ? w : h) - bay; d += bay) {
    if (flat) {
      ctx.moveTo(x + d, y + h);
      ctx.lineTo(x + d + bay / 2, y);
      ctx.lineTo(x + d + bay, y + h);
    } else {
      ctx.moveTo(x, y + d);
      ctx.lineTo(x + w, y + d + bay / 2);
      ctx.lineTo(x, y + d + bay);
    }
  }
  ctx.stroke();
  ctx.fillStyle = STEEL;
  if (flat) {
    ctx.fillRect(x, y - 2, w, 4);
    ctx.fillRect(x, y + h - 2, w, 4);
  } else {
    ctx.fillRect(x - 2, y, 4, h);
    ctx.fillRect(x + w - 2, y, 4, h);
  }
}

/** The crane never moves, so it is one cached sheet. */
export function craneLayer() {
  return makeLayer(C.WIDTH, C.HEIGHT, ctx => {
    ctx.save();
    ctx.shadowColor = 'rgba(30,16,40,0.35)';
    ctx.shadowOffsetX = 6;
    ctx.shadowOffsetY = 8;
    lattice(ctx, MAST_X - 12, JIB_Y - 6, 24, C.HEIGHT - JIB_Y + 6, 34);
    lattice(ctx, 0, JIB_Y - 8, 700, 16, 28);
    ctx.restore();
    // Stay cables from the mast head.
    ctx.strokeStyle = STEEL_DARK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(MAST_X, 74);
    ctx.lineTo(4, JIB_Y - 8);
    ctx.moveTo(MAST_X, 74);
    ctx.lineTo(430, JIB_Y - 8);
    ctx.moveTo(MAST_X, 74);
    ctx.lineTo(680, JIB_Y - 8);
    ctx.stroke();
    box(ctx, MAST_X - 4, 72, 8, 24, STEEL, 2, 2);
    box(ctx, 690, JIB_Y - 10, 16, 20, STEEL, 2, 3);
  });
}

/**
 * The mast carries on to the foot of a taller sheet, repeating four bays of
 * the cached crane.
 */
export function drawMastFoot(ctx: Ctx, crane: Layer, bottom: number): void {
  const from = 566;
  const tile = 136;
  const scale = crane.canvas.width / crane.w;
  for (let y = from; y < bottom; y += tile) {
    ctx.drawImage(
      crane.canvas,
      0,
      (from - tile) * scale,
      64 * scale,
      tile * scale,
      0,
      y,
      64,
      tile
    );
  }
}

/** Hard-hatted operator in the cab, who has opinions about your work. */
export function drawOperator(
  ctx: Ctx,
  mood: Mood,
  time: number,
  lookX: number
): void {
  const x = 66;
  const y = 128;
  const idle = idleTime(time);
  const hop = mood === 'cheer' ? -Math.abs(Math.sin(idle * 14)) * 5 : 0;
  const shiver = mood === 'panic' ? Math.sin(idle * 40) * 2 : 0;

  box(ctx, x - 40, y - 34, 82, 76, '#f4b942', 8, 5);
  box(ctx, x - 32, y - 27, 66, 56, '#bfe4ee', 5, 0);
  ctx.save();
  roundRectPath(ctx, x - 32, y - 27, 66, 56, 5);
  ctx.clip();
  ctx.translate(shiver, hop);

  // Overalls and arms.
  box(ctx, x - 16, y + 16, 34, 24, '#3f6f9e', 8, 2);
  if (mood === 'cheer') {
    ctx.strokeStyle = '#3f6f9e';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 14, y + 22);
    ctx.lineTo(x - 25, y - 4);
    ctx.moveTo(x + 16, y + 22);
    ctx.lineTo(x + 27, y - 4);
    ctx.stroke();
    disc(ctx, x - 25, y - 7, 5, '#f0c49c');
    disc(ctx, x + 27, y - 7, 5, '#f0c49c');
  }

  // Head.
  disc(ctx, x + 1, y + 4, 16, '#f0c49c');
  cutOut(
    ctx,
    () => {
      ctx.beginPath();
      ctx.arc(x + 1, y - 4, 17, Math.PI, 0);
      ctx.closePath();
    },
    '#e2534a',
    1,
    2
  );
  box(ctx, x - 19, y - 6, 40, 5, '#e2534a', 2, 1);

  const eye = Math.max(-2.5, Math.min(2.5, (lookX - C.CENTER) / 90));
  const calm = getPlayerSettings().reducedMotion;
  const blink = !calm && time % 3.4 < 0.12 && mood === 'idle';
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  if (mood === 'wince' || mood === 'sad' || blink) {
    ctx.beginPath();
    ctx.moveTo(x - 9, y + 2);
    ctx.lineTo(x - 3, y + 4);
    ctx.moveTo(x + 11, y + 2);
    ctx.lineTo(x + 5, y + 4);
    ctx.stroke();
  } else {
    const r = mood === 'panic' ? 3.4 : 2.4;
    disc(ctx, x - 5 + eye, y + 3, r, INK);
    disc(ctx, x + 7 + eye, y + 3, r, INK);
  }
  ctx.beginPath();
  if (mood === 'cheer') {
    ctx.arc(x + 1, y + 9, 6, 0.1, Math.PI - 0.1);
    ctx.fill();
  } else if (mood === 'panic') {
    ctx.ellipse(x + 1, y + 13, 4, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (mood === 'wince' || mood === 'sad') {
    ctx.arc(x + 1, y + 16, 5, Math.PI + 0.3, -0.3);
    ctx.stroke();
  } else {
    ctx.arc(x + 1, y + 9, 4, 0.3, Math.PI - 0.3);
    ctx.stroke();
  }
  if (mood === 'panic' || mood === 'wince') {
    cutOut(
      ctx,
      () =>
        poly(ctx, [
          [x + 20, y - 6],
          [x + 25, y + 3],
          [x + 20, y + 7],
          [x + 15, y + 3],
        ]),
      '#7fd0ea',
      1,
      1
    );
  }
  ctx.restore();
  ctx.strokeStyle = '#a8701f';
  ctx.lineWidth = 3;
  roundRectPath(ctx, x - 32, y - 27, 66, 56, 5);
  ctx.stroke();
}

/** Trolley on the jib, cable and hook above whatever is being carried. */
export function drawHoist(
  ctx: Ctx,
  x: number,
  lag: number,
  hookY: number,
  loaded: boolean,
  width: number
): void {
  const tx = x + lag;
  box(ctx, tx - 17, JIB_Y - 2, 34, 15, '#5b4a5e', 4, 3);
  disc(ctx, tx - 9, JIB_Y - 3, 4, INK);
  disc(ctx, tx + 9, JIB_Y - 3, 4, INK);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(tx, JIB_Y + 12);
  ctx.lineTo(x, hookY - 16);
  if (loaded) {
    const half = Math.max(8, width / 2 - 8);
    ctx.moveTo(x - half, hookY);
    ctx.lineTo(x, hookY - 16);
    ctx.lineTo(x + half, hookY);
  }
  ctx.stroke();
  disc(ctx, x, hookY - 16, 4.5, STEEL);
}

interface Person {
  x: number;
  shirt: string;
  skin: string;
  phase: number;
  h: number;
}

export function makeCrowd(): Person[] {
  const rng = createRng(12);
  const shirts = ['#e2534a', '#2f8f8a', '#f0b429', '#7a5ea8', '#4f7fc6'];
  const skins = ['#f0c49c', '#c98f66', '#8d5b3f', '#e8b084'];
  const xs = [52, 82, 140, 168, 196, 268, 290, 508, 530, 610, 636, 668, 742];
  return xs.map(x => ({
    x,
    shirt: shirts[Math.floor(rng() * shirts.length)],
    skin: skins[Math.floor(rng() * skins.length)],
    phase: rng() * 6,
    h: 24 + rng() * 9,
  }));
}

export function drawCrowd(
  ctx: Ctx,
  crowd: readonly Person[],
  ground: number,
  mood: Mood,
  time: number,
  bottom = C.HEIGHT
): void {
  if (ground > bottom + 60) return;
  for (const p of crowd) {
    const jump =
      mood === 'cheer'
        ? Math.abs(Math.sin(idleTime(time) * 11 + p.phase)) * 11
        : Math.sin(idleTime(time) * 2 + p.phase) * 0.8;
    const y = ground - jump + 4;
    const lean = mood === 'panic' || mood === 'sad' ? (p.x < 400 ? -4 : 4) : 0;
    box(ctx, p.x - 7, y - p.h, 14, p.h - 6, p.shirt, 5, 3);
    ctx.fillStyle = INK;
    ctx.fillRect(p.x - 5, y - 7, 3.5, 8);
    ctx.fillRect(p.x + 1.5, y - 7, 3.5, 8);
    disc(ctx, p.x + lean, y - p.h - 6, 7, p.skin);
    if (mood === 'cheer' || mood === 'panic') {
      ctx.strokeStyle = p.shirt;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(p.x - 6, y - p.h + 6);
      ctx.lineTo(p.x - 13, y - p.h - 9);
      ctx.moveTo(p.x + 6, y - p.h + 6);
      ctx.lineTo(p.x + 13, y - p.h - 9);
      ctx.stroke();
    }
  }
}

export function drawPowerIcon(
  ctx: Ctx,
  type: PowerUpType,
  x: number,
  y: number,
  r: number,
  color: string
): void {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2, r * 0.22);
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (type === 'slowmo') {
    ctx.arc(x, y, r * 0.82, 0, Math.PI * 2);
    ctx.moveTo(x, y - r * 0.5);
    ctx.lineTo(x, y);
    ctx.lineTo(x + r * 0.42, y + r * 0.2);
    ctx.stroke();
  } else if (type === 'widen') {
    ctx.moveTo(x - r, y);
    ctx.lineTo(x + r, y);
    ctx.moveTo(x - r * 0.55, y - r * 0.45);
    ctx.lineTo(x - r, y);
    ctx.lineTo(x - r * 0.55, y + r * 0.45);
    ctx.moveTo(x + r * 0.55, y - r * 0.45);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x + r * 0.55, y + r * 0.45);
    ctx.stroke();
  } else {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const d = i % 2 ? r * 0.45 : r;
      const px = x + Math.cos(a) * d;
      const py = y + Math.sin(a) * d;
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
}

export function drawSupplyBalloon(
  ctx: Ctx,
  type: PowerUpType,
  x: number,
  y: number,
  time: number
): void {
  const bx = x + Math.sin(idleTime(time) * 1.3) * 7;
  const by = y + Math.sin(idleTime(time) * 2.1) * 4;
  const color = POWERUPS[type].color;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(bx - 10, by - 8);
  ctx.lineTo(bx - 6, by + 8);
  ctx.moveTo(bx + 10, by - 8);
  ctx.lineTo(bx + 6, by + 8);
  ctx.stroke();
  cutOut(
    ctx,
    () => {
      ctx.beginPath();
      ctx.ellipse(bx, by - 28, 23, 26, 0, 0, Math.PI * 2);
    },
    color
  );
  disc(ctx, bx, by - 28, 14, '#fff4dd');
  drawPowerIcon(ctx, type, bx, by - 28, 9, INK);
  box(ctx, bx - 13, by + 8, 26, 20, '#b98350', 3, 3);
  ctx.fillStyle = '#8a5c34';
  ctx.fillRect(bx - 13, by + 16, 26, 3);
  mark(ctx, 'pickup', bx, by - 12, 32, 46);
}

export function drawWindsock(ctx: Ctx, wind: Wind, time: number): void {
  if (wind.state === 'calm') return;
  const x = 724;
  const y = 116;
  const d = wind.dir;
  const flutter = Math.sin(idleTime(time) * 18) * 0.25;
  const full = wind.state === 'blow' ? 1 : 0.55 + flutter;
  box(ctx, x - 2, y - 10, 4, 42, '#5b4a5e', 1, 2);
  for (let i = 0; i < 4; i++) {
    const a = x + d * i * 13 * full;
    const b = x + d * (i + 1) * 13 * full;
    const droop = (1 - full) * 8;
    cutOut(
      ctx,
      () =>
        poly(ctx, [
          [a, y - 10 + i * 1.5 + droop * i * 0.6],
          [b, y - 8.5 + i * 1.5 + droop * (i + 1) * 0.6],
          [b, y + 6 - i * 1.5 + droop * (i + 1) * 0.6],
          [a, y + 8 - i * 1.5 + droop * i * 0.6],
        ]),
      i % 2 ? '#fff4dd' : '#e2534a',
      2,
      3
    );
  }
}
