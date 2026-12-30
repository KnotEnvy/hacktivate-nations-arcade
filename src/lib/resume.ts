// Where a player left off, read from the game's own save on this device, so the
// library can lead with "Continue: Spring, year 2". Only the save is read: the
// hub loads no game code for this.

import { SEASON_NAMES, SEASON_DAYS, YEAR_DAYS } from '@/games/sim-farm/sim/types';
import { peekSlot, slotTime } from '@/games/shared/save/saveSlot';
import { SYNCED_GAME_SAVES } from '@/services/GameSaveSync';
import { describeSave } from '@/services/saveProgress';

export interface ResumePoint {
  /** What the player was in the middle of: "Spring, year 2". */
  where: string;
  /** When the save was written (ms), or 0 if unknown. */
  savedAt: number;
}

type Bag = Record<string, unknown>;

const bag = (value: unknown): Bag =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Bag) : {};

/** The story farm while it is running, else the endless one. */
const farmDate = (save: Bag): string | null => {
  const farms = bag(save.farms);
  const farm = [bag(farms.campaign), bag(farms.endless)].find(
    f => typeof f.day === 'number' && !f.over
  );
  if (!farm) return null;
  const day = farm.day as number;
  const season = SEASON_NAMES[Math.floor(day / SEASON_DAYS) % SEASON_NAMES.length];
  return `${season}, year ${Math.floor(day / YEAR_DAYS) + 1}`;
};

const WHERE: Record<string, (save: Bag) => string | null> = {
  'sim-farm': farmDate,
  'block-defense': save => {
    const wave = bag(save.run).wave;
    return typeof wave === 'number' ? `wave ${wave + 1}` : null;
  },
  'puzzle-quest': save => (save.run ? 'your campaign' : null),
};

export const resumePoint = (gameId: string, owner: string): ResumePoint | null => {
  const slot = SYNCED_GAME_SAVES.find(save => save.gameId === gameId)?.storageKeyFor(owner);
  if (!slot) return null;
  try {
    const text = peekSlot(slot);
    if (!text) return null;
    const save = bag(JSON.parse(text));
    // Otherwise the save's first line of progress: "Warrior level 5".
    const progress = describeSave(gameId, save);
    const where =
      WHERE[gameId]?.(save) ??
      (progress === 'Just started' || progress === 'Saved progress'
        ? null
        : progress.split(' · ')[0]);
    if (!where) return null;
    return { where, savedAt: Date.parse(slotTime(slot) ?? '') || 0 };
  } catch {
    return null;
  }
};
