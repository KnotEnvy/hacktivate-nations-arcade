import { PHYSICS } from '../core/config';
import { TILE_SIZE } from '../data/TileTypes';

export type Solidity = 'none' | 'solid' | 'oneway';

export interface TileWorld {
    solidityAt(tileX: number, tileY: number): Solidity;
}

export interface Body {
    x: number;
    y: number;
    readonly width: number;
    readonly height: number;
    vx: number;
    vy: number;
}

export interface MoveResult {
    hitWall: -1 | 0 | 1;
    hitCeiling: boolean;
    grounded: boolean;
    /** Downward speed at the moment of touching down, 0 if not falling. */
    impact: number;
}

const EPS = 0.01;
const tileOf = (v: number): number => Math.floor(v / TILE_SIZE);

const supports = (world: TileWorld, tx: number, ty: number, dropThrough: boolean): boolean => {
    const s = world.solidityAt(tx, ty);
    return s === 'solid' || (s === 'oneway' && !dropThrough);
};

/** Axis-separated tile collision. One-way ledges only catch feet from above. */
export function moveBody(body: Body, world: TileWorld, dt: number, dropThrough = false): MoveResult {
    const result: MoveResult = { hitWall: 0, hitCeiling: false, grounded: false, impact: 0 };

    let x = body.x + body.vx * dt;
    const topRow = tileOf(body.y + EPS);
    const bottomRow = tileOf(body.y + body.height - EPS);
    if (body.vx > 0) {
        const col = tileOf(x + body.width - EPS);
        for (let row = topRow; row <= bottomRow; row++) {
            if (world.solidityAt(col, row) === 'solid') {
                x = col * TILE_SIZE - body.width;
                result.hitWall = 1;
                break;
            }
        }
    } else if (body.vx < 0) {
        const col = tileOf(x + EPS);
        for (let row = topRow; row <= bottomRow; row++) {
            if (world.solidityAt(col, row) === 'solid') {
                x = (col + 1) * TILE_SIZE;
                result.hitWall = -1;
                break;
            }
        }
    }
    body.x = x;

    let y = body.y + body.vy * dt;
    const leftCol = tileOf(body.x + EPS);
    const rightCol = tileOf(body.x + body.width - EPS);
    if (body.vy > 0) {
        const bottom = body.y + body.height;
        const nextBottom = y + body.height;
        for (let row = tileOf(bottom - EPS); row <= tileOf(nextBottom); row++) {
            const top = row * TILE_SIZE;
            if (top < bottom - 0.5 || top > nextBottom) continue;
            let caught = false;
            for (let col = leftCol; col <= rightCol; col++) {
                if (supports(world, col, row, dropThrough)) caught = true;
            }
            if (caught) {
                y = top - body.height;
                result.impact = body.vy;
                body.vy = 0;
                result.grounded = true;
                break;
            }
        }
    } else if (body.vy < 0) {
        const row = tileOf(y + EPS);
        const underside = (row + 1) * TILE_SIZE;
        if (underside <= body.y + 0.5) {
            const leftHit = world.solidityAt(leftCol, row) === 'solid';
            const rightHit = world.solidityAt(rightCol, row) === 'solid';
            if (leftHit || rightHit) {
                const leftOverlap = (leftCol + 1) * TILE_SIZE - body.x;
                const rightOverlap = body.x + body.width - rightCol * TILE_SIZE;
                if (leftHit && !rightHit && leftOverlap <= PHYSICS.cornerNudge) {
                    body.x += leftOverlap;
                } else if (rightHit && !leftHit && rightOverlap <= PHYSICS.cornerNudge) {
                    body.x -= rightOverlap;
                } else {
                    y = underside;
                    body.vy = 0;
                    result.hitCeiling = true;
                }
            }
        }
    }
    body.y = y;

    if (!result.grounded && body.vy >= 0) {
        const bottom = body.y + body.height;
        const row = tileOf(bottom + 0.5);
        if (Math.abs(bottom - row * TILE_SIZE) < 0.6) {
            const lo = tileOf(body.x + EPS);
            const hi = tileOf(body.x + body.width - EPS);
            for (let col = lo; col <= hi; col++) {
                if (supports(world, col, row, dropThrough)) result.grounded = true;
            }
        }
    }
    return result;
}

/** True when the body stands only on one-way ledges, so Down can drop through. */
export function standsOnOneWay(body: Body, world: TileWorld): boolean {
    const row = tileOf(body.y + body.height + 0.5);
    let oneway = false;
    for (let col = tileOf(body.x + EPS); col <= tileOf(body.x + body.width - EPS); col++) {
        const s = world.solidityAt(col, row);
        if (s === 'solid') return false;
        if (s === 'oneway') oneway = true;
    }
    return oneway;
}

const clearOfSolid = (world: TileWorld, x: number, y: number, w: number, h: number): boolean => {
    for (let col = tileOf(x + EPS); col <= tileOf(x + w - EPS); col++) {
        for (let row = tileOf(y + EPS); row <= tileOf(y + h - EPS); row++) {
            if (world.solidityAt(col, row) === 'solid') return false;
        }
    }
    return true;
};

export interface Ledge {
    x: number;
    y: number;
}

/**
 * A ledge just above the feet that the body can pull itself onto: either the
 * column it is pushing into, or a one-way ledge it is already hanging through.
 */
export function findLedge(body: Body, world: TileWorld, dir: -1 | 1): Ledge | null {
    const feet = body.y + body.height;
    const probe = dir > 0 ? body.x + body.width + 5 : body.x - 5;
    const aheadCol = tileOf(probe);
    const ownCols = [tileOf(body.x + EPS), tileOf(body.x + body.width - EPS)];
    const firstRow = tileOf(feet - PHYSICS.mantleReach);
    const lastRow = tileOf(feet - EPS);

    for (let row = firstRow; row <= lastRow; row++) {
        const top = row * TILE_SIZE;
        if (top < feet - PHYSICS.mantleReach || top > feet - 1) continue;

        const ahead = world.solidityAt(aheadCol, row);
        if (ahead !== 'none' && world.solidityAt(aheadCol, row - 1) !== 'solid') {
            const x = dir > 0
                ? Math.max(body.x, aheadCol * TILE_SIZE - body.width + 14)
                : Math.min(body.x, (aheadCol + 1) * TILE_SIZE - 14);
            if (clearOfSolid(world, x, top - body.height, body.width, body.height)) {
                return { x, y: top - body.height };
            }
        }
        for (const col of ownCols) {
            if (world.solidityAt(col, row) !== 'oneway') continue;
            if (world.solidityAt(col, row - 1) === 'solid') continue;
            if (clearOfSolid(world, body.x, top - body.height, body.width, body.height)) {
                return { x: body.x, y: top - body.height };
            }
        }
    }
    return null;
}
