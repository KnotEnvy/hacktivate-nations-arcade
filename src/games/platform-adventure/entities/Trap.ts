// Spikes, chomping blades and crumbling ledges. No drawing.
import { TILE_SIZE } from '../data/TileTypes';

export type TrapType = 'spikes' | 'chomper' | 'loose_floor';

export type TrapEvent = 'spring' | 'snap' | 'crack' | 'fall';

export interface Rect {
    left: number;
    right: number;
    top: number;
    bottom: number;
}

export const CHOMPER = { cycle: 1.7, bite: 0.35, release: 0.95, warning: 0.3 } as const;
export const LOOSE = { hold: 0.5, gone: 3.5 } as const;

export class Trap {
    /** 0 = tips showing, 1 = fully sprung (spikes). */
    extended = 0;
    /** Seconds into the blade cycle (chomper). */
    phase = 0;
    /** Loose floor: how long it has been cracking, or gone. */
    crackTime = 0;
    state: 'solid' | 'cracking' | 'fallen' = 'solid';
    private armed = false;

    constructor(readonly x: number, readonly y: number, readonly type: TrapType, offset = 0) {
        this.phase = offset;
    }

    update(dt: number, playerX: number, playerFeet: number, playerStanding: boolean): TrapEvent | null {
        switch (this.type) {
            case 'spikes': return this.updateSpikes(dt, playerX, playerFeet);
            case 'chomper': return this.updateChomper(dt);
            case 'loose_floor': return this.updateLoose(dt, playerX, playerFeet, playerStanding);
        }
    }

    private updateSpikes(dt: number, playerX: number, playerFeet: number): TrapEvent | null {
        const near = Math.abs(playerX - this.x - TILE_SIZE / 2) < TILE_SIZE * 2 &&
            playerFeet > this.y - TILE_SIZE * 2 && playerFeet <= this.y + TILE_SIZE + 1;
        const wasArmed = this.armed;
        this.armed = near;
        this.extended = Math.max(0, Math.min(1, this.extended + (near ? dt * 6 : -dt * 1.5)));
        return near && !wasArmed && this.extended < 0.5 ? 'spring' : null;
    }

    private updateChomper(dt: number): TrapEvent | null {
        const before = this.phase % CHOMPER.cycle;
        this.phase += dt;
        const after = this.phase % CHOMPER.cycle;
        return before < CHOMPER.bite && after >= CHOMPER.bite ? 'snap' : null;
    }

    private updateLoose(dt: number, playerX: number, playerFeet: number, standing: boolean): TrapEvent | null {
        if (this.state === 'solid') {
            const on = standing && Math.abs(playerFeet - this.y) < 1 &&
                playerX > this.x - 12 && playerX < this.x + TILE_SIZE + 12;
            if (!on) return null;
            this.state = 'cracking';
            this.crackTime = 0;
            return 'crack';
        }
        this.crackTime += dt;
        if (this.state === 'cracking') {
            if (this.crackTime < LOOSE.hold) return null;
            this.state = 'fallen';
            this.crackTime = 0;
            return 'fall';
        }
        if (this.crackTime >= LOOSE.gone) this.state = 'solid';
        return null;
    }

    /** Seconds until the blades close, while the warning rattle runs. */
    get biteWarning(): number {
        if (this.type !== 'chomper') return 0;
        const t = this.phase % CHOMPER.cycle;
        const until = t < CHOMPER.bite ? CHOMPER.bite - t : CHOMPER.cycle - t + CHOMPER.bite;
        return until <= CHOMPER.warning ? until : 0;
    }

    get deadly(): boolean {
        if (this.type === 'spikes') return this.extended > 0.6;
        if (this.type === 'chomper') {
            const t = this.phase % CHOMPER.cycle;
            return t >= CHOMPER.bite && t < CHOMPER.release;
        }
        return false;
    }

    /** Where it hurts, or null while harmless. */
    hurtRect(): Rect | null {
        if (!this.deadly) return null;
        if (this.type === 'spikes') {
            return { left: this.x + 4, right: this.x + TILE_SIZE - 4, top: this.y + 24, bottom: this.y + TILE_SIZE };
        }
        return { left: this.x + 10, right: this.x + TILE_SIZE - 10, top: this.y + 4, bottom: this.y + TILE_SIZE - 4 };
    }
}
