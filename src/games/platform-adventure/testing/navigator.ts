// Test-only route finder. It drives the real Player rules over the real level,
// so a route it finds is one the controls can actually perform.
import { TILE_SIZE } from '../data/TileTypes';
import { IDLE_INTENT, Player, type PlayerIntent, type PlayerInventory } from '../entities/Player';
import type { LevelWorld } from '../world/LevelWorld';

export const DT = 1 / 60;

/** The shape of a move, for a player who knows what to do but not to the frame. */
export interface Technique {
    kind: 'walk' | 'jump' | 'drop' | 'dash';
    dir: -1 | 0 | 1;
    /** Jump: hold it (true) or only tap. */
    high?: boolean;
    /** Jump: frames into the air at which the direction goes down and comes up. */
    from?: number;
    until?: number;
    dashAt?: number;
}

export interface Move {
    name: string;
    technique: Technique;
    /** The intent for frame n of the move, or null once the input is over. */
    frame(n: number, player: Player): PlayerIntent | null;
}

export interface Spot {
    x: number;
    y: number;
}

export interface Step {
    move: Move;
    from: Spot;
    to: Spot;
}

const intent = (patch: Partial<PlayerIntent>): PlayerIntent => ({ ...IDLE_INTENT, ...patch });

const walk = (dir: -1 | 1, frames: number): Move => ({
    name: `walk ${dir} ${frames}`,
    technique: { kind: 'walk', dir },
    frame: n => (n < frames ? intent({ move: dir }) : null),
});

const jump = (dir: -1 | 0 | 1, hold: number, from: number, until: number, dashAt = -1): Move => ({
    name: `jump ${dir} hold${hold} ${from}-${until}${dashAt >= 0 ? ` dash${dashAt}` : ''}`,
    technique: { kind: 'jump', dir, high: hold > 1, from, until, dashAt },
    frame: n => (n >= 90 ? null : intent({
        jumpPressed: n === 0,
        jumpHeld: n < hold,
        move: n >= from && n < until ? dir : 0,
        guardPressed: n === dashAt,
        guardHeld: n === dashAt,
    })),
});

const drop = (dir: -1 | 0 | 1): Move => ({
    name: `drop ${dir}`,
    technique: { kind: 'drop', dir },
    frame: n => (n >= 40 ? null : intent({ down: n < 4, move: n >= 10 ? dir : 0 })),
});

const dash = (dir: -1 | 1): Move => ({
    name: `dash ${dir}`,
    technique: { kind: 'dash', dir },
    frame: n => (n >= 20 ? null : intent({ move: dir, guardPressed: n === 2, guardHeld: n === 2 })),
});

export const movesFor = (inventory: PlayerInventory): Move[] => {
    const moves: Move[] = [];
    for (const dir of [1, -1] as const) {
        for (const n of [3, 9, 20, 45]) moves.push(walk(dir, n));
        for (const hold of [60, 1]) {
            moves.push(jump(dir, hold, 0, 90));
            moves.push(jump(dir, hold, 0, 20));
            moves.push(jump(dir, hold, 0, 9));
            moves.push(jump(dir, hold, 14, 90));
            moves.push(jump(dir, hold, 22, 34));
        }
        moves.push(drop(dir));
        if (inventory.hasBoots) {
            moves.push(dash(dir));
            moves.push(jump(dir, 60, 0, 90, 22));
        }
    }
    moves.push(jump(0, 60, 0, 0), drop(0));
    return moves;
};

export const inSpikes = (world: LevelWorld, p: Player): boolean =>
    world.traps.some(t => t.type === 'spikes' &&
        p.right > t.x + 4 && p.left < t.x + TILE_SIZE - 4 && p.bottom > t.y + 24 && p.top < t.y + TILE_SIZE);

export const playerAt = (spot: Spot, inventory: PlayerInventory): Player => {
    const p = new Player(spot.x, spot.y);
    p.inventory = { ...inventory };
    p.spawn(spot.x, spot.y);
    return p;
};

const settled = (p: Player): boolean => p.isGrounded && Math.abs(p.vx) < 1 && (p.state === 'idle' || p.state === 'combat_idle');

/** Runs a move until Kael is standing still again; false if it kills him. */
export function simulate(world: LevelWorld, p: Player, move: Move, goal?: (p: Player) => boolean): { ok: boolean; hit: boolean } {
    let done = false;
    for (let n = 0; n < 200; n++) {
        const input = done ? IDLE_INTENT : move.frame(n, p);
        if (!input) done = true;
        p.update(DT, input ?? IDLE_INTENT, world);
        if (inSpikes(world, p)) return { ok: false, hit: false };
        if (goal?.(p)) return { ok: true, hit: true };
        if (n > 2 && settled(p) && (done || input?.move === 0 && n > 30)) return { ok: true, hit: false };
    }
    return { ok: false, hit: false };
}

export interface Search {
    path: Step[] | null;
    /** Every standing spot the search reached. */
    seen: Spot[];
}

export function findRoute(
    world: LevelWorld,
    inventory: PlayerInventory,
    start: Spot,
    goal: (p: Player) => boolean,
    limit = 6000,
    /** Spots closer together than this count as one; coarser is quicker. */
    grain = 8,
): Search {
    const keyOf = (s: Spot): string => `${Math.round(s.x / grain)},${Math.round(s.y)}`;
    const moves = movesFor(inventory);
    const queue: Spot[] = [start];
    const parent = new Map<string, Step | null>([[keyOf(start), null]]);
    const trail = (spot: Spot): Step[] => {
        const steps: Step[] = [];
        let step = parent.get(keyOf(spot));
        while (step) {
            steps.unshift(step);
            step = parent.get(keyOf(step.from));
        }
        return steps;
    };
    for (let i = 0; i < queue.length && i < limit; i++) {
        const from = queue[i];
        for (const move of moves) {
            const p = playerAt(from, inventory);
            const { ok, hit } = simulate(world, p, move, goal);
            if (!ok) continue;
            const to = { x: p.x, y: p.y };
            if (hit) return { path: [...trail(from), { move, from, to }], seen: queue };
            const key = keyOf(to);
            if (parent.has(key)) continue;
            parent.set(key, { move, from, to });
            queue.push(to);
        }
    }
    return { path: null, seen: queue };
}

export const reachDoor = (world: LevelWorld) => (p: Player): boolean => world.atDoor(p.centerX, p.feetY);
export const reachPlate = (tx: number, ty: number) => (p: Player): boolean =>
    p.centerX >= tx * TILE_SIZE && p.centerX < (tx + 1) * TILE_SIZE && p.feetY >= ty * TILE_SIZE && p.feetY <= (ty + 1) * TILE_SIZE + 1;
export const reachPoint = (x: number, y: number) => (p: Player): boolean =>
    p.right > x - 10 && p.left < x + 10 && p.bottom > y - 12 && p.top < y + 20;
