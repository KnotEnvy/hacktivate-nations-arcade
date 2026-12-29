import type { Upgrades } from '../sim/types';

export interface UpgradeDefinition {
  id: keyof Upgrades;
  name: string;
  description: string;
  maxLevel: number;
  baseCost: number;
  costMultiplier: number;
}

export const UPGRADES: UpgradeDefinition[] = [
  {
    id: 'maxHp',
    name: 'Hull Plating',
    description: '+1 hull plate',
    maxLevel: 5,
    baseCost: 30,
    costMultiplier: 1.5,
  },
  {
    id: 'fireRate',
    name: 'Rapid Cycling',
    description: '+10% fire rate',
    maxLevel: 5,
    baseCost: 40,
    costMultiplier: 1.6,
  },
  {
    id: 'moveSpeed',
    name: 'Thruster Boost',
    description: '+10% speed',
    maxLevel: 5,
    baseCost: 35,
    costMultiplier: 1.5,
  },
  {
    id: 'startingBombs',
    name: 'Bomb Bay',
    description: '+1 bomb each stage',
    maxLevel: 3,
    baseCost: 50,
    costMultiplier: 2,
  },
  {
    id: 'coinMagnet',
    name: 'Tractor Beam',
    description: 'Longer pickup reach',
    maxLevel: 5,
    baseCost: 25,
    costMultiplier: 1.4,
  },
  {
    id: 'critChance',
    name: 'Targeting CPU',
    description: '+5% double damage',
    maxLevel: 5,
    baseCost: 45,
    costMultiplier: 1.7,
  },
  {
    id: 'shieldDuration',
    name: 'Shield Capacitor',
    description: '+2s of shield',
    maxLevel: 3,
    baseCost: 55,
    costMultiplier: 1.8,
  },
  {
    id: 'startingWeapon',
    name: 'Weapons Bay',
    description: '+1 minimum gun level',
    maxLevel: 2,
    baseCost: 80,
    costMultiplier: 2.5,
  },
];

export const noUpgrades = (): Upgrades => ({
  maxHp: 0,
  fireRate: 0,
  moveSpeed: 0,
  startingBombs: 0,
  coinMagnet: 0,
  critChance: 0,
  shieldDuration: 0,
  startingWeapon: 0,
});

export const upgradeCost = (def: UpgradeDefinition, level: number): number =>
  Math.floor(def.baseCost * Math.pow(def.costMultiplier, level));
