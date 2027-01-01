// The Rustline instrument panel: riveted health plates, a pressure dial for
// barrel heat, a stamped ticket for the score and a track for boss health.

import { idleTime } from '@/games/shared/fx/comfort';
import { VIEW_H, VIEW_W } from '../core/constants';
import { displayFont, monoFont } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import { BOSSES } from '../sim/bosses';
import { comboMultiplier } from '../sim/combat';
import type { World } from '../sim/types';
import { COMBO_WINDOW } from '../core/constants';
import { ALLY, AMBER, BONE, DANGER, FOE, INK } from './palette';
import { drawGun } from './runner';
import { gear } from './shots';
import { WEAPONS } from '../sim/weapons';

type Ctx = CanvasRenderingContext2D;

const PANEL = 'rgba(12,7,8,0.82)';
export const EDGE = '#c9622f';

/** A plate with clipped corners and two rivets. */
export function plate(ctx: Ctx, x: number, y: number, w: number, h: number, edge = EDGE, fill = PANEL): void {
  const c = 9;
  ctx.beginPath();
  ctx.moveTo(x + c, y);
  ctx.lineTo(x + w - c, y);
  ctx.lineTo(x + w, y + c);
  ctx.lineTo(x + w, y + h - c);
  ctx.lineTo(x + w - c, y + h);
  ctx.lineTo(x + c, y + h);
  ctx.lineTo(x, y + h - c);
  ctx.lineTo(x, y + c);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

export function hex(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
}

const PLATE_STEP = 29;

/** A plate just lost flies apart from its socket. */
export function shards(ctx: Ctx, x: number, y: number, r: number, age: number): void {
  if (getPlayerSettings().reducedMotion) return;
  const k = age / 0.7;
  ctx.globalAlpha = 1 - k;
  ctx.fillStyle = DANGER;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const out = r * (0.6 + k * 3.2);
    const px = x + Math.cos(a) * out;
    const py = y + Math.sin(a) * out + k * k * r * 3;
    const s = r * 0.45 * (1 - k * 0.5);
    ctx.beginPath();
    ctx.moveTo(px + Math.cos(a + k * 5) * s, py + Math.sin(a + k * 5) * s);
    ctx.lineTo(px + Math.cos(a + 2.3 + k * 5) * s, py + Math.sin(a + 2.3 + k * 5) * s);
    ctx.lineTo(px + Math.cos(a + 4.2 + k * 5) * s, py + Math.sin(a + 4.2 + k * 5) * s);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function health(ctx: Ctx, world: World): void {
  const p = world.player;
  const low = p.hp <= 1;
  for (let i = 0; i < p.maxHp; i++) {
    const x = 28 + i * PLATE_STEP;
    hex(ctx, x, 30, 13.5);
    ctx.fillStyle = INK;
    ctx.fill();
    ctx.strokeStyle = i < p.hp ? (low ? DANGER : ALLY) : '#8a5a4c';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    if (i < p.hp) {
      hex(ctx, x, 30, 8 + (low ? Math.sin(idleTime(world.time) * 10) : 0));
      ctx.fillStyle = low ? DANGER : ALLY;
      ctx.fill();
    } else {
      // Spent plates carry a crack, so loss reads without colour.
      ctx.beginPath();
      ctx.moveTo(x - 5, 23);
      ctx.lineTo(x + 2, 30);
      ctx.lineTo(x - 2, 33);
      ctx.lineTo(x + 5, 38);
      ctx.stroke();
    }
  }
}

/** The pressure gauge for barrel heat, centred at cx, cy with a 29px face. */
export function gauge(ctx: Ctx, world: World, cx: number, cy: number): void {
  const p = world.player;
  const slot = p.slots[p.active] ?? p.slots[0];
  const from = Math.PI * 0.82;
  const sweep = Math.PI * 1.36;
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#3a2420';
  ctx.beginPath();
  ctx.arc(cx, cy, 29, from, from + sweep);
  ctx.stroke();
  // Redline.
  ctx.strokeStyle = '#8f2a20';
  ctx.beginPath();
  ctx.arc(cx, cy, 29, from + sweep * 0.78, from + sweep);
  ctx.stroke();
  ctx.strokeStyle = slot.overheated ? DANGER : slot.heat > 0.75 ? '#ff7a2c' : BONE;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 29, from, from + sweep * slot.heat);
  ctx.stroke();
  const a = from + sweep * slot.heat + (slot.overheated ? Math.sin(idleTime(world.time) * 60) * 0.06 : 0);
  ctx.strokeStyle = BONE;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(a) * 6, cy - Math.sin(a) * 6);
  ctx.lineTo(cx + Math.cos(a) * 24, cy + Math.sin(a) * 24);
  ctx.stroke();
  ctx.fillStyle = EDGE;
  ctx.beginPath();
  ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
  ctx.fill();
}

function dial(ctx: Ctx, world: World, keyHint: string): void {
  const p = world.player;
  const slot = p.slots[p.active] ?? p.slots[0];
  const cx = 58;
  const cy = 90;
  plate(ctx, 14, 50, 202, 86);
  gauge(ctx, world, cx, cy);
  ctx.textAlign = 'center';
  ctx.font = monoFont(20, 800);
  ctx.fillStyle = slot.overheated ? DANGER : '#d9b7a4';
  ctx.fillText(slot.overheated ? 'VENT' : 'HEAT', cx, cy + 37);

  ctx.textAlign = 'left';
  ctx.font = displayFont(20);
  ctx.fillStyle = BONE;
  ctx.fillText(WEAPONS[slot.id].short, 100, 77, 110);
  ctx.save();
  ctx.translate(126, 95);
  ctx.scale(1.3, 1.3);
  drawGun(ctx, slot.id, ALLY, ALLY, slot.heat);
  ctx.restore();

  const other = p.slots[p.active === 0 ? 1 : 0];
  if (other) {
    ctx.font = monoFont(20, 700);
    ctx.fillStyle = '#c9a695';
    ctx.fillText(keyHint, 102, 127);
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.translate(184, 120);
    drawGun(ctx, other.id, '#c9a695', '#c9a695', other.heat);
    ctx.restore();
  }
}

/** Scrap still in hand, set against what a closed page can no longer take. */
function scrap(ctx: Ctx, carried: number, banked: number): void {
  plate(ctx, VIEW_W - 196, 76, 182, 54);
  ctx.font = monoFont(20, 800);
  const rows: Array<[string, number, string]> = [
    ['CARRIED', carried, AMBER],
    ['BANKED', banked, BONE],
  ];
  rows.forEach(([label, value, color], i) => {
    const y = 98 + i * 24;
    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    ctx.fillText(label, VIEW_W - 184, y);
    ctx.textAlign = 'right';
    ctx.fillText(String(value), VIEW_W - 26, y);
  });
}

/** The chain counter jumps each time the chain grows. */
export const chainSwell = (world: World): number =>
  getPlayerSettings().reducedMotion ? 1 : 1 + Math.max(0, (world.comboT - (COMBO_WINDOW - 0.18)) / 0.18) * 0.35;

function score(ctx: Ctx, world: World, shownScore: number): void {
  plate(ctx, VIEW_W - 232, 14, 218, 56);
  // Ticket perforations.
  ctx.fillStyle = EDGE;
  for (let y = 22; y < 66; y += 9) ctx.fillRect(VIEW_W - 64, y, 2, 5);
  ctx.textAlign = 'right';
  ctx.font = displayFont(26);
  ctx.fillStyle = BONE;
  ctx.fillText(String(Math.floor(shownScore)).padStart(6, '0'), VIEW_W - 74, 52);
  gear(ctx, VIEW_W - 39, 42, 13, 0, AMBER);

  if (world.combo >= 2) {
    const mult = comboMultiplier(world.combo);
    ctx.textAlign = 'right';
    ctx.font = displayFont(mult > 1 ? 22 : 20);
    ctx.fillStyle = mult > 1 ? ALLY : BONE;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    const text = mult > 1 ? `${world.combo} CHAIN  x${mult}` : `${world.combo} CHAIN`;
    ctx.save();
    ctx.translate(VIEW_W - 16, 160);
    ctx.scale(chainSwell(world), chainSwell(world));
    ctx.strokeText(text, 0, 0);
    ctx.fillText(text, 0, 0);
    ctx.restore();
    ctx.fillRect(VIEW_W - 16 - 120 * (world.comboT / COMBO_WINDOW), 168, 120 * (world.comboT / COMBO_WINDOW), 4);
  }
}

function lives(ctx: Ctx, world: World): void {
  if (world.mode !== 'campaign') return;
  const x = 28 + world.player.maxHp * PLATE_STEP;
  // A small runner's head with the count beside it.
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(x + 4, 30, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = BONE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = ALLY;
  ctx.fillRect(x + 4, 26, 10, 4.5);
  ctx.textAlign = 'left';
  ctx.font = monoFont(22, 800);
  ctx.lineWidth = 4;
  ctx.strokeStyle = INK;
  const text = world.lives > 90 ? '\u221e' : `x${world.lives}`;
  ctx.strokeText(text, x + 20, 38);
  ctx.fillStyle = BONE;
  ctx.fillText(text, x + 20, 38);
}

export const formatClock = (seconds: number): string => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
};

function bossBar(ctx: Ctx, world: World, shown: number): void {
  const b = world.boss;
  if (!b) return;
  const w = 520;
  const x = (VIEW_W - w) / 2;
  const y = VIEW_H - 28;
  plate(ctx, x - 14, y - 32, w + 28, 56);
  ctx.textAlign = 'left';
  ctx.font = displayFont(20);
  ctx.fillStyle = BONE;
  ctx.fillText(BOSSES[b.id].name.toUpperCase(), x, y - 8);
  ctx.textAlign = 'right';
  ctx.font = monoFont(20, 700);
  ctx.fillStyle = '#d9b7a4';
  ctx.fillText(`PHASE ${b.phase}/${b.phases}`, x + w, y - 8);
  // Rail ties under the bar.
  ctx.fillStyle = '#4a2a20';
  for (let at = x; at < x + w; at += 16) ctx.fillRect(at, y - 1, 8, 16);
  ctx.fillStyle = BONE;
  ctx.fillRect(x, y + 2, w * Math.max(0, shown), 10);
  ctx.fillStyle = FOE;
  ctx.fillRect(x, y + 2, (w * Math.max(0, b.hp)) / b.maxHp, 10);
  ctx.fillStyle = INK;
  for (let i = 1; i < b.phases; i++) ctx.fillRect(x + (w * i) / b.phases - 2, y - 1, 4, 16);
}

export interface HudState {
  score: number;
  bossGhost: number;
  swapHint: string;
  /** Scrap in the save. */
  banked: number;
  /** The plate just knocked off, from the effects. */
  lost: { index: number; age: number } | null;
}

export function drawHud(ctx: Ctx, world: World, hud: HudState): void {
  health(ctx, world);
  if (hud.lost && hud.lost.index >= 0) shards(ctx, 28 + hud.lost.index * PLATE_STEP, 30, 13.5, hud.lost.age);
  lives(ctx, world);
  dial(ctx, world, hud.swapHint);
  score(ctx, world, hud.score);
  scrap(ctx, world.stats.scrap - world.scrapBanked, hud.banked);
  bossBar(ctx, world, hud.bossGhost);

  if (world.mode !== 'campaign') {
    plate(ctx, VIEW_W / 2 - 74, 14, 148, 40);
    ctx.textAlign = 'center';
    ctx.font = monoFont(24, 800);
    ctx.fillStyle = BONE;
    ctx.fillText(formatClock(world.time), VIEW_W / 2, 42);
  }
}
