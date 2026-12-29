// The one thing that outlives a run. The parser accepts any damaged or older
// shape and fills what is missing.

import { GameSave } from '@/games/shared/save/GameSave';
import type { AltChoice } from '../content/alternates';
import { KIND_IDS } from '../content/fighters';
import { TRIALS } from '../content/trials';
import type { Difficulty, KindId } from '../sim/types';
import type { ModeId } from '../sim/run';
import { parseCheckpoint, type Checkpoint } from './checkpoint';

export interface Progress {
  version: 1;
  difficulty: Difficulty;
  lockOn: boolean;
  damageAssist: boolean;
  fighter: KindId;
  mode: ModeId;
  /** Chosen colour set per fighter. */
  colours: Partial<Record<KindId, number>>;
  /** Mastered alternates chosen per fighter. */
  moves: Partial<Record<KindId, AltChoice>>;
  taught: boolean;
  xp: Record<KindId, number>;
  wonWith: KindId[];
  /** Trial ids passed. */
  trials: string[];
  /** Runs lost in a row on Squire; it goes easier, quietly. */
  mercy: number;
  /** A gauntlet or survival run left between bouts. */
  checkpoint: Checkpoint | null;
  totals: {
    boutsWon: number;
    champions: number;
    kos: number;
    parries: number;
  };
  best: {
    gauntletRound: number;
    gauntletClears: number;
    tournamentWins: number;
    survivalKos: number;
  };
}

const DIFFICULTIES: Difficulty[] = ['squire', 'gladiator', 'champion'];
const MODES: ModeId[] = ['gauntlet', 'tournament', 'survival', 'trials'];

const record = (v: unknown): Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};

const count = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v)
    ? Math.min(1e9, Math.max(0, Math.floor(v)))
    : 0;

const flag = (v: unknown, fallback: boolean): boolean =>
  typeof v === 'boolean' ? v : fallback;

function oneOf<T extends string>(v: unknown, all: T[], fallback: T): T {
  return all.includes(v as T) ? (v as T) : fallback;
}

const listed = <T extends string>(v: unknown, all: T[]): T[] =>
  Array.isArray(v) ? all.filter(id => (v as unknown[]).includes(id)) : [];

export function parseProgress(raw: unknown): Progress {
  const r = record(raw);
  const xp = record(r.xp);
  const colours = record(r.colours);
  const moves = record(r.moves);
  const totals = record(r.totals);
  const best = record(r.best);
  return {
    version: 1,
    // A first visit starts gently.
    difficulty: oneOf(r.difficulty, DIFFICULTIES, 'squire'),
    lockOn: flag(r.lockOn, true),
    damageAssist: flag(r.damageAssist, false),
    fighter: oneOf(r.fighter, KIND_IDS, 'vela'),
    mode: oneOf(r.mode, MODES, 'gauntlet'),
    colours: Object.fromEntries(
      KIND_IDS.map(k => [k, Math.min(2, count(colours[k]))])
    ),
    moves: Object.fromEntries(
      KIND_IDS.map(k => {
        const m = record(moves[k]);
        return [
          k,
          { heavy: flag(m.heavy, false), special: flag(m.special, false) },
        ];
      })
    ),
    taught: flag(r.taught, false),
    xp: Object.fromEntries(KIND_IDS.map(k => [k, count(xp[k])])) as Record<
      KindId,
      number
    >,
    wonWith: listed(r.wonWith, KIND_IDS),
    trials: listed(
      r.trials,
      TRIALS.map(t => t.id)
    ),
    mercy: Math.min(3, count(r.mercy)),
    checkpoint: parseCheckpoint(r.checkpoint),
    totals: {
      boutsWon: count(totals.boutsWon),
      champions: count(totals.champions),
      kos: count(totals.kos),
      parries: count(totals.parries),
    },
    best: {
      gauntletRound: count(best.gauntletRound),
      gauntletClears: count(best.gauntletClears),
      tournamentWins: count(best.tournamentWins),
      survivalKos: count(best.survivalKos),
    },
  };
}

export const progressSave = new GameSave<Progress>(
  'battle-arena',
  parseProgress
);
