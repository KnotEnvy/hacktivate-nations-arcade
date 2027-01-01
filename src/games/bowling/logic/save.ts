// What a bowler keeps: league wins, best games, trick stars and the chosen ball.

import { GameSave } from '@/games/shared/save/GameSave';
import { BALLS, BALL_ORDER, type BallId } from '../content/balls';
import { RIVALS } from '../content/rivals';
import { TRICKS } from '../content/tricks';

export interface BowlSave {
  version: 1;
  /** Rivals beaten, in ladder order: 0..6. */
  beaten: number;
  bestGame: number;
  /** Best score against each rival. */
  bestByRival: number[];
  /** 0..3 per trick shot. */
  trickStars: number[];
  games: number;
  ball: BallId;
}

const count = (v: unknown, max: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0;

const list = (v: unknown, length: number, max: number): number[] => {
  const from = Array.isArray(v) ? v : [];
  return Array.from({ length }, (_, i) => count(from[i], max));
};

export function parseSave(raw: unknown): BowlSave {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const save: BowlSave = {
    version: 1,
    beaten: count(r.beaten, RIVALS.length),
    bestGame: count(r.bestGame, 300),
    bestByRival: list(r.bestByRival, RIVALS.length, 300),
    trickStars: list(r.trickStars, TRICKS.length, 3),
    games: count(r.games, 1_000_000),
    ball: 'house',
  };
  const ball = BALL_ORDER.find(id => id === r.ball);
  if (ball && ballUnlocked(save, ball)) save.ball = ball;
  return save;
}

export const bowlSave = new GameSave<BowlSave>('bowling', parseSave);

/** How many rivals must be beaten before a ball is yours. */
export const ballNeeds = (id: BallId): number =>
  id === 'house' || id === 'spare' ? 0 : id === 'crown' ? RIVALS.length : RIVALS.findIndex(r => r.reward === id) + 1;

export const ballUnlocked = (save: BowlSave, id: BallId): boolean => Boolean(BALLS[id]) && save.beaten >= ballNeeds(id);

export const totalStars = (save: BowlSave): number => save.trickStars.reduce((a, b) => a + b, 0);

export const tricksCleared = (save: BowlSave): number => save.trickStars.filter(s => s > 0).length;

/** Trick shots open one at a time. */
export const trickOpen = (save: BowlSave, index: number): boolean => index === 0 || save.trickStars[index - 1] > 0;
