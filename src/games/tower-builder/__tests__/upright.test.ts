// The upright cabinet: the same crane and tower, on a taller picture.

import { createRng } from '@/games/shared/fx/juice';
import { initGame, step, type Harness } from '@/games/shared/gameTestHarness';
import * as C from '../core/constants';
import type { TowerRun } from '../core/run';
import { definition } from '../definition';
import { HOLD_RECT } from '../render/hud';
import { tallLayout, type Tall } from '../render/tall';
import { createBot, SKILLS } from '../testing/bot';
import { TowerBuilderGame } from '../TowerBuilderGame';

/** Canvas heights the shell hands out to upright phones, shortest to tallest. */
const HEIGHTS = [1200, 1240, 1260, 1540, 1580, 1620, 1650];

const random = Math.random;
beforeEach(() => localStorage.clear());
afterEach(() => {
  Math.random = random;
});

const boot = (height: number, seed = 5) => {
  Math.random = createRng(seed);
  const h = initGame(new TowerBuilderGame());
  h.game.resize?.(800, height);
  const mouse = { x: 400, y: 300, down: false };
  const input = jest.mocked(h.services.input);
  input.getMousePosition.mockImplementation(() => ({ x: mouse.x, y: mouse.y }));
  input.isMousePressed.mockImplementation(
    (button = 0) => button === 0 && mouse.down
  );
  step(h, 2);
  const tall = () => (h.game as unknown as { tall: Tall | null }).tall;
  const run = () => (h.game as unknown as { run: TowerRun }).run;
  const click = (x: number, y: number) => {
    Object.assign(mouse, { x, y, down: true });
    step(h, 1);
    mouse.down = false;
    step(h, 1);
  };
  return { h, mouse, tall, run, click };
};

/** A bot's game, pressing on the picture wherever the layout is up. */
function play(b: ReturnType<typeof boot>, floors: number): void {
  const press = createBot(SKILLS.expert, 3);
  for (let i = 0; i < 20_000 && !b.h.game.isGameOver?.(); i++) {
    if (b.mouse.down) b.mouse.down = false;
    else if (b.run().phase === 'swing' && b.run().placed < floors) {
      b.mouse.down = press(b.run(), 1 / 60);
    }
    // Every step draws into a mock that keeps all its calls, so draw seldom.
    b.h.game.update?.(1 / 60);
    if (i % 60 === 0) b.h.game.render?.(b.h.ctx);
    if (b.run().placed >= floors) return;
  }
}

const snapshot = (h: Harness) => {
  const run = (h.game as unknown as { run: TowerRun }).run;
  const { floors, current, next, held, score, pickups, placed, cam } = run;
  return JSON.stringify({
    floors,
    current,
    next,
    held,
    score,
    pickups,
    placed,
    cam,
    trolley: run.trolleyX,
  });
};

it('asks the shell for a tall canvas', () => {
  expect(definition.upright).toBe(true);
});

it('keeps the cards on the sheet and thumb-sized at every height', () => {
  for (const height of HEIGHTS) {
    const { hold, job, next, dy } = tallLayout(height);
    for (const card of [hold, job, next]) {
      expect(card.x).toBeGreaterThanOrEqual(0);
      expect(card.x + card.w).toBeLessThanOrEqual(800);
      expect(card.y + card.h).toBeLessThanOrEqual(height);
      // 110 canvas units are 44 css px on a 320 wide phone.
      expect(Math.min(card.w, card.h)).toBeGreaterThanOrEqual(110);
      // The street, a floor and the crowd stay above the cards.
      expect(card.y).toBeGreaterThan(C.GROUND_Y + dy + 40);
    }
    // More sky above the crane than the 4:3 frame has, and room for the tags.
    expect(dy).toBeGreaterThanOrEqual(250);
  }
});

it('plays the same run on both layouts', () => {
  const wide = boot(600);
  play(wide, 14);
  // The job carries over between runs; both must start from the same one.
  localStorage.clear();
  const upright = boot(1580);
  play(upright, 14);
  expect(upright.tall()).not.toBeNull();
  expect(upright.run().placed).toBeGreaterThanOrEqual(10);
  expect(snapshot(upright.h)).toBe(snapshot(wide.h));
});

it('keeps the run when the phone turns', () => {
  const b = boot(1580);
  play(b, 6);
  const before = snapshot(b.h);
  b.h.game.resize?.(800, 600);
  expect(b.tall()).toBeNull();
  expect(snapshot(b.h)).toBe(before);
  b.h.game.resize?.(800, 1240);
  expect(b.tall()?.height).toBe(1240);
  expect(snapshot(b.h)).toBe(before);
});

it('holds on a tap on the card and drops on a tap anywhere else', () => {
  for (const height of [600, 1200, 1650]) {
    const b = boot(height);
    const hold = b.tall()?.hold ?? HOLD_RECT;
    b.click(hold.x + hold.w / 2, hold.y + hold.h / 2);
    expect(b.run().held).toBe('brick');
    expect(b.run().phase).toBe('swing');
    b.click(400, height / 2);
    expect(b.run().phase).not.toBe('swing');
  }
});
