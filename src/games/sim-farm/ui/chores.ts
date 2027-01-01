// One-tap rounds: everything ripe, everything dry, everything hungry.

import { ANIMALS, ANIMAL_IDS } from '../content/farm';
import { isRipe, ownedTiles, underGlass } from '../sim/rules';
import type { Command, Farm } from '../sim/types';
import { feedInStore } from '../sim/yard';
import { frostThreatens } from './stroke';

export interface Chore {
  id: 'cover' | 'harvest' | 'clear' | 'water' | 'tend' | 'deliver';
  label: string;
  count: number;
  commands: Command[];
}

export function chores(farm: Farm): Chore[] {
  const tiles = ownedTiles(farm);
  const out: Chore[] = [];
  const add = (id: Chore['id'], label: string, commands: Command[]) => {
    if (commands.length) {
      out.push({ id, label, count: commands.length, commands });
    }
  };
  const onTiles = (c: 'cover' | 'harvest' | 'clear' | 'water', when: (i: number) => boolean) =>
    tiles.filter(when).map((tile): Command => ({ c, tile }));

  if (farm.upgrades.cloth > 0) {
    add('cover', 'Cover', onTiles('cover', i => frostThreatens(farm, i)));
  }
  add('harvest', 'Pick', onTiles('harvest', i => isRipe(farm.tiles[i])));
  add(
    'clear',
    'Clear',
    onTiles('clear', i => farm.tiles[i].pest || farm.tiles[i].dead)
  );
  add(
    'water',
    'Water',
    onTiles('water', i => {
      const t = farm.tiles[i];
      return (
        t.crop !== null &&
        !t.dead &&
        !isRipe(t) &&
        t.water === 0 &&
        !underGlass(farm, i)
      );
    })
  );
  add(
    'tend',
    'Feed',
    ANIMAL_IDS.filter(
      id =>
        farm.animals[id] > 0 &&
        !farm.tended[id] &&
        feedInStore(farm) >= ANIMALS[id].eats * farm.animals[id]
    ).map((animal): Command => ({ c: 'tend', animal }))
  );
  add(
    'deliver',
    'Deliver',
    farm.orders
      .filter(o => (farm.stock[o.good]?.qty ?? 0) >= o.qty)
      .map((o): Command => ({ c: 'deliver', id: o.id }))
  );
  return out;
}

/** Stock with mouths and nothing to put in them. */
export const starving = (farm: Farm): boolean =>
  ANIMAL_IDS.some(
    id =>
      farm.animals[id] > 0 &&
      !farm.tended[id] &&
      feedInStore(farm) < ANIMALS[id].eats * farm.animals[id]
  );
