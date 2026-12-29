/** Points, combo, crowd and grade for one performance. */
import type { Difficulty } from '../chart/types';
import type { Judgement, Timing } from './judge';

export interface Modifiers {
  timing: Timing;
  mirror: boolean;
  /** Notes fade before they reach the line. */
  fade: boolean;
  noFail: boolean;
}

export const DEFAULT_MODS: Modifiers = {
  timing: 'standard',
  mirror: false,
  fade: false,
  noFail: false,
};

/** A flawless song. The shell pays one coin per hundred points. */
export const SONG_POINTS: Record<Difficulty, number> = {
  easy: 10000,
  normal: 15000,
  hard: 20000,
};

export function scoreMultiplier(mods: Modifiers): number {
  let m = 1;
  if (mods.timing === 'relaxed') m *= 0.85;
  if (mods.timing === 'strict') m *= 1.15;
  if (mods.fade) m *= 1.1;
  return m;
}

const POINTS: Record<Judgement, number> = {
  perfect: 1,
  great: 0.75,
  good: 0.45,
  miss: 0,
};

const ACCURACY: Record<Judgement, number> = {
  perfect: 1,
  great: 0.75,
  good: 0.45,
  miss: 0,
};

const CROWD: Record<Difficulty, Record<Judgement, number>> = {
  easy: { perfect: 1.6, great: 1.3, good: 0.7, miss: -2.8 },
  normal: { perfect: 1.2, great: 0.9, good: 0.3, miss: -3.8 },
  hard: { perfect: 1, great: 0.7, good: 0.1, miss: -4.2 },
};

/** Stray strikes cost this share of a note's accuracy. */
const STRAY_COST = 0.25;
const COMBO_FULL = 40;

export interface Tally {
  perfect: number;
  great: number;
  good: number;
  miss: number;
  strays: number;
  early: number;
  late: number;
  combo: number;
  maxCombo: number;
  score: number;
  /** 0..100. The room empties at zero. */
  crowd: number;
  /** Timing errors in seconds of every judged strike. */
  deltas: number[];
}

export const newTally = (crowd = 60): Tally => ({
  perfect: 0,
  great: 0,
  good: 0,
  miss: 0,
  strays: 0,
  early: 0,
  late: 0,
  combo: 0,
  maxCombo: 0,
  score: 0,
  crowd,
  deltas: [],
});

export interface ScoreContext {
  difficulty: Difficulty;
  /** Judged units in the whole chart. */
  units: number;
  points: number;
}

export function addVerdict(
  tally: Tally,
  judgement: Judgement,
  delta: number,
  context: ScoreContext
): void {
  tally[judgement]++;
  if (judgement === 'miss') {
    tally.combo = 0;
  } else {
    tally.combo++;
    tally.maxCombo = Math.max(tally.maxCombo, tally.combo);
    if (delta !== 0) tally.deltas.push(delta);
    if (judgement !== 'perfect' && delta < 0) tally.early++;
    if (judgement !== 'perfect' && delta > 0) tally.late++;
  }
  const ramp = 0.75 + 0.25 * (Math.min(tally.combo, COMBO_FULL) / COMBO_FULL);
  tally.score +=
    (context.points / Math.max(1, context.units)) * POINTS[judgement] * ramp;
  tally.crowd = Math.max(
    0,
    Math.min(100, tally.crowd + CROWD[context.difficulty][judgement])
  );
}

/** A stray also costs half a note's points, so mashing earns nothing. */
export function addStray(tally: Tally, context: ScoreContext): void {
  tally.strays++;
  tally.crowd = Math.max(0, tally.crowd - 0.8);
  const unit = context.points / Math.max(1, context.units);
  tally.score = Math.max(0, tally.score - unit / 2);
}

export const judged = (t: Tally): number =>
  t.perfect + t.great + t.good + t.miss;

/** 0..100 over the notes judged so far. */
export function accuracy(t: Tally): number {
  const total = judged(t) + t.strays * STRAY_COST;
  if (total === 0) return 100;
  const hit =
    t.perfect * ACCURACY.perfect +
    t.great * ACCURACY.great +
    t.good * ACCURACY.good;
  return (100 * hit) / total;
}

export type Grade = 'S+' | 'S' | 'A' | 'B' | 'C' | 'D';

export const GRADES: readonly Grade[] = ['D', 'C', 'B', 'A', 'S', 'S+'];

export function gradeOf(t: Tally): Grade {
  const a = accuracy(t);
  if (t.perfect === judged(t) && t.strays === 0 && judged(t) > 0) return 'S+';
  if (a >= 95) return 'S';
  if (a >= 90) return 'A';
  if (a >= 80) return 'B';
  if (a >= 68) return 'C';
  return 'D';
}

export const isFullCombo = (t: Tally): boolean => t.miss === 0 && judged(t) > 0;
