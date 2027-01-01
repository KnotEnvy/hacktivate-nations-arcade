// Stars, and the score a run may bank. Only beating your own best pays, so
// replaying an easy sheet earns nothing.

import { MAPS } from '../content/maps';
import { DIFFICULTIES, type World } from './world';
import type { Difficulty } from './types';

export function starsFor(world: World): number {
  if (world.phase !== 'won') return 0;
  const share = world.keepHp / world.keepMax;
  return share >= 0.9 ? 3 : share >= 0.5 ? 2 : 1;
}

const sheetValue = (mapIndex: number): number => 1000 + 150 * mapIndex;

/** What this attempt at a campaign sheet is worth. */
export function sheetPoints(
  mapIndex: number,
  difficulty: Difficulty,
  wavesCleared: number,
  stars: number
): number {
  const value = sheetValue(mapIndex) * DIFFICULTIES[difficulty].score;
  if (stars > 0) return Math.round(value + stars * 300);
  const share = Math.min(1, wavesCleared / MAPS[mapIndex].waves.length);
  return Math.round(value * 0.4 * share);
}

/** Endless pays by waves survived past the last scripted one. */
export function endlessPoints(
  difficulty: Difficulty,
  wavesBeyond: number
): number {
  return Math.round(
    Math.max(0, wavesBeyond) * 140 * DIFFICULTIES[difficulty].score
  );
}
