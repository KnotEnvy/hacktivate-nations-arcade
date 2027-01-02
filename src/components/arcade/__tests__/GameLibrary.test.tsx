import { render, screen, fireEvent, within } from '@testing-library/react';
import { GameLibrary } from '@/components/arcade/GameLibrary';
import type { GameManifest } from '@/lib/types';

// `runner` (tier 0, this player's free game) and `space` (tier 2) are real,
// implemented/registered game IDs in the game registry, so the library's
// `isGameImplemented` checks resolve deterministically. `unreleased-game` is a
// never-registered entry, so it always resolves as coming soon.
const RUNNER: GameManifest = {
  id: 'runner',
  title: 'Endless Runner',
  thumbnail: '/games/runner/runner-thumb.svg',
  inputSchema: ['keyboard', 'touch'],
  assetBudgetKB: 50,
  tier: 0,
  category: 'Action',
  tagline: 'Run, jump, never stop',
  description: 'Jump and collect coins!',
};

const SPACE: GameManifest = {
  id: 'space',
  title: 'Space Shooter',
  thumbnail: '/games/space/space-thumb.svg',
  inputSchema: ['keyboard'],
  assetBudgetKB: 100,
  tier: 2,
  category: 'Shooter',
  tagline: 'Hold the line',
  description: 'Defend Earth!',
};

const ICE_HOCKEY: GameManifest = {
  id: 'unreleased-game',
  title: 'Unreleased Game',
  thumbnail: '/games/runner/runner-thumb.svg',
  inputSchema: ['keyboard'],
  assetBudgetKB: 200,
  tier: 3,
  category: 'Sports',
  tagline: 'Fast breaks on thin ice',
  description: 'Coming soon!',
};

function renderLibrary(
  overrides: Partial<React.ComponentProps<typeof GameLibrary>> = {}
) {
  const props: React.ComponentProps<typeof GameLibrary> = {
    games: [RUNNER, SPACE, ICE_HOCKEY],
    unlockedTiers: [0],
    unlockedGames: ['runner'],
    starterGame: 'runner',
    currentCoins: 0,
    onGameSelect: jest.fn(),
    onTierUnlock: jest.fn(),
    onGameUnlock: jest.fn(),
    ...overrides,
  };
  const utils = render(<GameLibrary {...props} />);
  return { ...utils, props };
}

describe('GameLibrary', () => {
  it('renders the library shell and a card per game', () => {
    renderLibrary();
    expect(screen.getByTestId('game-library')).toBeInTheDocument();
    expect(screen.getByTestId('game-card-runner')).toBeInTheDocument();
    expect(screen.getByTestId('game-card-space')).toBeInTheDocument();
    expect(screen.getByTestId('game-card-unreleased-game')).toBeInTheDocument();
  });

  it('offers the In development filter only when something is in it', () => {
    const tab = () => screen.queryByRole('button', { name: /In development/ });

    const { unmount } = renderLibrary();
    expect(tab()).toBeInTheDocument();
    unmount();

    renderLibrary({ games: [RUNNER, SPACE] });
    expect(tab()).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ready to play/ })).toBeInTheDocument();
  });

  it('marks each card with the status the player can act on', () => {
    renderLibrary({ unlockedTiers: [0], currentCoins: 0 });
    expect(screen.getByTestId('game-card-runner')).toHaveAttribute(
      'data-status',
      'playable'
    );
    expect(screen.getByTestId('game-card-space')).toHaveAttribute(
      'data-status',
      'tier-locked'
    );
    expect(screen.getByTestId('game-card-unreleased-game')).toHaveAttribute(
      'data-status',
      'coming-soon'
    );
  });

  it('features an unlocked game and plays it from the featured card', () => {
    const { props } = renderLibrary();
    const featured = screen.getByTestId('library-featured');
    expect(within(featured).getByText('Endless Runner')).toBeInTheDocument();

    fireEvent.click(within(featured).getByRole('button', { name: /Play now/i }));
    expect(props.onGameSelect).toHaveBeenCalledWith('runner');
  });

  it('plays a game from its card button', () => {
    const { props } = renderLibrary();
    fireEvent.click(screen.getByTestId('game-play-runner'));
    expect(props.onGameSelect).toHaveBeenCalledWith('runner');
  });

  it('disables the tier unlock button when coins are insufficient', () => {
    renderLibrary({ unlockedTiers: [0], currentCoins: 0 });
    // Tier 2 costs 5000; with 0 coins the unlock button is disabled.
    expect(screen.getByTestId('tier-unlock-2')).toBeDisabled();
  });

  it('enables the tier unlock button and fires onTierUnlock when coins suffice', () => {
    const { props } = renderLibrary({ unlockedTiers: [0], currentCoins: 5000 });
    const tierUnlock = screen.getByTestId('tier-unlock-2');
    expect(tierUnlock).not.toBeDisabled();

    fireEvent.click(tierUnlock);
    expect(props.onTierUnlock).toHaveBeenCalledWith(2, 5000);
  });

  it('shows a game unlock button inside an unlocked tier and fires onGameUnlock', () => {
    const { props } = renderLibrary({
      unlockedTiers: [0, 2],
      currentCoins: 5000,
    });

    const gameUnlock = screen.getByTestId('game-unlock-space');
    fireEvent.click(gameUnlock);
    // First paid game in tier 2: increment(5000) * (0 + 1) = 5000.
    expect(props.onGameUnlock).toHaveBeenCalledWith('space', 5000);
  });

  it('shows a Play button for an already-unlocked paid game', () => {
    const { props } = renderLibrary({
      unlockedTiers: [0, 2],
      unlockedGames: ['runner', 'space'],
      currentCoins: 0,
    });

    fireEvent.click(screen.getByTestId('game-play-space'));
    expect(props.onGameSelect).toHaveBeenCalledWith('space');
  });

  it('filters the grid by search term', () => {
    renderLibrary({ unlockedTiers: [0, 2], unlockedGames: ['runner', 'space'] });

    fireEvent.change(screen.getByTestId('library-search'), {
      target: { value: 'space' },
    });

    expect(screen.getByTestId('game-card-space')).toBeInTheDocument();
    expect(screen.queryByTestId('game-card-runner')).not.toBeInTheDocument();
  });

  it('filters the grid by status', () => {
    renderLibrary({ unlockedTiers: [0] });

    fireEvent.click(screen.getByRole('button', { name: /Ready to play/i }));

    expect(screen.getByTestId('game-card-runner')).toBeInTheDocument();
    expect(screen.queryByTestId('game-card-space')).not.toBeInTheDocument();
    expect(screen.queryByTestId('game-card-unreleased-game')).not.toBeInTheDocument();
  });

  it('offers a way back when a filter matches nothing', () => {
    renderLibrary();

    fireEvent.change(screen.getByTestId('library-search'), {
      target: { value: 'nothing matches this' },
    });
    expect(screen.getByText(/Nothing matches those filters/i)).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: /Clear filters/i })[0]);
    expect(screen.getByTestId('game-card-runner')).toBeInTheDocument();
  });

  it('features the most recently played game when there is play history', () => {
    renderLibrary({
      unlockedTiers: [0, 2],
      unlockedGames: ['runner', 'space'],
      activity: {
        runner: { plays: 3, lastPlayed: Date.now() - 86_400_000 * 4 },
        space: { plays: 1, lastPlayed: Date.now() - 1000 },
      },
    });

    const featured = screen.getByTestId('library-featured');
    expect(within(featured).getByText('Space Shooter')).toBeInTheDocument();
    expect(within(featured).getByRole('button', { name: 'Play again' })).toBeInTheDocument();
  });

  it('leads with where a save left off', () => {
    const { props } = renderLibrary({
      resumes: { runner: { where: 'Spring, year 2', savedAt: 1 } },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Continue: Spring, year 2' }));
    expect(props.onGameSelect).toHaveBeenCalledWith('runner');
  });

  it('leads with a score to beat when there is no save', () => {
    renderLibrary({ bests: { runner: 1420 } });
    expect(screen.getByRole('button', { name: 'Play again · beat 1,420' })).toBeInTheDocument();
  });

  it('puts whatever the hub passes between the featured game and the shelves', () => {
    renderLibrary({ belowFeatured: <p>Your balance</p> });
    const order = screen.getByTestId('library-featured').compareDocumentPosition(
      screen.getByText('Your balance')
    );
    expect(order & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('offers a game in a shut tier for one total, tier included', () => {
    const onUnlockBoth = jest.fn();
    renderLibrary({ currentCoins: 10_000, onUnlockBoth });
    const card = screen.getByTestId('game-card-space');
    expect(within(card).getByText('Tier 5,000 + game 5,000')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('game-unlock-both-space'));
    expect(onUnlockBoth).toHaveBeenCalledWith(
      expect.objectContaining({ tierCost: 5000, unlockCost: 5000 })
    );
  });

  it('does not offer it when the coins fall short of the total', () => {
    renderLibrary({ currentCoins: 9999, onUnlockBoth: jest.fn() });
    expect(screen.getByTestId('game-unlock-both-space')).toBeDisabled();
  });

  it('says a game was unlocked only when it was unlocked from its card', () => {
    const owned = { unlockedTiers: [0, 2], currentCoins: 5000 };
    const { props, rerender } = renderLibrary(owned);
    const card = () => within(screen.getByTestId('game-card-space'));

    fireEvent.click(screen.getByTestId('game-unlock-space'));
    rerender(<GameLibrary {...props} unlockedGames={['runner', 'space']} currentCoins={0} />);
    expect(card().getByText('Unlocked')).toBeInTheDocument();
    expect(screen.getByTestId('game-card-space')).toHaveClass('card-unlocked');
  });

  it('puts focus on Play when the button that unlocked the game is gone', () => {
    const { props, rerender } = renderLibrary({ unlockedTiers: [0, 2], currentCoins: 5000 });
    const unlock = screen.getByTestId('game-unlock-space');
    unlock.focus();
    fireEvent.click(unlock);

    rerender(<GameLibrary {...props} unlockedGames={['runner', 'space']} currentCoins={0} />);
    expect(screen.getByTestId('game-play-space')).toHaveFocus();
  });

  it('puts focus on a shelf\'s first card, never on a button that buys, when the shelf was opened from its own button', () => {
    const { props, rerender } = renderLibrary({ currentCoins: 20000 });
    const open = screen.getByTestId('tier-unlock-2');
    open.focus();
    fireEvent.click(open);

    rerender(<GameLibrary {...props} unlockedTiers={[0, 2]} currentCoins={15000} />);
    expect(document.activeElement).toHaveAttribute('data-card');
    expect(document.activeElement?.tagName).not.toBe('BUTTON');
    expect(screen.getByTestId('game-unlock-space')).not.toHaveFocus();
  });

  it('stays quiet about a game that arrives some other way', () => {
    const { props, rerender } = renderLibrary({ unlockedTiers: [0, 2], currentCoins: 5000 });

    rerender(<GameLibrary {...props} unlockedGames={['runner', 'space']} />);
    expect(screen.getByTestId('game-card-space')).toHaveAttribute('data-status', 'playable');
    expect(within(screen.getByTestId('game-card-space')).queryByText('Unlocked')).toBeNull();
  });

  it('shows how far the coins go toward a price still out of reach', () => {
    renderLibrary({ unlockedTiers: [0, 2], currentCoins: 1250 });
    const need = within(screen.getByTestId('game-card-space')).getByRole('button', {
      name: /Need 5,000 coins/,
    });
    expect(need).toBeDisabled();
    expect(need.style.getPropertyValue('--meter')).toBe('25%');
  });

  it('fetches ahead only for the game it leads with', () => {
    jest.useFakeTimers();
    const onWarm = jest.fn();
    renderLibrary({ unlockedGames: ['runner', 'space'], unlockedTiers: [0, 2], onWarm });
    jest.advanceTimersByTime(3000);
    expect(onWarm.mock.calls).toEqual([['runner']]);
    jest.useRealTimers();
  });
});
