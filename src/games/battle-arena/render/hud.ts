import { monoFont, roundRectPath } from '@/games/shared/hud/canvasUi';
import { boonById, SCHOOLS } from '../content/boons';
import { KITS } from '../content/fighters';
import { favourLevel, favourMultiplier } from '../sim/favour';
import { alive, sigCost } from '../sim/fighter';
import { TAU } from '../sim/math';
import type { World } from '../sim/types';
import { meter, RED, ROSE, schoolIcon, slab, TEAL, text } from './ui';
import { CREAM, INK } from './view';

export interface HudInfo {
  title: string;
  subtitle: string;
  score: number;
  boons: string[];
  touch: boolean;
  time: number;
  reserve: number;
}

const FAVOUR_NAMES = ['Murmur', 'Stirring', 'Roaring', 'Legendary'];

export function drawHud(
  ctx: CanvasRenderingContext2D,
  w: World,
  info: HudInfo
): void {
  const me = w.fighters.find(f => f.isPlayer);
  if (!me) return;

  // Health, breath and signature.
  slab(ctx, 10, 10, 224, 62);
  text(ctx, KITS[me.kind].name, 20, 28, 14, CREAM, 'left', 800);
  ctx.font = monoFont(13, 700);
  ctx.textAlign = 'right';
  ctx.fillStyle = CREAM;
  ctx.fillText(`${Math.ceil(Math.max(0, me.hp))}`, 224, 28);
  const low = me.hp < me.maxHp * 0.3;
  const throb = low && Math.floor(info.time * 5) % 2;
  meter(
    ctx,
    20,
    35,
    204,
    11,
    me.hp / me.maxHp,
    low ? (throb ? '#ff9aa2' : RED) : '#f2e6c6'
  );
  const cost = sigCost(me);
  const ready = me.sig >= cost;
  meter(
    ctx,
    20,
    55,
    150,
    8,
    me.sig / cost,
    ready ? (Math.floor(info.time * 6) % 2 ? CREAM : TEAL) : TEAL
  );
  if (ready) {
    text(ctx, info.touch ? 'SIG!' : 'E!', 190, 63, 13, CREAM, 'center', 900);
  }
  // Dodges in reserve.
  for (let i = 0; i < me.stats.charges; i++) {
    const x = 222 - i * 13;
    ctx.beginPath();
    ctx.moveTo(x, 54);
    ctx.lineTo(x + 5, 59);
    ctx.lineTo(x, 64);
    ctx.lineTo(x - 5, 59);
    ctx.closePath();
    ctx.fillStyle = i < me.charges ? CREAM : '#6b4c70';
    ctx.fill();
  }

  // Crowd favour: the drum heats up.
  const level = favourLevel(w.favour);
  slab(ctx, 290, 10, 220, 44);
  text(ctx, FAVOUR_NAMES[level], 302, 27, 13, CREAM, 'left', 800);
  ctx.font = monoFont(13, 800);
  ctx.textAlign = 'right';
  ctx.fillStyle = level ? '#ffc2e0' : CREAM;
  ctx.fillText(`x${favourMultiplier(w)}`, 498, 27);
  meter(ctx, 302, 36, 196, 9, w.favour / 100, ROSE);
  ctx.fillStyle = INK;
  for (const at of [0.34, 0.67]) ctx.fillRect(302 + 196 * at - 1, 35, 2, 11);

  // The bout.
  slab(ctx, 612, 10, 178, 62);
  text(ctx, info.title, 701, 28, 14, CREAM, 'center', 800);
  const rivals = w.fighters.filter(f => !f.isPlayer);
  const standing = rivals.filter(alive).length + info.reserve;
  const shown = Math.min(8, rivals.length + info.reserve);
  for (let i = 0; i < shown; i++) {
    const x = 701 - (shown - 1) * 9 + i * 18;
    const up = i < standing;
    ctx.beginPath();
    ctx.arc(x, 41, 6, 0, TAU);
    ctx.fillStyle = up ? '#ff8a80' : '#4a2f52';
    ctx.fill();
    if (!up) {
      ctx.strokeStyle = '#b89ab8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 4, 37);
      ctx.lineTo(x + 4, 45);
      ctx.stroke();
    }
  }
  ctx.font = monoFont(13, 700);
  ctx.textAlign = 'center';
  ctx.fillStyle = CREAM;
  ctx.fillText(info.score.toLocaleString('en-US'), 701, 64);

  // The build so far.
  let x = 14;
  const counts = new Map<string, number>();
  for (const id of info.boons) counts.set(id, (counts.get(id) ?? 0) + 1);
  for (const [id, n] of counts) {
    const boon = boonById(id);
    if (!boon) continue;
    roundRectPath(ctx, x, 566, 26, 26, 7);
    ctx.fillStyle = INK;
    ctx.fill();
    schoolIcon(ctx, boon.school, x + 13, 579, 8, SCHOOLS[boon.school].color);
    if (n > 1) text(ctx, `${n}`, x + 22, 593, 13, CREAM, 'center', 900);
    x += 30;
  }
}
