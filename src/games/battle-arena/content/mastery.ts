// What a fighter earns by being played, and which fighters start locked.

import type { KindId } from '../sim/types';

export const LEVEL_XP = [
  0, 300, 800, 1500, 2400, 3500, 4800, 6400, 8300, 10500,
];

export const masteryLevel = (xp: number): number => {
  let level = 1;
  for (let i = 1; i < LEVEL_XP.length; i++) {
    if (xp >= LEVEL_XP[i]) level = i + 1;
  }
  return level;
};

/** Boons a mastered fighter carries into every run. */
export const KEEPSAKES: Record<KindId, [string, string]> = {
  vela: ['wide-guard', 'counterweight'],
  brugg: ['thick-hide', 'breaker'],
  sable: ['featherfoot', 'slipstream'],
  oryx: ['long-reach', 'finisher'],
  juno: ['keen-edge', 'quake-step'],
  pell: ['war-drum', 'showboat'],
};

export const keepsakes = (kind: KindId, level: number): string[] =>
  KEEPSAKES[kind].slice(0, level >= 8 ? 2 : level >= 5 ? 1 : 0);

export const HEAVY_LEVEL = 2;
export const SPECIAL_LEVEL = 4;

export const MASTERY_REWARDS: Array<{ level: number; text: string }> = [
  { level: HEAVY_LEVEL, text: 'A second heavy' },
  { level: 3, text: 'Dusk colours' },
  { level: SPECIAL_LEVEL, text: 'A second signature' },
  { level: 5, text: 'First keepsake' },
  { level: 6, text: 'Ivory colours' },
  { level: 8, text: 'Second keepsake' },
  { level: 10, text: 'Legend of the Sands' },
];

/** Colour sets the player may wear: index into the art's palette list. */
export const paletteCount = (level: number): number =>
  level >= 6 ? 3 : level >= 3 ? 2 : 1;

export interface Totals {
  boutsWon: number;
  champions: number;
}

export const LOCKS: Partial<
  Record<KindId, { text: string; met: (t: Totals) => boolean }>
> = {
  juno: { text: 'Win 4 bouts', met: t => t.boutsWon >= 4 },
  pell: { text: 'Fell a champion', met: t => t.champions >= 1 },
};

export const unlocked = (kind: KindId, totals: Totals): boolean =>
  LOCKS[kind]?.met(totals) ?? true;
