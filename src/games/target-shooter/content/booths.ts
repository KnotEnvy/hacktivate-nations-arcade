// The five booths along the pier, in the order they open.

import { TIN_ALLEY } from './booth1';
import { JACK_BOX } from './booth2';
import { PENDULUM_HALL } from './booth3';
import { GUST_PIER } from './booth4';
import { TRICK_CELLAR } from './booth5';
import type { DrillDef } from './streams';

export interface BoothDef {
  name: string;
  /** What makes this booth's shooting different, in a few words. */
  knack: string;
  /** Five drills then the boss. */
  drills: readonly DrillDef[];
}

export const BOOTHS: readonly BoothDef[] = [
  { name: 'Tin Alley', knack: 'Moving belts', drills: TIN_ALLEY },
  { name: 'Jack-Box Saloon', knack: 'Pop-ups', drills: JACK_BOX },
  { name: 'Pendulum Hall', knack: 'Swings and ropes', drills: PENDULUM_HALL },
  { name: 'Gust Pier', knack: 'Wind and distance', drills: GUST_PIER },
  { name: 'Trick Cellar', knack: 'Ricochets', drills: TRICK_CELLAR },
];

export const ALL_DRILLS: readonly DrillDef[] = BOOTHS.flatMap(b => b.drills);

export const drillById = (id: string): DrillDef | undefined =>
  ALL_DRILLS.find(d => d.id === id);

export const bossOf = (booth: number): DrillDef => {
  const boss = BOOTHS[booth].drills.find(d => d.boss);
  if (!boss) throw new Error(`Booth ${booth} has no boss`);
  return boss;
};
