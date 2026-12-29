// One game of bowling: your balls, the rival's, the running stats and what each
// ball earns.

import type { Skill } from './rival';
import { rivalRoll } from './rival';
import {
  applyRoll,
  isSplit,
  newGame,
  postedScore,
  scoreSheet,
  splitName,
  type LaneState,
  type RollOutcome,
} from './scoring';

export interface Tally {
  strikes: number;
  spares: number;
  gutterBalls: number;
  /** Strikes in a row, right now. */
  streak: number;
  maxStreak: number;
  /** Frames closed with a strike or spare. */
  cleanFrames: number;
  splitsConverted: number;
}

export interface Match {
  rolls: number[];
  state: LaneState;
  rivalRolls: number[];
  rivalState: LaneState;
  tally: Tally;
  /** The frame on the lane was left as a split. */
  split: boolean;
  /** Coin pickups earned so far. */
  pickups: number;
}

export const newMatch = (): Match => ({
  rolls: [],
  state: newGame(),
  rivalRolls: [],
  rivalState: newGame(),
  tally: { strikes: 0, spares: 0, gutterBalls: 0, streak: 0, maxStreak: 0, cleanFrames: 0, splitsConverted: 0 },
  split: false,
  pickups: 0,
});

export type CallKind = 'strike' | 'spare' | 'split' | 'gutter' | 'pins' | 'miss';

export interface Call {
  kind: CallKind;
  title: string;
  detail: string;
  coins: number;
  outcome: RollOutcome;
}

const STREAKS: Record<number, string> = {
  2: 'DOUBLE',
  3: 'TURKEY',
  4: 'FOUR-BAGGER',
  5: 'FIVE-BAGGER',
  6: 'SIX PACK',
  12: 'PERFECT GAME',
};

/** Records a ball that left `standing` pins up. */
export function bowl(match: Match, standing: readonly number[], gutter: boolean): Call {
  const before = match.state;
  const felled = before.standing - standing.length;
  const outcome = applyRoll(before, felled);
  match.rolls.push(felled);
  match.state = outcome.state;

  const tally = match.tally;
  const fullRack = before.fresh;
  let kind: CallKind = felled === 0 ? 'miss' : 'pins';
  let title = felled === 0 ? 'MISS' : `${felled} PIN${felled === 1 ? '' : 'S'}`;
  let detail = '';
  let coins = 0;

  if (gutter) {
    tally.gutterBalls++;
    if (felled === 0) {
      kind = 'gutter';
      title = 'GUTTER BALL';
    }
  }

  if (outcome.strike) {
    tally.strikes++;
    tally.streak++;
    tally.maxStreak = Math.max(tally.maxStreak, tally.streak);
    kind = 'strike';
    title = 'STRIKE';
    coins = 10;
    if (tally.streak >= 2) detail = STREAKS[Math.min(tally.streak, tally.streak >= 12 ? 12 : 6)];
    if (tally.streak === 3) coins += 25;
    else if (tally.streak > 3) coins += 15;
    // The tenth frame's first ball closes it; the fill balls do not count again.
    if (before.frame < 9 || before.ball === 0) tally.cleanFrames++;
  } else {
    if (fullRack) tally.streak = 0;
    if (outcome.spare) {
      tally.spares++;
      kind = 'spare';
      title = 'SPARE';
      coins = 5;
      if (before.frame < 9 || !before.tenthStrike) tally.cleanFrames++;
      if (match.split) {
        tally.splitsConverted++;
        detail = 'SPLIT CONVERTED';
        coins += 15;
      }
    } else if (fullRack && isSplit(standing)) {
      kind = 'split';
      title = 'SPLIT';
      detail = splitName(standing) ?? '';
    }
  }

  // A split only exists while its pins are still on the deck.
  match.split = !outcome.rerack && !outcome.frameOver && fullRack && isSplit(standing);
  match.pickups += coins;
  return { kind, title, detail, coins, outcome };
}

/** The rival bowls one whole frame; returns the pins of each ball. */
export function rivalFrame(match: Match, skill: Skill, rng: () => number): number[] {
  const thrown: number[] = [];
  let over = false;
  while (!over && match.rivalState.frame < 10) {
    const pins = rivalRoll(skill, match.rivalState, rng);
    const outcome = applyRoll(match.rivalState, pins);
    match.rivalRolls.push(pins);
    match.rivalState = outcome.state;
    thrown.push(pins);
    over = outcome.frameOver;
  }
  return thrown;
}

export const finalScore = (rolls: readonly number[]): number => postedScore(scoreSheet(rolls));

/** End-of-game coin bonus for a big score. */
export const scoreBonus = (score: number): number =>
  score >= 300 ? 100 : score >= 250 ? 50 : score >= 200 ? 25 : score >= 150 ? 10 : 0;
