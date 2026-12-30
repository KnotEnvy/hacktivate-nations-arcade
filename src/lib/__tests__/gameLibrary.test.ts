import {
  EMPTY_FILTERS,
  buildGameEntries,
  countByStatus,
  filterEntries,
  groupByTier,
  listCategories,
  pickFeatured,
  pickNextGame,
  sortEntries,
  totalCost,
} from '@/lib/gameLibrary';
import { getTierUnlockCost } from '@/lib/unlocks';
import type { GameManifest } from '@/lib/types';

// Registry-backed ids so `isGameImplemented` resolves deterministically:
// runner/snake are registered tier-0 games, space is a registered tier-2 game,
// and unreleased-game is never registered.
const game = (overrides: Partial<GameManifest> & { id: string }): GameManifest => ({
  title: overrides.id,
  thumbnail: `/games/${overrides.id}/thumb.svg`,
  inputSchema: ['keyboard'],
  assetBudgetKB: 60,
  tier: 0,
  ...overrides,
});

const RUNNER = game({ id: 'runner', title: 'Endless Runner', tier: 0, category: 'Action' });
const SNAKE = game({ id: 'snake', title: 'Snake', tier: 0, category: 'Arcade' });
const SPACE = game({ id: 'space', title: 'Space Shooter', tier: 2, category: 'Shooter' });
const ICE = game({ id: 'unreleased-game', title: 'Unreleased Game', tier: 3, category: 'Sports' });
const MINESWEEPER = game({ id: 'minesweeper', title: 'Minesweeper', tier: 0, category: 'Puzzle' });

const CATALOG = [RUNNER, SNAKE, SPACE, ICE];

const statusFor = (
  id: string,
  state: Parameters<typeof buildGameEntries>[1]
): string | undefined =>
  buildGameEntries(CATALOG, state).find(entry => entry.game.id === id)?.status;

describe('buildGameEntries', () => {
  const base = {
    unlockedTiers: [0],
    unlockedGames: ['runner'],
    starterGame: 'runner',
    currentCoins: 0,
  };

  it('treats only what the account owns as playable', () => {
    expect(statusFor('runner', base)).toBe('playable');
    expect(statusFor('runner', { ...base, unlockedGames: [], starterGame: null })).toBe('short');
  });

  it('treats an unregistered catalog entry as coming soon regardless of tier state', () => {
    expect(statusFor('unreleased-game', { ...base, unlockedTiers: [0, 3] })).toBe(
      'coming-soon'
    );
  });

  it('marks games in a locked tier as tier-locked', () => {
    expect(statusFor('space', base)).toBe('tier-locked');
  });

  it('separates affordable from unaffordable inside an open tier', () => {
    const openTier2 = { ...base, unlockedTiers: [0, 2] };
    expect(statusFor('space', { ...openTier2, currentCoins: 0 })).toBe('short');
    expect(statusFor('space', { ...openTier2, currentCoins: 5000 })).toBe('affordable');
  });

  it('marks a purchased game as playable', () => {
    expect(
      statusFor('space', { ...base, unlockedTiers: [0, 2], unlockedGames: ['runner', 'space'] })
    ).toBe('playable');
  });

  it('prices the next tier-0 game from how many are already owned', () => {
    const tier0 = [RUNNER, SNAKE, MINESWEEPER];
    const first = buildGameEntries(tier0, base);
    // Tier 0's increment is 100 and the free game never counts, so the first paid
    // unlock is 100.
    expect(first.find(entry => entry.game.id === 'snake')?.unlockCost).toBe(100);
    expect(first.find(entry => entry.game.id === 'minesweeper')?.unlockCost).toBe(100);

    const afterOne = buildGameEntries(tier0, { ...base, unlockedGames: ['runner', 'snake'] });
    // With one paid tier-0 unlock owned, the next one costs 200.
    expect(afterOne.find(entry => entry.game.id === 'minesweeper')?.unlockCost).toBe(200);
  });

  it('prices the same from any free game', () => {
    const tier0 = [RUNNER, SNAKE, MINESWEEPER];
    const entries = buildGameEntries(tier0, {
      ...base,
      unlockedGames: ['snake'],
      starterGame: 'snake',
    });
    expect(entries.find(entry => entry.game.id === 'runner')?.unlockCost).toBe(100);
  });

  it('adds the tier to the price while its shelf is shut', () => {
    const space = buildGameEntries(CATALOG, base).find(entry => entry.game.id === 'space')!;
    expect(space.tierCost).toBe(5000);
    expect(totalCost(space)).toBe(5000 + space.unlockCost);
  });

  it('carries play history onto the entry', () => {
    const entries = buildGameEntries(CATALOG, {
      ...base,
      activity: { runner: { plays: 4, lastPlayed: 1234 } },
    });
    const runner = entries.find(entry => entry.game.id === 'runner');
    expect(runner?.plays).toBe(4);
    expect(runner?.lastPlayed).toBe(1234);
  });
});

describe('filtering and sorting', () => {
  const entries = buildGameEntries(CATALOG, {
    unlockedTiers: [0, 2],
    unlockedGames: ['runner', 'space'],
    starterGame: 'runner',
    currentCoins: 100,
  });

  it('counts entries per status filter', () => {
    const counts = countByStatus(entries);
    expect(counts.all).toBe(4);
    expect(counts.ready).toBe(2); // runner + space
    expect(counts.locked).toBe(1); // snake, affordable at 100
    expect(counts['coming-soon']).toBe(1);
  });

  it('matches search across title, id, category and tagline', () => {
    expect(
      filterEntries(entries, { ...EMPTY_FILTERS, search: 'shooter' }).map(e => e.game.id)
    ).toEqual(['space']);
    expect(
      filterEntries(entries, { ...EMPTY_FILTERS, search: 'unreleased-game' }).map(e => e.game.id)
    ).toEqual(['unreleased-game']);
  });

  it('ignores case and surrounding whitespace in the search term', () => {
    expect(
      filterEntries(entries, { ...EMPTY_FILTERS, search: '  SNAKE ' }).map(e => e.game.id)
    ).toEqual(['snake']);
  });

  it('filters by category', () => {
    expect(
      filterEntries(entries, { ...EMPTY_FILTERS, category: 'Arcade' }).map(e => e.game.id)
    ).toEqual(['snake']);
  });

  it('filters by status', () => {
    expect(
      filterEntries(entries, { ...EMPTY_FILTERS, status: 'ready' })
        .map(e => e.game.id)
        .sort()
    ).toEqual(['runner', 'space']);
  });

  it('sorts the most actionable entries first, then alphabetically', () => {
    expect(sortEntries(entries).map(e => e.game.id)).toEqual([
      'runner', // playable, "Endless Runner"
      'space', // playable, "Space Shooter"
      'snake', // affordable
      'unreleased-game', // coming soon
    ]);
  });

  it('lists only the categories present in the catalog', () => {
    expect(listCategories(entries)).toEqual(['Action', 'Arcade', 'Shooter', 'Sports']);
  });
});

describe('groupByTier', () => {
  const state = { unlockedTiers: [0], unlockedGames: ['runner'], starterGame: 'runner' };
  const entries = buildGameEntries(CATALOG, { ...state, currentCoins: 0 });

  it('groups by tier and reports per-tier unlock progress', () => {
    const groups = groupByTier(entries, entries, state, getTierUnlockCost);
    expect(groups.map(group => group.tier)).toEqual([0, 2, 3]);

    const tier0 = groups[0];
    expect(tier0.unlocked).toBe(true);
    expect(tier0.ownedCount).toBe(1); // runner
    expect(tier0.releasedCount).toBe(2); // runner + snake

    const tier3 = groups[2];
    // The unreleased game is catalog-only, so tier 3 has nothing purchasable.
    expect(tier3.hasReleasedGames).toBe(false);
    expect(tier3.unlocked).toBe(false);
  });

  it('drops tiers with no matching entries but keeps their unlock costs accurate', () => {
    const filtered = filterEntries(entries, { ...EMPTY_FILTERS, search: 'space' });
    const groups = groupByTier(filtered, entries, state, getTierUnlockCost);
    expect(groups.map(group => group.tier)).toEqual([2]);
    expect(groups[0].tierCost).toBe(getTierUnlockCost(2));
  });
});

describe('pickFeatured', () => {
  const state = {
    unlockedTiers: [0, 2],
    unlockedGames: ['runner', 'space'],
    starterGame: 'runner',
    currentCoins: 0,
  };

  it('prefers the most recently played unlocked game', () => {
    const entries = buildGameEntries(CATALOG, {
      ...state,
      activity: {
        runner: { plays: 9, lastPlayed: 1000 },
        space: { plays: 1, lastPlayed: 9000 },
      },
    });
    expect(pickFeatured(entries)?.game.id).toBe('space');
  });

  it('leads with a newer save over an older run', () => {
    const entries = buildGameEntries(CATALOG, {
      ...state,
      activity: { runner: { plays: 9, lastPlayed: 1000 } },
      resumes: { space: { where: 'wave 3', savedAt: 9000 } },
    });
    expect(pickFeatured(entries)?.game.id).toBe('space');
  });

  it('leads with a score to beat over an untouched game', () => {
    const entries = buildGameEntries(CATALOG, { ...state, bests: { space: 40 } });
    expect(pickFeatured(entries)?.game.id).toBe('space');
  });

  it('falls back to an unlocked game the player has not tried', () => {
    const entries = buildGameEntries(CATALOG, state);
    expect(pickFeatured(entries)?.game.id).toBe('runner');
  });

  it('falls back to the cheapest affordable unlock when nothing is playable', () => {
    // Nothing owned and tier 2 open with enough coins for the tier-2 game.
    const entries = buildGameEntries([SPACE, ICE], {
      unlockedTiers: [0, 2],
      unlockedGames: [],
      starterGame: null,
      currentCoins: 999_999,
    });
    expect(pickFeatured(entries)?.game.id).toBe('space');
  });

  it('returns null when there is nothing to play or buy', () => {
    const entries = buildGameEntries([ICE], {
      unlockedTiers: [0],
      unlockedGames: [],
      starterGame: null,
      currentCoins: 0,
    });
    expect(pickFeatured(entries)).toBeNull();
  });
});

describe('pickNextGame', () => {
  const state = {
    unlockedTiers: [0],
    unlockedGames: ['runner'],
    starterGame: 'runner',
    currentCoins: 0,
  };

  it('is the cheapest game not owned, tier included', () => {
    expect(pickNextGame(buildGameEntries(CATALOG, state))?.game.id).toBe('snake');
  });

  it('prefers a different kind of game between equal prices', () => {
    const entries = buildGameEntries([RUNNER, SNAKE, MINESWEEPER], {
      ...state,
      unlockedGames: ['minesweeper'],
      starterGame: 'minesweeper',
    });
    expect(pickNextGame(entries, 'snake')?.game.id).toBe('runner');
  });

  it('is nothing once every game is owned', () => {
    const entries = buildGameEntries([RUNNER], state);
    expect(pickNextGame(entries)).toBeNull();
  });
});
