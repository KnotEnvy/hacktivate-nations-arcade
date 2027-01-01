// The fight's readouts, lettered for an upright phone: your health and meter,
// the crowd, the bout, and whatever is being asked of you right now.

import { blink } from '@/games/shared/fx/comfort';
import { roundRectPath } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import { boonById, SCHOOLS } from '../content/boons';
import { KITS } from '../content/fighters';
import { GOAL_WORDS } from '../content/trials';
import { DEMANDS, type Director } from '../sim/director';
import { favourLevel, favourMultiplier } from '../sim/favour';
import { alive, sigCost } from '../sim/fighter';
import { TAU } from '../sim/math';
import type { World } from '../sim/types';
import { headline, meter, RED, ROSE, schoolIcon, slab, TEAL, text } from './ui';
import { drawTallHud } from './tallHud';
import { CREAM, INK, upright, view } from './view';

export interface HudInfo {
  title: string;
  score: number;
  boons: string[];
  touch: boolean;
  time: number;
  /** Rivals still to come through the gates. */
  waiting: number;
  director: Director;
  /** The first bout's checklist owns the bottom of the screen. */
  coaching: boolean;
  /** The player's chosen colour set. */
  colour: number;
}

const FAVOUR_NAMES = ['Murmur', 'Stirring', 'Roaring', 'Legend'];

function objective(ctx: CanvasRenderingContext2D, w: World, d: Director): void {
  let line = '';
  let tone = CREAM;
  if (d.trial) {
    const { spec, have } = d.trial;
    line = `${GOAL_WORDS[spec.goal]} ${Math.floor(have)}/${spec.need}`;
    tone = '#8fe3d8';
  } else if (w.demand) {
    const want = DEMANDS[w.demand.id];
    const count = want.need > 1 ? ` ${w.demand.have}/${want.need}` : '';
    line = `${want.text}${count}  ${Math.ceil(w.demand.left)}s`;
    tone = '#ffc2e0';
  } else if (w.relic) {
    line = 'HOLD THE RELIC';
    tone = '#8fe3d8';
  }
  if (!line) return;
  slab(ctx, 220, 96, 360, 38);
  text(ctx, line, 400, 123, 22, tone, 'center', 900);
}

/** The held breath before a bout's first blow, and the word that ends it. */
export function drawReady(
  ctx: CanvasRenderingContext2D,
  left: number,
  touch: boolean
): void {
  if (upright()) return drawTallReady(ctx, left);
  if (left > 0) {
    headline(ctx, 'READY', 400, 214, 58);
    slab(ctx, 250, 232, 300, 38);
    const hint = touch ? 'Tap to start now' : 'Click or Enter to start now';
    text(ctx, hint, 400, 258, 22, CREAM, 'center', 900);
  } else if (left > -0.5) {
    ctx.globalAlpha = Math.min(1, (left + 0.5) / 0.2);
    headline(ctx, 'FIGHT!', 400, 214, 66, CREAM, ROSE);
    ctx.globalAlpha = 1;
  }
}

function drawTallReady(ctx: CanvasRenderingContext2D, left: number): void {
  const y = view.top + (view.bottom - view.top) * 0.22;
  if (left > 0) {
    headline(ctx, 'READY', 400, y, 118);
    slab(ctx, 180, y + 30, 440, 58);
    text(ctx, 'Tap to start now', 400, y + 70, 32, CREAM, 'center', 900);
  } else if (left > -0.5) {
    ctx.globalAlpha = Math.min(1, (left + 0.5) / 0.2);
    headline(ctx, 'FIGHT!', 400, y + 20, 136, CREAM, ROSE);
    ctx.globalAlpha = 1;
  }
}

export function drawHud(
  ctx: CanvasRenderingContext2D,
  w: World,
  info: HudInfo
): void {
  if (upright()) return drawTallHud(ctx, w, info);
  const me = w.fighters.find(f => f.isPlayer);
  if (!me) return;

  // Health, breath and signature.
  slab(ctx, 8, 8, 270, 82);
  text(ctx, KITS[me.kind].name, 20, 32, 22, CREAM, 'left', 800);
  const low = me.hp < me.maxHp * 0.3;
  const throb = low && blink(Math.floor(info.time * 5) % 2, 0);
  meter(
    ctx,
    20,
    42,
    246,
    18,
    me.hp / me.maxHp,
    low ? (throb ? '#ff9aa2' : RED) : '#f2e6c6'
  );
  const cost = sigCost(me);
  const ready = me.sig >= cost;
  meter(
    ctx,
    20,
    70,
    160,
    11,
    me.sig / cost,
    ready && blink(Math.floor(info.time * 6) % 2, 0) ? CREAM : TEAL
  );
  if (ready) {
    text(ctx, info.touch ? 'SIG' : 'E', 204, 83, 22, CREAM, 'center', 900);
  }
  // Dodges in reserve.
  for (let i = 0; i < me.stats.charges; i++) {
    const x = 260 - i * 18;
    ctx.beginPath();
    ctx.moveTo(x, 68);
    ctx.lineTo(x + 7, 76);
    ctx.lineTo(x, 84);
    ctx.lineTo(x - 7, 76);
    ctx.closePath();
    ctx.fillStyle = i < me.charges ? CREAM : '#6b4c70';
    ctx.fill();
  }

  // Crowd favour: the drum heats up.
  const level = favourLevel(w.favour);
  slab(ctx, 290, 8, 220, 56);
  text(ctx, FAVOUR_NAMES[level], 302, 32, 20, CREAM, 'left', 800);
  text(
    ctx,
    `x${favourMultiplier(w)}`,
    498,
    32,
    20,
    level ? '#ffc2e0' : CREAM,
    'right',
    900
  );
  meter(ctx, 302, 42, 196, 12, w.favour / 100, ROSE);
  ctx.fillStyle = INK;
  for (const at of [0.34, 0.67]) ctx.fillRect(302 + 196 * at - 1, 41, 2, 14);

  // The bout: who is left, and the score.
  slab(ctx, 522, 8, 270, 82);
  text(ctx, info.title, 657, 32, 22, CREAM, 'center', 800);
  const standing =
    w.fighters.filter(f => !f.isPlayer && !f.image && alive(f)).length +
    info.waiting;
  const shown = Math.min(9, standing);
  for (let i = 0; i < shown; i++) {
    const x = 657 - (shown - 1) * 11 + i * 22;
    ctx.beginPath();
    ctx.arc(x, 50, 8, 0, TAU);
    const here = i < standing - info.waiting;
    ctx.fillStyle = here ? '#ff8a80' : '#8a5a86';
    // High contrast leaves those still behind the gates hollow.
    const hollow = !here && getPlayerSettings().highContrast;
    if (!hollow) ctx.fill();
    ctx.strokeStyle = hollow ? CREAM : INK;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  text(
    ctx,
    info.score.toLocaleString('en-US'),
    657,
    82,
    21,
    CREAM,
    'center',
    800
  );

  objective(ctx, w, info.director);

  if (info.director.trial) {
    const tip = info.director.trial.spec.tip[info.touch ? 1 : 0];
    slab(ctx, 140, 550, 520, 42);
    text(ctx, tip, 400, 579, 22, CREAM, 'center', 800);
    return;
  }
  if (info.coaching) return;

  // The build so far.
  let x = 12;
  const counts = new Map<string, number>();
  for (const id of info.boons) counts.set(id, (counts.get(id) ?? 0) + 1);
  for (const [id, n] of counts) {
    const boon = boonById(id);
    if (!boon) continue;
    roundRectPath(ctx, x, 562, 30, 30, 8);
    ctx.fillStyle = INK;
    ctx.fill();
    schoolIcon(ctx, boon.school, x + 15, 577, 9, SCHOOLS[boon.school].color);
    if (n > 1) text(ctx, `${n}`, x + 26, 594, 20, CREAM, 'center', 900);
    x += 34;
  }
}
