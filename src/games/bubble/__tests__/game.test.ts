// The whole game through its own loop, aimed and fired with the mouse.

import { ACHIEVEMENTS } from '@/data/Achievements';
import { initGame, step, type Harness } from '@/games/shared/gameTestHarness';
import { BubblePopGame } from '../BubblePopGame';
import { LEVELS } from '../content/levels';
import { LAUNCH_X, LAUNCH_Y } from '../core/geometry';
import type { BubbleRun } from '../core/run';
import { definition } from '../definition';
import { bestMove, SKILLS } from '../testing/bot';

type Peek = { run: BubbleRun; screen: 'map' | 'play' };
const peek = (h: Harness) => h.game as unknown as Peek;

function mouse(h: Harness) {
  const state = { x: 0, y: 0, down: false, key: '' };
  const input = jest.mocked(h.services.input);
  input.getMousePosition.mockImplementation(() => ({
    x: state.x,
    y: state.y,
  }));
  input.isMousePressed.mockImplementation(
    (button = 0) => button === 0 && state.down
  );
  input.isKeyPressed.mockImplementation(code => code === state.key);
  return {
    key(code: string) {
      state.key = code;
      step(h, 1);
      state.key = '';
      step(h, 1);
    },
    shoot(angle: number) {
      state.x = LAUNCH_X + Math.cos(angle) * 190;
      state.y = LAUNCH_Y + Math.sin(angle) * 190;
      step(h, 1);
      state.down = true;
      step(h, 1);
      state.down = false;
      step(h, 1);
    },
  };
}

/** Let the shot fly, pop and reload. */
function settle(h: Harness): void {
  for (let i = 0; i < 600; i++) {
    const { phase } = peek(h).run;
    if (phase === 'aim' || h.game.isGameOver?.()) return;
    step(h, 1, 1 / 30);
  }
}

const result = (h: Harness) =>
  h.game.getScore?.() as unknown as Record<string, number>;

beforeEach(() => localStorage.clear());

it('can be played from the first tank through the twelfth', () => {
  const h = initGame(new BubblePopGame());
  const hand = mouse(h);
  step(h, 2);
  let shots = 0;
  while (peek(h).run.levelIndex < LEVELS.length && shots < 600) {
    settle(h);
    expect(h.game.isGameOver?.()).toBe(false);
    const { run } = peek(h);
    const move = bestMove(run, SKILLS.good);
    if (move.swap) hand.key('ArrowDown');
    // A hand is never exact: nudge each shot by about half a degree.
    hand.shoot(move.angle + (shots % 3 ? 0.008 : -0.008));
    shots++;
    settle(h);
  }
  expect(peek(h).run.levelIndex).toBe(LEVELS.length);
  expect(result(h)).toMatchObject({ perfect_clears: LEVELS.length });
  expect(result(h).score).toBeLessThan(definition.scoring!.maxScore);

  // Progress is kept: the next run opens on the map.
  h.game.finishRun?.();
  h.game.restart?.();
  step(h, 3);
  expect(peek(h).screen).toBe('map');
  expect(result(h)).toMatchObject({ score: 0, perfect_clears: 0 });
  hand.key('Space');
  expect(peek(h).screen).toBe('play');
});

it('ends when the press wins, once', () => {
  const h = initGame(new BubblePopGame());
  const hand = mouse(h);
  step(h, 2);
  for (let i = 0; i < 300 && !h.game.isGameOver?.(); i++) {
    hand.shoot(-Math.PI / 2 + (i % 2 ? 0.02 : -0.02));
    settle(h);
  }
  expect(h.game.isGameOver?.()).toBe(true);
  step(h, 5);
  expect(h.services.analytics.trackGameEnd).toHaveBeenCalledTimes(1);
});

it('ignores a press still held from the Start button', () => {
  const h = initGame(new BubblePopGame());
  jest
    .mocked(h.services.input.isKeyPressed)
    .mockImplementation(code => code === 'Space');
  step(h, 30);
  expect(peek(h).run.stats.shots).toBe(0);
});

it('drops a half-aimed shot when the game is paused', () => {
  const h = initGame(new BubblePopGame());
  const input = jest.mocked(h.services.input);
  step(h, 2);
  input.getMousePosition.mockReturnValue({ x: 300, y: 300 });
  input.isMousePressed.mockImplementation((button = 0) => button === 0);
  step(h, 2);
  h.game.pause?.();
  input.isMousePressed.mockReturnValue(false);
  h.game.resume?.();
  step(h, 3);
  expect(peek(h).run.stats.shots + Number(!!peek(h).run.flight)).toBe(0);
});

it('sends every metric its achievements name', () => {
  const h = initGame(new BubblePopGame());
  const sent = Object.keys(result(h));
  const mine = ACHIEVEMENTS.filter(a => a.id.startsWith('bubble_'));
  expect(mine.length).toBeGreaterThan(10);
  for (const { requirement } of mine) expect(sent).toContain(requirement.type);
});
