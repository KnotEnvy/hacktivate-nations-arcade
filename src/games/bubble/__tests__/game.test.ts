// The whole game through its own loop, aimed and fired with the mouse.

import { ACHIEVEMENTS } from '@/data/Achievements';
import { createRng } from '@/games/shared/fx/juice';
import { initGame, step } from '@/games/shared/gameTestHarness';
import { BubblePopGame } from '../BubblePopGame';
import { bestMove, SKILLS } from '../testing/bot';
import { mouse, peek, result, settle } from '../testing/hand';

beforeEach(() => localStorage.clear());

it('clears a tank through the real loop and keeps the progress', () => {
  jest.spyOn(Math, 'random').mockImplementation(createRng(8));
  const h = initGame(new BubblePopGame());
  const hand = mouse(h);
  step(h, 2);
  for (let shots = 0; peek(h).run.levelIndex === 0 && shots < 60; shots++) {
    settle(h);
    const move = bestMove(peek(h).run, SKILLS.average);
    if (move.swap) hand.key('ArrowDown');
    hand.shoot(move.angle + 0.006);
    settle(h);
  }
  expect(peek(h).run.levelIndex).toBe(1);
  expect(result(h)).toMatchObject({ perfect_clears: 1 });

  // Progress is kept: the next run opens on the map.
  h.game.finishRun?.();
  h.game.restart?.();
  step(h, 3);
  expect(peek(h).screen).toBe('map');
  expect(result(h)).toMatchObject({ score: 0, perfect_clears: 0 });
  hand.key('Space');
  expect(peek(h).screen).toBe('play');
  expect(peek(h).run.levelIndex).toBe(1);
  jest.restoreAllMocks();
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
