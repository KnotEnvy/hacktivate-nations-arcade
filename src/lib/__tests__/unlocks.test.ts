import {
  getNextGameUnlockCost,
  getPaidUnlockedCountInTier,
  getTierGameIncrement,
  getTierUnlockCost,
  isGameUnlocked,
  isTierUnlocked,
  ownedGameIds,
  STARTER_GAMES,
  starterGameOf,
} from '@/lib/unlocks';
import { TIER_GAME_COST_INCREMENTS, TIER_UNLOCK_COSTS } from '@/lib/constants';

describe('unlocks', () => {
  describe('the free game', () => {
    // What the server writes for an account it has only just made.
    const fresh = {
      unlocked_games: [] as string[],
      unlocked_tiers: [0],
      games_played: 0,
      total_play_time: 0,
      experience: 0,
      level: 1,
      settings: {},
    };
    const empty = { balance: 0, lifetime_earned: 0 };

    test('is chosen from the six free-tier games', () => {
      expect(STARTER_GAMES.map(game => game.id).sort()).toEqual([
        'breakout',
        'memory',
        'minesweeper',
        'runner',
        'snake',
        'tapdodge',
      ]);
    });

    test('is still to be chosen on an untouched account only', () => {
      expect(starterGameOf(fresh, empty)).toBeNull();
    });

    test.each([
      ['Runner already listed', { unlocked_games: ['runner'] }, empty],
      ['another game owned', { unlocked_games: ['snake'] }, empty],
      ['a run played', { games_played: 1 }, empty],
      ['play time', { total_play_time: 30 }, empty],
      ['experience', { experience: 10 }, empty],
      ['a level', { level: 2 }, empty],
      ['an open tier', { unlocked_tiers: [0, 1] }, empty],
      ['coins', {}, { balance: 5, lifetime_earned: 5 }],
      ['coins once earned', {}, { balance: 0, lifetime_earned: 5 }],
    ])('stays Runner for an account with %s', (_what, player, wallet) => {
      expect(starterGameOf({ ...fresh, ...player }, wallet)).toBe('runner');
    });

    test('is the recorded choice once one is made', () => {
      const chosen = { ...fresh, unlocked_games: ['memory'], settings: { firstGame: 'memory' } };
      expect(starterGameOf(chosen, empty)).toBe('memory');
    });

    test('ignores a recorded choice that is not a free game', () => {
      const wrong = { ...fresh, unlocked_games: ['space'], settings: { firstGame: 'space' } };
      expect(starterGameOf(wrong, empty)).toBe('runner');
    });

    test('is part of what the account owns', () => {
      expect(ownedGameIds('runner', [])).toEqual(['runner']);
      expect(ownedGameIds('snake', ['snake', 'memory', 'bogus'])).toEqual(['snake', 'memory']);
      expect(ownedGameIds(null, [])).toEqual([]);
      expect(ownedGameIds(undefined, undefined)).toEqual([]);
    });
  });

  describe('getTierUnlockCost', () => {
    test('returns configured cost for known tiers', () => {
      expect(getTierUnlockCost(0)).toBe(TIER_UNLOCK_COSTS[0]);
      expect(getTierUnlockCost(1)).toBe(TIER_UNLOCK_COSTS[1]);
      expect(getTierUnlockCost(4)).toBe(TIER_UNLOCK_COSTS[4]);
    });

    test('tier 0 is free', () => {
      expect(getTierUnlockCost(0)).toBe(0);
    });

    test('returns 0 for unknown tiers', () => {
      expect(getTierUnlockCost(99)).toBe(0);
      expect(getTierUnlockCost(-1)).toBe(0);
    });
  });

  describe('getTierGameIncrement', () => {
    test('returns configured increment for known tiers', () => {
      expect(getTierGameIncrement(0)).toBe(TIER_GAME_COST_INCREMENTS[0]);
      expect(getTierGameIncrement(2)).toBe(TIER_GAME_COST_INCREMENTS[2]);
    });

    test('returns 0 for unknown tiers', () => {
      expect(getTierGameIncrement(99)).toBe(0);
      expect(getTierGameIncrement(-5)).toBe(0);
    });
  });

  describe('getNextGameUnlockCost', () => {
    test('first paid game in tier 0 costs one increment', () => {
      // increment * (0 + 1)
      expect(getNextGameUnlockCost(0, 0)).toBe(TIER_GAME_COST_INCREMENTS[0]);
    });

    test('scales with number already unlocked', () => {
      const inc = TIER_GAME_COST_INCREMENTS[0];
      expect(getNextGameUnlockCost(0, 1)).toBe(inc * 2);
      expect(getNextGameUnlockCost(0, 3)).toBe(inc * 4);
    });

    test('returns 0 for unknown tier (no increment)', () => {
      expect(getNextGameUnlockCost(99, 0)).toBe(0);
      expect(getNextGameUnlockCost(99, 5)).toBe(0);
    });

    test('never returns a negative value', () => {
      // Defensive: a negative unlock count should still clamp to >= 0
      expect(getNextGameUnlockCost(0, -5)).toBeGreaterThanOrEqual(0);
    });
  });

  describe('getPaidUnlockedCountInTier', () => {
    test('counts only paid, implemented, unlocked games in the tier', () => {
      expect(getPaidUnlockedCountInTier(0, ['runner', 'snake'], 'runner')).toBe(1);
    });

    test('excludes whichever game was free', () => {
      expect(getPaidUnlockedCountInTier(0, ['runner'], 'runner')).toBe(0);
      expect(getPaidUnlockedCountInTier(0, ['snake'], 'snake')).toBe(0);
      expect(getPaidUnlockedCountInTier(0, ['snake', 'runner'], 'snake')).toBe(1);
    });

    test('excludes games from other tiers', () => {
      // space is tier 2; should not count toward tier 0
      const count = getPaidUnlockedCountInTier(0, ['space'], 'runner');
      expect(count).toBe(0);
    });

    test('counts games for their own tier', () => {
      // space is tier 2, implemented, paid
      expect(getPaidUnlockedCountInTier(2, ['space'], 'runner')).toBe(1);
    });

    test('ignores unimplemented / unknown ids', () => {
      expect(getPaidUnlockedCountInTier(3, ['unreleased-game', 'bogus'], 'runner')).toBe(0);
    });

    test('returns 0 for empty unlocked list', () => {
      expect(getPaidUnlockedCountInTier(0, [], 'runner')).toBe(0);
    });

    test('deduplicates ids via set membership', () => {
      // Duplicates should not double-count
      expect(getPaidUnlockedCountInTier(0, ['snake', 'snake'], 'runner')).toBe(1);
    });
  });

  describe('isTierUnlocked', () => {
    test('true when tier is in the unlocked list', () => {
      expect(isTierUnlocked(1, [0, 1, 2])).toBe(true);
    });

    test('false when tier is absent', () => {
      expect(isTierUnlocked(3, [0, 1])).toBe(false);
    });

    test('the free tier is always open', () => {
      expect(isTierUnlocked(0, [])).toBe(true);
      expect(isTierUnlocked(1, [])).toBe(false);
    });
  });

  describe('isGameUnlocked', () => {
    test('Runner is no longer owned by everyone', () => {
      expect(isGameUnlocked('runner', [0], [])).toBe(false);
      expect(isGameUnlocked('runner', [0], ['runner'])).toBe(true);
    });

    test('false for unimplemented games even if listed as unlocked', () => {
      expect(isGameUnlocked('unreleased-game', [0, 1, 2, 3], ['unreleased-game'])).toBe(false);
    });

    test('false for unknown game ids', () => {
      expect(isGameUnlocked('bogus', [0, 1, 2], ['bogus'])).toBe(false);
    });

    test('requires both tier unlocked and id in unlocked list', () => {
      // snake is tier 0, implemented, paid
      expect(isGameUnlocked('snake', [0], ['snake'])).toBe(true);
      // id not in unlocked list
      expect(isGameUnlocked('snake', [0], [])).toBe(false);
    });

    test('higher-tier game needs its own tier unlocked', () => {
      // space is tier 2
      expect(isGameUnlocked('space', [0, 1], ['space'])).toBe(false);
      expect(isGameUnlocked('space', [0, 1, 2], ['space'])).toBe(true);
    });
  });
});
