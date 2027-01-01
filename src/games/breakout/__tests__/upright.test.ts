// A phone held upright gets a taller canvas, and the court is drawn taller to
// fill it. It must be the same game: the same wall, ball and flight time, the
// same score and coins, turning the phone mid-run keeps the run, and
// everything upright can be read.

import { definition } from '../definition';
import { HUD_BAND, PADDLE_Y, VIEW_H } from '../constants';
import {
  COURT_H,
  courtToCanvas,
  MAX_STRETCH,
  TALL_HUD_H,
  tallCourt,
  THUMB_ROOM,
} from '../systems/upright';
import { boot, press, run, seedRandom, serve, type Rig } from '../testing/rig';
import { playBot, type BotResult } from '../testing/bot';

jest.mock('../systems/device', () => ({
  isSmallScreen: () => true,
  isTouchScreen: () => true,
}));

/**
 * A 320px phone shows the 800-wide canvas at 0.4, the smallest there is:
 * 11 css px is 28 units.
 */
const TEXT = 28;
/** The canvas heights the shell hands the phones measured, and the limits. */
const HEIGHTS = [1200, 1240, 1420, 1580, 1650];

function at(height: number): Rig {
  const r = boot();
  r.h.game.resize?.(800, height);
  return r;
}

/** Every font size set while drawing one frame. */
function lettering(r: Rig): number[] {
  const sizes: number[] = [];
  Object.defineProperty(r.h.ctx, 'font', {
    configurable: true,
    set: (font: string) => sizes.push(Number(/([\d.]+)px/.exec(font)?.[1])),
    get: () => '',
  });
  r.h.game.render(r.h.ctx);
  return sizes;
}

afterEach(() => jest.restoreAllMocks());

describe('the upright court', () => {
  it('is asked for by the definition', () => {
    expect(definition.upright).toBe(true);
  });

  it.each(HEIGHTS)(
    'stacks readouts, court and thumb room on a %i tall canvas',
    height => {
      const t = tallCourt(height);
      expect(t.hudY).toBeGreaterThanOrEqual(0);
      expect(t.hudY + TALL_HUD_H).toBeLessThanOrEqual(t.courtY);
      // The court is only drawn taller, by one factor from top to bottom:
      // never squashed, never past the limit, and all of it on the canvas.
      expect(t.stretch).toBeGreaterThanOrEqual(1);
      expect(t.stretch).toBeLessThanOrEqual(MAX_STRETCH);
      expect(courtToCanvas(t, HUD_BAND)).toBeCloseTo(t.courtY, 6);
      expect(t.thumbY - t.courtY).toBe(Math.round(COURT_H * t.stretch));
      expect(t.thumbY).toBeLessThan(height);
      // It fills the phone: under a fifth of the screen is left to the
      // readouts above it.
      expect(t.courtY).toBeLessThan(height * 0.2);
      expect(t.thumbY - t.courtY).toBeGreaterThan(height * 0.6);
      // At least 120 css px under the paddle on the narrowest phone.
      expect(height - courtToCanvas(t, PADDLE_Y)).toBeGreaterThanOrEqual(
        THUMB_ROOM
      );
      expect(THUMB_ROOM).toBe(300);
    }
  );

  it('letters everything at 11 css px or more', () => {
    seedRandom(2);
    const r = at(1200);
    run(r, 0.5);
    const card = lettering(r);
    serve(r);
    r.g.powers.widen = 5;
    r.g.powers.slow = 5;
    r.g.powers.blast = true;
    r.g.particles.clear();
    const playing = lettering(r);
    r.g.balls.forEach(b => {
      b.y = VIEW_H + 50;
      b.vy = 300;
    });
    run(r, 0.4);
    r.g.particles.clear();
    const banner = lettering(r);
    for (const sizes of [card, playing, banner]) {
      expect(sizes.length).toBeGreaterThan(6);
      expect(Math.min(...sizes)).toBeGreaterThanOrEqual(TEXT);
    }
  });

  it('letters the shrunk end of a match at 42 or more', () => {
    seedRandom(1);
    const r = at(1240);
    serve(r);
    for (let i = 0; i < 120 * 60 && !r.h.game.isGameOver?.(); i++) {
      r.h.game.update(1 / 60);
    }
    expect(r.h.game.isGameOver?.()).toBe(true);
    const sizes = lettering(r);
    expect(sizes.length).toBeGreaterThan(1);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(42);
  });
});

describe('the same game on either court', () => {
  /** Three minutes of the bot, turning the phone over at each minute. */
  function match(seed: number, heights: number[]): BotResult[] {
    seedRandom(seed);
    const r = boot();
    const parts = heights.map(height => {
      r.h.game.resize?.(800, height);
      return playBot(r, 60, 0.1);
    });
    jest.restoreAllMocks();
    return parts;
  }

  it.each([1, 4])(
    'pays the same match the same on every height (seed %i)',
    seed => {
      const flat = match(seed, [600, 600, 600]);
      expect(flat[0].bricks).toBeGreaterThan(10);
      expect(match(seed, [1200, 1200, 1200])).toEqual(flat);
      expect(match(seed, [1580, 1580, 1580])).toEqual(flat);
      // Turned mid-run, twice.
      expect(match(seed, [1420, 600, 1580])).toEqual(flat);
    }
  );

  it('follows a thumb under the court and serves on its tap', () => {
    const paddle = (height: number) => {
      seedRandom(5);
      const r = at(height);
      run(r, 0.2);
      // A drag along the foot of the canvas.
      for (let i = 0; i <= 20; i++) {
        r.touches.splice(0, 1, { id: 1, x: 300 + i * 15, y: height - 80 });
        r.h.game.update(1 / 60);
      }
      run(r, 0.3);
      r.touches.length = 0;
      run(r, 0.1);
      expect(r.g.gameState).toBe('ready');
      const x = r.g.paddle.cx;
      r.touches.push({ id: 2, x: 120, y: height - 80 });
      run(r, 0.1);
      r.touches.length = 0;
      run(r, 0.1);
      expect(r.g.gameState).toBe('playing');
      jest.restoreAllMocks();
      return x;
    };
    const flat = paddle(600);
    expect(flat).toBeCloseTo(600, 0);
    expect(paddle(1580)).toBe(flat);
  });

  it('turns mid-flight without touching the ball', () => {
    seedRandom(8);
    const r = boot();
    serve(r);
    run(r, 1);
    const before = r.g.balls.map(b => [b.x, b.y, b.vx, b.vy]);
    r.h.game.resize?.(800, 1580);
    r.h.game.render(r.h.ctx);
    r.h.game.resize?.(800, 600);
    expect(r.g.balls.map(b => [b.x, b.y, b.vx, b.vy])).toEqual(before);
    press(r, 'ArrowLeft');
    expect(r.g.gameState).toBe('playing');
  });
});
