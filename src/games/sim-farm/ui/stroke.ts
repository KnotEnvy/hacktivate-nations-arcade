// What a tap or drag on the field means. The first tile of a drag fixes the job,
// so sweeping to water never digs up a neighbour.

import { CROPS, type CropId } from '../content/crops';
import { canSow, isRipe, owns, underGlass } from '../sim/rules';
import type { Command, Farm } from '../sim/types';
import type { SoilChoice, Tool } from './app';

export type Stroke =
  | 'till'
  | 'sow'
  | 'tillsow'
  | 'pick'
  | 'water'
  | 'harvest'
  | 'clear'
  | 'cover'
  | 'compost'
  | 'fert';

export interface Hand {
  tool: Tool;
  seed: CropId | null;
  soil: SoilChoice;
}

/** A tender crop that will not survive tonight without cloth or glass. */
export function frostThreatens(farm: Farm, i: number): boolean {
  const tile = farm.tiles[i];
  return (
    farm.sky[0].w === 'frost' &&
    tile.crop !== null &&
    !tile.dead &&
    !tile.covered &&
    CROPS[tile.crop].frostTender &&
    !underGlass(farm, i)
  );
}

export function strokeFor(farm: Farm, hand: Hand, i: number): Stroke | null {
  if (!owns(farm, i)) return null;
  const tile = farm.tiles[i];
  const sowable = hand.seed !== null && canSow(farm, i, hand.seed);
  switch (hand.tool) {
    case 'hand':
      if (tile.dead || tile.pest) return 'clear';
      if (isRipe(tile)) return 'harvest';
      if (!tile.tilled) return 'till';
      if (!tile.crop) return sowable ? 'sow' : 'pick';
      if (farm.upgrades.cloth > 0 && frostThreatens(farm, i)) return 'cover';
      return tile.water === 0 ? 'water' : null;
    case 'seed':
      if (tile.crop) return null;
      if (!tile.tilled) return sowable ? 'tillsow' : 'till';
      return sowable ? 'sow' : 'pick';
    case 'water':
      return tile.tilled && !tile.dead && tile.water < 5 ? 'water' : null;
    case 'soil':
      if (hand.soil === 'dig') return tile.crop ? 'clear' : null;
      return hand.soil === 'compost' ? 'compost' : 'fert';
  }
}

/** The commands a stroke of this kind sends for one tile (none if it does not fit). */
export function commandsFor(
  farm: Farm,
  hand: Hand,
  stroke: Stroke,
  i: number
): Command[] {
  const fits = strokeFor(farm, hand, i);
  // A dig stroke with seed in hand keeps sowing the ground already dug.
  const same =
    fits === stroke ||
    (stroke === 'tillsow' && fits === 'sow') ||
    (stroke === 'sow' && fits === 'tillsow');
  if (!same || !fits) return [];
  switch (fits) {
    case 'pick':
      return [];
    case 'sow':
      return hand.seed ? [{ c: 'sow', tile: i, crop: hand.seed }] : [];
    case 'tillsow':
      return hand.seed
        ? [
            { c: 'till', tile: i },
            { c: 'sow', tile: i, crop: hand.seed },
          ]
        : [];
    case 'fert':
      return hand.soil === 'compost' || hand.soil === 'dig'
        ? []
        : [{ c: 'fert', tile: i, which: hand.soil }];
    default:
      return [{ c: fits, tile: i }];
  }
}
