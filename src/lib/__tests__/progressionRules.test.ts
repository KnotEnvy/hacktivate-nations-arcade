import { readFileSync } from 'fs';
import { join } from 'path';
import { GAME_DEFINITIONS } from '@/games/definitions';
import { isDailyMultiplierActive, getDailyChallengeExpiresAt } from '@/lib/challenges';
import {
  advancePlayDays,
  collectSessionMetrics,
  findReachedAchievements,
  getUnlockTotals,
  MAX_TRUSTED_SESSION_METRICS,
  validateTrustedGameSession,
} from '@/lib/trustedProgression';
import { UserService } from '@/services/UserServices';

describe('collectSessionMetrics', () => {
  test('keeps every numeric fact a game reports and nothing else', () => {
    expect(
      collectSessionMetrics('runner', {
        score: 10,
        pickups: 1,
        coinsEarned: 2,
        timePlayedMs: 3,
        jumps: 4,
        brand_new_metric: 5,
        found_owl: true,
        note: 'text',
        negative: -1,
        notANumber: NaN,
        nested: { a: 1 },
        constructor: 9,
        'bad key': 9,
      })
    ).toEqual({ jumps: 4, brand_new_metric: 5, found_owl: 1 });
  });

  test('stays within the number of metrics the server accepts', () => {
    const many = Object.fromEntries(Array.from({ length: 500 }, (_, i) => [`m${i}`, 1]));
    expect(Object.keys(collectSessionMetrics('runner', many))).toHaveLength(
      MAX_TRUSTED_SESSION_METRICS
    );
  });
});

describe('declared scoring limits', () => {
  const original = GAME_DEFINITIONS.runner.scoring;
  beforeAll(() => {
    GAME_DEFINITIONS.runner.scoring = {
      maxScore: 10000,
      maxScorePerSecond: 100,
      scoreGrace: 50,
      maxPickups: 20,
      metrics: { jumps: 30 },
    };
  });
  afterAll(() => {
    GAME_DEFINITIONS.runner.scoring = original;
  });

  const session = { gameId: 'runner', score: 1050, pickups: 20, timePlayedMs: 10000, metrics: { jumps: 30 } };

  test('accept the best believable run', () => {
    expect(validateTrustedGameSession(session)).toMatchObject({ score: 1050 });
  });

  test.each([
    ['score for the time played', { score: 1051 }],
    ['score overall', { score: 10001, timePlayedMs: 200000 }],
    ['pickups', { pickups: 21 }],
    ['a metric', { metrics: { jumps: 31 } }],
  ])('reject too much %s', (_name, change) => {
    expect(() => validateTrustedGameSession({ ...session, ...change })).toThrow(
      'outside the limits for runner'
    );
  });

  test('do not reject a run over a lifetime counter tracked mid-run', () => {
    expect(collectSessionMetrics('runner', { jumps: 4 }, { jumps: 900 })).toEqual({ jumps: 30 });
  });
});

describe('play days', () => {
  const at = (iso: string) => new Date(iso);

  test('count UTC days and the streak across midnight', () => {
    const first = advancePlayDays(undefined, at('2026-03-01T23:59:00Z'));
    expect(first).toEqual({ lastPlayDay: '2026-03-01', streak: 1, bestStreak: 1, totalDays: 1 });
    expect(advancePlayDays(first, at('2026-03-01T23:59:59Z'))).toEqual(first);

    const second = advancePlayDays(first, at('2026-03-02T00:00:00Z'));
    expect(second).toMatchObject({ streak: 2, totalDays: 2 });
    expect(advancePlayDays(second, at('2026-03-05T12:00:00Z'))).toMatchObject({
      streak: 1,
      bestStreak: 2,
      totalDays: 3,
    });
  });

  test('survive damaged settings', () => {
    expect(advancePlayDays({ streak: 'x', lastPlayDay: 4 }, at('2026-03-01T00:00:00Z'))).toMatchObject({
      streak: 1,
    });
  });
});

describe('achievement rules', () => {
  const reached = (gameId: string, metrics: Record<string, number>) =>
    findReachedAchievements({ gameId, score: 0, metrics, totals: {} }).map(a => a.id);

  test('keep the alias names games send', () => {
    expect(reached('runner', { combo: 15, speed: 2 })).toEqual(
      expect.arrayContaining(['combo_master', 'speed_demon'])
    );
  });

  test('do not read another game speed units as runner speed', () => {
    expect(reached('speed-racer', { speed: 640 })).not.toEqual(
      expect.arrayContaining(['speed_demon'])
    );
    expect(reached('speed-racer', { speed: 640 })).not.toContain('speed_freak');
  });

  test('count only paid games as unlocked', () => {
    expect(getUnlockTotals(['runner'], 'runner')).toEqual({
      games_unlocked: 0,
      all_games_unlocked: 0,
    });
    expect(getUnlockTotals(['runner', 'memory', 'not-a-game'], 'runner').games_unlocked).toBe(1);
    // Whichever game was free does not count.
    expect(getUnlockTotals(['memory'], 'memory').games_unlocked).toBe(0);
  });
});

describe('daily challenges', () => {
  test('reject impossible dates', () => {
    expect(getDailyChallengeExpiresAt('daily-2026-99-01-cross_high_scorer')).toBeNull();
    expect(getDailyChallengeExpiresAt('daily-2026-02-28-cross_high_scorer')).toBe(
      '2026-03-01T00:00:00.000Z'
    );
  });

  test('multiply coins only once a full set is complete', () => {
    const done = { type: 'daily', progress: 5, target: 5 };
    expect(isDailyMultiplierActive([done])).toBe(false);
    expect(isDailyMultiplierActive([done, done, done])).toBe(true);
    expect(isDailyMultiplierActive([done, done, { ...done, progress: 4 }])).toBe(false);
  });
});

describe('experience', () => {
  test('is coins earned plus active minutes, scaled by perks, and never goes down', () => {
    expect(UserService.experienceForRun(400, 120_000, 1)).toBe(880);
    expect(UserService.experienceForRun(400, 120_000, 7)).toBe(968);
    // Time counts for no more than twice the coins, so sitting idle pays nothing.
    expect(UserService.experienceForRun(0, 3_600_000, 1)).toBe(0);
    expect(UserService.experienceForRun(10, 3_600_000, 1)).toBe(30);
    // Time beyond the four hour limit is not counted.
    expect(UserService.experienceForRun(1_000_000, 1e9, 1)).toBe(1_057_600);
    expect(UserService.applyExperience(3, 100, 0)).toEqual({ level: 3, experience: 4000 });
    expect(UserService.applyExperience(1, 0, 4000)).toEqual({ level: 3, experience: 4000 });
  });
});

// A new project (001) and an upgraded one (005) must end up with the same code.
test('001 and 005 define the shared database functions identically', () => {
  const shared = (file: string) => {
    const sql = readFileSync(join(process.cwd(), 'supabase', file), 'utf8').replace(/\r\n/g, '\n');
    const start = sql.indexOf('\n', sql.indexOf('-- >>> functions shared with'));
    const end = sql.indexOf('-- <<< functions shared with');
    expect(end).toBeGreaterThan(start);
    return sql.slice(start, end).trim();
  };
  expect(shared('001_init.sql')).toBe(shared('005_progression_rewards.sql'));
});
