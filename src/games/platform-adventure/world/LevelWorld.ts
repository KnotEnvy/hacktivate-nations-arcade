// A level as it stands right now: solidity, gates, plates, traps and secrets.
import { TILE_SIZE, type TileType } from '../data/TileTypes';
import { getTileAt, type LevelDefinition } from '../levels/LevelData';
import type { SecretDefinition } from '../levels/secrets';
import { Collectible, type CollectibleType } from '../entities/Collectible';
import { Trap, type TrapEvent } from '../entities/Trap';
import type { GuardType } from '../entities/Guard';
import type { PlayerInventory } from '../entities/Player';
import type { Solidity, TileWorld } from './physics';

export type GateColor = 'gray' | 'red' | 'blue' | 'gold';

const GATE_COLORS: Record<string, GateColor> = { G: 'gray', R: 'red', B: 'blue', Y: 'gold', '*': 'gray', r: 'red', b: 'blue', y: 'gold' };

export interface Gate {
    tileX: number;
    tileY: number;
    color: GateColor;
    open: boolean;
    openProgress: number;
}

export interface Plate {
    tileX: number;
    tileY: number;
    color: GateColor;
    pressed: boolean;
}

export interface Secret {
    cells: Array<{ x: number; y: number }>;
    found: boolean;
    /** 0..1 as the false rock dissolves. */
    reveal: number;
}

export interface Decor {
    type: TileType;
    tileX: number;
    tileY: number;
}

export interface GuardSpawn {
    x: number;
    y: number;
    type: GuardType;
}

/** The edge of a spike bed beside solid footing. */
export interface SpikeLip {
    /** Level x of the edge itself. */
    x: number;
    /** Top of the footing beside it. */
    y: number;
    /** -1 when the footing is to the left of the edge, 1 when to the right. */
    side: -1 | 1;
}

export interface SwitchResult {
    clicked: Plate[];
    opened: Gate[];
}

const guardTypeFor = (level: number): GuardType => (level <= 0 ? 'recruit' : level === 1 ? 'soldier' : 'veteran');

export class LevelWorld implements TileWorld {
    readonly width: number;
    readonly height: number;
    readonly pixelWidth: number;
    readonly pixelHeight: number;
    readonly collectibles: Collectible[] = [];
    readonly traps: Trap[] = [];
    readonly gates: Gate[] = [];
    readonly plates: Plate[] = [];
    readonly secrets: Secret[] = [];
    readonly decor: Decor[] = [];
    readonly torches: Array<{ x: number; y: number }> = [];
    readonly crystals: Array<{ x: number; y: number }> = [];
    readonly guardSpawns: GuardSpawn[] = [];
    readonly spawn: { x: number; y: number };
    readonly door: { tileX: number; tileY: number } | null = null;
    readonly owl: { x: number; y: number } | null = null;
    readonly seeker: { x: number; y: number } | null = null;
    totalGems = 0;
    readonly lips: SpikeLip[] = [];

    private readonly gateAt = new Map<number, Gate>();
    private readonly looseAt = new Map<number, Trap>();

    constructor(
        readonly definition: LevelDefinition,
        readonly index: number,
        inventory: PlayerInventory,
        secrets: SecretDefinition[] = [],
    ) {
        this.width = definition.width;
        this.height = definition.height;
        this.pixelWidth = definition.width * TILE_SIZE;
        this.pixelHeight = definition.height * TILE_SIZE;
        let spawn = { x: TILE_SIZE * 2, y: TILE_SIZE * 4 };
        const spawns: Array<{ tx: number; ty: number }> = [];

        for (let ty = 0; ty < definition.height; ty++) {
            for (let tx = 0; tx < definition.width; tx++) {
                const tile = getTileAt(definition, tx, ty);
                const raw = definition.tiles[ty]?.[tx] ?? ' ';
                const cx = tx * TILE_SIZE + TILE_SIZE / 2;
                const cy = ty * TILE_SIZE + TILE_SIZE / 2;
                const pickup = (type: CollectibleType, lift = 4): void => {
                    this.collectibles.push(new Collectible(cx, cy + lift, type));
                };
                switch (tile) {
                    case 'player': spawn = { x: tx * TILE_SIZE + 12, y: ty * TILE_SIZE }; break;
                    case 'guard': spawns.push({ tx, ty }); break;
                    case 'door': this.door = { tileX: tx, tileY: ty }; break;
                    case 'gem': pickup('gem'); this.totalGems++; break;
                    case 'potion_hp': pickup('potion_hp'); break;
                    case 'potion_max': pickup('potion_max'); break;
                    case 'time': pickup('time'); break;
                    case 'owl':
                        pickup('owl', 0);
                        this.owl = { x: cx, y: cy };
                        break;
                    case 'item_sword': if (!inventory.hasBlade) pickup('item_sword'); break;
                    case 'item_armor': if (!inventory.hasArmor) pickup('item_armor'); break;
                    case 'item_boots': if (!inventory.hasBoots) pickup('item_boots'); break;
                    case 'item_heart': if (!inventory.hasHeart) pickup('item_heart'); break;
                    case 'torch': this.torches.push({ x: cx, y: ty * TILE_SIZE + 14 }); break;
                    case 'spectral_crystal':
                        this.crystals.push({ x: cx, y: cy });
                        break;
                    case 'spikes': this.traps.push(new Trap(tx * TILE_SIZE, ty * TILE_SIZE, 'spikes')); break;
                    case 'chomper':
                        this.traps.push(new Trap(tx * TILE_SIZE, ty * TILE_SIZE, 'chomper', (tx * 0.37) % 1));
                        break;
                    case 'loose': {
                        const trap = new Trap(tx * TILE_SIZE, ty * TILE_SIZE, 'loose_floor');
                        this.traps.push(trap);
                        this.looseAt.set(this.key(tx, ty), trap);
                        break;
                    }
                    case 'gate': {
                        const gate: Gate = { tileX: tx, tileY: ty, color: GATE_COLORS[raw] ?? 'gray', open: false, openProgress: 0 };
                        this.gates.push(gate);
                        this.gateAt.set(this.key(tx, ty), gate);
                        break;
                    }
                    case 'switch':
                        this.plates.push({ tileX: tx, tileY: ty, color: GATE_COLORS[raw] ?? 'gray', pressed: false });
                        break;
                    case 'fallen_seeker':
                        this.seeker = { x: cx, y: ty * TILE_SIZE };
                        this.decor.push({ type: tile, tileX: tx, tileY: ty });
                        break;
                    case 'skeleton':
                    case 'inscription':
                    case 'journal':
                    case 'ledge':
                    case 'pillar':
                        this.decor.push({ type: tile, tileX: tx, tileY: ty });
                        break;
                    case 'empty':
                    case 'wall':
                    case 'floor':
                    case 'platform':
                        break;
                }
            }
        }

        this.spawn = spawn;
        for (const secret of secrets) {
            this.secrets.push({ cells: secret.cells.map(([x, y]) => ({ x, y })), found: false, reveal: 0 });
            const [x, y] = secret.cells[secret.cells.length - 1];
            this.collectibles.push(new Collectible(x * TILE_SIZE + TILE_SIZE / 2, y * TILE_SIZE + TILE_SIZE / 2 + 4, secret.reward));
        }
        this.placeGuards(spawns);
        this.findLips();
    }

    private findLips(): void {
        for (const trap of this.traps) {
            if (trap.type !== 'spikes') continue;
            const tx = trap.x / TILE_SIZE;
            const ty = trap.y / TILE_SIZE;
            for (const side of [-1, 1] as const) {
                const beside = tx + side;
                if (getTileAt(this.definition, beside, ty) === 'spikes') continue;
                // Footing to climb out onto, with room to stand on it
                const footing = this.solidityAt(beside, ty) !== 'none';
                if (!footing || this.solidityAt(beside, ty - 1) === 'solid') continue;
                this.lips.push({ x: (side < 0 ? tx : tx + 1) * TILE_SIZE, y: ty * TILE_SIZE, side });
            }
        }
    }

    /** The lip close enough to the middle of a body over these spikes to catch. */
    lipBeside(trap: Trap, centerX: number, reach: number): SpikeLip | null {
        let best: SpikeLip | null = null;
        for (const lip of this.lips) {
            if (lip.y !== trap.y || Math.abs(lip.x - centerX) > reach) continue;
            if (!best || Math.abs(lip.x - centerX) < Math.abs(best.x - centerX)) best = lip;
        }
        return best;
    }

    /** Put back the plates, gates and alcoves of a checkpoint, already settled. */
    restore(plates: ReadonlySet<string>, secrets: readonly boolean[]): void {
        for (const plate of this.plates) {
            if (!plates.has(`${plate.tileX},${plate.tileY}`)) continue;
            plate.pressed = true;
            for (const gate of this.gates) {
                if (gate.color !== plate.color) continue;
                gate.open = true;
                gate.openProgress = 1;
            }
        }
        this.secrets.forEach((secret, i) => {
            if (!secrets[i]) return;
            secret.found = true;
            secret.reveal = 1;
        });
    }

    /** The first footing at or below a tile. */
    floorUnder(tx: number, ty: number): number {
        let floor = ty;
        while (floor < this.height && this.solidityAt(tx, floor) === 'none') floor++;
        return floor * TILE_SIZE;
    }

    private placeGuards(spawns: Array<{ tx: number; ty: number }>): void {
        const nearest = (to: { x: number; y: number }): number => {
            let best = -1;
            let bestDist = Infinity;
            spawns.forEach(({ tx, ty }, i) => {
                const d = (tx * TILE_SIZE - to.x) ** 2 + (ty * TILE_SIZE - to.y) ** 2;
                if (d < bestDist) {
                    bestDist = d;
                    best = i;
                }
            });
            return best;
        };
        // The Captain holds the third level's door; the Shadow stands below the Owl.
        const captain = this.index === 2 && this.door
            ? nearest({ x: this.door.tileX * TILE_SIZE, y: this.door.tileY * TILE_SIZE }) : -1;
        const shadow = this.index === 4 && this.owl ? nearest(this.owl) : -1;

        spawns.forEach(({ tx, ty }, i) => {
            let floor = ty;
            while (floor < this.height && this.solidityAt(tx, floor) === 'none') floor++;
            this.guardSpawns.push({
                x: tx * TILE_SIZE + 12,
                y: floor * TILE_SIZE - TILE_SIZE,
                type: i === captain ? 'captain' : i === shadow ? 'shadow' : guardTypeFor(this.index),
            });
        });
    }

    private key(tx: number, ty: number): number {
        return ty * this.width + tx;
    }

    solidityAt(tx: number, ty: number): Solidity {
        if (tx < 0 || tx >= this.width || ty < 0 || ty >= this.height) return this.isSecretCell(tx, ty) ? 'none' : 'solid';
        if (this.isSecretCell(tx, ty)) return 'none';
        switch (getTileAt(this.definition, tx, ty)) {
            case 'wall':
            case 'floor':
                return 'solid';
            case 'platform':
                return 'oneway';
            case 'gate':
                return this.gateAt.get(this.key(tx, ty))?.open ? 'none' : 'solid';
            case 'loose':
                return this.looseAt.get(this.key(tx, ty))?.state === 'fallen' ? 'none' : 'oneway';
            default:
                return 'none';
        }
    }

    isSecretCell(tx: number, ty: number): boolean {
        for (const secret of this.secrets) {
            for (const cell of secret.cells) {
                if (cell.x === tx && cell.y === ty) return true;
            }
        }
        return false;
    }

    /** Reveals any false rock the box overlaps; returns the newly found ones. */
    revealSecrets(left: number, top: number, right: number, bottom: number): Secret[] {
        const found: Secret[] = [];
        for (const secret of this.secrets) {
            if (secret.found) continue;
            const inside = secret.cells.some(c =>
                right > c.x * TILE_SIZE + 6 && left < (c.x + 1) * TILE_SIZE - 6 &&
                bottom > c.y * TILE_SIZE + 6 && top < (c.y + 1) * TILE_SIZE - 6);
            if (inside) {
                secret.found = true;
                found.push(secret);
            }
        }
        return found;
    }

    /** Standing on a plate presses it for good and opens every gate of its colour. */
    pressPlates(centerX: number, feetY: number): SwitchResult {
        const result: SwitchResult = { clicked: [], opened: [] };
        for (const plate of this.plates) {
            if (plate.pressed) continue;
            const x = plate.tileX * TILE_SIZE;
            const y = plate.tileY * TILE_SIZE;
            if (centerX < x || centerX >= x + TILE_SIZE || feetY < y || feetY > y + TILE_SIZE + 1) continue;
            plate.pressed = true;
            result.clicked.push(plate);
            for (const gate of this.gates) {
                if (gate.color !== plate.color || gate.open) continue;
                gate.open = true;
                result.opened.push(gate);
            }
        }
        return result;
    }

    update(dt: number, player: { centerX: number; feetY: number; isGrounded: boolean }): Array<{ event: TrapEvent; trap: Trap }> {
        const events: Array<{ event: TrapEvent; trap: Trap }> = [];
        for (const gate of this.gates) {
            if (gate.open && gate.openProgress < 1) gate.openProgress = Math.min(1, gate.openProgress + dt * 2.5);
        }
        for (const secret of this.secrets) {
            if (secret.found && secret.reveal < 1) secret.reveal = Math.min(1, secret.reveal + dt * 2);
        }
        for (const trap of this.traps) {
            const event = trap.update(dt, player.centerX, player.feetY, player.isGrounded);
            if (event) events.push({ event, trap });
        }
        for (const item of this.collectibles) item.update(dt);
        return events;
    }

    /** Is this point inside the exit's tile? */
    atDoor(centerX: number, feetY: number): boolean {
        if (!this.door) return false;
        const x = this.door.tileX * TILE_SIZE;
        const y = this.door.tileY * TILE_SIZE;
        return centerX >= x && centerX < x + TILE_SIZE && feetY > y && feetY <= y + TILE_SIZE + 1;
    }
}
