// Crew rank is the one progression axis: every floor ever placed earns it.

export interface TowerSave {
  v: 1;
  xp: number;
  best: number;
  job: number;
}

export interface Rank {
  name: string;
  xp: number;
  perk: string;
}

export const RANKS: readonly Rank[] = [
  { name: 'LABOURER', xp: 0, perk: 'A crane and a dream' },
  { name: 'APPRENTICE', xp: 30, perk: 'More supply balloons' },
  { name: 'RIGGER', xp: 80, perk: 'Start with steel in hold' },
  { name: 'FOREMAN', xp: 160, perk: 'Slow-motion lasts longer' },
  { name: 'ENGINEER', xp: 280, perk: 'Wider perfect window' },
  { name: 'ARCHITECT', xp: 450, perk: 'Safety net: one miss' },
];

export const XP_PER_JOB = 10;

export function rankFor(xp: number): number {
  let i = 0;
  while (i + 1 < RANKS.length && xp >= RANKS[i + 1].xp) i++;
  return i;
}

const count = (value: unknown, max: number): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(max, Math.floor(value)))
    : 0;

export function parseSave(raw: unknown): TowerSave {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<
    string,
    unknown
  >;
  return {
    v: 1,
    xp: count(r.xp, 1_000_000),
    best: count(r.best, 100_000),
    job: count(r.job, 10_000),
  };
}
