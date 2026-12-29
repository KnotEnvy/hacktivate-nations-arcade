// A gauntlet or survival run set down between bouts, to be picked up later.

import type { AltChoice } from '../content/alternates';
import { boonById } from '../content/boons';
import { KIND_IDS } from '../content/fighters';
import { GAUNTLET_LENGTH, newRun, type Run } from '../sim/run';
import type { Difficulty, KindId } from '../sim/types';

const COUNTS = [
  'score',
  'kos',
  'boutsWon',
  'champions',
  'parries',
  'perfects',
  'hazardKos',
  'peakFavour',
  'biggestMelee',
  'flawless',
] as const;

export type Counts = Record<(typeof COUNTS)[number], number>;

export interface Checkpoint extends Counts {
  mode: 'gauntlet' | 'survival';
  kind: KindId;
  difficulty: Difficulty;
  round: number;
  hp: number;
  boons: string[];
  alt: AltChoice;
  /** The boon between these bouts has not been taken yet. */
  drafting: boolean;
}

export const countsOf = (run: Run): Counts =>
  Object.fromEntries(COUNTS.map(k => [k, run[k]])) as Counts;

export const noCounts = (): Counts =>
  Object.fromEntries(COUNTS.map(k => [k, 0])) as Counts;

export function toCheckpoint(run: Run, drafting: boolean): Checkpoint | null {
  if (run.over || (run.mode !== 'gauntlet' && run.mode !== 'survival')) {
    return null;
  }
  return {
    ...countsOf(run),
    mode: run.mode,
    kind: run.kind,
    difficulty: run.difficulty,
    round: run.round,
    hp: run.hp,
    boons: [...run.boons],
    alt: { ...run.alt },
    drafting,
  };
}

export function fromCheckpoint(cp: Checkpoint, seed: number): Run {
  const run = newRun(cp.mode, cp.kind, cp.difficulty, seed, cp.boons);
  for (const k of COUNTS) run[k] = cp[k];
  run.round = cp.round;
  run.hp = cp.hp;
  run.alt = { ...cp.alt };
  return run;
}

/** Null for anything that is not a whole, playable run. */
export function parseCheckpoint(raw: unknown): Checkpoint | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const whole = (v: unknown): number =>
    typeof v === 'number' && Number.isFinite(v)
      ? Math.min(1e9, Math.max(0, Math.floor(v)))
      : 0;
  const mode =
    r.mode === 'gauntlet' || r.mode === 'survival' ? r.mode : undefined;
  const kind = KIND_IDS.find(k => k === r.kind);
  const difficulty = (['squire', 'gladiator', 'champion'] as const).find(
    d => d === r.difficulty
  );
  const round = whole(r.round);
  if (!mode || !kind || !difficulty || round < 1) return null;
  if (mode === 'gauntlet' && round >= GAUNTLET_LENGTH) return null;
  const hp = typeof r.hp === 'number' && r.hp > 0 ? Math.min(1, r.hp) : 1;
  const alt = (r.alt ?? {}) as Record<string, unknown>;
  return {
    ...(Object.fromEntries(COUNTS.map(k => [k, whole(r[k])])) as Counts),
    mode,
    kind,
    difficulty,
    round,
    hp,
    boons: Array.isArray(r.boons)
      ? r.boons
          .filter(
            (id): id is string => typeof id === 'string' && !!boonById(id)
          )
          .slice(0, 60)
      : [],
    alt: { heavy: alt.heavy === true, special: alt.special === true },
    drafting: r.drafting === true,
  };
}
