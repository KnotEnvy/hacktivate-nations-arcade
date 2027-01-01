// Best strokes and medals per hole, rounds played and the chosen ball.

import { GameSave } from '@/games/shared/save/GameSave';
import { BALL_SKINS } from '../content/balls';
import { HOLES } from '../content/holes';
import { STROKE_LIMIT, firstMedalFor, medalFor } from './scoring';

export interface GolfSave {
  version: 1;
  /** Best strokes per hole; 0 = never finished. */
  best: number[];
  /** Best medal ever earned per hole. Kept, so a harder target takes nothing back. */
  medals: number[];
  bestRound: number;
  rounds: number;
  ball: string;
}

const count = (v: unknown, max: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0;

export function parseSave(raw: unknown): GolfSave {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const best = Array.isArray(r.best) ? r.best : [];
  const ball = BALL_SKINS.find(skin => skin.id === r.ball)?.id ?? 'classic';
  const strokes = HOLES.map((_, i) => count(best[i], STROKE_LIMIT));
  const medals = Array.isArray(r.medals) ? r.medals : null;
  return {
    version: 1,
    best: strokes,
    // A save from before medals were stored keeps what its scores earned then.
    medals: HOLES.map((hole, i) =>
      medals ? Math.max(count(medals[i], 3), medalFor(strokes[i], hole)) : firstMedalFor(strokes[i], hole.par)
    ),
    bestRound: count(r.bestRound, STROKE_LIMIT * HOLES.length),
    rounds: count(r.rounds, 1_000_000),
    ball,
  };
}

export const golfSave = new GameSave<GolfSave>('mini-golf', parseSave);

export const savedMedalPoints = (save: GolfSave): number => save.medals.reduce((sum, medal) => sum + medal, 0);

export function recordHole(save: GolfSave, hole: number, strokes: number): boolean {
  save.medals[hole] = Math.max(save.medals[hole], medalFor(strokes, HOLES[hole]));
  const old = save.best[hole];
  if (old && old <= strokes) return false;
  save.best[hole] = strokes;
  return old > 0;
}

export function recordRound(save: GolfSave, strokes: number): boolean {
  save.rounds++;
  const better = !save.bestRound || strokes < save.bestRound;
  if (better) save.bestRound = strokes;
  return better;
}
