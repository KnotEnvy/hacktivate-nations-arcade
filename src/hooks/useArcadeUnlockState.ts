'use client';

import { readDevice, writeDevice } from '@/lib/deviceStorage';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AchievementService } from '@/services/AchievementService';
import { PLAYABLE_GAME_CATALOG } from '@/lib/gameCatalog';
import { LEGACY_STARTER_GAME_ID, ownedGameIds, type Starter } from '@/lib/unlocks';

const UNLOCKS_STORAGE_KEY = 'hacktivate-unlocks-v2';
const LEGACY_UNLOCKED_TIERS_KEY = 'hacktivate-unlocked-tiers';

interface UnlockSyncOverrides {
  unlockedTiers?: number[];
  unlockedGames?: string[];
}

interface UseArcadeUnlockStateOptions {
  achievementService: AchievementService;
  schedulePlayerSync: (overrides?: UnlockSyncOverrides) => void;
}

export interface UnlockState {
  tiers: number[];
  /** Everything the account may play, its free game included. */
  games: string[];
  starter: Starter;
}

export interface SaveUnlockOptions {
  sync?: boolean;
  /** Left out, the free game already known stays. */
  starter?: Starter;
}

const normalizeUnlockedTiers = (tiers: number[]): number[] =>
  Array.from(new Set(tiers.includes(0) ? tiers : [0, ...tiers])).sort((a, b) => a - b);

const syncAchievementProgress = (
  achievementService: AchievementService,
  { games, starter }: UnlockState
): void => {
  if (starter === undefined) return;
  const paidUnlocked = games.filter(id => id !== starter).length;
  if (paidUnlocked > 0) {
    achievementService.checkAchievement('games_unlocked', paidUnlocked);
  }
  if (games.length >= PLAYABLE_GAME_CATALOG.length) {
    achievementService.checkAchievement('all_games_unlocked', 1);
  }
};

export function useArcadeUnlockState({
  achievementService,
  schedulePlayerSync,
}: UseArcadeUnlockStateOptions) {
  const [unlocks, setUnlocks] = useState<UnlockState>({
    tiers: [0],
    games: [],
    starter: undefined,
  });
  const schedulePlayerSyncRef = useRef(schedulePlayerSync);
  const unlocksRef = useRef<UnlockState>(unlocks);

  useEffect(() => {
    schedulePlayerSyncRef.current = schedulePlayerSync;
  }, [schedulePlayerSync]);

  useEffect(() => {
    unlocksRef.current = unlocks;
  }, [unlocks]);

  const saveUnlockState = useCallback(
    (tiers: number[], games: string[], options?: SaveUnlockOptions) => {
      const starter =
        options && 'starter' in options ? options.starter : unlocksRef.current.starter;
      const next: UnlockState = {
        tiers: normalizeUnlockedTiers(tiers),
        games: ownedGameIds(starter, games),
        starter,
      };
      unlocksRef.current = next;
      setUnlocks(next);
      writeDevice(UNLOCKS_STORAGE_KEY, JSON.stringify(next));
      if (options?.sync !== false) {
        schedulePlayerSyncRef.current({
          unlockedTiers: next.tiers,
          unlockedGames: next.games,
        });
      }
    },
    []
  );

  useEffect(() => {
    const savedUnlocks = readDevice(UNLOCKS_STORAGE_KEY);
    if (savedUnlocks) {
      try {
        const parsed = JSON.parse(savedUnlocks) as Partial<UnlockState>;
        const tiers = Array.isArray(parsed.tiers) ? parsed.tiers : [0];
        const games = Array.isArray(parsed.games) ? parsed.games : [];
        // A copy from before players chose always listed Runner.
        const starter =
          'starter' in parsed
            ? parsed.starter
            : games.includes(LEGACY_STARTER_GAME_ID)
              ? LEGACY_STARTER_GAME_ID
              : undefined;
        saveUnlockState(tiers, games, { starter });
        syncAchievementProgress(achievementService, unlocksRef.current);
      } catch (error) {
        console.warn('Failed to load unlock state:', error);
      }
      return;
    }

    const legacyTiersRaw = readDevice(LEGACY_UNLOCKED_TIERS_KEY);
    if (!legacyTiersRaw) return;

    try {
      const legacyTiers = JSON.parse(legacyTiersRaw) as number[];
      const normalizedTiers = normalizeUnlockedTiers(legacyTiers);
      const legacyGames = PLAYABLE_GAME_CATALOG.filter(game =>
        normalizedTiers.includes(game.tier)
      ).map(game => game.id);
      saveUnlockState(normalizedTiers, legacyGames, { starter: LEGACY_STARTER_GAME_ID });
      syncAchievementProgress(achievementService, unlocksRef.current);
    } catch (error) {
      console.warn('Failed to migrate unlock tiers:', error);
    }
  }, [achievementService, saveUnlockState]);

  return {
    unlockedTiers: unlocks.tiers,
    unlockedGames: unlocks.games,
    starterGame: unlocks.starter,
    unlocksRef,
    saveUnlockState,
  };
}
