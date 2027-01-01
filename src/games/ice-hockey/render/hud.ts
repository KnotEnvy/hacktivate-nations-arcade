// Match furniture: the scoreboard, who you are, where the puck is going, and
// the big calls.

import { idleTime } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import {
  inShootingZone,
  laneClear,
  pickReceiver,
  shotTargetY,
  CHARGE_TIME,
} from '../sim/actions';
import { targetGoalX } from '../sim/rink';
import type { Command, Match, Skater } from '../sim/types';
import { drawCrest } from './crests';
import {
  clockText,
  displayFont,
  INK,
  monoFont,
  roundRect,
  sansFont,
  sign,
  text,
  wrap,
  type Ctx,
} from './kit';
import { BOTTOM_BAND, TOP_BAND, toScreen, type View } from './view';

export const periodName = (period: number): string =>
  period === 1
    ? '1ST'
    : period === 2
      ? '2ND'
      : period === 3
        ? '3RD'
        : period === 4
          ? 'OT'
          : `OT${period - 3}`;

export function drawScoreboard(
  ctx: Ctx,
  m: Match,
  compact: boolean,
  /** Scale of the number that has just changed. */
  pulse = 1
): void {
  const h = compact ? 52 : 66;
  const x = compact ? 130 : 170;
  const w = 800 - x * 2;
  const mid = h / 2 + 3;
  sign(ctx, x, 3, w, h, { r: 12 });

  for (const side of [0, 1] as const) {
    const team = m.teams[side].team;
    const at = (d: number) => (side === 0 ? x + d : x + w - d);
    drawCrest(ctx, team, at(32), mid, compact ? 20 : 24);
    text(ctx, team.short, at(compact ? 92 : 96), compact ? mid : mid - 10, {
      font: displayFont(compact ? 27 : 23, 700),
    });
    if (!compact) {
      text(ctx, `SHOTS ${m.stats[side].shots}`, at(96), mid + 17, {
        font: sansFont(17, 800),
        max: 78,
      });
    }
    // Colour bar tying the side to its jerseys.
    ctx.fillStyle = team.primary;
    ctx.fillRect(at(92) - 26, h - 3, 52, 3);
    const last = m.goals[m.goals.length - 1];
    const size = last?.side === side && m.phase === 'goal' ? pulse : 1;
    text(ctx, String(m.score[side]), at(compact ? 158 : 150), mid + 1, {
      font: displayFont(Math.round((compact ? 32 : 40) * size), 800),
      color: size > 1.02 ? INK.you : INK.cream,
    });
  }

  text(ctx, clockText(m.clock), 400, compact ? mid - 7 : mid - 9, {
    font: monoFont(compact ? 26 : 30, 700),
    color: m.clock < 10 && m.phase === 'play' ? INK.bad : INK.cream,
  });
  text(ctx, periodName(m.period), 400, compact ? mid + 15 : mid + 18, {
    font: displayFont(compact ? 21 : 16, 700),
    color: INK.creamDim,
  });

  // Penalty clocks hang under the short-handed side.
  for (const p of m.penalties) {
    const px = p.side === 0 ? x + 8 : x + w - 158;
    sign(ctx, px, h + 6, 150, 26, { r: 6, fill: 'rgba(60, 12, 24, 0.95)' });
    const s = m.skaters[p.skater];
    text(
      ctx,
      `BOX #${s.profile.number}  ${clockText(p.left)}`,
      px + 75,
      h + 19.5,
      {
        font: monoFont(compact ? 21 : 18, 700),
      }
    );
  }
}

/** Width of the desktop's name and stamina card, in its bottom left corner. */
const CARD_W = 210;

export function drawPlayerCard(ctx: Ctx, m: Match): void {
  const s = m.skaters[m.controlled];
  if (!s) return;
  sign(ctx, 6, 536, CARD_W, 61, { r: 10 });
  const surname = s.profile.name.split(' ').slice(-1)[0].toUpperCase();
  text(ctx, `${s.profile.number} ${surname}`, 17, 555, {
    font: displayFont(22, 700),
    align: 'left',
    max: CARD_W - 22,
  });
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(17, 571, 125, 14);
  ctx.fillStyle = s.stamina < 30 ? '#ffffff' : INK.you;
  ctx.fillRect(17, 571, s.stamina * 1.25, 14);
  ctx.fillStyle = INK.navy;
  for (let i = 1; i < 5; i++) ctx.fillRect(17 + i * 25, 571, 2, 14);
  text(ctx, `LINE ${m.teams[0].line + 1}`, CARD_W - 4, 579, {
    font: sansFont(16, 800),
    align: 'right',
  });
}

/** Marks that live on the ice. Call with the view transform applied. */
export function drawIceMarks(
  ctx: Ctx,
  m: Match,
  cmd: Command,
  time: number,
  /** Radians that keep words and markers upright on a turned rink. */
  turn = 0
): void {
  if (m.controlled < 0 || m.phase === 'goal' || m.phase === 'over') return;
  const s = m.skaters[m.controlled];
  if (!s.active) return;
  const carrying = m.puck.owner === s.id;

  if (carrying) {
    if (s.charge >= 0 && inShootingZone(s)) {
      aimLine(ctx, m, s, cmd);
    } else {
      setMark(ctx, m, s, time, turn);
      const mate = pickReceiver(
        m,
        s,
        Math.hypot(cmd.mx, cmd.my) > 0.2 ? cmd.mx : Math.cos(s.heading),
        Math.hypot(cmd.mx, cmd.my) > 0.2 ? cmd.my : Math.sin(s.heading)
      );
      if (mate) passMark(ctx, m, mate);
    }
  }

  // The chevron over your head.
  const bob = Math.sin(idleTime(time) * 6) * 2;
  const y = -34 + bob;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(turn);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-10, y - 9);
  ctx.lineTo(0, y + 3);
  ctx.lineTo(10, y - 9);
  ctx.lineTo(4, y - 9);
  ctx.lineTo(0, y - 4);
  ctx.lineTo(-4, y - 9);
  ctx.closePath();
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = INK.outline;
  ctx.stroke();
  ctx.fillStyle = INK.you;
  ctx.fill();

  if (s.charge >= 0) {
    const power = Math.min(1, 0.3 + (s.charge / CHARGE_TIME) * 0.7);
    ctx.fillStyle = INK.outline;
    roundRect(ctx, -24, y - 23, 48, 11, 5);
    ctx.fill();
    ctx.fillStyle =
      power >= 1 ? '#ff5d5d' : power > 0.65 ? '#ffffff' : '#7fe3ff';
    ctx.fillRect(-21, y - 20, 42 * power, 5);
  }
  ctx.restore();
}

/** A team-mate waiting with his stick back, and the lane to him open. */
function setMark(
  ctx: Ctx,
  m: Match,
  carrier: Skater,
  time: number,
  turn: number
): void {
  for (const s of m.skaters) {
    if (s.side !== carrier.side || s === carrier || !s.active) continue;
    if (s.plan.kind !== 'set') continue;
    if (Math.hypot(s.x - s.plan.x, s.y - s.plan.y) > 62) continue;
    if (laneClear(m, s.side, carrier.x, carrier.y, s.x, s.y) < 0.45) continue;
    const r = 27 + Math.sin(idleTime(time) * 10) * 3;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
    ctx.lineWidth = 6;
    ctx.strokeStyle = INK.outline;
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(turn);
    text(ctx, 'OPEN', 0, r + 11, {
      font: displayFont(16, 800),
      halo: 4,
    });
    ctx.restore();
  }
}

function passMark(ctx: Ctx, m: Match, mate: Skater): void {
  const { puck } = m;
  ctx.strokeStyle = 'rgba(10, 40, 80, 0.3)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 9]);
  ctx.beginPath();
  ctx.moveTo(puck.x, puck.y);
  ctx.lineTo(mate.x, mate.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(mate.x, mate.y, 20, 0, Math.PI * 2);
  ctx.setLineDash([7, 8]);
  ctx.strokeStyle = INK.outline;
  ctx.lineWidth = 4.5;
  ctx.stroke();
  ctx.strokeStyle = INK.you;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.setLineDash([]);
}

function aimLine(ctx: Ctx, m: Match, s: Skater, cmd: Command): void {
  const gx = targetGoalX(s.side);
  const len = Math.hypot(cmd.mx, cmd.my);
  const y = shotTargetY(m, s, len > 0.2 ? cmd.my / len : 0);
  ctx.setLineDash([4, 7]);
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK.outline;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(m.puck.x, m.puck.y);
  ctx.lineTo(gx, y);
  ctx.stroke();
  ctx.strokeStyle = INK.you;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(gx, y, 7, 0, Math.PI * 2);
  ctx.lineWidth = 4;
  ctx.strokeStyle = INK.outline;
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = INK.you;
  ctx.stroke();
}

/** Where arrows sit: inside the picture, below the score. */
const EDGE = { left: 24, right: 776, top: 96, bottom: 560 };

/** Arrows at the edge for team-mates and the puck the camera has left out. */
export function drawOffscreen(ctx: Ctx, m: Match, view: View): void {
  if (view.zoom === 1) return;
  const tall = view.turned;
  const foot = tall ? view.height - BOTTOM_BAND : EDGE.bottom;
  const mark = (wx: number, wy: number, color: string, label: string) => {
    const { x, y } = toScreen(view, wx, wy);
    const head = tall ? TOP_BAND - 40 : 20;
    if (x > -6 && x < 806 && y > head && y < view.height + 6) return;
    // Pin to the edge, on the line from the middle of the picture.
    const ex = Math.max(EDGE.left, Math.min(EDGE.right, x));
    let ey = Math.max(tall ? TOP_BAND + 30 : EDGE.top, Math.min(foot, y));
    // Never on top of the name card in the corner.
    if (!tall && ex < CARD_W + 30 && ey > 512) ey = 512;
    const a = Math.atan2(y - ey, x - ex);
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(-2, -17);
    ctx.lineTo(-2, 17);
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = INK.outline;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.restore();
    if (label) {
      text(ctx, label, ex - Math.cos(a) * 20, ey - Math.sin(a) * 20, {
        font: displayFont(tall ? 30 : 22, 800),
        halo: 5,
      });
    }
  };
  for (const s of m.skaters) {
    if (s.side === 0 && s.active && s.id !== m.controlled) {
      mark(s.x, s.y, m.teams[0].team.primary, String(s.profile.number));
    }
  }
  const mine = m.skaters[m.controlled];
  if (mine?.active) mark(mine.x, mine.y, INK.you, 'YOU');
  mark(m.puck.x, m.puck.y, '#05070d', '');
}

export function drawHint(
  ctx: Ctx,
  value: string,
  compact: boolean,
  /** A penalty clock is showing under the score. */
  boxed = false,
  /** The name card is in the corner, so a long line moves over for it. */
  carded = false
): void {
  const y = compact ? (boxed ? 108 : 84) : 583;
  ctx.font = sansFont(compact ? 22 : 19, 800);
  const w = Math.min(570, ctx.measureText(value).width + 36);
  const x = carded ? Math.max(400, CARD_W + 14 + w / 2) : 400;
  sign(ctx, x - w / 2, y - 17, w, 34, { r: 8 });
  text(ctx, value, x, y + 1, {
    font: sansFont(compact ? 22 : 19, 800),
    max: w - 20,
  });
}

/**
 * A centred call over the ice: title, and a line under it. The goal call sits
 * high, clear of the celebration the camera has in the middle. Returns the
 * sign's top left corner, for a badge.
 */
export function drawCall(
  ctx: Ctx,
  title: string,
  sub: string,
  age: number,
  accent: string,
  big: boolean,
  /** Where it sits, and how much bigger than on a 4:3 picture. */
  at: { y: number; scale: number } = { y: big ? 146 : 130, scale: 1 }
): { x: number; y: number } {
  const grow = Math.min(1, age * 7);
  const size = big ? 74 : 38;
  const { y } = at;
  ctx.save();
  ctx.translate(400, y);
  ctx.scale(at.scale, at.scale);
  const swell = getPlayerSettings().reducedMotion ? 1 : 0.6 + grow * 0.4;
  ctx.scale(swell, swell);
  ctx.globalAlpha = grow;
  ctx.font = displayFont(size, 800);
  const w = Math.min(
    780 / at.scale,
    Math.max(ctx.measureText(title).width + 70, sub ? 360 : 200)
  );
  const h = size + (sub ? 46 : 18);
  sign(ctx, -w / 2, -size / 2 - 9, w, h, { r: 14 });
  ctx.fillStyle = accent;
  ctx.fillRect(-w / 2 + 18, -size / 2 - 3, w - 36, 5);
  text(ctx, title, 0, 4, { font: displayFont(size, 800), max: w - 30 });
  if (sub) {
    text(ctx, sub, 0, size / 2 + 20, {
      font: sansFont(21, 800),
      color: INK.cream,
      max: w - 24,
    });
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  return { x: 400 - w / 2, y: y - size / 2 - 9 };
}

// ------------------------------------------------- the upright phone ----- //
// Lettering here is 28 units or more: 11 px on a 320 px phone.

/** The score across the top of a tall picture. */
export function drawTallScoreboard(ctx: Ctx, m: Match, pulse = 1): void {
  sign(ctx, 6, 4, 788, TOP_BAND - 8, { r: 14 });
  for (const side of [0, 1] as const) {
    const team = m.teams[side].team;
    const at = (d: number) => (side === 0 ? 6 + d : 794 - d);
    drawCrest(ctx, team, at(46), 48, 32);
    text(ctx, team.short, at(149), 33, { font: displayFont(36, 800) });
    const { shots } = m.stats[side];
    text(ctx, `${shots} SHOT${shots === 1 ? '' : 'S'}`, at(149), 68, {
      font: sansFont(32, 800),
      max: 138,
    });
    ctx.fillStyle = team.primary;
    ctx.fillRect(at(140) - 46, TOP_BAND - 11, 92, 6);
    // The number that has just changed jumps.
    const last = m.goals[m.goals.length - 1];
    const size = last?.side === side && m.phase === 'goal' ? pulse : 1;
    text(ctx, String(m.score[side]), at(258), 51, {
      font: displayFont(Math.round(66 * size), 800),
      color: size > 1.02 ? INK.you : INK.cream,
    });
  }
  text(ctx, clockText(m.clock), 400, 36, {
    font: monoFont(44, 700),
    color: m.clock < 10 && m.phase === 'play' ? INK.bad : INK.cream,
  });
  text(ctx, periodName(m.period), 400, 72, {
    font: displayFont(30, 700),
    color: INK.creamDim,
  });
  for (const p of m.penalties) {
    const px = p.side === 0 ? 6 : 514;
    sign(ctx, px, TOP_BAND, 280, 44, { r: 8, fill: 'rgba(60, 12, 24, 0.95)' });
    text(
      ctx,
      `BOX #${m.skaters[p.skater].profile.number}  ${clockText(p.left)}`,
      px + 140,
      TOP_BAND + 23,
      { font: monoFont(28, 700) }
    );
  }
}

/** A line of help along the foot of a tall picture, from `x` rightwards. */
export function drawTallHint(
  ctx: Ctx,
  value: string,
  height: number,
  x = 6
): void {
  const y = height - BOTTOM_BAND;
  const w = 794 - x;
  const font = sansFont(28, 800);
  ctx.font = font;
  const lines = wrap(ctx, value, w - 30).slice(0, 2);
  sign(ctx, x, y + 2, w, BOTTOM_BAND - 8, { r: 10 });
  const first = y + 38 - (lines.length - 1) * 16;
  lines.forEach((line, i) =>
    text(ctx, line, x + w / 2, first + i * 32, { font, max: w - 20 })
  );
}

/** Who you are and what is left in your legs, and the one line of help. */
export function drawTallFoot(
  ctx: Ctx,
  m: Match,
  height: number,
  hint: string | null
): void {
  const y = height - BOTTOM_BAND;
  const s = m.skaters[m.controlled];
  if (s) {
    sign(ctx, 6, y + 2, 256, BOTTOM_BAND - 8, { r: 10 });
    const surname = s.profile.name.split(' ').slice(-1)[0].toUpperCase();
    text(ctx, `${s.profile.number} ${surname}`, 18, y + 24, {
      font: displayFont(34, 800),
      align: 'left',
      max: 234,
    });
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(18, y + 46, 232, 21);
    ctx.fillStyle = s.stamina < 30 ? '#ffffff' : INK.you;
    ctx.fillRect(18, y + 46, 2.32 * s.stamina, 21);
    ctx.fillStyle = INK.navy;
    for (let i = 1; i < 5; i++) ctx.fillRect(18 + i * 46.4, y + 46, 3, 21);
  }
  if (hint) drawTallHint(ctx, hint, height, 272);
}
