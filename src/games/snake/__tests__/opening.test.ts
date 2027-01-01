// What the first screen says is what happens, and a turn that registered can
// be seen. Drawn as on a phone.

import { SnakeGame } from '../SnakeGame';
import { BOARD_X, BOARD_Y, CELL } from '../constants';
import { drawQueuedTurns } from '../systems/Playfield';
import type { TurnQueue } from '../systems/TurnQueue';
import { initGame, step } from '@/games/shared/gameTestHarness';

jest.mock('../systems/device', () => ({
  isSmallScreen: () => true,
  isTouchScreen: () => true,
}));

function rig() {
  const h = initGame(new SnakeGame());
  const held = new Set<string>();
  (h.services.input.isKeyPressed as jest.Mock).mockImplementation(
    (code: string) => held.has(code)
  );
  const g = h.game as unknown as { gameState: string; turns: TurnQueue };
  const tap = (code: string) => {
    held.add(code);
    step(h, 1);
    held.delete(code);
    step(h, 1);
  };
  /** Every string drawn by one frame, letter-spaced tags included. */
  const words = () => {
    const fillText = h.ctx.fillText as jest.Mock;
    fillText.mockClear();
    h.game.render(h.ctx);
    return fillText.mock.calls.map(c => String(c[0])).join('');
  };
  step(h, 2);
  return { h, g, tap, words };
}

describe('the opening', () => {
  it('waits, says so, and counts nothing down on a first open', () => {
    const { h, g, words } = rig();
    step(h, 600);
    expect(g.gameState).toBe('ready');
    expect(words()).toContain('Your first swipe starts the run');
    expect(words()).not.toContain('starts by itself');
  });

  it('counts a replay down out loud', () => {
    const { h, g, words } = rig();
    h.game.restart?.();
    step(h, 2);
    expect(words()).toContain('Or it starts by itself in 2');
    expect(words()).toContain('Swipe now, or it starts in 2');
    step(h, 70);
    expect(words()).toContain('starts by itself in 1');
    step(h, 60);
    expect(g.gameState).toBe('playing');
  });

  it('does not set off the other way when the press points back over the body', () => {
    const { g, tap } = rig();
    tap('ArrowLeft');
    expect(g.gameState).toBe('ready');
    tap('ArrowUp');
    expect(g.gameState).toBe('playing');
  });
});

describe('the very first frame after Start', () => {
  // The shell passes on only presses made once the run is live, so a key
  // that is down on frame one was pressed by a quick player, not held over.
  function fresh() {
    const h = initGame(new SnakeGame());
    const held = new Set<string>();
    (h.services.input.isKeyPressed as jest.Mock).mockImplementation(
      (code: string) => held.has(code)
    );
    const g = h.game as unknown as {
      gameState: string;
      snake: Array<{ x: number; y: number }>;
    };
    return { h, g, held };
  }

  it('takes an arrow that is already down as the first turn', () => {
    const { h, g, held } = fresh();
    const from = { ...g.snake[0] };
    held.add('ArrowUp');
    step(h, 1);
    expect(g.gameState).toBe('playing');
    step(h, 2);
    expect(g.snake[0]).toEqual({ x: from.x, y: from.y - 1 });
  });

  it('takes it even when the key is let go before the second frame', () => {
    const { h, g, held } = fresh();
    held.add('KeyS');
    step(h, 1);
    held.delete('KeyS');
    step(h, 3);
    expect(g.gameState).toBe('playing');
    expect(g.snake[0].y).toBeGreaterThan(g.snake[1].y);
  });

  it('still does not start on an arrow pointing back over the body', () => {
    const { h, g, held } = fresh();
    held.add('ArrowLeft');
    step(h, 5);
    expect(g.gameState).toBe('ready');
  });
});

describe('queued turns', () => {
  it('are marked in the cells they lead to, and dropped by a pause', () => {
    const { h, g, tap } = rig();
    tap('ArrowRight');
    g.turns.pushAll(['up', 'left']);
    const translate = h.ctx.translate as jest.Mock;
    translate.mockClear();
    drawQueuedTurns(h.ctx, { x: 10, y: 9 }, g.turns.queued());
    const centre = (x: number, y: number) => [
      BOARD_X + (x + 0.5) * CELL,
      BOARD_Y + (y + 0.5) * CELL,
    ];
    expect(translate.mock.calls).toEqual([centre(10, 8), centre(9, 8)]);

    h.game.pause?.();
    expect(g.turns.queued()).toEqual([]);
  });
});

describe('the phone top band', () => {
  it('names the feast ring', () => {
    const { words, tap } = rig();
    tap('ArrowUp');
    expect(words()).toContain('FEAST');
  });
});
