// Rustline's account save: workshop purchases and records. The parser accepts
// anything and always returns a complete, in-range state.

import { STAGE_ORDER } from '../content';
import type { DifficultyId, ModId, RunnerId, StageId, WeaponId } from '../sim/types';
import { WEAPON_IDS, WEAPONS } from '../sim/weapons';

export type UpgradeId = 'plating' | 'radiator' | 'dashCoil' | 'magnet' | 'punch' | 'spare';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  blurb: string;
  /** One price per level. */
  costs: number[];
}

export const UPGRADES: UpgradeDef[] = [
  { id: 'plating', name: 'Boiler Plate', blurb: 'One more health plate per level.', costs: [80, 180] },
  { id: 'radiator', name: 'Radiator Fins', blurb: 'Barrels heat 11% slower per level.', costs: [60, 120, 200] },
  { id: 'dashCoil', name: 'Dash Coil', blurb: 'Dash again sooner.', costs: [90, 170] },
  { id: 'punch', name: 'Proof Loads', blurb: 'Every weapon hits 12% harder per level.', costs: [100, 200, 320] },
  { id: 'magnet', name: 'Scrap Magnet', blurb: 'Pull salvage from further off.', costs: [40, 90] },
  { id: 'spare', name: 'Spare Ticket', blurb: 'One more life per campaign stage.', costs: [110, 240] },
];

/** Stage medals, stored as bits. */
export const MEDAL = { swift: 1, unbroken: 2, hoard: 4 } as const;

export interface RustlineSave {
  v: 1;
  scrap: number;
  upgrades: Record<UpgradeId, number>;
  weapons: WeaponId[];
  mods: ModId[];
  equipped: Partial<Record<WeaponId, ModId>>;
  secondary: WeaponId | null;
  runner: RunnerId;
  difficulty: DifficultyId;
  /** Null until chosen; then the default follows the input device. */
  autoFire: boolean | null;
  extraHealth: boolean;
  cleared: StageId[];
  medals: Partial<Record<StageId, number>>;
  bestScore: Partial<Record<StageId, number>>;
  /** Fastest boss rush in seconds. */
  rushBest: number | null;
}

export const freshSave = (): RustlineSave => ({
  v: 1,
  scrap: 0,
  upgrades: { plating: 0, radiator: 0, dashCoil: 0, magnet: 0, punch: 0, spare: 0 },
  weapons: ['rivet'],
  mods: [],
  equipped: {},
  secondary: null,
  runner: 'juno',
  difficulty: 'standard',
  autoFire: null,
  extraHealth: false,
  cleared: [],
  medals: {},
  bestScore: {},
  rushBest: null,
});

export const MAX_SCRAP = 999999;

const record = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

const whole = (value: unknown, max: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(max, Math.floor(value))) : 0;

const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

const list = <T extends string>(value: unknown, allowed: readonly T[]): T[] =>
  Array.isArray(value) ? allowed.filter(item => value.includes(item)) : [];

export function parseSave(raw: unknown): RustlineSave {
  const data = record(raw);
  const save = freshSave();
  save.scrap = whole(data.scrap, MAX_SCRAP);
  const upgrades = record(data.upgrades);
  for (const def of UPGRADES) save.upgrades[def.id] = whole(upgrades[def.id], def.costs.length);

  save.weapons = list(data.weapons, WEAPON_IDS);
  if (!save.weapons.includes('rivet')) save.weapons.unshift('rivet');
  const allMods = WEAPON_IDS.flatMap(id => WEAPONS[id].mods.map(m => m.id));
  save.mods = list(data.mods, allMods);
  const equipped = record(data.equipped);
  for (const id of WEAPON_IDS) {
    const mod = WEAPONS[id].mods.find(m => m.id === equipped[id] && save.mods.includes(m.id));
    if (mod) save.equipped[id] = mod.id;
  }
  const secondary = save.weapons.find(id => id === data.secondary && id !== 'rivet');
  save.secondary = secondary ?? null;

  save.runner = oneOf<RunnerId>(data.runner, ['juno', 'holt'], 'juno');
  save.difficulty = oneOf<DifficultyId>(data.difficulty, ['rookie', 'standard', 'ironline'], 'standard');
  save.autoFire = typeof data.autoFire === 'boolean' ? data.autoFire : null;
  save.extraHealth = data.extraHealth === true;
  save.cleared = list(data.cleared, STAGE_ORDER);
  const medals = record(data.medals);
  const best = record(data.bestScore);
  for (const id of STAGE_ORDER) {
    const bits = whole(medals[id], 7);
    if (bits) save.medals[id] = bits;
    const score = whole(best[id], 9999999);
    if (score) save.bestScore[id] = score;
  }
  const rush = data.rushBest;
  save.rushBest = typeof rush === 'number' && Number.isFinite(rush) && rush > 0 ? rush : null;
  return save;
}
