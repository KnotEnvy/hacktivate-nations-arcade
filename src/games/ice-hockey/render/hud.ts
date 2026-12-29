// Match furniture: the scoreboard, who you are, where the puck is going, and
// the big calls.

import {
  inShootingZone,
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
  type Ctx,
} from './kit';
import { toScreenX, toScreenY, type View } from './view';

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

export function drawScoreboard(ctx: Ctx, m: Match, compact: boolean): void {
  const h = compact ? 52 : 66;
  const x = compact ? 130 : 170;
  const w = 800 - x * 2;
  const mid = h / 2 + 3;
  sign(ctx, x, 3, w, h, { r: 12 });

  for (const side of [0, 1] as const) {
    const team = m.teams[side].team;
    const at = (d: number) => (side === 0 ? x + d : x + w - d);
    drawCrest(ctx, team, at(32), mid, compact ? 20 : 24);
    text(ctx, team.short, at(92), compact ? mid : mid - 9, {
      font: displayFont(compact ? 26 : 22, 700),
    });
    if (!compact) {
      text(ctx, `SHOTS ${m.stats[side].shots}`, at(92), mid + 17, {
        font: sansFont(13, 700),
        color: INK.creamDim,
      });
    }
    // Colour bar tying the side to its jerseys.
    ctx.fillStyle = team.primary;
    ctx.fillRect(at(92) - 26, h - 3, 52, 3);
    text(ctx, String(m.score[side]), at(compact ? 158 : 150), mid + 1, {
      font: displayFont(compact ? 32 : 40, 800),
    });
  }

  text(ctx, clockText(m.clock), 400, compact ? mid - 7 : mid - 9, {
    font: monoFont(compact ? 26 : 30, 700),
    color: m.clock < 10 && m.phase === 'play' ? INK.bad : INK.cream,
  });
  text(ctx, periodName(m.period), 400, compact ? mid + 15 : mid + 18, {
    font: displayFont(compact ? 18 : 16, 700),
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
        font: monoFont(18, 700),
      }
    );
  }
}

export function drawPlayerCard(ctx: Ctx, m: Match): void {
  const s = m.skaters[m.controlled];
  if (!s) return;
  sign(ctx, 6, 547, 178, 50, { r: 9 });
  const surname = s.profile.name.split(' ').slice(-1)[0].toUpperCase();
  text(ctx, `${s.profile.number} ${surname}`, 16, 563, {
    font: displayFont(16, 700),
    align: 'left',
    max: 156,
  });
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(16, 576, 100, 10);
  ctx.fillStyle = s.stamina < 30 ? '#ffffff' : INK.you;
  ctx.fillRect(16, 576, s.stamina, 10);
  ctx.fillStyle = INK.navy;
  for (let i = 1; i < 5; i++) ctx.fillRect(16 + i * 20, 576, 2, 10);
  text(ctx, `LINE ${m.teams[0].line + 1}`, 172, 582, {
    font: sansFont(13, 800),
    color: INK.creamDim,
    align: 'right',
  });
}

/** Marks that live on the ice. Call with the view transform applied. */
export function drawIceMarks(
  ctx: Ctx,
  m: Match,
  cmd: Command,
  time: number
): void {
  if (m.controlled < 0 || m.phase === 'goal' || m.phase === 'over') return;
  const s = m.skaters[m.controlled];
  if (!s.active) return;
  const carrying = m.puck.owner === s.id;

  if (carrying) {
    if (s.charge >= 0 && inShootingZone(s)) {
      aimLine(ctx, m, s, cmd);
    } else {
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
  const bob = Math.sin(time * 6) * 2;
  const y = s.y - 34 + bob;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(s.x - 10, y - 9);
  ctx.lineTo(s.x, y + 3);
  ctx.lineTo(s.x + 10, y - 9);
  ctx.lineTo(s.x + 4, y - 9);
  ctx.lineTo(s.x, y - 4);
  ctx.lineTo(s.x - 4, y - 9);
  ctx.closePath();
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = INK.outline;
  ctx.stroke();
  ctx.fillStyle = INK.you;
  ctx.fill();

  if (s.charge >= 0) {
    const power = Math.min(1, 0.3 + (s.charge / CHARGE_TIME) * 0.7);
    ctx.fillStyle = INK.outline;
    roundRect(ctx, s.x - 24, y - 23, 48, 11, 5);
    ctx.fill();
    ctx.fillStyle =
      power >= 1 ? '#ff5d5d' : power > 0.65 ? '#ffffff' : '#7fe3ff';
    ctx.fillRect(s.x - 21, y - 20, 42 * power, 5);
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

/** Arrows at the edge for team-mates and the puck outside the close camera. */
export function drawOffscreen(ctx: Ctx, m: Match, view: View): void {
  if (view.zoom === 1) return;
  const mark = (wx: number, wy: number, color: string, label: string) => {
    const x = toScreenX(view, wx);
    if (x > -4 && x < 804) return;
    const y = Math.max(80, Math.min(570, toScreenY(view, wy)));
    const dir = x < 0 ? -1 : 1;
    const ex = dir < 0 ? 26 : 774;
    ctx.beginPath();
    ctx.moveTo(ex + dir * 20, y);
    ctx.lineTo(ex - dir * 6, y - 18);
    ctx.lineTo(ex - dir * 6, y + 18);
    ctx.closePath();
    ctx.lineWidth = 4;
    ctx.strokeStyle = INK.outline;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fill();
    text(ctx, label, ex - dir * 22, y, { font: displayFont(20, 800), halo: 5 });
  };
  for (const s of m.skaters) {
    if (s.side === 0 && s.active && s.id !== m.controlled) {
      mark(s.x, s.y, m.teams[0].team.primary, String(s.profile.number));
    }
  }
  mark(m.puck.x, m.puck.y, '#05070d', '');
}

export function drawHint(ctx: Ctx, value: string, compact: boolean): void {
  const y = compact ? 84 : 583;
  ctx.font = sansFont(compact ? 22 : 19, 800);
  const w = Math.min(584, ctx.measureText(value).width + 36);
  sign(ctx, 400 - w / 2, y - 17, w, 34, { r: 8 });
  text(ctx, value, 400, y + 1, {
    font: sansFont(compact ? 22 : 19, 800),
    max: w - 20,
  });
}

/** A centred call over the ice: title, and a line under it. */
export function drawCall(
  ctx: Ctx,
  title: string,
  sub: string,
  age: number,
  accent: string,
  big: boolean
): void {
  const grow = Math.min(1, age * 7);
  const size = big ? 74 : 38;
  const y = big ? 244 : 130;
  ctx.save();
  ctx.translate(400, y);
  ctx.scale(0.6 + grow * 0.4, 0.6 + grow * 0.4);
  ctx.globalAlpha = grow;
  ctx.font = displayFont(size, 800);
  const w = Math.max(ctx.measureText(title).width + 70, sub ? 360 : 200);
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
}
