// The coin economy: what each game pays against its tier, and that the number a
// player sees is the number the server pays. Runs are recorded in samples.json
// (re-record them with the *.measure.test.ts files); nothing is simulated here.

import { getGameDefinition } from '@/games/definitions';
import { BaseGame } from '@/games/shared/BaseGame';
import { initGame } from '@/games/shared/gameTestHarness';
import { ECONOMY } from '@/lib/constants';
import { PLAYABLE_GAME_CATALOG } from '@/lib/gameCatalog';
import { NO_PERKS, payoutRules, runCoins } from '@/lib/payout';
import {
  calculateTrustedGameReward,
  validateTrustedGameSession,
} from '@/lib/trustedProgression';
import type { GameManifest, GameScore } from '@/lib/types';
import { CurrencyService } from '@/services/CurrencyService';
import { UserService } from '@/services/UserServices';
import { LEVELS } from './record';
import { RECORDED, TARGETS, ratesFor } from './rates';

const GAMES = PLAYABLE_GAME_CATALOG.map(game => [game.id, game.tier] as const);
const CAPPED = GAMES.filter(([id]) => payoutRules(id).maxCoinsPerMinute !== undefined);

describe('coins per minute, by tier', () => {
  it.each(GAMES)('%s: an average player is within 25%% of tier %i', (id, tier) => {
    expect(getGameDefinition(id)?.payout).toBeDefined();
    for (const level of LEVELS) expect(RECORDED[id][level].length).toBeGreaterThan(0);
    const { after } = ratesFor(id);
    expect(after.average.perMinute).toBeGreaterThanOrEqual(TARGETS[tier] * 0.75);
    expect(after.average.perMinute).toBeLessThanOrEqual(TARGETS[tier] * 1.25);
  });

  it.each(GAMES)('%s: a good player out-earns a beginner', id => {
    const { after } = ratesFor(id);
    // Some games score at a steady rate and reward skill with a longer run.
    const perMinute = after.good.perMinute / after.beginner.perMinute;
    const perRun = after.good.perRun / after.beginner.perRun;
    expect(Math.max(perMinute, perRun)).toBeGreaterThan(1.1);
    expect(perMinute).toBeLessThan(4);
  });

  it('pays more, on average, the higher the tier', () => {
    const means = TARGETS.map((_, tier) => {
      const rates = GAMES.filter(([, t]) => t === tier).map(([id]) => ratesFor(id).after.average.perMinute);
      return rates.reduce((a, b) => a + b, 0) / rates.length;
    });
    for (let tier = 1; tier < means.length; tier++) expect(means[tier]).toBeGreaterThan(means[tier - 1]);
  });
});

/** A game that has earned exactly what the test says. */
class Earner extends BaseGame {
  manifest: GameManifest;

  constructor(id: string) {
    super();
    this.manifest = PLAYABLE_GAME_CATALOG.find(game => game.id === id)!;
  }

  protected onInit(): void {}
  protected onUpdate(): void {}
  protected onRender(): void {}

  earn(score: number, pickups: number, seconds: number): void {
    this.score = score;
    this.pickups = pickups;
    this.playTime = seconds;
  }

  decide(): void {
    this.stopRunClock();
  }

  get soFar(): number {
    return this.coinsSoFar();
  }
}

const play = (id: string, level: number, daily: boolean) => {
  const game = new Earner(id);
  const currency = new CurrencyService();
  currency.setRewardModifiers(UserService.getPerkModifiersForLevel(level));
  currency.setBonusMultiplier(daily ? ECONOMY.DAILY_CHALLENGE_MULTIPLIER : 1);
  const h = initGame(game);
  (game as unknown as { services: unknown }).services = { ...h.services, currency };
  return { game, currency };
};

/** What the server pays for the run the client reported. */
const serverPays = (id: string, run: GameScore, level: number, daily: boolean): number => {
  const session = validateTrustedGameSession({
    gameId: id,
    score: run.score,
    pickups: run.pickups,
    timePlayedMs: run.timePlayedMs,
  });
  return calculateTrustedGameReward({
    level,
    gameId: id,
    score: session.score,
    pickups: session.pickups,
    timePlayedMs: session.timePlayedMs ?? 0,
    dailyChallengeMultiplierActive: daily,
  });
};

describe('shown equals credited', () => {
  // Level 1 has no perks; 11, 20 and 25 add the minimum, the multiplier and the dividend.
  it.each(GAMES)('%s: the counter, the results screen, the bank and the server agree', id => {
    for (const level of [1, 11, 20, 25, 100]) {
      for (const daily of [false, true]) {
        for (const run of [...RECORDED[id].beginner, ...RECORDED[id].good].slice(0, 6)) {
          const { game, currency } = play(id, level, daily);
          game.earn(run.score, run.pickups, run.seconds + 0.4567);
          const shown = game.getScore();
          expect(game.soFar).toBe(shown.coinsEarned);
          expect(serverPays(id, shown, level, daily)).toBe(shown.coinsEarned);
          game.finishRun();
          expect(currency.getCurrentCoins()).toBe(shown.coinsEarned);
          localStorage.clear();
        }
      }
    }
  });

  it('holds the figure on a summary screen once the run is decided', () => {
    const { game } = play('runner', 1, false);
    game.earn(50_000, 400, 20);
    game.decide();
    const shown = game.getScore();
    game.update(60);
    expect(game.getScore().coinsEarned).toBe(shown.coinsEarned);
    expect(game.getScore().timePlayedMs).toBe(20_000);
    game.restart();
    game.update(5);
    expect(game.getScore().timePlayedMs).toBe(5_000);
  });
});

describe('limits', () => {
  it.each(GAMES)('%s: one run never pays more than the cap', id => {
    const run = { gameId: id, score: 100_000_000, pickups: 1_000_000, timePlayedMs: ECONOMY.MAX_RUN_TIME_MS };
    const everything = UserService.getPerkModifiersForLevel(100);
    expect(runCoins(run, everything, ECONOMY.DAILY_CHALLENGE_MULTIPLIER)).toBe(ECONOMY.MAX_COINS_PER_RUN);
  });

  it('counts a sitting past four hours as four hours instead of rejecting it', () => {
    const long = { gameId: 'runner', score: 4_000, pickups: 300, timePlayedMs: 9 * 60 * 60 * 1000 };
    const session = validateTrustedGameSession(long);
    expect(session.timePlayedMs).toBe(ECONOMY.MAX_RUN_TIME_MS);
    expect(runCoins(long, NO_PERKS)).toBe(runCoins({ ...long, timePlayedMs: ECONOMY.MAX_RUN_TIME_MS }, NO_PERKS));
  });

  it('still checks the score against the capped time', () => {
    // Ice Hockey allows 1,000 a second over a grace of 90,000.
    expect(() =>
      validateTrustedGameSession({
        gameId: 'ice-hockey',
        score: 20_000_000,
        pickups: 0,
        timePlayedMs: 100 * 60 * 60 * 1000,
      })
    ).toThrow();
  });

  it('ignores junk instead of paying it', () => {
    for (const bad of [Number.NaN, -5, Number.POSITIVE_INFINITY]) {
      expect(runCoins({ gameId: 'runner', score: bad, pickups: bad, timePlayedMs: bad }, NO_PERKS)).toBe(0);
    }
  });
});

describe('farming', () => {
  const rich = (gameId: string, seconds: number) => ({
    gameId,
    score: 10_000_000,
    pickups: 10_000,
    timePlayedMs: seconds * 1000,
  });

  it.each(CAPPED)('%s: a run of a few seconds is worth next to nothing', id => {
    const perMinute = payoutRules(id).maxCoinsPerMinute!;
    expect(runCoins(rich(id, 0), NO_PERKS)).toBe(0);
    // Twenty three-second runs fill a minute: far less than the ceiling.
    expect(20 * runCoins(rich(id, 3), NO_PERKS)).toBeLessThanOrEqual(perMinute * 0.2);
  });

  it.each(CAPPED)('%s: restarting never beats playing on', id => {
    const whole = runCoins(rich(id, 120), NO_PERKS);
    for (const seconds of [1, 5, 10, 20, 60]) {
      expect((120 / seconds) * runCoins(rich(id, seconds), NO_PERKS)).toBeLessThanOrEqual(whole + 1);
    }
  });

  it('pays the guaranteed minimum only for a run that was played', () => {
    const arcadeAllowance = UserService.getPerkModifiersForLevel(11);
    expect(arcadeAllowance.minCoinsPerGame).toBe(20);
    const run = { gameId: 'tower-builder', score: 150, pickups: 0, timePlayedMs: ECONOMY.MIN_RUN_MS_FOR_MINIMUM };
    expect(runCoins(run, arcadeAllowance)).toBe(20);
    // Ended at once, or left idle with nothing to show.
    expect(runCoins({ ...run, timePlayedMs: 2_000 }, arcadeAllowance)).toBeLessThan(5);
    expect(runCoins({ ...run, score: 0 }, arcadeAllowance)).toBe(0);
  });
});
