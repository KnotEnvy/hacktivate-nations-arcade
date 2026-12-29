// Lays out a place's traffic and water so every gap is survivable: a lane's
// members share one speed and are spread around a loop, so they never close up.

import { RIVER_ROWS, ROAD_ROWS, WIDTH } from '../content/layout';
import type { Place, VehicleKind } from '../content/places';
import type { Platform, Vehicle } from './types';

export const VEHICLE_WIDTH: Record<VehicleKind, number> = {
  car: 66,
  truck: 112,
  bus: 124,
  bike: 40,
  tractor: 72,
};

/**
 * Left edges travel a loop from LOW to LOW + LOOP. Both ends are off the
 * picture for anything up to 200 px long, so nothing pops into view.
 */
export const LOW = -200;
export const LOOP = WIDTH + 300;

export const CROC_WIDTH = 140;
export const CROC_HEAD = 40;

export function buildVehicles(place: Place, pace: number, rng: () => number): Vehicle[] {
  const out: Vehicle[] = [];
  let id = 0;
  place.road.forEach((lane, i) => {
    const w = VEHICLE_WIDTH[lane.kind];
    const slot = LOOP / lane.count;
    const phase = rng() * slot;
    const jitter = Math.min(70, Math.max(0, slot - w - 190));
    for (let n = 0; n < lane.count; n++) {
      out.push({
        id: id++,
        row: ROAD_ROWS[i],
        kind: lane.kind,
        x: wrap(LOW + phase + n * slot + (rng() - 0.5) * jitter),
        w,
        speed: lane.speed * pace,
        paint: Math.floor(rng() * 5),
        quiet: 0,
      });
    }
  });
  return out;
}

export function buildPlatforms(place: Place, pace: number, rng: () => number): Platform[] {
  const out: Platform[] = [];
  let id = 0;
  place.river.forEach((lane, i) => {
    const slot = LOOP / lane.count;
    const phase = rng() * slot;
    const crocAt = lane.croc ? Math.floor(rng() * lane.count) : -1;
    for (let n = 0; n < lane.count; n++) {
      const croc = n === crocAt;
      const kind = croc ? 'croc' : lane.kind;
      const w = croc ? CROC_WIDTH : lane.width;
      out.push({
        id: id++,
        row: RIVER_ROWS[i],
        kind,
        x: wrap(LOW + phase + n * slot),
        w,
        speed: lane.speed * pace,
        dives: kind === 'turtle' && n < (lane.divers ?? 0),
        clock: kind === 'lily' ? 0 : rng() * 2.5,
        state: 'up',
      });
    }
  });
  return out;
}

/** Keep a moving thing on its loop. */
export function wrap(x: number): number {
  return ((((x - LOW) % LOOP) + LOOP) % LOOP) + LOW;
}
