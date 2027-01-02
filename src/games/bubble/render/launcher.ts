// The wand and its dish, the lightning bolt and the card between tanks.

import { blink, idleTime, mark } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { isColor, type Special } from '../core/board';
import { cellX, LAUNCH_X, LAUNCH_Y, R } from '../core/geometry';
import type { BubbleRun } from '../core/run';
import type { BubbleArt } from './bubbles';
import { plaque, starShape, text, type Ctx } from './kit';
import type { Scene } from './scene';

export const SPECIAL_INFO: Record<Special, { name: string; rule: string }> = {
  bomb: { name: 'BOMB', rule: 'blasts two rings' },
  rainbow: { name: 'PRISM', rule: 'pops the colour it hits' },
  lightning: { name: 'ZAP', rule: 'clears the row' },
  freeze: { name: 'FROST', rule: 'holds the press' },
  star: { name: 'NOVA', rule: 'fires six rays' },
};

export interface LauncherState {
  run: BubbleRun;
  angle: number;
  /** Recoil after a shot, 1 falling to 0. */
  kick: number;
  /** Seconds since the last swap. */
  swapAge: number;
  time: number;
  coarse: boolean;
  /** False once the run is over: nothing here answers any more. */
  live: boolean;
  /** Where the next shot waits. */
  dish: { x: number; y: number; r: number };
  /** The upright tank writes over the water above the line. */
  upright: boolean;
  /** Whether the how-to words are still wanted. */
  hint: boolean;
}

/** Two short lines to the right of the wand, or one over the upright tank. */
function caption(
  ctx: Ctx,
  first: string,
  second: string,
  upright: string | null
): void {
  if (upright) {
    text(ctx, upright, 400, UPRIGHT_LINE, {
      size: 21,
      color: '#ffffff',
      align: 'center',
      outline: true,
    });
    return;
  }
  for (const [line, y] of [
    [first, 551],
    [second, 574],
  ] as const) {
    text(ctx, line, 448, y, { size: 20, color: '#ffffff', outline: true });
  }
}

/** Baseline of the upright tank's caption, just above the line. */
const UPRIGHT_LINE = 470;

export function drawLauncher(
  ctx: Ctx,
  art: BubbleArt,
  scene: Scene,
  state: LauncherState
): void {
  const { run, angle, kick, swapAge, time, coarse, live, dish, upright } =
    state;
  const { hint } = state;
  scene.drawDish(ctx, dish);
  scene.drawWand(ctx, angle, kick);
  const slide = Math.min(1, swapAge / 0.16);
  const lerp = (a: number, b: number) => a + (b - a) * slide;
  const ready = run.phase === 'aim' || run.phase === 'load';
  // The upright dish is roomier and carries its own name.
  const waiting = upright ? dish.y - 8 : dish.y;
  if (ready) {
    art.draw(
      ctx,
      run.current,
      lerp(dish.x, LAUNCH_X),
      lerp(waiting, LAUNCH_Y),
      { shimmer: idleTime(time), strong: true }
    );
    const at = [lerp(dish.x, LAUNCH_X), lerp(waiting, LAUNCH_Y)] as const;
    mark(ctx, 'player', at[0], at[1], R + 7);
  }
  art.draw(ctx, run.next, lerp(LAUNCH_X, dish.x), lerp(LAUNCH_Y, waiting), {
    scaleX: 0.86,
    scaleY: 0.86,
  });
  if (!live) return;
  if (upright) {
    text(ctx, 'SWAP', dish.x, dish.y + dish.r - 9, {
      size: 20,
      color: '#ffffff',
      align: 'center',
      outline: true,
    });
  } else {
    text(ctx, 'SWAP', dish.x - 40, dish.y + 6, {
      size: 20,
      color: '#ffffff',
      align: 'right',
      outline: true,
    });
  }
  if (!ready) return;
  if (!isColor(run.current)) {
    const info = SPECIAL_INFO[run.current];
    if (upright) {
      text(ctx, `${info.name}: ${info.rule}`, 400, UPRIGHT_LINE, {
        size: 21,
        color: '#ffe2a0',
        align: 'center',
        outline: true,
      });
      return;
    }
    text(ctx, info.name, 448, 551, {
      size: 22,
      color: '#ffe2a0',
      display: true,
      outline: true,
    });
    text(ctx, info.rule, 448, 574, {
      size: 20,
      color: '#ffffff',
      outline: true,
    });
  } else if (hint && run.levelIndex === 0 && run.stats.shots === 0) {
    const first = coarse ? 'Drag to aim' : 'Click or Space';
    const second = coarse ? 'lift to fire' : 'to fire';
    caption(ctx, first, second, upright ? `${first}, ${second}` : null);
  } else if (hint && run.levelIndex === 0 && run.stats.shots === 1) {
    caption(
      ctx,
      'Match three',
      'to pop them',
      upright ? 'Match three to pop them' : null
    );
  }
}

export function drawBolt(ctx: Ctx, y: number, life: number): void {
  ctx.save();
  // With flashes off the row keeps a thin steady trace, no white core.
  const { flashes } = getPlayerSettings();
  ctx.globalAlpha = blink(Math.min(1, life * 5), 0.8);
  for (const [width, color] of [
    [flashes ? 10 : 4, '#ffc21c'],
    [flashes ? 3 : 0, '#ffffff'],
  ] as const) {
    if (!width) continue;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(cellX(0, 0) - 22, y);
    for (let x = cellX(0, 0), i = 0; x < 660; x += 30, i++) {
      ctx.lineTo(x, y + (i % 2 ? 9 : -9));
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** `age` is seconds since the tank emptied; the stars land one by one. */
export function drawClearCard(
  ctx: Ctx,
  result: { stars: number; bonus: number; shots: number },
  age: number
): void {
  const calm = getPlayerSettings().reducedMotion;
  const rise = calm ? 1 : Math.min(1, age / 0.25);
  ctx.save();
  ctx.globalAlpha = rise;
  ctx.translate(0, (1 - rise) * 30);
  plaque(ctx, 230, 150, 340, 196);
  text(ctx, 'TANK CLEAR', 400, 194, {
    size: 30,
    align: 'center',
    display: true,
    weight: 900,
  });
  for (let i = 0; i < 3; i++) {
    const at = 0.45 + i * 0.3;
    const got = i < result.stars && age >= at;
    const pop = got && !calm ? 1 + Math.max(0, 0.2 - (age - at)) * 2 : 1;
    starShape(ctx, 318 + i * 82, 246, 30 * pop, got);
  }
  text(ctx, `${result.shots} shots`, 400, 302, { size: 20, align: 'center' });
  text(ctx, `bonus +${result.bonus}`, 400, 330, {
    size: 20,
    color: '#1557b8',
    align: 'center',
  });
  ctx.restore();
}
