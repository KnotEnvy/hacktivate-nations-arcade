// The bowler's controls in the two bottom corners, the aim guide on the lane
// and the call-outs.

import { mark } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { monoFont } from '@/games/shared/hud/canvasUi';
import { BALLS, type BallId } from '../content/balls';
import { LANE_HALF } from '../logic/oil';
import { ARROW_Z, BALL_R, mph, releaseSpeed } from '../logic/physics';
import type { Button } from '../ui/buttons';
import { SETUP_ROWS } from '../ui/layout';
import { arrow, heading, INK, INK_DIM, plate, star, text } from '../ui/paint';
import { boardOf } from '../logic/boards';
import { paintBall } from './ball';
import { project, type Ctx } from './camera';

export type Setting = 'stand' | 'aim' | 'spin';

export interface SetupView {
  buttons: Button[];
  stance: number;
  target: number;
  hook: number;
  ball: BallId;
  selected: Setting;
  /** Meter reading while the swing is on, else null. */
  meter: number | null;
  lastPower: number | null;
  touch: boolean;
  time: number;
}

export const hookLabel = (hook: number): string => (hook === 0 ? 'NONE' : `${hook > 0 ? 'LEFT' : 'RIGHT'} ${Math.abs(hook)}`);

export const SWEET: [number, number] = [0.5, 0.82];
export const WILD = 0.88;

export function drawSetup(ctx: Ctx, view: SetupView): void {
  const rows: Array<[Setting, string, string]> = [
    ['stand', 'STAND', `board ${boardOf(view.stance)}`],
    ['aim', 'AIM', `board ${boardOf(view.target)}`],
    ['spin', 'HOOK', hookLabel(view.hook)],
  ];
  const at = SETUP_ROWS[view.touch ? 'touch' : 'mouse'];
  const panelTop = at.top - (view.touch ? 4 : 8);
  plate(ctx, 4, panelTop, 202, 598 - panelTop, 'rgba(36,17,9,0.94)');
  rows.forEach(([id, label, value], i) => {
    const y = at.top + i * at.step;
    const active = view.selected === id;
    // The row the keys (or the last thumb) are working is lit and framed.
    if (active) {
      ctx.fillStyle = '#e8a93c';
      if (view.touch) ctx.fillRect(8, y, 194, at.header - 1);
      else ctx.fillRect(66, y - 1, 78, 56);
      ctx.strokeStyle = '#ffd27a';
      ctx.lineWidth = 3;
      ctx.strokeRect(6, y - 2, 198, at.header + at.h + (view.touch ? 1 : 4));
    }
    for (const [suffix, dir] of [['-', -1], ['+', 1]] as const) {
      const b = view.buttons.find(x => x.id === `${id}${suffix}`)!;
      plate(
        ctx,
        b.x,
        b.y,
        b.w,
        b.h,
        active ? '#a93a1f' : '#7a2a17',
        '#e8a93c',
        10
      );
      arrow(
        ctx,
        b.x + b.w / 2,
        b.y + b.h / 2,
        dir,
        view.touch ? 18 : undefined
      );
    }
    const dim = active ? '#2a140c' : INK_DIM;
    const bright = active ? '#2a140c' : INK;
    if (view.touch) {
      text(ctx, label, 14, y + 11, 17, dim, 'left', 80);
      text(ctx, value, 196, y + 11, 18, bright, 'right', 108);
    } else {
      text(ctx, label, 105, y + 15, 17, dim);
      text(ctx, value, 105, y + 39, 20, bright, 'center', 74);
    }
  });

  const ball = view.buttons.find(b => b.id === 'ball')!;
  plate(ctx, ball.x, ball.y, ball.w, ball.h, 'rgba(36,17,9,0.94)');
  paintBall(ctx, view.ball, ball.x + 34, ball.y + 44, 26, 0.5, [0.8, 0.5, 0.33]);
  text(ctx, BALLS[view.ball].name, ball.x + 66, ball.y + 34, 17, INK, 'left', ball.w - 74);
  text(ctx, view.touch ? 'Tap to swap' : 'B to swap', ball.x + 66, ball.y + 60, 15, INK_DIM, 'left', ball.w - 74);

  drawMeter(ctx, view);
  const bowl = view.buttons.find(b => b.id === 'bowl')!;
  const live = view.meter !== null;
  plate(ctx, bowl.x, bowl.y, bowl.w, bowl.h, live ? '#e0662a' : '#b8361f', INK, 22);
  heading(ctx, live ? 'THROW' : 'BOWL', bowl.x + bowl.w / 2, bowl.y + 50, 28);
  const hint = view.touch ? (live ? 'tap or lift' : 'press') : live ? 'Space' : 'press Space';
  text(ctx, hint, bowl.x + bowl.w / 2, bowl.y + 92, 17, INK);
}

function drawMeter(ctx: Ctx, view: SetupView): void {
  const x = 610;
  const top = 406;
  const height = 180;
  const at = (p: number) => top + height * (1 - p);
  plate(ctx, x - 6, top - 6, 40, height + 12, 'rgba(36,17,9,0.94)', '#e8a93c', 10);
  ctx.fillStyle = '#4a2413';
  ctx.fillRect(x, top, 28, height);
  ctx.fillStyle = 'rgba(127,224,201,0.35)';
  ctx.fillRect(x, at(SWEET[1]), 28, at(SWEET[0]) - at(SWEET[1]));
  // The wild zone is striped as well as red.
  ctx.fillStyle = 'rgba(248,113,113,0.55)';
  ctx.fillRect(x, top, 28, at(WILD) - top);
  ctx.fillStyle = 'rgba(30,8,4,0.6)';
  for (let y = top + 3; y < at(WILD); y += 8) ctx.fillRect(x, y, 28, 3);
  if (view.meter !== null) {
    ctx.fillStyle = '#ffd27a';
    ctx.fillRect(x + 7, at(view.meter), 14, height * view.meter);
    ctx.fillStyle = INK;
    ctx.fillRect(x - 4, at(view.meter) - 3, 36, 6);
  } else if (view.lastPower !== null) {
    ctx.fillStyle = 'rgba(253,241,212,0.7)';
    ctx.fillRect(x - 4, at(view.lastPower) - 1, 36, 3);
  }
  const power = view.meter ?? view.lastPower;
  if (power !== null) {
    plate(ctx, 650, 406, 140, 46, 'rgba(36,17,9,0.94)');
    ctx.font = monoFont(22, 800);
    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${mph(releaseSpeed(power, view.ball)).toFixed(1)} mph`, 720, 430);
    ctx.textBaseline = 'alphabetic';
  }
}

/**
 * Where the ball will start out, as far as the arrows. The bend is yours to
 * learn. `k` enlarges the marks with an upright phone's closer lens.
 */
export function drawAim(ctx: Ctx, stance: number, target: number, hook: number, time: number, k = 1): void {
  const along = (z: number) => {
    const x = stance + ((target - stance) * z) / ARROW_Z;
    return project(Math.max(-LANE_HALF, Math.min(LANE_HALF, x)), 0, z);
  };
  ctx.strokeStyle = 'rgba(255,250,235,0.9)';
  ctx.lineWidth = 3 * k;
  ctx.setLineDash([10 * k, 9 * k]);
  ctx.lineDashOffset = -time * 40;
  ctx.beginPath();
  const from = along(40);
  ctx.moveTo(from.x, from.y);
  const to = along(ARROW_Z);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;
  ctx.strokeStyle = '#7a1f12';
  ctx.lineWidth = 6 * k;
  ctx.beginPath();
  ctx.ellipse(to.x, to.y, 12 * k, 6 * k, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#fff6dc';
  ctx.lineWidth = 3 * k;
  ctx.stroke();
  if (hook !== 0) {
    // Which way it will turn, and roughly how much spin is on it.
    const bend = -hook * 9 * k;
    const rise = 58 * k;
    ctx.strokeStyle = 'rgba(255,190,90,0.95)';
    ctx.lineWidth = 4 * k;
    ctx.beginPath();
    ctx.moveTo(to.x, to.y - 12 * k);
    ctx.quadraticCurveTo(to.x, to.y - rise * 0.7, to.x + bend, to.y - rise);
    ctx.stroke();
    const dir = hook > 0 ? -1 : 1;
    arrow(ctx, to.x + bend + dir * 5 * k, to.y - rise - 3 * k, dir, 8 * k, '#ffbe5a');
  }
}

/** The line the last ball took. Reading it is how the hook is learned. */
export function drawTrace(ctx: Ctx, path: ReadonlyArray<{ x: number; z: number }>): void {
  if (path.length < 2) return;
  ctx.strokeStyle = 'rgba(120,30,16,0.4)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  path.forEach((p, i) => {
    const at = project(p.x, 0, p.z);
    if (i === 0) ctx.moveTo(at.x, at.y);
    else ctx.lineTo(at.x, at.y);
  });
  ctx.stroke();
}

/** The ball in hand, waiting at the foul line. */
export function drawHeldBall(ctx: Ctx, id: BallId, stance: number, lift: number, time: number): void {
  const at = project(stance, BALL_R + lift, 0);
  const floor = project(stance, 0, 0);
  ctx.fillStyle = 'rgba(40,18,5,0.35)';
  ctx.beginPath();
  ctx.ellipse(floor.x, floor.y, BALL_R * floor.s, BALL_R * floor.s * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();
  paintBall(ctx, id, at.x, at.y + Math.sin(time * 2.4) * 1.5, BALL_R * at.s);
  mark(ctx, 'player', at.x, at.y, BALL_R * at.s + 4);
}

export interface CallView {
  title: string;
  detail: string;
  coins: number;
  /** Seconds since it appeared. */
  age: number;
  big: boolean;
}

/** The call-out, centred on row `at` and drawn `grow` times over. */
export function drawCall(ctx: Ctx, call: CallView, at = 500, grow = 1): void {
  // With Reduce motion the card fades in where it is, and its rays stay put.
  const calm = getPlayerSettings().reducedMotion;
  const pop = Math.min(1, call.age / 0.16);
  const swell = call.big ? 0.6 + pop * 0.4 + Math.sin(Math.min(1, call.age / 0.3) * Math.PI) * 0.14 : 0.8 + pop * 0.2;
  const scale = (calm ? 1 : swell) * grow;
  ctx.save();
  ctx.translate(400, at);
  ctx.scale(scale, scale);
  ctx.globalAlpha = pop;
  if (call.big) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + (calm ? 0 : call.age * 0.5);
      ctx.fillStyle = i % 2 ? '#ee7b25' : '#f4b63b';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * 250, Math.sin(a) * 120);
      ctx.lineTo(Math.cos(a + 0.2) * 250, Math.sin(a + 0.2) * 120);
      ctx.closePath();
      ctx.fill();
    }
    star(ctx, -250, -30, 24, '#fff0b3');
    star(ctx, 250, -30, 24, '#fff0b3');
  }
  const size = call.big ? 66 : 40;
  const width = call.big ? 470 : 340;
  plate(ctx, -width / 2, -size * 0.8, width, size * 1.6, '#8a2414', INK, size * 0.7);
  heading(ctx, call.title, 0, 3, size, INK, 'center', width - 40);
  if (call.detail) {
    plate(ctx, -170, size * 0.95, 340, 38, '#2a140c', '#e8a93c', 18);
    text(ctx, call.detail, 0, size * 0.95 + 20, 21, '#ffd27a', 'center', 320);
  }
  if (call.coins) {
    plate(ctx, -84, -size * 0.8 - 40, 168, 34, '#2a140c', '#e8a93c', 17);
    text(ctx, `+${call.coins} coins`, 0, -size * 0.8 - 22, 20, '#f0b429');
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

export function drawBanner(ctx: Ctx, value: string, y = 130): void {
  plate(ctx, 236, y - 20, 328, 40, 'rgba(36,17,9,0.92)', '#e8a93c', 20);
  text(ctx, value, 400, y + 1, 20, INK, 'center', 308);
}

/** The same advice on an upright phone, on the wall above the pins. */
export function drawTallBanner(ctx: Ctx, value: string, y: number, right = 788): void {
  const w = right - 12;
  plate(ctx, 12, y - 30, w, 60, 'rgba(36,17,9,0.92)', '#e8a93c', 30);
  text(ctx, value, 12 + w / 2, y + 1, 30, INK, 'center', w - 28);
}

/** Three strikes running earns a visit from the house turkey, on row `row`. */
export function drawTurkey(ctx: Ctx, seconds: number, row = 372): void {
  // With Reduce motion the turkey stands mid-lane instead of strutting across.
  const age = getPlayerSettings().reducedMotion ? 1 : seconds;
  const x = -70 + age * 470;
  const y = row + Math.abs(Math.sin(age * 13)) * -16;
  const disc = (dx: number, dy: number, r: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x + dx, y + dy, r, 0, Math.PI * 2);
    ctx.fill();
  };
  ['#8a2414', '#d2442c', '#ee7b25', '#f4b63b', '#ee7b25', '#d2442c', '#8a2414'].forEach((color, i) => {
    const a = Math.PI + 0.25 + i * 0.44;
    disc(Math.cos(a) * 40 - 8, Math.sin(a) * 40, 17, color);
  });
  disc(0, 6, 34, '#7a4320');
  disc(-6, 8, 20, '#9a5c2e');
  disc(32, -20, 17, '#8a4f27');
  ctx.fillStyle = '#f4b63b';
  ctx.beginPath();
  ctx.moveTo(x + 46, y - 24);
  ctx.lineTo(x + 62, y - 17);
  ctx.lineTo(x + 45, y - 14);
  ctx.fill();
  disc(44, -10, 5, '#d0342c');
  disc(37, -25, 4.5, '#fdf1d4');
  disc(39, -25, 2.2, '#1a0a05');
  ctx.strokeStyle = '#e8a93c';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (const [dx, phase] of [[-8, 0], [12, Math.PI]]) {
    ctx.beginPath();
    ctx.moveTo(x + dx, y + 38);
    ctx.lineTo(x + dx + Math.sin(age * 13 + phase) * 9, y + 56);
    ctx.stroke();
  }
}
