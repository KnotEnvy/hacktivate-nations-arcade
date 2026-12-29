// What a finished match means: points, career, the league table and the
// metrics achievements are matched against.

import type { Occasion } from '../../season/payout';
import { PAID_GOALS, resultPoints } from '../../season/payout';
import {
  nextFixture,
  placeOf,
  playoffTeams,
  recordResult,
  ROUNDS,
} from '../../season/season';
import type { DifficultyId, PeriodChoice } from '../../content/rules';
import type { Team } from '../../content/teams';
import type { Snapshot } from '../../season/season';
import type { GoalRecord, Match, SideStats } from '../../sim/types';
import type { App } from '../app';

export interface MatchSetup {
  occasion: Exclude<Occasion, 'shootout'>;
  home: Team;
  away: Team;
  difficulty: DifficultyId;
  length: PeriodChoice;
  /** Where payouts for this fixture are counted. */
  paidKey: string;
  multiplier: number;
  resume: Snapshot | null;
}

export interface Summary {
  setup: MatchSetup;
  score: [number, number];
  stats: [SideStats, SideStats];
  goals: GoalRecord[];
  overtime: boolean;
  headline: string;
  /** One line about the league or cup. */
  note: string;
  points: number;
  trainingEarned: number;
  champion: boolean;
}

/** The run's best so far: one run can hold several matches. */
export function trackMetrics(app: App, m: Match): void {
  const { metrics } = app;
  const tally = new Map<number, number>();
  for (const g of m.goals) {
    if (g.side === 0) tally.set(g.number, (tally.get(g.number) ?? 0) + 1);
  }
  const hatTricks = [...tally.values()].filter(n => n >= 3).length;
  metrics.ih_goals = Math.max(metrics.ih_goals, m.score[0]);
  metrics.ih_hits = Math.max(metrics.ih_hits, m.stats[0].hits);
  metrics.ih_one_timer_goals = Math.max(
    metrics.ih_one_timer_goals,
    m.stats[0].oneTimerGoals
  );
  metrics.ih_power_play_goals = Math.max(
    metrics.ih_power_play_goals,
    m.stats[0].powerPlayGoals
  );
  metrics.ih_hat_tricks = Math.max(
    metrics.ih_hat_tricks,
    Math.min(3, hatTricks)
  );
}

/** `paidGoals` is how many of the person's goals have already scored points. */
export function settle(
  app: App,
  m: Match,
  setup: MatchSetup,
  goalTotal: number
): Summary {
  const [mine, theirs] = m.score;
  const won = mine > theirs;
  const tied = mine === theirs;
  const overtime = m.period > 3;
  const { profile, metrics } = app;
  const season = setup.occasion === 'exhibition' ? null : profile.season;

  let note = 'Friendly match';
  let trainingEarned = 0;
  let champion = false;
  if (season) {
    const stage = setup.occasion;
    trainingEarned = recordResult(season, mine, theirs, overtime);
    season.suspended = null;
    champion = season.stage === 'done' && season.champion === season.team;
    if (season.stage === 'done') {
      profile.career.seasons++;
      profile.seasonSeed++;
      if (champion) profile.career.titles++;
    }
    if (stage === 'regular') {
      const place = placeOf(season, season.team);
      const inPlayoffs =
        season.stage !== 'regular' &&
        playoffTeams(season).includes(season.team);
      if (inPlayoffs) {
        metrics.ih_playoffs = 1;
        note = `Finished ${ordinal(place)}. You are in the playoffs!`;
      } else if (season.stage === 'done' || season.round >= ROUNDS) {
        note = `Finished ${ordinal(place)}. No playoffs this year.`;
      } else {
        note = `${ordinal(place)} in the league after round ${season.round}`;
      }
    } else if (stage === 'semi') {
      note = won ? 'On to the Cup Final!' : 'Knocked out in the semi-final';
    } else if (champion) {
      note = 'The Harbour Cup is yours';
    } else if (season.stage === 'done') {
      note = 'The Cup goes across the water';
    } else {
      note = nextFixture(season)
        ? `The final: game ${season.round + 1} next`
        : 'Season over';
    }
    if (champion) metrics.ih_championships = 1;
  }

  trackMetrics(app, m);
  if (won) {
    metrics.ih_wins = 1;
    profile.career.wins++;
    if (setup.difficulty === 'elite') metrics.ih_elite_wins = 1;
    if (theirs === 0) metrics.ih_shutouts = 1;
  } else if (tied) {
    profile.career.ties++;
  } else {
    profile.career.losses++;
  }
  profile.career.goals += mine;

  const bonus = resultPoints(setup.multiplier, mine, theirs, champion);
  app.award(bonus);
  app.save();

  return {
    setup,
    score: [mine, theirs],
    stats: [{ ...m.stats[0] }, { ...m.stats[1] }],
    goals: [...m.goals],
    overtime,
    headline: champion
      ? 'CHAMPIONS'
      : won
        ? overtime
          ? 'OVERTIME WIN'
          : 'VICTORY'
        : tied
          ? 'HONOURS EVEN'
          : overtime
            ? 'OVERTIME LOSS'
            : 'DEFEAT',
    note,
    points:
      bonus +
      Math.round(setup.multiplier * 300) * Math.min(goalTotal, PAID_GOALS),
    trainingEarned,
    champion,
  };
}

export const ordinal = (n: number): string => {
  const tail = n % 100 >= 11 && n % 100 <= 13 ? 0 : n % 10;
  return `${n}${tail === 1 ? 'st' : tail === 2 ? 'nd' : tail === 3 ? 'rd' : 'th'}`;
};
