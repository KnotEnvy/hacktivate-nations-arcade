// Drives the real game through fake input, one frame at a time.

import { initGame, type Harness } from '@/games/shared/gameTestHarness';
import { BlockDefenseGame } from '../BlockDefenseGame';
import type { Eyes, Hands } from './pilot';

export interface Rig extends Harness {
  game: BlockDefenseGame;
  hands: Hands;
  eyes(): Eyes;
  frames(count: number, dt?: number): void;
}

export function rig(): Rig {
  const h = initGame(new BlockDefenseGame());
  const game = h.game as BlockDefenseGame;
  const keys = new Set<string>();
  const buttons = new Set<number>();
  const mouse = { x: 0, y: 0 };
  const input = h.services.input as unknown as Record<string, jest.Mock>;
  input.isKeyPressed.mockImplementation((code: string) => keys.has(code));
  input.isMousePressed.mockImplementation((b = 0) => buttons.has(b));
  input.getMousePosition.mockImplementation(() => ({ ...mouse }));
  return {
    ...h,
    game,
    hands: {
      move(x, y) {
        mouse.x = x;
        mouse.y = y;
      },
      button(down) {
        if (down) buttons.add(0);
        else buttons.delete(0);
      },
      key(code, down) {
        if (down) keys.add(code);
        else keys.delete(code);
      },
    },
    eyes: () => game as unknown as Eyes,
    frames(count, dt = 1 / 60) {
      for (let i = 0; i < count; i++) game.update(dt);
    },
  };
}
