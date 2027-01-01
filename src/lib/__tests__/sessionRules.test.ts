/** The session check must never cost an honest player a run. */
import { initGame, step } from '@/games/shared/gameTestHarness';
import { gameLoader } from '@/games/registry';
import { getGameDefinition } from '@/games/definitions';
import {
  createDailyChallengeId,
  DAILY_CHALLENGE_COUNT,
  DAILY_CHALLENGE_TEMPLATES,
  pickDailyChallenges,
} from '@/lib/challenges';
import { PLAYABLE_GAME_CATALOG } from '@/lib/gameCatalog';
import { findImpossibility, keepReportedMetrics, REPORTED_METRICS } from '@/lib/sessionRules';
import {
  buildTrustedChallengeProgressUpdate,
  collectSessionMetrics,
  findReachedAchievements,
  validateTrustedGameSession,
} from '@/lib/trustedProgression';

const GAME_IDS = PLAYABLE_GAME_CATALOG.map(game => game.id);
const CORE = ['score', 'pickups', 'timePlayedMs', 'coinsEarned', 'earnings', 'powerupTypesUsed'];

describe('the list of what each game reports', () => {
  test('covers all 27 games', () => {
    expect(GAME_IDS).toHaveLength(27);
    expect(Object.keys(REPORTED_METRICS).sort()).toEqual([...GAME_IDS].sort());
  });

  test.each(GAME_IDS)('holds every metric %s declares', gameId => {
    const declared = Object.keys(getGameDefinition(gameId)?.scoring?.metrics ?? {});
    expect(declared.filter(key => !REPORTED_METRICS[gameId].includes(key))).toEqual([]);
  });

  /** Badges a run of this game reaches, given what it is allowed to say. */
  const reach = (gameId: string, metrics: Record<string, number>) =>
    findReachedAchievements({ gameId, score: 1e9, metrics, totals: {} });
  const listedRun = (gameId: string) =>
    Object.fromEntries(REPORTED_METRICS[gameId].map(key => [key, 1e9]));
  /** A run that reports anything at all. */
  const anyRun = () => new Proxy({} as Record<string, number>, { get: () => 1e9 });

  test.each(GAME_IDS)('keeps every %s achievement as reachable as before', gameId => {
    const listed = reach(gameId, listedRun(gameId)).map(a => a.id);
    const lost = reach(gameId, anyRun())
      .filter(a => a.gameId === gameId && !listed.includes(a.id))
      .map(a => a.id);
    expect(lost).toEqual([]);
  });

  test('keeps every cross-game achievement that a run can earn', () => {
    const listed = new Set(GAME_IDS.flatMap(id => reach(id, listedRun(id)).map(a => a.id)));
    const lost = reach('runner', anyRun()).filter(a => !a.gameId && !listed.has(a.id));
    // The Music Lab is not a game, so no run ever reported its badges.
    expect(lost.filter(a => !a.id.startsWith('music_')).map(a => a.id)).toEqual([]);
  });

  test('can finish every daily task from what its game reports', () => {
    const stuck = DAILY_CHALLENGE_TEMPLATES.filter(task => {
      const gameId = task.gameId ?? 'runner';
      const update = buildTrustedChallengeProgressUpdate({
        challengeId: createDailyChallengeId('2026-05-01', task.templateId),
        currentProgress: 0,
        rewardAwarded: 1e6,
        session: {
          gameId,
          score: 1e9,
          pickups: 1e6,
          timePlayedMs: 3_600_000,
          metrics: Object.fromEntries(REPORTED_METRICS[gameId].map(key => [key, 1e6])),
        },
      });
      return !update || update.progress === 0;
    }).map(task => task.templateId);
    expect(stuck).toEqual([]);
  });

  test('drops only what a game does not report', () => {
    expect(keepReportedMetrics('snake', { max_length: 9, distance: 4000 })).toEqual({ max_length: 9 });
  });
});

describe("each game's own end-of-run report", () => {
  beforeAll(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterAll(() => jest.restoreAllMocks());

  test.each(GAME_IDS)('%s is listed in full and accepted', async gameId => {
    const game = (await gameLoader.loadGame(gameId))!;
    const harness = initGame(game);
    step(harness, 240);
    harness.game.destroy?.();
    const report = harness.game.getScore!();
    const stats = harness.services.achievements!.trackGameSpecificStat as jest.Mock;
    const tracked = Object.fromEntries(
      stats.mock.calls
        .filter(([id]) => id === gameId)
        .map(([, key, value]) => [key as string, Number(value) || 0])
    );

    const reported = [...Object.keys(report), ...Object.keys(tracked)].filter(
      key => !CORE.includes(key) && typeof (report as unknown as Record<string, unknown>)[key] !== 'string'
    );
    expect(reported.filter(key => !REPORTED_METRICS[gameId].includes(key))).toEqual([]);

    expect(() =>
      validateTrustedGameSession({
        gameId,
        score: report.score,
        pickups: report.pickups,
        timePlayedMs: report.timePlayedMs,
        metrics: collectSessionMetrics(gameId, report, tracked),
      })
    ).not.toThrow();
  });
});

describe('values that cannot be true together', () => {
  test.each([
    ['runner', 'more pickups than the time allows', 5000, 10_000, {}, 'pickups'],
    ['runner', 'a combo longer than the pickups', 5, 60_000, { max_combo: 400 }, 'metric "max_combo"'],
    ['runner', 'more distance than the top speed covers', 5, 10_000, { distance: 90_000 }, 'metric "distance"'],
    ['memory', 'a streak longer than the matches', 8, 60_000, { matches_made: 8, max_streak: 9 }, 'metric "max_streak"'],
    ['puzzle', 'more quads than the lines cleared hold', 7, 60_000, { lines_cleared: 7, tetris_count: 2 }, 'metric "tetris_count"'],
    ['bowling', 'a perfect game without 300', 5, 60_000, { isPerfectGame: 1, totalScore: 120 }, 'metric "isPerfectGame"'],
    ['bubble', 'more hits than shots', 0, 60_000, { shots_hit: 9, shots_total: 3 }, 'metric "shots_hit"'],
    ['ice-hockey', 'a hat trick without three goals', 0, 60_000, { ih_hat_tricks: 1, ih_goals: 2 }, 'metric "ih_hat_tricks"'],
  ])('%s: %s', (gameId, _what, pickups, ms, metrics, broken) => {
    expect(findImpossibility(gameId, pickups, ms, metrics)).toBe(broken);
  });

  test('a strong but possible run passes', () => {
    expect(
      findImpossibility('runner', 900, 600_000, {
        distance: 150_000,
        jumps: 700,
        max_combo: 300,
        enemiesStomped: 60,
        powerupsUsed: 9,
        powerup_types: 4,
      })
    ).toBeNull();
  });
});

describe('the choice of daily tasks', () => {
  const sets = (ownedGameIds: string[]) =>
    Array.from({ length: 300 }, (_, i) =>
      pickDailyChallenges({ seed: `player-${i}`, dayKey: '2026-05-01', ownedGameIds })
    );
  const kindOf = new Map(PLAYABLE_GAME_CATALOG.map(game => [game.id, game.category]));

  test('has at least one task for every game', () => {
    const covered = new Set(DAILY_CHALLENGE_TEMPLATES.map(task => task.gameId));
    expect(GAME_IDS.filter(id => !covered.has(id))).toEqual([]);
  });

  test('gives a Runner-only account three different Runner or any-game tasks', () => {
    for (const set of sets(['runner'])) {
      expect(new Set(set.map(task => task.templateId)).size).toBe(DAILY_CHALLENGE_COUNT);
      expect(set.every(task => !task.gameId || task.gameId === 'runner')).toBe(true);
    }
  });

  test('spreads across kinds of game as the collection grows', () => {
    const owned = ['runner', 'snake', 'memory', 'puzzle', 'space'];
    expect(new Set(owned.map(id => kindOf.get(id))).size).toBeGreaterThan(1);
    for (const set of sets(owned)) {
      const games = set.filter(task => task.gameId).map(task => task.gameId!);
      expect(games).toHaveLength(2);
      expect(new Set(games).size).toBe(2);
      expect(new Set(games.map(id => kindOf.get(id))).size).toBe(2);
    }
  });

  test('can choose every owned task', () => {
    const seen = new Set(sets(GAME_IDS).flatMap(set => set.map(task => task.gameId)));
    expect(GAME_IDS.filter(id => !seen.has(id))).toEqual([]);
  });

  test('is the same every time for one account and day', () => {
    const ask = () => pickDailyChallenges({ seed: 'a', dayKey: '2026-05-01', ownedGameIds: GAME_IDS });
    expect(ask()).toEqual(ask());
  });
});
