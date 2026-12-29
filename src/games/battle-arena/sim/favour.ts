// The crowd's opinion of the player. It rewards doing different things well
// and cools when the player is hit or idles.

import { clamp } from './math';
import type { World } from './types';

export const favourLevel = (favour: number): number =>
  favour >= 100 ? 3 : favour >= 67 ? 2 : favour >= 34 ? 1 : 0;

export const favourMultiplier = (w: World): number =>
  1 + Math.min(2, favourLevel(w.favour));

export function gainFavour(w: World, amount: number, moveId?: string): void {
  let gain = amount;
  if (moveId) {
    const repeats = w.recentMoves.filter(m => m === moveId).length;
    if (repeats === 0) gain += 2;
    else gain *= 1 / (1 + repeats * 0.6);
    w.recentMoves.push(moveId);
    if (w.recentMoves.length > 4) w.recentMoves.shift();
  }
  const player = w.fighters.find(f => f.isPlayer);
  if (gain > 0 && player) {
    gain *= 1 + 0.4 * (player.boons.get('showboat') ?? 0);
  }
  setFavour(w, w.favour + gain);
}

export function setFavour(w: World, value: number): void {
  w.favour = clamp(value, 0, 100);
  w.tally.peakFavour = Math.max(w.tally.peakFavour, w.favour);
  const level = favourLevel(w.favour);
  if (level !== w.favourLevel) {
    if (level > w.favourLevel) w.events.push({ t: 'favour', level });
    w.favourLevel = level;
  }
}

/** Banks score at the crowd's current rate. */
export function award(w: World, base: number): void {
  w.tally.score += Math.round(base * favourMultiplier(w));
}
