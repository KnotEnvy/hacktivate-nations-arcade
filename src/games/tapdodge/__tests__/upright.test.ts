// The upright cabinet: the same highway and the same clock, drawn taller.

import { initGame, step, type Harness } from '@/games/shared/gameTestHarness';
import type { Coin } from '../entities/Coin';
import type { Obstacle } from '../entities/Obstacle';
import { SHIP_HITBOX, type Player } from '../entities/Player';
import { definition } from '../definition';
import { TapDodgeGame } from '../TapDodgeGame';
import {
  LANES,
  SHIP_Y,
  SPAWN_Y,
  laneCenter,
  mulberry32,
} from '../systems/layout';
import {
  SCALE,
  TALL_DECK,
  TALL_GANTRY,
  THUMB,
  toRoadX,
  toScreen,
  uprightFor,
  type Upright,
} from '../systems/upright';

/** Canvas heights the shell hands out to upright phones, shortest to tallest. */
const HEIGHTS = [1200, 1240, 1260, 1540, 1580, 1620, 1650];
const SHIP_TOP = SHIP_Y - SHIP_HITBOX / 2;

const random = Math.random;
beforeEach(() => localStorage.clear());
afterEach(() => {
  Math.random = random;
});

interface Internals {
  gameState: string;
  lives: number;
  runTime: number;
  score: number;
  pickups: number;
  player: Player;
  obstacles: Obstacle[];
  coins: Coin[];
  upright: Upright | null;
}

function boot(height: number, seed = 11) {
  Math.random = mulberry32(seed);
  localStorage.clear();
  const h = initGame(new TapDodgeGame());
  h.game.resize?.(800, height);
  const g = h.game as unknown as Internals;
  const keys = new Set<string>();
  const finger = { x: 400, y: height - 100, down: false };
  const input = jest.mocked(h.services.input);
  input.isKeyPressed.mockImplementation(code => keys.has(code));
  input.getMousePosition.mockImplementation(() => ({
    x: finger.x,
    y: finger.y,
  }));
  input.isMousePressed.mockImplementation(
    (button = 0) => button === 0 && finger.down
  );
  step(h, 20);
  keys.add('Space');
  step(h, 1);
  keys.clear();
  step(h, 1);
  expect(g.gameState).toBe('play');
  return { h, g, keys, finger };
}

/** Where the finger has to be to point at a lane. */
const fingerOver = (up: Upright | null, lane: number) =>
  up ? laneCenter(lane) * SCALE + up.dx : laneCenter(lane);

/** Hop, jump and drag to a fixed script, on whichever picture is up. */
function fly(b: ReturnType<typeof boot>, from: number, to: number): void {
  for (let i = from; i < to; i++) {
    b.keys.clear();
    if (i % 47 === 0) b.keys.add(i % 94 ? 'ArrowLeft' : 'ArrowRight');
    if (i % 131 === 60) b.keys.add('ArrowUp');
    const dragging = i % 200 >= 100 && i % 200 < 130;
    b.finger.down = dragging;
    if (dragging) {
      const lane = i % 200 < 110 ? 2 : Math.floor(i / 200) % LANES;
      b.finger.x = fingerOver(b.g.upright, lane);
    }
    b.h.game.update?.(1 / 60);
    if (i % 60 === 0) b.h.game.render?.(b.h.ctx);
  }
}

const snapshot = ({ g }: { g: Internals; h: Harness }) =>
  JSON.stringify({
    runTime: g.runTime,
    score: g.score,
    pickups: g.pickups,
    lives: g.lives,
    ship: [g.player.lane, g.player.x, g.player.dodge],
    road: g.obstacles.map(o => [o.kind, o.lane, o.x, o.y]),
    coins: g.coins.map(c => [c.x, c.y]),
  });

it('asks the shell for a tall canvas', () => {
  expect(definition.upright).toBe(true);
  expect(uprightFor(600)).toBeNull();
});

it.each(HEIGHTS)('fills a canvas %i tall', height => {
  const up = uprightFor(height)!;
  // The ship leaves room for a thumb over the deck: 80 css px at 320 wide.
  const ship = toScreen(up, laneCenter(2), SHIP_Y).y;
  expect(ship).toBeCloseTo(height - THUMB);
  expect(height - TALL_DECK - ship).toBeGreaterThanOrEqual(200);
  // Rows emerge from under the sign and close on the ship from there.
  expect(toScreen(up, 400, SPAWN_Y).y).toBeCloseTo(TALL_GANTRY);
  expect(up.stretch).toBeGreaterThan(0);
  // The road all but fills the width, in lanes well over a thumb wide.
  expect(toScreen(up, 100, SHIP_Y).x).toBeLessThan(30);
  expect(toScreen(up, 700, SHIP_Y).x).toBeGreaterThan(770);
  for (let lane = 0; lane < LANES; lane++) {
    expect(toRoadX(up, fingerOver(up, lane))).toBeCloseTo(laneCenter(lane));
  }
});

it('shows a hazard touching the ship in the frame it does', () => {
  const up = uprightFor(1580)!;
  // At the contact point the plain scale applies: no stretch left.
  const contact = toScreen(up, 400, SHIP_TOP).y;
  expect(contact).toBeCloseTo(SHIP_TOP * SCALE + up.dy);
  // And the road ahead is drawn in order, nearer always lower.
  let last = -Infinity;
  for (let y = SPAWN_Y; y <= SHIP_Y + 60; y += 7) {
    const at = toScreen(up, 400, y).y;
    expect(at).toBeGreaterThan(last);
    last = at;
  }
});

it.each([1200, 1580, 1650])('plays the same run at %i as at 600', height => {
  const wide = boot(600);
  fly(wide, 0, 1500);
  const upright = boot(height);
  expect(upright.g.upright).not.toBeNull();
  fly(upright, 0, 1500);
  expect(upright.g.runTime).toBeGreaterThan(5);
  expect(snapshot(upright)).toBe(snapshot(wide));
});

it('keeps the run when the phone turns', () => {
  const straight = boot(600);
  fly(straight, 0, 900);
  const turned = boot(1580);
  fly(turned, 0, 300);
  const before = snapshot(turned);
  turned.h.game.resize?.(800, 600);
  expect(turned.g.upright).toBeNull();
  expect(snapshot(turned)).toBe(before);
  fly(turned, 300, 600);
  turned.h.game.resize?.(800, 1260);
  expect(turned.g.upright?.height).toBe(1260);
  fly(turned, 600, 900);
  expect(snapshot(turned)).toBe(snapshot(straight));
});

it('draws the ready card, the road, the report and the ended frame', () => {
  const b = boot(1580);
  fly(b, 0, 200);
  b.g.lives = 1;
  (b.h.game as unknown as { takeHit(): void }).takeHit();
  b.g.player.invuln = 0;
  for (let i = 0; i < 700 && !b.h.game.isGameOver?.(); i++) step(b.h, 1);
  b.h.game.render?.(b.h.ctx);
  expect(b.h.ctx.fillText).toHaveBeenCalledWith(
    'RUN REPORT',
    expect.any(Number),
    expect.any(Number)
  );
});

it.each([600, 1200, 1650])(
  'steers to the lane under the finger at %i',
  height => {
    const b = boot(height);
    for (const lane of [0, 4, 1, 3]) {
      b.finger.x = fingerOver(b.g.upright, 2);
      b.finger.down = true;
      step(b.h, 2);
      b.finger.x = fingerOver(b.g.upright, lane);
      step(b.h, 2);
      expect(b.g.player.lane).toBe(lane);
      b.finger.down = false;
      step(b.h, 2);
      expect(b.g.player.lane).toBe(lane);
    }
  }
);
