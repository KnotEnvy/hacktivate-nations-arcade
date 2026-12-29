// Crystal Caverns once kept four device-wide keys, whoever was signed in. They
// are only ever read now, and offered to an account that has no save yet. No
// game code here: the hub's save sync imports this file.

export const LEGACY_KEYS = {
    stats: 'crystal-caverns-stats',
    progress: 'crystal-caverns-progress',
    inventory: 'crystal-caverns-inventory',
    leaderboard: 'crystal-caverns-leaderboard',
} as const;

const read = (key: string): unknown => {
    try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
};

/** The old keys in the shape of today's save, or null when there are none. */
export function readLegacySave(): string | null {
    const parts = Object.entries(LEGACY_KEYS).map(([part, key]) => [part, read(key)] as const);
    if (parts.every(([, value]) => value === null)) return null;
    return JSON.stringify({ version: 1, ...Object.fromEntries(parts) });
}
