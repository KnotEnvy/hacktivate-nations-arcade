import { GameSave } from '@/games/shared/save/GameSave';
import { MODE_IDS, type ModeId } from '../logic/modes';

export interface BlockSave {
  version: 1;
  lastMode: ModeId;
  bestClimb: number;
  bestDash: number;
  /** Fastest 40 rows, in seconds; 0 until one is finished. */
  bestSprint: number;
  dailyKey: number;
  dailyBest: number;
  /** Controls the player has already used, so their hints stay away. */
  learned: { move: boolean; turn: boolean; drop: boolean; hold: boolean };
}

const amount = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' ? (value as Record<string, unknown>) : {};

export function parseBlockSave(raw: unknown): BlockSave {
  const data = record(raw);
  const learned = record(data.learned);
  return {
    version: 1,
    lastMode: MODE_IDS.find(id => id === data.lastMode) ?? 'climb',
    bestClimb: amount(data.bestClimb),
    bestDash: amount(data.bestDash),
    bestSprint: amount(data.bestSprint),
    dailyKey: amount(data.dailyKey),
    dailyBest: amount(data.dailyBest),
    learned: {
      move: learned.move === true,
      turn: learned.turn === true,
      drop: learned.drop === true,
      hold: learned.hold === true,
    },
  };
}

export const createBlockSave = (): GameSave<BlockSave> =>
  new GameSave('puzzle', parseBlockSave);
