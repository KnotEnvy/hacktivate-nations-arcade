// An upright phone gets taller rows, and nothing else: the same pond, the same
// speeds and reach, and a run that carries on when the phone turns.

import { initGame, step, type Harness } from '@/games/shared/gameTestHarness';
import { HEIGHT, HUD_H, ROW_Y, START_ROW } from '../content/layout';
import { definition } from '../definition';
import { FrogHopGame } from '../FrogHopGame';
import { Effects } from '../render/effects';
import { drawBanner, drawCleared, drawDeck, drawFarewell, drawHint, drawHud } from '../render/hud';
import { DECK_MIN, MAX_ROW_STRETCH, TALL_HUD, viewFor } from '../render/view';
import { Crossing } from '../sim/crossing';

/** Every canvas height the shell hands a game with no touch pad. */
const TALL = Array.from({ length: 46 }, (_, i) => 1200 + i * 10);

describe('the tall view', () => {
  it('is asked for', () => {
    expect(definition.upright).toBe(true);
  });

  it('leaves the 4:3 picture as it was', () => {
    const view = viewFor(HEIGHT);
    expect(view).toMatchObject({ tall: false, k: 1, s: 1, girth: 1 });
    expect(view.y(321)).toBe(321);
    expect(view.fieldY(321)).toBe(321);
  });

  it('spreads the rows between the sign and the near bank', () => {
    for (const height of TALL) {
      const view = viewFor(height);
      expect(view.y(HUD_H)).toBe(TALL_HUD);
      expect(view.y(HEIGHT)).toBeLessThanOrEqual(height - DECK_MIN + 0.001);
      expect(view.k).toBeGreaterThan(1.6);
      expect(view.k).toBeLessThanOrEqual(MAX_ROW_STRETCH);
      // Rafts and traffic never grow into the next row.
      expect(38 * view.girth).toBeLessThan((ROW_Y[2] - ROW_Y[1]) * view.k * 0.9);
      expect(view.fieldY(view.y(ROW_Y[7]))).toBeCloseTo(ROW_Y[7]);
    }
  });
});

const inside = (h: Harness) => (h.game as unknown as { sim: Crossing }).sim;

function play(height: number) {
  const h = initGame(new FrogHopGame({ seed: 12 }));
  h.game.resize?.(800, height);
  const down = new Set<string>();
  (h.services.input.isKeyPressed as jest.Mock).mockImplementation((code: string) => down.has(code));
  /** A hop every 40 frames, mostly onward, for `frames` frames. */
  const run = (frames: number, from = 0) => {
    for (let i = from; i < from + frames; i++) {
      if (i % 40 === 5) down.add(i % 200 === 45 ? 'ArrowLeft' : 'ArrowUp');
      if (i % 40 === 9) down.clear();
      step(h, 1);
    }
  };
  return { h, run };
}

const picture = (sim: Crossing) => ({
  score: sim.score,
  lives: sim.lives,
  timer: sim.timer,
  frog: [sim.frog.x, sim.frog.row, sim.frog.hopping],
  traffic: sim.vehicles.map(v => v.x),
  rafts: sim.platforms.map(p => [p.x, p.state]),
});

describe('the rules on a tall canvas', () => {
  it('are the rules of the wide one, move for move', () => {
    const wide = play(600);
    const tall = play(1580);
    wide.run(900);
    tall.run(900);
    expect(picture(inside(tall.h))).toEqual(picture(inside(wide.h)));
    expect(tall.h.game.getScore?.()).toEqual(wide.h.game.getScore?.());
    // The run did something worth comparing.
    expect(inside(wide.h).lives).toBeLessThan(3);
  });

  it('keep the run when the phone turns', () => {
    const still = play(600);
    const turned = play(1580);
    still.run(900);
    turned.run(300);
    turned.h.game.resize?.(800, 600);
    turned.h.game.render(turned.h.ctx);
    turned.run(300, 300);
    turned.h.game.resize?.(800, 1240);
    turned.h.game.render(turned.h.ctx);
    turned.run(300, 600);
    expect(picture(inside(turned.h))).toEqual(picture(inside(still.h)));
  });
});

describe('a mouse on a tall canvas', () => {
  const click = (dx: number, dy: number) => {
    const h = initGame(new FrogHopGame({ seed: 3 }));
    h.game.resize?.(800, 1580);
    const view = viewFor(1580);
    let held = false;
    let at = { x: 0, y: 0 };
    (h.services.input.getMousePosition as jest.Mock).mockImplementation(() => at);
    (h.services.input.isMousePressed as jest.Mock).mockImplementation(
      (button: number) => button === 0 && held
    );
    step(h, 2);
    // Aim at where the frog is drawn, off by so many screen units.
    at = { x: 400 + dx, y: view.y(ROW_Y[START_ROW]) + dy };
    held = true;
    step(h, 2);
    held = false;
    step(h, 12);
    return inside(h).frog;
  };

  it('hops toward where it landed on the screen', () => {
    expect(click(120, 20)).toMatchObject({ x: 444, row: START_ROW });
    expect(click(-120, -20)).toMatchObject({ x: 356, row: START_ROW });
    expect(click(0, -200)).toMatchObject({ x: 400, row: START_ROW - 1 });
  });
});

/** The sizes of everything a drawing letters. */
function lettered(draw: (ctx: CanvasRenderingContext2D) => void): number[] {
  const sizes: number[] = [];
  const h = initGame(new FrogHopGame({ seed: 1 }));
  const ctx = h.ctx;
  const spy = jest.spyOn(ctx, 'fillText').mockImplementation(() => {
    sizes.push(Number(/(\d+(\.\d+)?)px/.exec(ctx.font)![1]));
  });
  draw(ctx);
  spy.mockRestore();
  return sizes;
}

describe('lettering on a phone', () => {
  const view = viewFor(1240);
  const sim = new Crossing(() => 0.4);

  it('is at least 11 CSS px on a 320 px screen while the run is on', () => {
    sim.lastClear = { round: 1, stars: 3, bonus: 1800, extraLife: true, perfect: true };
    sim.phaseT = 3;
    const fx = new Effects();
    fx.say(400, 300, 'Close! +10', '#fff', 20);
    const sizes = lettered(ctx => {
      drawHud(ctx, sim, view);
      drawDeck(ctx, sim, view);
      drawBanner(ctx, sim, 1, view);
      drawHint(ctx, true, 3, view);
      drawCleared(ctx, sim, true, view);
      fx.drawPopups(ctx, view);
    });
    expect(sizes.length).toBeGreaterThan(10);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(28);
  });

  it('is larger still on the finished run, which the shell shrinks', () => {
    const sizes = lettered(ctx => drawFarewell(ctx, sim, 'Out of frogs', view));
    expect(sizes.length).toBeGreaterThan(8);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(42);
  });
});
