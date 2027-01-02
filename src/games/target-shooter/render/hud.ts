// The plaques hung from the awning and the gear on the counter: score, goal,
// clock, rounds, breath and wind. Sized to stay readable on a phone.

import type { DrillRun } from '../core/drill';
import { comboPay } from '../core/drill';
import { STRIKES } from '../content/rules';
import {
  bar,
  board,
  BRASS,
  BRASS_HI,
  BRASS_LO,
  BRASS_STOPS,
  CREAM,
  CREAM_DIM,
  DECOY_RED,
  formatScore,
  formatTime,
  GOOD,
  INK,
  rrect,
  text,
  type Ctx,
} from './kit';
import { thumbButtons, type Button } from './layout';

export interface HudView {
  run: DrillRun;
  score: number;
  /** What this run has banked so far: the arcade's own score. */
  banked: number;
  /** "14/30" style goal, or a wave number. */
  goal: string;
  goalLabel: string;
  /** 0..1 fill under the goal. */
  progress: number;
  clock: number;
  /** Par in seconds, or 0 when there is none. */
  par: number;
  time: number;
  touch: boolean;
  showStrikes: boolean;
  /** The run has ended: no key hints. */
  over: boolean;
  /** 1 the moment the count or the chain moves on, fading to 0. */
  goalPulse: number;
  chainPulse: number;
}

export function drawTopHud(ctx: Ctx, view: HudView): void {
  const { run } = view;

  const lit = (pulse: number) =>
    pulse > 0 ? { rim: '#fff3c4', fill: 'rgba(104, 52, 40, 0.97)' } : {};
  board(ctx, 12, 8, 232, 62, lit(view.chainPulse));
  text(ctx, formatScore(view.score), 26, 41, {
    size: 31,
    display: true,
    align: 'left',
    maxWidth: 128,
  });
  const pay = comboPay(run.combo);
  if (run.combo > 1) {
    text(ctx, `x${pay.toFixed(1)}`, 200, 29, {
      size: 24,
      display: true,
      color: run.combo >= 10 ? '#ffcf4a' : BRASS_HI,
    });
    text(ctx, `${run.combo} chain`, 200, 54, {
      size: 20,
      color: CREAM_DIM,
      maxWidth: 78,
    });
  } else {
    text(ctx, 'ROUND', 200, 41, { size: 20, color: CREAM_DIM });
  }

  board(ctx, 296, 8, 208, 62, lit(view.goalPulse));
  text(ctx, view.goal, 400, 31, { size: 30, display: true });
  text(ctx, view.goalLabel, 400, 55, { size: 20, color: CREAM_DIM });
  ctx.fillStyle = INK;
  ctx.fillRect(312, 65, 176, 7);
  bar(ctx, 313, 66, Math.max(5, 174 * view.progress), 5, BRASS_STOPS, 2);

  board(ctx, 576, 8, 212, 62);
  const low = view.clock < 10;
  text(ctx, formatTime(view.clock), 590, 41, {
    size: 31,
    display: true,
    align: 'left',
    color: low ? '#ff8a90' : CREAM,
  });
  if (view.par > 0) {
    text(ctx, 'PAR', 750, 29, { size: 20, color: CREAM_DIM });
    text(ctx, formatTime(view.par), 750, 52, { size: 21, display: true });
  }
  // A hand on a small dial: the clock is shape as well as number.
  ctx.strokeStyle = low ? '#ff8a90' : BRASS;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(701, 40, 14, 0, Math.PI * 2);
  ctx.moveTo(701, 40);
  const a = -Math.PI / 2 + (view.clock % 10) * (Math.PI / 5);
  ctx.lineTo(701 + Math.cos(a) * 10, 40 + Math.sin(a) * 10);
  ctx.stroke();

  // The arcade counts only what is banked, so say which number is which.
  const banked = `BANKED ${formatScore(view.banked)}`;
  const bankedAt = view.showStrikes ? 152 : 20;
  ctx.fillStyle = 'rgba(30, 13, 26, 0.78)';
  rrect(ctx, bankedAt - 8, 75, banked.length * 11 + 16, 23, 8);
  ctx.fill();
  text(
    ctx,
    banked,
    bankedAt,
    86,
    {
      size: 20,
      color: CREAM_DIM,
      align: 'left',
      outline: true,
    }
  );

  if (view.showStrikes) {
    for (let i = 0; i < STRIKES; i++) {
      const x = 74 + i * 26;
      const used = i < run.strikes;
      ctx.fillStyle = used ? DECOY_RED : 'rgba(30, 13, 26, 0.85)';
      ctx.beginPath();
      ctx.arc(x, 86, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = used ? '#ffffff' : CREAM_DIM;
      ctx.lineWidth = used ? 3 : 1.6;
      ctx.beginPath();
      ctx.moveTo(x - 4, 82);
      ctx.lineTo(x + 4, 90);
      ctx.moveTo(x + 4, 82);
      ctx.lineTo(x - 4, 90);
      ctx.stroke();
    }
  }
}

export function cartridge(ctx: Ctx, x: number, y: number, full: boolean): void {
  if (full) {
    bar(ctx, x, y + 9, 13, 27, ['#e2495a', '#a32a3a', '#5e1220'], 3);
    bar(ctx, x, y + 27, 13, 11, BRASS_STOPS, 2);
    ctx.fillStyle = BRASS_HI;
    ctx.beginPath();
    ctx.ellipse(x + 6.5, y + 9, 6.5, 5, 0, Math.PI, 0);
    ctx.fill();
  } else {
    ctx.strokeStyle = 'rgba(246, 231, 200, 0.4)';
    ctx.lineWidth = 2;
    rrect(ctx, x + 1, y + 7, 11, 30, 4);
    ctx.stroke();
  }
}

export function drawAmmo(ctx: Ctx, view: HudView): void {
  const { rifle } = view.run;
  const touch = view.touch;
  const left = touch ? 130 : 20;
  const mag = rifle.load.mag;
  const step = Math.min(19, 150 / mag);
  for (let i = 0; i < mag; i++) {
    cartridge(ctx, left + i * step, 506, i < rifle.inMag);
  }
  const low = rifle.shells <= rifle.load.mag;
  const shells = rifle.shells > 999 ? '--' : String(rifle.shells);
  text(ctx, 'SHELLS', left, 566, {
    size: 21,
    color: CREAM_DIM,
    align: 'left',
    outline: true,
  });
  text(ctx, shells, left + 94, 566, {
    size: 27,
    display: true,
    align: 'left',
    color: low ? '#ff8a90' : CREAM,
    outline: true,
  });
  if (!touch && !view.over) {
    text(ctx, 'R / right-click', left, 589, {
      size: 17,
      color: CREAM_DIM,
      align: 'left',
    });
  }
}

export function drawBreath(ctx: Ctx, view: HudView): void {
  const { rifle } = view.run;
  const gasping = rifle.gasp > 0;
  const color = gasping ? DECOY_RED : rifle.holding ? GOOD : BRASS_HI;
  const right = view.touch ? 670 : 780;
  const w = 150;
  text(ctx, gasping ? 'GASP' : 'BREATH', right, 516, {
    size: 21,
    align: 'right',
    color: CREAM_DIM,
    outline: true,
  });
  ctx.fillStyle = INK;
  rrect(ctx, right - w - 2, 532, w + 4, 16, 7);
  ctx.fill();
  if (rifle.breath > 0.02) {
    ctx.fillStyle = color;
    rrect(ctx, right - w, 534, w * rifle.breath, 12, 5);
    ctx.fill();
  }
  // Notches, so the level reads without its colour.
  ctx.fillStyle = INK;
  for (let i = 1; i < 5; i++) ctx.fillRect(right - w + (w / 5) * i, 534, 2, 12);
  if (!view.touch && !view.over) {
    text(ctx, 'hold Shift', right, 562, {
      size: 17,
      color: CREAM_DIM,
      align: 'right',
    });
  }
}

export function drawWind(ctx: Ctx, wind: number, touch: boolean): void {
  const strength = Math.abs(wind);
  const x = touch ? 596 : 706;
  const y = 582;
  const label = strength < 0.25 ? 'CALM' : 'WIND';
  text(ctx, label, x - 14, y, {
    size: 21,
    align: 'right',
    color: CREAM_DIM,
    outline: true,
  });
  if (strength < 0.25) return;
  const dir = wind > 0 ? 1 : -1;
  const arrows = Math.max(1, Math.min(3, Math.round(strength)));
  ctx.strokeStyle = CREAM;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < arrows; i++) {
    const cx = x + 12 + i * 17;
    ctx.beginPath();
    ctx.moveTo(cx - 5 * dir, y - 8);
    ctx.lineTo(cx + 5 * dir, y);
    ctx.lineTo(cx - 5 * dir, y + 8);
    ctx.stroke();
  }
}

/** An arrow chasing its own tail. */
function reloadMark(ctx: Ctx, x: number, y: number, r: number): void {
  const end = Math.PI * 1.75;
  ctx.beginPath();
  ctx.arc(x, y, r, Math.PI * 0.2, end);
  const tx = x + Math.cos(end) * r;
  const ty = y + Math.sin(end) * r;
  ctx.moveTo(tx - r * 0.65, ty - r * 0.05);
  ctx.lineTo(tx, ty);
  ctx.lineTo(tx + r * 0.05, ty - r * 0.65);
  ctx.stroke();
}

/** Sights held dead still. */
function steadyMark(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r * 0.62, 0, Math.PI * 2);
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    ctx.moveTo(x + dx * r * 0.62, y + dy * r * 0.62);
    ctx.lineTo(x + dx * r * 1.15, y + dy * r * 1.15);
  }
  ctx.stroke();
}

export function drawTouchButtons(
  ctx: Ctx,
  view: HudView,
  reloadHeld: boolean,
  breathHeld: boolean,
  buttons: { load: Button; hold: Button } = thumbButtons({
    height: 600,
    tall: false,
    s: 1,
    ox: 0,
    oy: 0,
  })
): void {
  const { rifle } = view.run;
  for (const [button, held, label, mark] of [
    [buttons.load, reloadHeld, 'RELOAD', reloadMark],
    [buttons.hold, breathHeld, 'STEADY', steadyMark],
  ] as const) {
    const { x, y, r } = button;
    ctx.fillStyle = held ? BRASS : 'rgba(30, 13, 26, 0.92)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = BRASS_HI;
    ctx.lineWidth = Math.max(3, r * 0.06);
    ctx.stroke();
    ctx.strokeStyle = held ? INK : BRASS_HI;
    ctx.lineWidth = Math.max(2.5, r * 0.065);
    ctx.lineCap = 'round';
    mark(ctx, x, y - r * 0.27, r * 0.27);
    ctx.lineCap = 'butt';
    text(ctx, label, x, y + r * 0.34, {
      size: Math.round(r * 0.36),
      display: true,
      color: held ? INK : CREAM,
      maxWidth: r * 1.7,
    });
  }
  // The window for a reload is shown on the button too.
  const r = rifle.reload;
  if (r) {
    const turn = (t: number) => -Math.PI / 2 + t * Math.PI * 2;
    const { x, y, r: radius } = buttons.load;
    ctx.lineCap = 'butt';
    ctx.lineWidth = 9;
    if (!r.jammed && !r.tried) {
      ctx.strokeStyle = '#fff0b8';
      ctx.beginPath();
      ctx.arc(x, y, radius + 6, turn(r.from), turn(r.to));
      ctx.stroke();
    }
    ctx.strokeStyle = r.jammed ? DECOY_RED : CREAM;
    ctx.lineWidth = 9;
    const at = Math.min(1, r.t / r.duration);
    ctx.beginPath();
    ctx.arc(x, y, radius + 6, turn(at) - 0.09, turn(at) + 0.09);
    ctx.stroke();
  }
  if (rifle.breath < 0.99) {
    ctx.strokeStyle = rifle.gasp > 0 ? DECOY_RED : GOOD;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(
      buttons.hold.x,
      buttons.hold.y,
      buttons.hold.r + 6,
      -Math.PI / 2,
      -Math.PI / 2 + Math.PI * 2 * rifle.breath
    );
    ctx.stroke();
  }
}

/** A short instruction on a ribbon, above the counter. */
export function drawHint(
  ctx: Ctx,
  value: string,
  alpha: number,
  y = 448,
  big = false
): void {
  if (alpha <= 0) return;
  ctx.globalAlpha = Math.min(1, alpha);
  const size = big ? 30 : 23;
  const h = big ? 54 : 36;
  const most = big ? 776 : 700;
  ctx.font = `700 ${size}px system-ui, sans-serif`;
  const w = Math.min(most, Math.max(260, ctx.measureText(value).width + 70));
  const x = 400 - w / 2;
  ctx.fillStyle = '#1a0a1a';
  rrect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  ctx.strokeStyle = BRASS_LO;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, value, 400, y + h / 2 + 1, {
    size: big ? 30 : 21,
    color: BRASS_HI,
    maxWidth: w - 30,
  });
  ctx.globalAlpha = 1;
}
