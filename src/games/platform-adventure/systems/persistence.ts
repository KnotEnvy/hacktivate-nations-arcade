// What Crystal Caverns keeps for each account. Every loader survives damaged data.
import { currentSaveOwner, GameSave } from '@/games/shared/save/GameSave';
import { emptyInventory, type PlayerInventory } from '../entities/Player';
import { readLegacySave } from './legacySave';

export const LEVEL_COUNT = 5;

export interface LeaderboardEntry {
    name: string;
    score: number;
    timeRemaining: number;
    deaths: number;
    date: number;
}

export interface LifetimeStats {
    totalBlocksEver: number;
    totalGemsEver: number;
}

export interface Progress {
    unlockedLevels: number;
    levelBestScores: number[];
    levelBestTimes: number[];
}

export interface CavernSave {
    version: 1;
    stats: LifetimeStats;
    progress: Progress;
    inventory: PlayerInventory;
    leaderboard: LeaderboardEntry[];
}

const record = (value: unknown): Record<string, unknown> =>
    value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

const count = (value: unknown): number =>
    typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;

const parseStats = (raw: unknown): LifetimeStats => {
    const data = record(raw);
    return { totalBlocksEver: count(data.totalBlocksEver), totalGemsEver: count(data.totalGemsEver) };
};

const parseInventory = (raw: unknown): PlayerInventory => {
    const data = record(raw);
    const inventory = emptyInventory();
    for (const key of Object.keys(inventory) as Array<keyof PlayerInventory>) inventory[key] = data[key] === true;
    return inventory;
};

const parseProgress = (raw: unknown): Progress => {
    const data = record(raw);
    const column = (value: unknown): number[] =>
        Array.from({ length: LEVEL_COUNT }, (_, i) => (Array.isArray(value) ? count(value[i]) : 0));
    return {
        unlockedLevels: Math.max(1, Math.min(LEVEL_COUNT, count(data.unlockedLevels))),
        levelBestScores: column(data.levelBestScores),
        levelBestTimes: column(data.levelBestTimes),
    };
};

const parseLeaderboard = (raw: unknown): LeaderboardEntry[] =>
    (Array.isArray(raw) ? raw : [])
        .map(record)
        .filter(e => typeof e.name === 'string' && count(e.score) > 0)
        .map(e => ({
            name: String(e.name).slice(0, 3),
            score: count(e.score),
            timeRemaining: count(e.timeRemaining),
            deaths: count(e.deaths),
            date: count(e.date),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 10);

export function parseSave(raw: unknown): CavernSave {
    const data = record(raw);
    return {
        version: 1,
        stats: parseStats(data.stats),
        progress: parseProgress(data.progress),
        inventory: parseInventory(data.inventory),
        leaderboard: parseLeaderboard(data.leaderboard),
    };
}

/**
 * A signed-in player is asked before the old device-wide copy becomes theirs
 * (GameSaveSync). Without an account it belongs to the device, so it just loads.
 */
export const cavernSave = new GameSave<CavernSave>('platform-adventure', raw => {
    if (raw === null && currentSaveOwner() === 'guest') {
        const old = readLegacySave();
        if (old) return parseSave(JSON.parse(old));
    }
    return parseSave(raw);
});

export const addToLeaderboard = (board: LeaderboardEntry[], entry: LeaderboardEntry): LeaderboardEntry[] =>
    [...board, entry].sort((a, b) => b.score - a.score).slice(0, 10);
