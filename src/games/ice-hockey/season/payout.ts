// What a match is worth. Strong opponents and hard settings pay; weak teams,
// replays and short games pay less, so there is nothing to farm.

import {
  DIFFICULTIES,
  PERIOD_PAYOUT,
  type Assists,
  type DifficultyId,
  type PeriodChoice,
} from '../content/rules';
import { teamById, teamRating } from '../content/teams';

export type Occasion = 'regular' | 'semi' | 'final' | 'exhibition' | 'shootout';

const OCCASION: Record<Occasion, number> = {
  regular: 1,
  semi: 1.25,
  final: 1.5,
  exhibition: 0.35,
  shootout: 0.3,
};

export const GOAL_POINTS = 300;
/** Goals beyond this pay nothing: running up a score is not a job. */
export const PAID_GOALS = 8;
export const WIN_POINTS = 3000;
export const TIE_POINTS = 1200;
export const SHUTOUT_POINTS = 1000;
export const PLAYED_POINTS = 400;
export const TITLE_POINTS = 12000;

export interface PayoutContext {
  occasion: Occasion;
  difficulty: DifficultyId;
  team: string;
  opponent: string;
  length: PeriodChoice;
  assists: Assists;
  /** Times this exact match has already paid out. */
  repeats: number;
}

export function payoutMultiplier(c: PayoutContext): number {
  const ratio =
    teamRating(teamById(c.opponent)) / teamRating(teamById(c.team));
  const strength = Math.max(0.5, Math.min(1.4, ratio ** 4));
  const friendly = c.occasion === 'exhibition' || c.occasion === 'shootout';
  const stale = friendly
    ? Math.max(0.1, 1 / (1 + c.repeats * 0.7))
    : c.repeats > 0
      ? 0.2
      : 1;
  return (
    DIFFICULTIES[c.difficulty].payout *
    OCCASION[c.occasion] *
    strength *
    stale *
    (friendly ? 1 : PERIOD_PAYOUT[c.length]) *
    (c.occasion === 'exhibition' ? PERIOD_PAYOUT[c.length] : 1) *
    (c.assists.slowPuck ? 0.85 : 1) *
    (c.assists.passAim ? 1 : 1.05) *
    (c.assists.shotAim ? 1 : 1.05)
  );
}

export const goalPoints = (multiplier: number, goalNumber: number): number =>
  goalNumber > PAID_GOALS ? 0 : Math.round(GOAL_POINTS * multiplier);

export function resultPoints(
  multiplier: number,
  mine: number,
  theirs: number,
  champion: boolean
): number {
  const base =
    PLAYED_POINTS +
    (mine > theirs ? WIN_POINTS : mine === theirs ? TIE_POINTS : 0) +
    (theirs === 0 && mine > 0 ? SHUTOUT_POINTS : 0) +
    (champion ? TITLE_POINTS : 0);
  return Math.round(base * multiplier);
}
