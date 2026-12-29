// What is in store, how long it keeps.

import { GOODS, GOOD_IDS, type GoodId } from '../content/goods';
import type { Farm } from './types';

export const held = (farm: Farm, good: GoodId): number =>
  farm.stock[good]?.qty ?? 0;

export function store(farm: Farm, good: GoodId, qty: number): void {
  if (qty <= 0) return;
  const stack = farm.stock[good] ?? { qty: 0, age: 0 };
  // Fresh produce mixed in makes the whole pile a little younger.
  stack.age = (stack.age * stack.qty) / (stack.qty + qty);
  stack.qty += qty;
  farm.stock[good] = stack;
}

export function take(farm: Farm, good: GoodId, qty: number): number {
  const stack = farm.stock[good];
  if (!stack) return 0;
  const taken = Math.min(stack.qty, Math.max(0, Math.floor(qty)));
  stack.qty -= taken;
  if (stack.qty <= 0) delete farm.stock[good];
  return taken;
}

export const keepsFor = (farm: Farm, good: GoodId): number =>
  GOODS[good].keeps * (farm.upgrades.cellar > 0 ? 2 : 1);

/** Overnight: whatever has sat too long goes to the compost heap. */
export function spoil(farm: Farm): number {
  if (farm.goals.granary?.done) return 0;
  let lost = 0;
  for (const good of GOOD_IDS) {
    const stack = farm.stock[good];
    if (!stack) continue;
    stack.age += 1;
    const limit = keepsFor(farm, good);
    if (limit > 0 && stack.age > limit) {
      lost += take(farm, good, Math.ceil(stack.qty * 0.3));
    }
  }
  farm.compost += lost * 0.06;
  farm.ledger.lost += lost;
  return lost;
}
