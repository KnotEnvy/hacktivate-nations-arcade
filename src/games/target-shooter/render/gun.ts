// The rifle on the counter, its flash, the sights and the reload gauge.

import { getPlayerSettings } from '@/lib/playerSettings';
import type { RifleId } from '../content/rifles';
import type { Rifle } from '../core/rifle';
import type { Vec } from '../core/types';
import {
  bar,
  BRASS,
  BRASS_HI,
  BRASS_LO,
  BRASS_STOPS,
  CREAM,
  DECOY_RED,
  GOOD,
  INK,
  rrect,
  starPath,
  text,
  WOOD,
  WOOD_HI,
  WOOD_LO,
  type Ctx,
} from './kit';

const PIVOT = { x: 400, y: 648 };
const LENGTHS: Record<RifleId, number> = {
  penny: 168,
  repeater: 158,
  longcase: 196,
  salt: 146,
};

export const aimAngle = (at: Vec): number =>
  Math.max(-0.62, Math.min(0.62, Math.atan2(at.x - PIVOT.x, PIVOT.y - at.y))) *
  0.9;

export function muzzleAt(id: RifleId, at: Vec): Vec {
  const a = aimAngle(at);
  return {
    x: PIVOT.x + Math.sin(a) * LENGTHS[id],
    y: PIVOT.y - Math.cos(a) * LENGTHS[id],
  };
}

const steel = ['#c5ccd8', '#6f7787', '#2c313c'] as const;
const nickel = ['#f4f6fa', '#b6bfcd', '#6a7282'] as const;
const walnut = [WOOD_HI, WOOD, WOOD_LO] as const;

/** Drawn pointing up from the pivot: negative y is toward the muzzle. */
function body(ctx: Ctx, id: RifleId, lever: number, butt: boolean): void {
  const long = LENGTHS[id];
  if (id === 'salt') {
    for (const x of [-15, 3]) {
      bar(ctx, x, -long, 13, long - 62, steel, 3);
      ctx.fillStyle = BRASS;
      ctx.beginPath();
      ctx.moveTo(x - 4, -long - 8);
      ctx.lineTo(x + 17, -long - 8);
      ctx.lineTo(x + 13, -long + 10);
      ctx.lineTo(x, -long + 10);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  } else {
    bar(ctx, -6, -long, 12, long - 60, id === 'repeater' ? nickel : steel, 3);
    if (id === 'repeater') bar(ctx, 6, -long + 18, 8, long - 80, nickel, 3);
    bar(ctx, -10, -long + 58, 20, 46, walnut, 6);
    // Front sight.
    ctx.fillStyle = BRASS_HI;
    ctx.fillRect(-2, -long - 9, 4, 10);
    bar(ctx, -8, -long - 1, 16, 6, BRASS_STOPS, 2);
  }

  const metal =
    id === 'repeater' ? nickel : id === 'longcase' ? steel : BRASS_STOPS;
  bar(ctx, -16, -104, 32, 56, metal, 6);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  rrect(ctx, -16, -104, 32, 56, 6);
  ctx.stroke();
  ctx.fillStyle = BRASS_LO;
  for (const y of [-92, -62]) {
    ctx.beginPath();
    ctx.arc(-9, y, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  if (id === 'longcase') {
    bar(ctx, -7, -134, 14, 76, ['#e9c977', '#8a6426', '#3f2b0e'], 5);
    for (const y of [-138, -62]) bar(ctx, -10, y, 20, 9, BRASS_STOPS, 3);
  }
  if (id === 'penny' || id === 'repeater') {
    ctx.strokeStyle = id === 'repeater' ? '#c3ccd9' : BRASS;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(
      21 + lever * 8,
      -48 + lever * 10,
      10,
      20,
      -lever * 0.5,
      0,
      Math.PI * 2
    );
    ctx.stroke();
  }

  // Stock running down off the counter.
  ctx.beginPath();
  ctx.moveTo(-15, -52);
  ctx.quadraticCurveTo(-18, -18, -40, 34);
  ctx.lineTo(-44, 96);
  if (butt) {
    // Upright, the counter runs deeper and the whole stock shows: a comb, a
    // narrow wrist and a butt that swells to its plate.
    ctx.quadraticCurveTo(-46, 132, -30, 156);
    ctx.quadraticCurveTo(-24, 196, -52, 282);
    ctx.lineTo(42, 282);
    ctx.quadraticCurveTo(30, 196, 28, 156);
    ctx.quadraticCurveTo(40, 132, 40, 96);
  } else {
    ctx.lineTo(40, 96);
  }
  ctx.lineTo(36, 30);
  ctx.quadraticCurveTo(18, -16, 15, -52);
  ctx.closePath();
  ctx.fillStyle = butt ? '#6a3d25' : WOOD;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 210, 160, 0.3)';
  ctx.lineWidth = 2;
  for (const x of [-8, 2, 12]) {
    ctx.beginPath();
    ctx.moveTo(x, -40);
    ctx.quadraticCurveTo(x * 1.5 - 4, 10, x * 2.6, 70);
    ctx.stroke();
  }
  ctx.fillStyle = BRASS;
  starPath(ctx, 0, -20, 9);
  ctx.fill();
  if (butt) stock(ctx);
}

/** What a deeper counter shows of the stock: its shading and its fittings. */
function stock(ctx: Ctx): void {
  // Light down one side, shadow down the other.
  ctx.lineCap = 'round';
  ctx.lineWidth = 7;
  ctx.strokeStyle = 'rgba(255, 210, 160, 0.22)';
  ctx.beginPath();
  ctx.moveTo(-32, 66);
  ctx.quadraticCurveTo(-36, 132, -22, 160);
  ctx.quadraticCurveTo(-18, 204, -40, 270);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(16, 5, 4, 0.4)';
  ctx.beginPath();
  ctx.moveTo(30, 66);
  ctx.quadraticCurveTo(30, 132, 19, 160);
  ctx.quadraticCurveTo(18, 204, 31, 270);
  ctx.stroke();
  // A chequered grip at the wrist.
  ctx.strokeStyle = 'rgba(20, 8, 4, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const y = 128 + i * 9;
    ctx.moveTo(-18, y);
    ctx.lineTo(14, y + 22);
    ctx.moveTo(14, y);
    ctx.lineTo(-18, y + 22);
  }
  ctx.stroke();
  for (const [x, y, w] of [
    [-35, 106, 68],
    [-26, 192, 50],
  ]) {
    bar(ctx, x, y, w, 9, BRASS_STOPS, 3);
  }
  bar(ctx, -57, 278, 104, 17, BRASS_STOPS, 6);
}

export function drawRifle(
  ctx: Ctx,
  id: RifleId,
  at: Vec,
  recoil: number,
  reload: number,
  butt = false
): void {
  const a = aimAngle(at);
  ctx.save();
  ctx.translate(PIVOT.x, PIVOT.y);
  ctx.rotate(a + reload * 0.22);
  ctx.translate(0, recoil * 24 + reload * 20);
  // A shadow on the counter beneath the rifle.
  ctx.fillStyle = 'rgba(10, 3, 6, 0.28)';
  rrect(ctx, -10, -LENGTHS[id] + 16, 40, LENGTHS[id], 14);
  ctx.fill();
  body(ctx, id, Math.max(recoil, reload), butt);
  ctx.restore();
}

export function drawFlash(
  ctx: Ctx,
  id: RifleId,
  at: Vec,
  strength: number,
  turn: number
): void {
  if (strength <= 0 || !getPlayerSettings().flashes) return;
  const m = muzzleAt(id, at);
  const size = (id === 'salt' ? 46 : id === 'longcase' ? 40 : 30) * strength;
  const g = ctx.createRadialGradient(
    m.x,
    m.y - 10,
    0,
    m.x,
    m.y - 10,
    size * 1.8
  );
  g.addColorStop(0, `rgba(255, 244, 200, ${0.85 * strength})`);
  g.addColorStop(1, 'rgba(255, 150, 60, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(m.x, m.y - 10, size * 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff2c4';
  starPath(ctx, m.x, m.y - 12, size, 0.34, turn);
  ctx.fill();
  ctx.fillStyle = '#ffb04a';
  starPath(ctx, m.x, m.y - 12, size * 0.5, 0.5, -turn);
  ctx.fill();
}

export interface SightsView {
  at: Vec;
  rifle: Rifle;
  time: number;
  bloom: number;
  still: boolean;
}

export function drawSights(ctx: Ctx, view: SightsView): void {
  const { at, rifle, bloom } = view;
  const { x, y } = at;
  const holding = rifle.holding;
  const gasping = rifle.gasp > 0;
  const r = (holding ? 14 : 18) + bloom * 12;

  if (rifle.load.spread > 0) {
    ctx.strokeStyle = 'rgba(255, 244, 214, 0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 7]);
    ctx.beginPath();
    ctx.arc(x, y, rifle.load.spread + 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const ticks = () => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      ctx.moveTo(x + dx * (r - 7), y + dy * (r - 7));
      ctx.lineTo(x + dx * (r + 9), y + dy * (r + 9));
    }
    ctx.stroke();
  };
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  ticks();
  ctx.strokeStyle = gasping ? DECOY_RED : holding ? GOOD : BRASS_HI;
  ctx.lineWidth = 2.6;
  ticks();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(x, y, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = CREAM;
  ctx.beginPath();
  ctx.arc(x, y, 2, 0, Math.PI * 2);
  ctx.fill();

  // Slow rifles show the bolt coming back as an arc round the sights.
  if (rifle.cooldown > 0.12 && !rifle.reload && rifle.load.interval > 0.4) {
    const k = 1 - rifle.cooldown / rifle.load.interval;
    ctx.strokeStyle = CREAM;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, r + 14, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2);
    ctx.stroke();
  }
}

/** The brass window: press again while the needle is inside it. */
export function drawReload(
  ctx: Ctx,
  at: Vec,
  rifle: Rifle,
  above = false
): void {
  const r = rifle.reload;
  if (!r) return;
  const w = 164;
  const x = Math.max(70, Math.min(730 - w, at.x - w / 2));
  // A finger rests below the sights, so touch keeps the gauge above them.
  const y = above || at.y > 400 ? at.y - 66 : at.y + 36;
  ctx.fillStyle = INK;
  rrect(ctx, x - 5, y - 5, w + 10, 28, 9);
  ctx.fill();
  ctx.fillStyle = r.jammed ? '#5a1b24' : '#3a2a3f';
  rrect(ctx, x, y, w, 18, 5);
  ctx.fill();
  if (!r.jammed && !r.tried) {
    const from = x + w * r.from;
    const span = w * (r.to - r.from);
    bar(ctx, from, y, span, 18, BRASS_STOPS, 3);
    ctx.fillStyle = '#fff6d6';
    ctx.fillRect(from + span * 0.33, y, span * 0.34, 18);
  }
  const at01 = Math.min(1, r.t / r.duration);
  ctx.fillStyle = INK;
  ctx.fillRect(x + w * at01 - 4, y - 7, 8, 32);
  ctx.fillStyle = r.jammed ? DECOY_RED : CREAM;
  ctx.fillRect(x + w * at01 - 2, y - 5, 4, 28);
  if (r.jammed) {
    text(ctx, 'JAMMED', x + w / 2, y + 36, {
      size: 21,
      color: '#ff8a90',
      display: true,
      outline: true,
    });
  }
}
