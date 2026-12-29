// Drives the real game loop with the mouse, for tests.

import { step, type Harness } from '@/games/shared/gameTestHarness';
import { LAUNCH_X, LAUNCH_Y } from '../core/geometry';
import type { BubbleRun } from '../core/run';

export type Peek = { run: BubbleRun; screen: 'map' | 'play' };
export const peek = (h: Harness) => h.game as unknown as Peek;

export function mouse(h: Harness) {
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
export function settle(h: Harness): void {
  for (let i = 0; i < 600; i++) {
    const { phase } = peek(h).run;
    if (phase === 'aim' || h.game.isGameOver?.()) return;
    step(h, 1, 1 / 30);
  }
}

export const result = (h: Harness) =>
  h.game.getScore?.() as unknown as Record<string, number>;
