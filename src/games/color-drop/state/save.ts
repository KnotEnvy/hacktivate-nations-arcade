import { GameSave } from '@/games/shared/save/GameSave';

export interface ColorSave {
  version: 1;
  bestLevel: number;
  bestScore: number;
}

const amount = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.floor(value)
    : 0;

export function parseColorSave(raw: unknown): ColorSave {
  const data =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    version: 1,
    bestLevel: amount(data.bestLevel),
    bestScore: amount(data.bestScore),
  };
}

export const createColorSave = (): GameSave<ColorSave> =>
  new GameSave('color-drop', parseColorSave);
