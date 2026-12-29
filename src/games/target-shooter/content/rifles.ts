// The four guns on the rack and the parts the bench can improve. Each gun
// gives something up: speed costs steadiness, reach costs rate of fire,
// spread costs the decoys.

export type RifleId = 'penny' | 'repeater' | 'longcase' | 'salt';

export interface RifleDef {
  id: RifleId;
  name: string;
  /** Shown on the bench, short enough for a phone. */
  pitch: string;
  cost: number;
  mag: number;
  /** Seconds between shots. */
  interval: number;
  reload: number;
  /** Sway radius in pixels. */
  sway: number;
  kick: number;
  drift: number;
  drop: number;
  velocity: number;
  spread: number;
  pierce: number;
  /** Multiplies every hit. */
  score: number;
  /** Multiplies the centre bonus. */
  bull: number;
}

export const RIFLES: readonly RifleDef[] = [
  {
    id: 'penny',
    name: 'Penny Lever',
    pitch: 'Honest all-rounder',
    cost: 0,
    mag: 6,
    interval: 0.32,
    reload: 1.5,
    sway: 6,
    kick: 16,
    drift: 1,
    drop: 1,
    velocity: 1,
    spread: 0,
    pierce: 0,
    score: 1,
    bull: 1,
  },
  {
    id: 'repeater',
    name: 'Nickel Repeater',
    pitch: 'Fast and fidgety',
    cost: 45,
    mag: 10,
    interval: 0.16,
    reload: 1.9,
    sway: 9.5,
    kick: 13,
    drift: 1.35,
    drop: 1.3,
    velocity: 1,
    spread: 0,
    pierce: 0,
    score: 0.95,
    bull: 1,
  },
  {
    id: 'longcase',
    name: 'Longcase',
    pitch: 'Steady, goes through',
    cost: 90,
    mag: 4,
    interval: 0.78,
    reload: 2.1,
    sway: 2.6,
    kick: 30,
    drift: 0.4,
    drop: 0.3,
    velocity: 2.2,
    spread: 0,
    pierce: 1,
    score: 1.1,
    bull: 1.5,
  },
  {
    id: 'salt',
    name: 'Salt Cannon',
    pitch: 'Wide, two shells',
    cost: 70,
    mag: 2,
    interval: 0.3,
    reload: 1.15,
    sway: 7,
    kick: 34,
    drift: 1.6,
    drop: 1.5,
    velocity: 0.85,
    spread: 24,
    pierce: 0,
    score: 0.72,
    bull: 0,
  },
];

export const rifleById = (id: string): RifleDef =>
  RIFLES.find(r => r.id === id) ?? RIFLES[0];

export type UpgradeId = 'stock' | 'action' | 'sights' | 'magazine' | 'lungs';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  effect: string;
  costs: readonly number[];
}

export const UPGRADES: readonly UpgradeDef[] = [
  {
    id: 'stock',
    name: 'Walnut stock',
    effect: 'Less sway',
    costs: [12, 22, 36],
  },
  {
    id: 'action',
    name: 'Oiled action',
    effect: 'Quicker handling',
    costs: [12, 22, 36],
  },
  {
    id: 'sights',
    name: 'Brass sights',
    effect: 'Easier precision',
    costs: [10, 20, 30],
  },
  {
    id: 'magazine',
    name: 'Deep magazine',
    effect: 'One more round',
    costs: [18, 34],
  },
  {
    id: 'lungs',
    name: 'Deep breath',
    effect: 'Steady for longer',
    costs: [10, 18, 28],
  },
];

export type UpgradeLevels = Record<UpgradeId, number>;

export const noUpgrades = (): UpgradeLevels => ({
  stock: 0,
  action: 0,
  sights: 0,
  magazine: 0,
  lungs: 0,
});

/** A rifle with the bench's work on it. */
export interface Loadout extends RifleDef {
  /** Centre radius as a fraction of the target. */
  bullRadius: number;
  /** Width of the reload window as a fraction of the reload. */
  window: number;
  breathSeconds: number;
}

export function buildLoadout(
  id: string,
  levels: UpgradeLevels = noUpgrades()
): Loadout {
  const base = rifleById(id);
  return {
    ...base,
    mag: base.mag + levels.magazine,
    sway: base.sway * (1 - 0.14 * levels.stock),
    kick: base.kick * (1 - 0.08 * levels.stock),
    interval: base.interval * (1 - 0.07 * levels.action),
    reload: base.reload * (1 - 0.11 * levels.action),
    bullRadius: 0.32 + 0.035 * levels.sights,
    window: 0.17 * (1 + 0.22 * levels.sights),
    breathSeconds: 2.4 * (1 + 0.35 * levels.lungs),
  };
}
