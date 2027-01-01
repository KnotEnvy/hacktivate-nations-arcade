// What a tower can actually do where it stands: its own stats, then its paint,
// the ground, its bastions and the sheet's rule.

import { BASTION_DAMAGE, BASTION_RANGE } from '../content/crests';
import { statsOf, type TowerStats } from '../content/towers';
import { colOf, rowOf } from './board';
import type { Crest, Tower } from './types';
import { mapOf, type World } from './world';

export const LAMP_REACH = 2.6;

export function crestsOf(world: World, cell: number): Crest[] {
  const block = world.blocks[cell];
  if (!block || (!block.h && !block.v)) return [];
  const out: Crest[] = [];
  for (const b of world.bastions) {
    if (b.id === block.h || b.id === block.v) out.push(b.crest);
  }
  return out;
}

export function lit(world: World, cell: number): boolean {
  const c = colOf(cell);
  const r = rowOf(cell);
  return world.layout.terrain.some(
    (t, i) =>
      t === 'lamp' &&
      Math.hypot(colOf(i) - c, rowOf(i) - r) <= LAMP_REACH + 1e-6
  );
}

export interface Effective extends TowerStats {
  lookout: boolean;
  mint: boolean;
}

/** `tower` may be a plan that has not been built. */
export function effectiveStats(
  world: World,
  tower: Pick<Tower, 'kind' | 'level' | 'branch' | 'cell'>
): Effective {
  const base = statsOf(tower.kind, tower.level, tower.branch);
  const block = world.blocks[tower.cell];
  const ground = world.layout.terrain[tower.cell];
  let damage = base.damage;
  let rate = base.rate;
  let range = base.range;
  if (block?.paint === 'coral') damage *= 1.2;
  if (block?.paint === 'moss') rate *= 1.2;
  if (block?.paint === 'plum') range += 0.6;
  if (ground === 'brass') rate *= 1.35;
  if (ground === 'stud') range += 1;
  if (block && (block.h || block.v)) {
    damage *= BASTION_DAMAGE;
    range += BASTION_RANGE;
  }
  const crests = crestsOf(world, tower.cell);
  if (crests.includes('gears')) rate *= 1.3;
  const lookout = crests.includes('lookout');
  if (lookout) range += 1.2;
  if (mapOf(world).rule === 'lamps') {
    range += lit(world, tower.cell) ? 0.6 : -0.4;
  }
  return {
    ...base,
    damage,
    rate,
    range,
    dot: base.dot && base.dot * (block?.paint === 'coral' ? 1.2 : 1),
    lookout,
    mint: crests.includes('mint'),
  };
}
