// The Rustline instrument panel: riveted health plates, a pressure dial for
// barrel heat, a stamped ticket for the score and a track for boss health.

import { VIEW_H, VIEW_W } from '../core/constants';
import { displayFont, monoFont, sansFont } from '@/games/shared/hud/canvasUi';
import { STAGES } from '../content';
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
const EDGE = '#c9622f';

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

function hex(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
}

function health(ctx: Ctx, world: World): void {
  const p = world.player;
  const low = p.hp <= 1;
  for (let i = 0; i < p.maxHp; i++) {
    const x = 26 + i * 23;
    hex(ctx, x, 27, 10.5);
    ctx.fillStyle = INK;
    ctx.fill();
    ctx.strokeStyle = i < p.hp ? (low ? DANGER : ALLY) : '#8a5a4c';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (i < p.hp) {
      hex(ctx, x, 27, 6 + (low ? Math.sin(world.time * 10) : 0));
      ctx.fillStyle = low ? DANGER : ALLY;
      ctx.fill();
    } else {
      // Spent plates carry a crack, so loss reads without colour.
      ctx.beginPath();
      ctx.moveTo(x - 4, 22);
      ctx.lineTo(x + 1, 27);
      ctx.lineTo(x - 2, 29);
      ctx.lineTo(x + 4, 33);
      ctx.stroke();
    }
  }
}

function dial(ctx: Ctx, world: World, keyHint: string): void {
  const p = world.player;
  const slot = p.slots[p.active] ?? p.slots[0];
  const cx = 62;
  const cy = 98;
  plate(ctx, 14, 46, 168, 72);
  const from = Math.PI * 0.82;
  const sweep = Math.PI * 1.36;
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#3a2420';
  ctx.beginPath();
  ctx.arc(cx, cy - 16, 30, from, from + sweep);
  ctx.stroke();
  // Redline.
  ctx.strokeStyle = '#8f2a20';
  ctx.beginPath();
  ctx.arc(cx, cy - 16, 30, from + sweep * 0.78, from + sweep);
  ctx.stroke();
  ctx.strokeStyle = slot.overheated ? DANGER : slot.heat > 0.75 ? '#ff7a2c' : BONE;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy - 16, 30, from, from + sweep * slot.heat);
  ctx.stroke();
  const a = from + sweep * slot.heat + (slot.overheated ? Math.sin(world.time * 60) * 0.06 : 0);
  ctx.strokeStyle = BONE;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(a) * 6, cy - 16 - Math.sin(a) * 6);
  ctx.lineTo(cx + Math.cos(a) * 26, cy - 16 + Math.sin(a) * 26);
  ctx.stroke();
  ctx.fillStyle = EDGE;
  ctx.beginPath();
  ctx.arc(cx, cy - 16, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.font = monoFont(13, 800);
  ctx.fillStyle = slot.overheated ? DANGER : '#d9b7a4';
  ctx.fillText(slot.overheated ? 'VENT' : 'HEAT', cx, cy + 13);

  ctx.textAlign = 'left';
  ctx.font = displayFont(13);
  ctx.fillStyle = BONE;
  ctx.fillText(WEAPONS[slot.id].short, 104, 66);
  ctx.save();
  ctx.translate(122, 82);
  drawGun(ctx, slot.id, ALLY, ALLY, slot.heat);
  ctx.restore();

  const other = p.slots[p.active === 0 ? 1 : 0];
  if (other) {
    ctx.font = monoFont(13, 700);
    ctx.fillStyle = '#c9a695';
    ctx.fillText(keyHint, 104, 108);
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.translate(156, 103);
    ctx.scale(0.7, 0.7);
    drawGun(ctx, other.id, '#c9a695', '#c9a695', other.heat);
    ctx.restore();
  }
}

function score(ctx: Ctx, world: World, shownScore: number): void {
  plate(ctx, VIEW_W - 188, 14, 174, 46);
  // Ticket perforations.
  ctx.fillStyle = EDGE;
  for (let y = 22; y < 56; y += 8) ctx.fillRect(VIEW_W - 58, y, 2, 4);
  ctx.textAlign = 'right';
  ctx.font = displayFont(22);
  ctx.fillStyle = BONE;
  ctx.fillText(String(Math.floor(shownScore)).padStart(6, '0'), VIEW_W - 68, 45);
  gear(ctx, VIEW_W - 36, 29, 9, 0, AMBER);
  ctx.textAlign = 'center';
  ctx.font = monoFont(13, 800);
  ctx.fillStyle = AMBER;
  ctx.fillText(String(world.stats.scrap), VIEW_W - 36, 52);

  if (world.combo >= 2) {
    const mult = comboMultiplier(world.combo);
    ctx.textAlign = 'right';
    ctx.font = displayFont(mult > 1 ? 18 : 15);
    ctx.fillStyle = mult > 1 ? ALLY : BONE;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    const text = mult > 1 ? `${world.combo} CHAIN  x${mult}` : `${world.combo} CHAIN`;
    ctx.strokeText(text, VIEW_W - 16, 82);
    ctx.fillText(text, VIEW_W - 16, 82);
    ctx.fillStyle = mult > 1 ? ALLY : BONE;
    ctx.fillRect(VIEW_W - 16 - 100 * (world.comboT / COMBO_WINDOW), 88, 100 * (world.comboT / COMBO_WINDOW), 3);
  }
}

function lives(ctx: Ctx, world: World): void {
  if (world.mode !== 'campaign') return;
  const x = 26 + world.player.maxHp * 23 + 8;
  // A small runner's head with the count beside it.
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(x + 4, 27, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = BONE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = ALLY;
  ctx.fillRect(x + 4, 24, 8, 3.5);
  ctx.textAlign = 'left';
  ctx.font = monoFont(15, 800);
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  const text = world.lives > 90 ? 'no limit' : `x${world.lives}`;
  ctx.strokeText(text, x + 17, 32);
  ctx.fillStyle = BONE;
  ctx.fillText(text, x + 17, 32);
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
  const y = VIEW_H - 30;
  plate(ctx, x - 14, y - 24, w + 28, 48);
  ctx.textAlign = 'left';
  ctx.font = displayFont(13);
  ctx.fillStyle = BONE;
  ctx.fillText(BOSSES[b.id].name.toUpperCase(), x, y - 7);
  ctx.textAlign = 'right';
  ctx.font = monoFont(13, 700);
  ctx.fillStyle = '#d9b7a4';
  ctx.fillText(`PHASE ${b.phase}/${b.phases}`, x + w, y - 7);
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
  /** Seconds since the stage began, for the title card. */
  intro: number;
}

export function drawHud(ctx: Ctx, world: World, hud: HudState): void {
  health(ctx, world);
  lives(ctx, world);
  dial(ctx, world, hud.swapHint);
  score(ctx, world, hud.score);
  bossBar(ctx, world, hud.bossGhost);

  if (world.mode !== 'campaign') {
    plate(ctx, VIEW_W / 2 - 62, 14, 124, 32);
    ctx.textAlign = 'center';
    ctx.font = monoFont(16, 800);
    ctx.fillStyle = BONE;
    ctx.fillText(formatClock(world.time), VIEW_W / 2, 36);
  }

  // Stage title card for the first moments.
  if (hud.intro < 2.6 && world.mode !== 'rush') {
    const stage = STAGES[world.stage];
    const a = Math.min(1, hud.intro * 4, (2.6 - hud.intro) * 2);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(12,7,8,0.82)';
    ctx.fillRect(0, 148, VIEW_W, 74);
    ctx.fillStyle = EDGE;
    ctx.fillRect(0, 148, VIEW_W, 2);
    ctx.fillRect(0, 220, VIEW_W, 2);
    ctx.textAlign = 'center';
    ctx.font = displayFont(28);
    ctx.fillStyle = BONE;
    ctx.fillText(stage.name.toUpperCase(), VIEW_W / 2, 184);
    ctx.font = sansFont(14, 600);
    ctx.fillStyle = '#e8bfa6';
    ctx.fillText(stage.tagline, VIEW_W / 2, 208);
    ctx.globalAlpha = 1;
  }

  // Boss arrival card.
  const boss = world.boss;
  if (boss && boss.state === 'enter') {
    ctx.globalAlpha = Math.min(1, boss.t * 3);
    ctx.textAlign = 'center';
    ctx.font = displayFont(32);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.strokeText(BOSSES[boss.id].name.toUpperCase(), VIEW_W / 2, 190);
    ctx.fillStyle = FOE;
    ctx.fillText(BOSSES[boss.id].name.toUpperCase(), VIEW_W / 2, 190);
    ctx.globalAlpha = 1;
  }
}
