/**
 * Every game, as the shell drives it: it starts, ends and restarts, a run is
 * recorded once, and only looking at a title screen records nothing.
 */
import { getGameDefinition } from '../definitions';
import { gameLoader } from '../registry';
import { initGame, step, type Harness } from '../shared/gameTestHarness';

const IDS = gameLoader.getAvailableGames();

const open = async (id: string): Promise<Harness> => {
  const h = initGame((await gameLoader.loadGame(id))!);
  h.game.start?.();
  return h;
};

/** Marks a title game as played without driving its menus. */
const played = (h: Harness) => {
  (h.game as unknown as { playTime: number }).playTime = 1;
};

beforeEach(() => localStorage.clear());

it('covers all 27 games', () => expect(IDS).toHaveLength(27));

describe.each(IDS)('%s', id => {
  const titled = () => !!getGameDefinition(id)?.ownTitle;

  it('records nothing for a title screen left idle, and times real play', async () => {
    const h = await open(id);
    step(h, 300);
    // Without a title the run is under way as soon as the game opens.
    expect(h.game.hasPlayed!()).toBe(!titled());
    if (titled()) {
      expect(h.game.getScore!().coinsEarned ?? 0).toBe(0);
      h.game.quitRun!();
      expect(h.game.takeRunResult!()).toBeNull();
      expect(h.services.analytics.trackGameStart).not.toHaveBeenCalled();
      expect(h.services.currency.addCoins).not.toHaveBeenCalled();
    }
    h.game.destroy!();
  });

  it('ends once, stays ended, and restarts', async () => {
    const h = await open(id);
    step(h, 30);
    if (titled()) played(h);
    h.game.finishRun!();
    expect(h.game.isGameOver!()).toBe(true);
    expect(h.game.takeRunResult!()).not.toBeNull();
    expect(h.game.takeRunResult!()).toBeNull();

    // Held Space and Enter after the end revive nothing.
    jest
      .mocked(h.services.input.isKeyPressed)
      .mockImplementation(code => code === 'Space' || code === 'Enter');
    step(h, 120);
    expect(h.game.isGameOver!()).toBe(true);
    expect(h.game.takeRunResult!()).toBeNull();
    jest.mocked(h.services.input.isKeyPressed).mockImplementation(() => false);

    h.game.restart!();
    expect(h.game.isGameOver!()).toBe(false);
    step(h, 30);
    expect(h.game.takeRunResult!()).toBeNull();
    h.game.destroy!();
  });
});
