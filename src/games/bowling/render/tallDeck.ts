// The controls of an upright phone, in the deck under the lane: a pair of
// arrows each for stance, aim and hook, the swing meter lying flat, and the
// ball and BOWL side by side. Every target is 44 CSS px or more at 320 px wide.

import { monoFont } from '@/games/shared/hud/canvasUi';
import { BALLS } from '../content/balls';
import { boardOf } from '../logic/boards';
import { mph, releaseSpeed } from '../logic/physics';
import { arrow, heading, INK, INK_DIM, plate, text } from '../ui/paint';
import { paintBall } from './ball';
import type { Ctx } from './camera';
import { hookLabel, SWEET, WILD, type Setting, type SetupView } from './hud';

function meter(ctx: Ctx, view: SetupView, y: number): void {
  const x = 16;
  const w = 590;
  const at = (p: number) => x + w * p;
  plate(ctx, x - 6, y - 6, w + 12, 52, 'rgba(36,17,9,0.94)', '#e8a93c', 10);
  ctx.fillStyle = '#4a2413';
  ctx.fillRect(x, y, w, 40);
  ctx.fillStyle = 'rgba(127,224,201,0.35)';
  ctx.fillRect(at(SWEET[0]), y, at(SWEET[1]) - at(SWEET[0]), 40);
  // The wild end is striped as well as red.
  ctx.fillStyle = 'rgba(248,113,113,0.55)';
  ctx.fillRect(at(WILD), y, x + w - at(WILD), 40);
  ctx.fillStyle = 'rgba(30,8,4,0.6)';
  for (let sx = at(WILD) + 3; sx < x + w; sx += 10) ctx.fillRect(sx, y, 4, 40);
  if (view.meter !== null) {
    ctx.fillStyle = '#ffd27a';
    ctx.fillRect(x, y + 10, w * view.meter, 20);
    ctx.fillStyle = INK;
    ctx.fillRect(at(view.meter) - 4, y - 8, 8, 56);
  } else if (view.lastPower !== null) {
    ctx.fillStyle = 'rgba(253,241,212,0.75)';
    ctx.fillRect(at(view.lastPower) - 2, y - 2, 5, 44);
  }
  const power = view.meter ?? view.lastPower;
  plate(ctx, 624, y - 6, 160, 52, 'rgba(36,17,9,0.94)');
  ctx.font = monoFont(30, 800);
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(power === null ? 'POWER' : `${mph(releaseSpeed(power, view.ball)).toFixed(1)} mph`, 704, y + 21, 148);
  ctx.textBaseline = 'alphabetic';
}

export function drawTallSetup(ctx: Ctx, view: SetupView, deck: number): void {
  ctx.fillStyle = 'rgba(30,14,7,0.96)';
  ctx.fillRect(0, deck, 800, 900);
  ctx.fillStyle = '#e8a93c';
  ctx.fillRect(0, deck, 800, 4);
  const groups: Array<[Setting, string, string]> = [
    ['stand', 'STAND', String(boardOf(view.stance))],
    ['aim', 'AIM', String(boardOf(view.target))],
    ['spin', 'HOOK', hookLabel(view.hook)],
  ];
  for (const [id, label, value] of groups) {
    const minus = view.buttons.find(b => b.id === `${id}-`)!;
    const plus = view.buttons.find(b => b.id === `${id}+`)!;
    const active = view.selected === id;
    if (active) plate(ctx, minus.x - 2, deck + 8, plus.x + plus.w - minus.x + 4, 38, '#e8a93c', '#ffd27a', 10);
    text(ctx, `${label} ${value}`, (minus.x + plus.x + plus.w) / 2, deck + 28, 29, active ? '#2a140c' : INK, 'center', 240);
    for (const [b, dir] of [[minus, -1], [plus, 1]] as const) {
      plate(ctx, b.x, b.y, b.w, b.h, active ? '#a93a1f' : '#7a2a17', '#e8a93c', 14);
      arrow(ctx, b.x + b.w / 2, b.y + b.h / 2, dir, 26);
    }
  }
  meter(ctx, view, deck + 168);

  const ball = view.buttons.find(b => b.id === 'ball')!;
  plate(ctx, ball.x, ball.y, ball.w, ball.h, 'rgba(36,17,9,0.94)');
  paintBall(ctx, view.ball, ball.x + 70, ball.y + ball.h / 2, 46, 0.5, [0.8, 0.5, 0.33]);
  text(ctx, BALLS[view.ball].name, ball.x + 134, ball.y + 52, 30, INK, 'left', ball.w - 146);
  text(ctx, 'Tap to swap', ball.x + 134, ball.y + 94, 28, INK_DIM, 'left', ball.w - 146);

  const bowl = view.buttons.find(b => b.id === 'bowl')!;
  const live = view.meter !== null;
  plate(ctx, bowl.x, bowl.y, bowl.w, bowl.h, live ? '#e0662a' : '#b8361f', INK, 30);
  heading(ctx, live ? 'THROW' : 'BOWL', bowl.x + bowl.w / 2, bowl.y + 58, 60);
  text(ctx, live ? 'tap or lift' : 'press', bowl.x + bowl.w / 2, bowl.y + 112, 28, INK);
}
