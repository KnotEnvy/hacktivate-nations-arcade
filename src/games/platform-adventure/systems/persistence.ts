// What Crystal Caverns keeps in this browser. Every loader survives damaged data.
import { emptyInventory, type PlayerInventory } from '../entities/Player';

export const STATS_KEY = 'crystal-caverns-stats';
export const PROGRESS_KEY = 'crystal-caverns-progress';
export const INVENTORY_KEY = 'crystal-caverns-inventory';
export const LEADERBOARD_KEY = 'crystal-caverns-leaderboard';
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

const read = (key: string): unknown => {
    try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
};

const write = (key: string, value: unknown): void => {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Private mode or a full disk: play goes on without saving.
    }
};

const record = (value: unknown): Record<string, unknown> =>
    value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

const count = (value: unknown): number =>
    typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;

export function loadStats(): LifetimeStats {
    const data = record(read(STATS_KEY));
    return { totalBlocksEver: count(data.totalBlocksEver), totalGemsEver: count(data.totalGemsEver) };
}

export const saveStats = (stats: LifetimeStats): void => write(STATS_KEY, stats);

export function loadInventory(): PlayerInventory {
    const data = record(read(INVENTORY_KEY));
    const inventory = emptyInventory();
    for (const key of Object.keys(inventory) as Array<keyof PlayerInventory>) inventory[key] = data[key] === true;
    return inventory;
}

export const saveInventory = (inventory: PlayerInventory): void => write(INVENTORY_KEY, inventory);

export function loadProgress(): Progress {
    const data = record(read(PROGRESS_KEY));
    const column = (value: unknown): number[] =>
        Array.from({ length: LEVEL_COUNT }, (_, i) => (Array.isArray(value) ? count(value[i]) : 0));
    return {
        unlockedLevels: Math.max(1, Math.min(LEVEL_COUNT, count(data.unlockedLevels))),
        levelBestScores: column(data.levelBestScores),
        levelBestTimes: column(data.levelBestTimes),
    };
}

export const saveProgress = (progress: Progress): void => write(PROGRESS_KEY, progress);

export function loadLeaderboard(): LeaderboardEntry[] {
    const data = read(LEADERBOARD_KEY);
    if (!Array.isArray(data)) return [];
    return data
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
}

export function addToLeaderboard(board: LeaderboardEntry[], entry: LeaderboardEntry): LeaderboardEntry[] {
    const next = [...board, entry].sort((a, b) => b.score - a.score).slice(0, 10);
    write(LEADERBOARD_KEY, next);
    return next;
}
