import type { SongDef } from '../types';
import { copperKettle } from './copperKettle';
import { harvestReel } from './harvestReel';
import { neonOverprint } from './neonOverprint';
import { nightCourier } from './nightCourier';
import { paperLantern } from './paperLantern';
import { pixelParade } from './pixelParade';
import { staticBloom } from './staticBloom';
import { tidewater } from './tidewater';
import { velvetStaircase } from './velvetStaircase';

/** Tour order: three venues of three. */
export const SONGS: readonly SongDef[] = [
  paperLantern,
  tidewater,
  neonOverprint,
  velvetStaircase,
  copperKettle,
  harvestReel,
  pixelParade,
  staticBloom,
  nightCourier,
];

export const songById = (id: string): SongDef =>
  SONGS.find(s => s.id === id) ?? SONGS[0];
