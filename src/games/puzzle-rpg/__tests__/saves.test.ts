// Saves written by the build before the second balance pass, taken from a real
// walk of the road, must still load whole and open where they were left.

import { initGame, step } from '@/games/shared/gameTestHarness';
import { PuzzleRpgGame } from '../PuzzleRpgGame';
import { quietCanvas } from '../testing/quiet';
import saves from './fixtures/saves-before-pass2.json';

quietCanvas();

const SCREEN = { battle: 'BattleScreen', puzzle: 'PuzzleScreen', town: 'TownScreen' };

describe('saves from the earlier build', () => {
  it.each(Object.entries(saves))('%s loads whole and resumes', (_, saved) => {
    localStorage.clear();
    localStorage.setItem('hna-save:puzzle-rpg:guest', JSON.stringify(saved));
    const game = new PuzzleRpgGame();
    const h = initGame(game);
    const input = h.services.input as unknown as Record<string, jest.Mock>;
    step(h, 2);
    expect(game.save).toMatchObject(saved);

    const go = game.screen.buttons().find(b => b.id === 'go')!;
    input.getMousePosition.mockImplementation(() => ({ x: go.x + go.w / 2, y: go.y + go.h / 2 }));
    input.isMousePressed.mockImplementation(() => true);
    step(h, 2);
    input.isMousePressed.mockImplementation(() => false);
    step(h, 2);
    expect(game.screen.constructor.name).toBe(SCREEN[saved.place as keyof typeof SCREEN]);
  });
});
