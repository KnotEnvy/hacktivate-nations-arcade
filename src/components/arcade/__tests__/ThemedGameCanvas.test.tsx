import { act, fireEvent, render, screen } from '@testing-library/react';
import type { GameModule } from '@/lib/types';
import type { AchievementService } from '@/services/AchievementService';
import type { AudioManager } from '@/services/AudioManager';
import type { CurrencyService } from '@/services/CurrencyService';
import { ThemedGameCanvas } from '../ThemedGameCanvas';

/** Like Block Puzzle and Color Drop: isGameOver() only knows its own endings. */
function stubbornGame(): GameModule {
  return {
    manifest: {
      id: 'stubborn',
      title: 'Stubborn',
      thumbnail: '',
      inputSchema: ['keyboard'],
      assetBudgetKB: 1,
      tier: 0,
      description: 'A game that never says it is over.',
    },
    init: jest.fn(),
    update: jest.fn(),
    render: jest.fn(),
    resize: jest.fn(),
    pause: jest.fn(),
    resume: jest.fn(),
    restart: jest.fn(),
    finishRun: jest.fn(),
    isGameOver: () => false,
    getScore: () => ({
      score: 40,
      pickups: 0,
      timePlayedMs: 5000,
      coinsEarned: 4,
    }),
  };
}

const shell = (game: GameModule, onGameEnd = jest.fn()) => (
  <ThemedGameCanvas
    game={game}
    currencyService={{ init: jest.fn() } as unknown as CurrencyService}
    audioManager={{ isMutedState: () => false } as AudioManager}
    achievementService={{} as AchievementService}
    onGameEnd={onGameEnd}
  />
);
const state = () => screen.getByTestId('game-shell').dataset.runState;
const tick = () => act(() => void jest.advanceTimersByTime(500));
const start = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Start run' }));

describe('ThemedGameCanvas', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('keeps the score for screen readers in a game that draws its own', () => {
    const game = stubbornGame();
    const { unmount } = render(shell(game));
    expect(screen.getByText('Score').closest('.sr-only')).toBeNull();
    unmount();

    game.manifest = { ...game.manifest, id: 'snake' };
    render(shell(game));
    start();
    tick();
    expect(screen.getByText('Score').closest('.sr-only')).toHaveTextContent('40');
  });

  it('ends the run on End run even if the game does not report it', () => {
    const game = stubbornGame();
    const onGameEnd = jest.fn();
    render(
      <ThemedGameCanvas
        game={game}
        currencyService={{ init: jest.fn() } as unknown as CurrencyService}
        audioManager={{ isMutedState: () => false } as AudioManager}
        achievementService={{} as AchievementService}
        onGameEnd={onGameEnd}
      />
    );
    const state = () => screen.getByTestId('game-shell').dataset.runState;

    fireEvent.click(screen.getByRole('button', { name: 'Start run' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    fireEvent.click(screen.getByRole('button', { name: 'End run' }));
    act(() => void jest.advanceTimersByTime(500));

    expect(game.finishRun).toHaveBeenCalledTimes(1);
    expect(state()).toBe('ended');
    expect(screen.getByTestId('run-results')).toHaveTextContent('40');
    expect(onGameEnd).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getAllByRole('button', { name: 'Play again' })[0]);
    expect(game.restart).toHaveBeenCalledTimes(1);
    expect(state()).toBe('playing');
  });

  it('opens a game with its own title straight on it, with no shell card', () => {
    const game = { ...stubbornGame(), opensOnTitle: () => true };
    render(shell(game));

    expect(state()).toBe('playing');
    expect(screen.queryByRole('button', { name: 'Start run' })).toBeNull();
    expect(game.init).toHaveBeenCalledTimes(1);
  });

  it('shows the controls from the run bar, pausing only while they are up', () => {
    const game = stubbornGame();
    render(shell(game));
    start();

    fireEvent.click(screen.getByRole('button', { name: 'Controls' }));
    expect(state()).toBe('paused');
    expect(game.pause).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Controls' }));
    expect(state()).toBe('playing');
    expect(game.resume).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['won', 'Run complete'],
    ['lost', 'Game over'],
    ['quit', 'Run ended'],
  ] as const)('says a %s run is "%s"', (ending, words) => {
    let over = false;
    const game = {
      ...stubbornGame(),
      isGameOver: () => over,
      getEnding: () => ending,
    };
    render(shell(game));
    start();
    over = true;
    tick();

    expect(screen.getByTestId('run-results')).toHaveTextContent(words);
  });

  it('cannot pause a run whose result is decided, and keeps it if the page closes', () => {
    let over = false;
    const game = {
      ...stubbornGame(),
      isDecided: () => true,
      isGameOver: () => over,
      finishRun: jest.fn(() => {
        over = true;
      }),
    };
    const onGameEnd = jest.fn();
    render(shell(game, onGameEnd));
    start();
    tick();

    fireEvent.keyDown(window, { code: 'KeyP' });
    expect(state()).toBe('playing');
    expect(screen.getByRole('button', { name: 'Pause' })).toBeDisabled();
    // The game's own recap is still up, so nothing from the shell covers it.
    expect(screen.queryByTestId('run-results')).toBeNull();

    act(() => void window.dispatchEvent(new Event('pagehide')));
    expect(game.finishRun).toHaveBeenCalledTimes(1);
    expect(onGameEnd).toHaveBeenCalledTimes(1);
  });

  it('reports nothing for a game that was opened and never played', () => {
    let over = false;
    const game = {
      ...stubbornGame(),
      opensOnTitle: () => true,
      hasPlayed: () => false,
      takeRunResult: () => null,
      isGameOver: () => over,
    };
    const onGameEnd = jest.fn();
    render(shell(game, onGameEnd));
    over = true;
    tick();

    expect(state()).toBe('ended');
    expect(onGameEnd).not.toHaveBeenCalled();
  });
});
