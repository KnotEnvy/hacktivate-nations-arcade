// The refit offered between sectors. Every one changes how the ship flies or
// shoots; a run never gets them all.
export type UpgradeId =
  | 'coils'
  | 'twin'
  | 'glass'
  | 'pierce'
  | 'slugs'
  | 'deflector'
  | 'burner'
  | 'retro'
  | 'magnet'
  | 'tail'
  | 'cooler'
  | 'hull'
  | 'chain'
  | 'seeker';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  /** At most eleven characters each, so they stay large on a phone. */
  lines: string[];
  max: number;
}

export const UPGRADES: UpgradeDef[] = [
  { id: 'coils', name: 'RAPID COILS', lines: ['FIRE', 'FASTER'], max: 3 },
  { id: 'twin', name: 'TWIN BARRELS', lines: ['TWO SHOTS', 'AT ONCE'], max: 1 },
  {
    id: 'glass',
    name: 'LONG GLASS',
    lines: ['SHOTS REACH', 'FURTHER'],
    max: 2,
  },
  { id: 'pierce', name: 'PIERCER', lines: ['SHOTS PASS', 'THROUGH'], max: 2 },
  {
    id: 'slugs',
    name: 'HEAVY SLUGS',
    lines: ['EACH HIT', 'BITES', 'DEEPER'],
    max: 2,
  },
  {
    id: 'deflector',
    name: 'DEFLECTOR',
    lines: ['SOAKS A HIT', 'COSTS YOUR', 'CHAIN'],
    max: 2,
  },
  {
    id: 'burner',
    name: 'AFTERBURNER',
    lines: ['HARDER', 'THRUST AND', 'TURN'],
    max: 2,
  },
  { id: 'retro', name: 'RETRO JETS', lines: ['HOLD DOWN', 'TO BRAKE'], max: 1 },
  {
    id: 'magnet',
    name: 'MAGNET',
    lines: ['PICKUPS', 'DRIFT TO', 'YOU'],
    max: 2,
  },
  {
    id: 'tail',
    name: 'TAIL GUN',
    lines: ['FIRES', 'ASTERN', 'AS WELL'],
    max: 1,
  },
  {
    id: 'cooler',
    name: 'WARP COOLER',
    lines: ['WARP READY', 'SOONER'],
    max: 2,
  },
  { id: 'hull', name: 'SPARE HULL', lines: ['ONE MORE', 'SHIP'], max: 1 },
  {
    id: 'chain',
    name: 'CHAIN SPARK',
    lines: ['KILLS ARC', 'TO', 'NEIGHBOURS'],
    max: 2,
  },
  { id: 'seeker', name: 'SEEKER', lines: ['SHOTS BEND', 'TO TARGETS'], max: 1 },
];

export type UpgradeLevels = Record<UpgradeId, number>;

export const noUpgrades = (): UpgradeLevels =>
  Object.fromEntries(UPGRADES.map(u => [u.id, 0])) as UpgradeLevels;
