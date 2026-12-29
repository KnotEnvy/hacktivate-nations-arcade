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

describe('ThemedGameCanvas', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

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
});
