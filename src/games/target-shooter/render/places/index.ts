// Where each booth stands, in the order the night wears on.

import {
  blit,
  exactLayer,
  makeLayer,
  pixelsPerUnit,
  type Ctx,
  type Layer,
} from '../kit';
import { ALLEY } from './alley';
import { CELLAR } from './cellar';
import { HALL } from './hall';
import { PIER } from './pier';
import { SALOON } from './saloon';
import type { Place } from './shared';

export type { CrowdLook, Place } from './shared';

export const PLACES: readonly Place[] = [ALLEY, SALOON, HALL, PIER, CELLAR];

export const placeOf = (booth: number): Place =>
  PLACES[Math.max(0, Math.min(PLACES.length - 1, booth))];

const painted = new Map<number, Layer>();

const sized = new Map<string, Layer>();

/** `exact` paints the still part at the size it shows, for the upright view. */
export function drawPlace(
  ctx: Ctx,
  booth: number,
  t: number,
  exact = false
): void {
  const place = placeOf(booth);
  let layer = painted.get(booth);
  if (exact) {
    layer = exactLayer(
      sized,
      `${booth}`,
      800,
      486,
      pixelsPerUnit(ctx),
      c => place.paint(c)
    );
  } else if (!layer) {
    layer = makeLayer(800, 486, c => place.paint(c));
    painted.set(booth, layer);
  }
  blit(ctx, layer!);
  place.live(ctx, t);
}
