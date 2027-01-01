// The fight's readouts, lettered for an upright phone: your health and meter,
// the crowd, the bout, and whatever is being asked of you right now.

import { blink } from '@/games/shared/fx/comfort';
import { roundRectPath } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import { boonById, SCHOOLS } from '../content/boons';
import { BOSSES } from '../content/bosses';
import { KITS } from '../content/fighters';
import { GOAL_WORDS } from '../content/trials';
import { DEMANDS, type Director } from '../sim/director';
import { favourLevel, favourMultiplier } from '../sim/favour';
import { alive, sigCost } from '../sim/fighter';
import { TAU } from '../sim/math';
import type { Fighter, World } from '../sim/types';
import {
  fit,
  headline,
  meter,
  READY_TEAL,
  readyGlow,
  RED,
  ROSE,
  schoolIcon,
  slab,
  TEAL,
  text,
} from './ui';
import { drawTallHud, face, facing, moveName } from './tallHud';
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

const FACE_W = 68;
const FACE_H = 70;
/** Remembered between pictures so the rival panel does not flicker. */
let shownRival = 0;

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

/** The crowd's drum over the bout: who is left, and the score. */
function middle(ctx: CanvasRenderingContext2D, w: World, info: HudInfo): void {
  const level = favourLevel(w.favour);
  slab(ctx, 290, 8, 220, 82);
  text(ctx, 'CROWD', 302, 29, 19, CREAM, 'left', 900);
  const times = `x${favourMultiplier(w)}`;
  text(ctx, times, 498, 29, 19, level ? '#ffc2e0' : CREAM, 'right', 900);
  meter(ctx, 302, 35, 196, 10, w.favour / 100, ROSE);
  ctx.fillStyle = INK;
  for (const at of [0.34, 0.67]) ctx.fillRect(302 + 196 * at - 1, 34, 2, 12);

  const score = info.score.toLocaleString('en-US');
  text(
    ctx,
    info.title,
    302,
    66,
    fit(info.title, 128, 18, 12),
    '#e8d6e4',
    'left',
    800
  );
  text(ctx, score, 498, 66, 19, CREAM, 'right', 900);
  const standing =
    w.fighters.filter(f => !f.isPlayer && !f.image && alive(f)).length +
    info.waiting;
  const shown = Math.min(9, standing);
  for (let i = 0; i < shown; i++) {
    const x = 400 - (shown - 1) * 9 + i * 18;
    ctx.beginPath();
    ctx.arc(x, 78, 6, 0, TAU);
    const here = i < standing - info.waiting;
    ctx.fillStyle = here ? '#ff8a80' : '#8a5a86';
    // High contrast leaves those still behind the gates hollow.
    const hollow = !here && getPlayerSettings().highContrast;
    if (!hollow) ctx.fill();
    ctx.strokeStyle = hollow ? CREAM : INK;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

/** Portraits painted once each: they stand still, and are costly to redraw. */
const faces = new Map<string, HTMLCanvasElement>();

function rivalFace(f: Fighter): HTMLCanvasElement {
  const contrast = getPlayerSettings().highContrast;
  const key = `${f.kind}|${f.variant}|${f.boss ?? ''}|${contrast}`;
  let canvas = faces.get(key);
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = FACE_W * 2;
    canvas.height = FACE_H * 2;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(2, 2);
    face(ctx, f, 0, 0, 0, FACE_W, FACE_H, Math.PI * 0.72, 0);
    faces.set(key, canvas);
  }
  return canvas;
}

/** Who you are facing, as on a phone: portrait, health and the move under way. */
function rivalPanel(
  ctx: CanvasRenderingContext2D,
  rival: Fighter | null
): void {
  slab(ctx, 522, 8, 270, 82);
  if (!rival) {
    text(ctx, 'The sand is yours', 657, 56, 20, CREAM, 'center', 800);
    return;
  }
  ctx.drawImage(rivalFace(rival), 786 - FACE_W, 14, FACE_W, FACE_H);
  const wide = 786 - FACE_W - 10 - 534;
  const name = rival.boss ? BOSSES[rival.boss].name : rival.name;
  text(ctx, name, 534, 32, fit(name, wide, 22, 12), CREAM, 'left', 800);
  meter(ctx, 534, 42, wide, 18, rival.hp / rival.maxHp, '#ff8a80');
  const move = moveName(rival);
  const unblockable = rival.state === 'attack' && !!rival.move?.unblockable;
  const says = move
    ? unblockable
      ? `${move}: dodge!`
      : move
    : KITS[rival.kind].style;
  const tone = move ? (unblockable ? '#ff9aa2' : '#ffe9a8') : '#d9c4d6';
  text(
    ctx,
    says,
    534,
    82,
    fit(says, wide, 19, 12),
    tone,
    'left',
    move ? 900 : 700
  );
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
  const cost = sigCost(me);
  const ready = me.sig >= cost;
  const own = KITS[me.kind].name;
  const room = ready ? 116 : 246;
  text(ctx, own, 20, 32, fit(own, room, 22, 14), CREAM, 'left', 800);
  if (ready) {
    const says = info.touch ? 'SIG: READY' : 'E: READY';
    text(ctx, says, 266, 32, 22, READY_TEAL, 'right', 900);
  }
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
  if (ready) readyGlow(ctx, 20, 70, 160, 11, info.time);
  meter(ctx, 20, 70, 160, 11, me.sig / cost, ready ? READY_TEAL : TEAL);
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

  middle(ctx, w, info);
  const rival = facing(w, me, shownRival);
  shownRival = rival?.id ?? 0;
  rivalPanel(ctx, rival);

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
