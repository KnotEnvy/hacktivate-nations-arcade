// Spending scrap. Every function returns a new save, or null if not allowed.

import type { Loadout, ModId, RunnerId, WeaponId } from '../sim/types';
import { WEAPONS } from '../sim/weapons';
import { UPGRADES, type RustlineSave, type UpgradeId } from './save';

export const nextCost = (save: RustlineSave, id: UpgradeId): number | null =>
  UPGRADES.find(u => u.id === id)!.costs[save.upgrades[id]] ?? null;

export function buyUpgrade(save: RustlineSave, id: UpgradeId): RustlineSave | null {
  const cost = nextCost(save, id);
  if (cost === null || save.scrap < cost) return null;
  return { ...save, scrap: save.scrap - cost, upgrades: { ...save.upgrades, [id]: save.upgrades[id] + 1 } };
}

/** Buys a mod for a weapon already found, or fits / removes one already owned. */
export function pickMod(save: RustlineSave, weapon: WeaponId, mod: ModId): RustlineSave | null {
  const def = WEAPONS[weapon].mods.find(m => m.id === mod);
  if (!def || !save.weapons.includes(weapon)) return null;
  const equipped = { ...save.equipped };
  if (save.mods.includes(mod)) {
    if (equipped[weapon] === mod) delete equipped[weapon];
    else equipped[weapon] = mod;
    return { ...save, equipped };
  }
  if (save.scrap < def.cost) return null;
  equipped[weapon] = mod;
  return { ...save, scrap: save.scrap - def.cost, mods: [...save.mods, mod], equipped };
}

export function pickSecondary(save: RustlineSave, weapon: WeaponId): RustlineSave | null {
  if (weapon === 'rivet' || !save.weapons.includes(weapon)) return null;
  return { ...save, secondary: save.secondary === weapon ? null : weapon };
}

export const loadoutFor = (save: RustlineSave, runner: RunnerId = save.runner): Loadout => ({
  runner,
  rivetMod: save.equipped.rivet ?? null,
  secondary: save.secondary,
  secondaryMod: save.secondary ? (save.equipped[save.secondary] ?? null) : null,
  mods: { ...save.equipped },
  ...save.upgrades,
});
