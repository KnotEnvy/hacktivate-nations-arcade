// Guardians of the caverns: patrol, notice, duel. No drawing.
// Every attack has a visible wind-up, a short bite, then an opening.
import { TILE_SIZE } from '../data/TileTypes';
import type { TileWorld } from '../world/physics';

export type GuardState =
    | 'idle' | 'patrol' | 'suspicious' | 'alert' | 'combat_ready' | 'attacking'
    | 'recovering' | 'blocking' | 'stunned' | 'retreating' | 'dying' | 'dead' | 'knocked_out';

export type GuardType = 'recruit' | 'soldier' | 'veteran' | 'captain' | 'shadow';

export interface GuardSense {
    playerX: number;
    playerY: number;
    playerAttacking: boolean;
    playerBlocking: boolean;
    playerNoise: boolean;
    playerHasSword: boolean;
    playerAlive: boolean;
}

export type GuardEvent =
    | { type: 'alerted' }
    | { type: 'windup'; variant: AttackVariant }
    | { type: 'swing'; variant: AttackVariant }
    | { type: 'phase'; phase: number };

interface GuardStats {
    maxHealth: number;
    blockChance: number;
    reactionTime: number;
    aggression: number;
    patrolSpeed: number;
    advanceSpeed: number;
    retreatSpeed: number;
    /** Seconds of tell before the blade arrives. */
    windup: number;
    /** Seconds it stands open after an attack. */
    recovery: number;
}

export type AttackVariant = 'normal' | 'double' | 'bash' | 'charge' | 'spin';

interface AttackWindow {
    start: number;
    end: number;
    damage: number;
    ignoresBlock: boolean;
}

export const GUARD_STATS: Record<GuardType, GuardStats> = {
    recruit: { maxHealth: 3, blockChance: 0, reactionTime: 0.5, aggression: 0.3, patrolSpeed: 22, advanceSpeed: 55, retreatSpeed: 70, windup: 0.55, recovery: 0.6 },
    soldier: { maxHealth: 2, blockChance: 0.4, reactionTime: 0.3, aggression: 0.5, patrolSpeed: 26, advanceSpeed: 60, retreatSpeed: 74, windup: 0.46, recovery: 0.55 },
    veteran: { maxHealth: 3, blockChance: 0.6, reactionTime: 0.2, aggression: 0.7, patrolSpeed: 30, advanceSpeed: 68, retreatSpeed: 80, windup: 0.4, recovery: 0.5 },
    captain: { maxHealth: 5, blockChance: 0.7, reactionTime: 0.15, aggression: 0.85, patrolSpeed: 34, advanceSpeed: 75, retreatSpeed: 86, windup: 0.42, recovery: 0.55 },
    shadow: { maxHealth: 10, blockChance: 0.8, reactionTime: 0.1, aggression: 0.95, patrolSpeed: 38, advanceSpeed: 85, retreatSpeed: 92, windup: 0.38, recovery: 0.55 },
};

const VISION = TILE_SIZE * 6;
const HEARING = TILE_SIZE * 7;
const COMBAT_RANGE = TILE_SIZE * 2.1;
const ATTACK_RANGE = TILE_SIZE * 1.4;
const CHARGE_SPEED = 260;
const KNOCKOUT_SECONDS = 5;

export type DamageResult = 'ignored' | 'hit' | 'killed';

export class Guard {
    x: number;
    y: number;
    readonly width = 24;
    readonly height = 48;
    readonly type: GuardType;
    readonly maxHealth: number;
    health: number;

    state: GuardState = 'patrol';
    facingRight = false;
    isBlocking = false;
    attackHitbox: { x: number; y: number; w: number; h: number; swing: number } | null = null;
    attackDamage = 1;
    attackIgnoresBlock = false;
    attackVariant: AttackVariant = 'normal';
    /** Which of Kael's swings last connected. */
    lastSwingTaken = -1;
    /** Which of this guard's own swings last reached Kael. */
    lastSwingLanded = -1;
    /** Reeling from a parry: the next hit is a counter. */
    parried = false;
    flashTimer = 0;
    punchHitCount = 0;
    knockoutTimer = 0;
    /** Scored blocks used up against Kael. */
    blocksScored = 0;
    animTimer = 0;
    stateTimer = 0;
    swingCount = 0;

    private patrolLeft: number;
    private patrolRight: number;
    private patrolDir = 1;
    private combatCooldown = 0;
    private damageCooldown = 0;
    private windows: AttackWindow[] = [];
    private attackDuration = 0;
    private windowIndex = -1;
    private blockedByPlayerCount = 0;
    private rallyActive = false;
    private shadowPhase: 0 | 1 | 2 | 3 = 0;
    private actionTimer = 0;
    private idleDuration: number;
    private advanceTimer = 0;
    private investigateX: number | null = null;
    private world: TileWorld | null = null;
    private readonly stats: GuardStats;
    private events: GuardEvent[] = [];

    constructor(x: number, y: number, patrolDistance = 3, type: GuardType = 'soldier') {
        this.x = x;
        this.y = y;
        this.type = type;
        this.stats = GUARD_STATS[type];
        this.maxHealth = this.stats.maxHealth;
        this.health = this.maxHealth;
        this.patrolLeft = x - patrolDistance * TILE_SIZE;
        this.patrolRight = x + patrolDistance * TILE_SIZE;
        this.idleDuration = 0.8 + Math.random() * 1.2;
    }

    update(dt: number, sense: GuardSense, world: TileWorld): GuardEvent[] {
        this.events = [];
        this.world = world;
        if (this.state === 'dead') return this.events;
        this.animTimer += dt;
        if (this.flashTimer > 0) this.flashTimer -= dt;

        if (this.state === 'knocked_out') {
            this.knockoutTimer -= dt;
            if (this.knockoutTimer <= 0) {
                this.health = this.maxHealth;
                this.punchHitCount = 0;
                this.setState('patrol');
            }
            return this.events;
        }

        if (this.combatCooldown > 0) this.combatCooldown -= dt;
        if (this.damageCooldown > 0) this.damageCooldown -= dt;
        this.stateTimer += dt;

        const dist = Math.abs(sense.playerX - this.x);
        const sameLevel = Math.abs(sense.playerY - this.y) < TILE_SIZE;
        const canSee = sense.playerAlive && sameLevel && dist < VISION && this.lineClear(sense.playerX);
        const inCombatRange = canSee && dist < COMBAT_RANGE;
        const inAttackRange = canSee && dist < ATTACK_RANGE;
        const heard = sense.playerAlive && sense.playerNoise && dist < HEARING && Math.abs(sense.playerY - this.y) < TILE_SIZE * 2;

        const healthPercent = this.health / this.maxHealth;
        const phase = this.type === 'shadow' ? (healthPercent > 0.7 ? 1 : healthPercent > 0.3 ? 2 : 3) : 0;
        if (phase !== this.shadowPhase && this.shadowPhase !== 0 && phase !== 0) {
            this.events.push({ type: 'phase', phase });
        }
        this.shadowPhase = phase;
        this.rallyActive = (this.type === 'captain' || this.type === 'shadow') && healthPercent < 0.3;

        const aware = this.state === 'alert' || this.state === 'combat_ready' || this.state === 'retreating' ||
            this.state === 'blocking' || this.state === 'stunned';
        if (aware) this.facingRight = sense.playerX > this.x;

        switch (this.state) {
            case 'idle': this.updateIdle(canSee, heard, sense.playerX); break;
            case 'patrol': this.updatePatrol(dt, canSee, heard, sense.playerX); break;
            case 'suspicious': this.updateSuspicious(dt, canSee); break;
            case 'alert': this.updateAlert(dt, canSee, inCombatRange, sense.playerX); break;
            case 'combat_ready': this.updateCombatReady(dt, canSee, inCombatRange, inAttackRange, sense); break;
            case 'attacking': this.updateAttacking(dt); break;
            case 'recovering':
                if (this.stateTimer >= this.stats.recovery) this.setState('combat_ready');
                break;
            case 'blocking': this.updateBlocking(); break;
            case 'stunned':
                if (this.stateTimer >= 0.45) this.setState('combat_ready');
                break;
            case 'retreating':
                this.walk((this.facingRight ? -1 : 1) * this.retreatSpeed() * dt);
                if (this.stateTimer >= 0.35) this.setState('combat_ready');
                break;
            case 'dying':
                if (this.stateTimer >= 1) this.setState('dead');
                break;
        }
        return this.events;
    }

    /** No wall between guard and player at chest height. */
    private lineClear(playerX: number): boolean {
        const world = this.world;
        if (!world) return true;
        const row = Math.floor((this.y + this.height / 2) / TILE_SIZE);
        const a = Math.floor((this.x + this.width / 2) / TILE_SIZE);
        const b = Math.floor((playerX + this.width / 2) / TILE_SIZE);
        for (let col = Math.min(a, b); col <= Math.max(a, b); col++) {
            if (world.solidityAt(col, row) === 'solid') return false;
        }
        return true;
    }

    /** Move along the floor: guards never step off a ledge or through a wall. */
    walk(dx: number): boolean {
        if (dx === 0) return true;
        const world = this.world;
        const next = this.x + dx;
        if (world) {
            const edge = dx > 0 ? next + this.width - 1 : next + 1;
            const col = Math.floor(edge / TILE_SIZE);
            const body = Math.floor((this.y + this.height / 2) / TILE_SIZE);
            const floor = Math.floor((this.y + this.height + 1) / TILE_SIZE);
            if (world.solidityAt(col, body) === 'solid' || world.solidityAt(col, floor) === 'none') return false;
        }
        this.x = next;
        return true;
    }

    private updateIdle(canSee: boolean, heard: boolean, playerX: number): void {
        if (canSee) return this.alert();
        if (heard) return this.setState('suspicious', playerX);
        if (this.stateTimer >= this.idleDuration) this.setState('patrol');
    }

    private updatePatrol(dt: number, canSee: boolean, heard: boolean, playerX: number): void {
        if (canSee) return this.alert();
        if (heard) return this.setState('suspicious', playerX);
        const moved = this.walk(this.stats.patrolSpeed * this.patrolDir * dt);
        this.facingRight = this.patrolDir > 0;
        if (!moved || this.x <= this.patrolLeft || this.x >= this.patrolRight) {
            this.patrolDir *= -1;
            this.x = Math.max(this.patrolLeft, Math.min(this.patrolRight, this.x));
        }
    }

    private updateSuspicious(dt: number, canSee: boolean): void {
        if (canSee) return this.alert();
        const target = this.investigateX ?? this.x;
        if (Math.abs(target - this.x) > 4) {
            const dir = target > this.x ? 1 : -1;
            this.walk(dir * this.stats.patrolSpeed * 0.8 * dt);
            this.facingRight = dir > 0;
        }
        if (this.stateTimer > 1.5) this.setState('patrol');
    }

    private alert(): void {
        this.setState('alert');
        this.events.push({ type: 'alerted' });
    }

    private updateAlert(dt: number, canSee: boolean, inCombatRange: boolean, playerX: number): void {
        if (!canSee) {
            if (this.stateTimer > 1) this.setState('suspicious', playerX);
            return;
        }
        if (inCombatRange) return this.setState('combat_ready');
        this.walk((this.facingRight ? 1 : -1) * this.advanceSpeed() * dt);
    }

    private updateCombatReady(dt: number, canSee: boolean, inCombatRange: boolean, inAttackRange: boolean, sense: GuardSense): void {
        if (!canSee) return this.setState('suspicious', this.x);
        const forward = (this.facingRight ? 1 : -1) * this.advanceSpeed() * dt;
        const gap = Math.abs(sense.playerX - this.x);
        if (!inCombatRange) {
            this.walk(forward);
            return;
        }
        if (this.advanceTimer > 0) {
            this.advanceTimer -= dt;
            if (gap > 28) this.walk(forward);
            return;
        }
        this.actionTimer += dt;
        if (this.actionTimer < this.stats.reactionTime) return;
        this.actionTimer = 0;

        switch (this.decide(inAttackRange, sense)) {
            case 'attack':
                if (this.combatCooldown <= 0) this.startAttack(this.chooseVariant(inAttackRange, inCombatRange));
                else this.advanceTimer = 0.2;
                break;
            case 'block': this.setState('blocking'); break;
            case 'retreat': this.setState('retreating'); break;
            case 'advance': this.advanceTimer = 0.25; break;
        }
    }

    private decide(inAttackRange: boolean, sense: GuardSense): 'attack' | 'block' | 'retreat' | 'advance' {
        const healthPercent = this.health / this.maxHealth;
        let aggression = this.rallyActive ? Math.min(1, this.stats.aggression + 0.2) : this.stats.aggression;
        let blockChance = this.rallyActive ? Math.max(0.1, this.stats.blockChance - 0.2) : this.stats.blockChance;
        if (this.type === 'shadow') {
            if (this.shadowPhase === 1) {
                aggression *= 0.6;
                blockChance = Math.min(0.9, blockChance + 0.1);
            } else if (this.shadowPhase === 2) {
                aggression = Math.min(1, aggression + 0.25);
                blockChance = Math.max(0.2, blockChance - 0.3);
            } else if (this.shadowPhase === 3) {
                aggression = Math.min(1, aggression + 0.1);
                blockChance = Math.max(0.3, blockChance - 0.1);
            }
        }

        let attack = inAttackRange ? 0.4 + aggression * 0.4 : 0;
        if (!sense.playerHasSword) attack += inAttackRange ? 0.2 : 0;
        if (sense.playerBlocking) attack *= 0.6;
        if (this.type === 'captain' && this.blockedByPlayerCount >= 3) attack += 0.35;
        let block = this.stats.blockChance === 0 ? 0 : sense.playerAttacking ? 0.4 + blockChance * 0.8 : 0.1 + blockChance * 0.2;
        if (!inAttackRange) block *= 0.5;
        let retreat = healthPercent < 0.3 ? 0.5 : 0.08;
        if (this.rallyActive) retreat *= 0.4;
        const advance = inAttackRange ? 0.1 : 0.5;

        const roll = Math.random() * (attack + block + retreat + advance);
        if (roll < attack) return 'attack';
        if (roll < attack + block) return 'block';
        if (roll < attack + block + retreat) return 'retreat';
        return 'advance';
    }

    private chooseVariant(inAttackRange: boolean, inCombatRange: boolean): AttackVariant {
        if (this.type === 'captain') {
            if (this.blockedByPlayerCount >= 3) {
                this.blockedByPlayerCount = 0;
                return 'bash';
            }
            if (this.health / this.maxHealth < 0.6 && inAttackRange && Math.random() < 0.5) return 'double';
        }
        if (this.type === 'shadow') {
            if (this.shadowPhase === 2 && inCombatRange && Math.random() < 0.45) return 'charge';
            if (this.shadowPhase === 3 && Math.random() < 0.45) return 'spin';
        }
        return 'normal';
    }

    /** Seconds of tell for an attack: the unusual ones show longer. */
    windupFor(variant: AttackVariant): number {
        if (variant === 'charge') return 0.8;
        if (variant === 'bash') return this.stats.windup + 0.2;
        if (variant === 'spin') return this.stats.windup + 0.25;
        return this.stats.windup;
    }

    private buildWindows(variant: AttackVariant): { windows: AttackWindow[]; duration: number } {
        const w = this.windupFor(variant);
        const win = (start: number, length: number, damage = 1, ignoresBlock = false): AttackWindow =>
            ({ start, end: start + length, damage, ignoresBlock });
        switch (variant) {
            case 'double': return { windows: [win(w, 0.14), win(w + 0.45, 0.16)], duration: w + 0.65 };
            case 'bash': return { windows: [win(w, 0.16, 1, true)], duration: w + 0.22 };
            case 'charge': return { windows: [win(w, 0.45, 2)], duration: w + 0.55 };
            case 'spin': return { windows: [win(w, 0.6)], duration: w + 0.7 };
            default: return { windows: [win(w, 0.14)], duration: w + 0.2 };
        }
    }

    startAttack(variant: AttackVariant): void {
        const plan = this.buildWindows(variant);
        this.setState('attacking');
        this.attackVariant = variant;
        this.windows = plan.windows;
        this.attackDuration = plan.duration;
        this.windowIndex = -1;
        this.events.push({ type: 'windup', variant });
    }

    /** 0..1 while winding up, 1 once the blade is moving. */
    get windupProgress(): number {
        if (this.state !== 'attacking') return 0;
        return Math.min(1, this.stateTimer / this.windupFor(this.attackVariant));
    }

    private updateAttacking(dt: number): void {
        const windup = this.windupFor(this.attackVariant);
        if (this.attackVariant === 'charge' && this.stateTimer >= windup && this.stateTimer < windup + 0.45) {
            this.walk((this.facingRight ? 1 : -1) * CHARGE_SPEED * dt);
        }
        this.attackHitbox = null;
        this.attackDamage = 1;
        this.attackIgnoresBlock = false;

        for (let i = 0; i < this.windows.length; i++) {
            const window = this.windows[i];
            if (this.stateTimer < window.start || this.stateTimer >= window.end) continue;
            if (this.windowIndex !== i) {
                this.windowIndex = i;
                this.swingCount++;
                this.events.push({ type: 'swing', variant: this.attackVariant });
            }
            const reach = this.type === 'recruit' ? 18 : 32;
            if (this.attackVariant === 'spin') {
                this.attackHitbox = { x: this.x - 48, y: this.y + 6, w: 120, h: 42, swing: this.swingCount };
            } else {
                this.attackHitbox = {
                    x: this.facingRight ? this.x + this.width - 2 : this.x - reach + 2,
                    y: this.y + (this.attackVariant === 'charge' ? 22 : 10),
                    w: reach,
                    h: this.attackVariant === 'charge' ? 22 : 30,
                    swing: this.swingCount,
                };
            }
            this.attackDamage = window.damage;
            this.attackIgnoresBlock = window.ignoresBlock;
            break;
        }

        if (this.stateTimer >= this.attackDuration) {
            const v = this.attackVariant;
            this.combatCooldown = v === 'bash' ? 0.2 : v === 'charge' || v === 'spin' ? 0.6 : 0.3;
            this.setState('recovering');
        }
    }

    private updateBlocking(): void {
        this.isBlocking = true;
        if (this.stateTimer >= 0.35) {
            this.combatCooldown = 0.25;
            this.setState('combat_ready');
        }
    }

    private setState(next: GuardState, investigateX?: number): void {
        this.state = next;
        this.stateTimer = 0;
        this.actionTimer = 0;
        this.attackHitbox = null;
        this.attackDamage = 1;
        this.attackIgnoresBlock = false;
        this.isBlocking = next === 'blocking';
        this.advanceTimer = 0;
        this.parried = false;
        if (next !== 'attacking') {
            this.windows = [];
            this.attackVariant = 'normal';
        }
        if (next === 'suspicious') this.investigateX = investigateX ?? this.x;
        if (next === 'idle') this.idleDuration = 0.8 + Math.random() * 1.2;
    }

    private advanceSpeed(): number {
        let speed = this.stats.advanceSpeed;
        if (this.type === 'shadow' && this.shadowPhase === 2) speed *= 1.15;
        if (this.rallyActive) speed *= 1.1;
        return speed;
    }

    private retreatSpeed(): number {
        return this.stats.retreatSpeed * (this.rallyActive ? 1.05 : 1);
    }

    /** Kael parried this attack: the guard reels, open to a counter. */
    onAttackBlocked(): void {
        if (this.state !== 'attacking') return;
        if (this.type === 'captain') this.blockedByPlayerCount = Math.min(5, this.blockedByPlayerCount + 1);
        this.combatCooldown = 0.6;
        this.setState('stunned');
        this.parried = true;
    }

    takeDamage(amount = 1): DamageResult {
        if (!this.isAlive || this.state === 'knocked_out' || this.damageCooldown > 0) return 'ignored';
        this.health -= amount;
        this.damageCooldown = 0.2;
        this.flashTimer = 0.12;
        if (this.health <= 0) {
            this.health = 0;
            this.setState('dying');
            return 'killed';
        }
        // Being struck wakes an unaware guard; bosses shrug off the flinch mid-swing.
        const armoured = (this.type === 'captain' || this.type === 'shadow') && this.state === 'attacking';
        if (!armoured) this.setState('stunned');
        return 'hit';
    }

    stagger(): void {
        if (!this.isAlive || this.state === 'knocked_out') return;
        this.setState('stunned');
        this.flashTimer = 0.12;
    }

    knockOut(): void {
        if (this.state === 'dead' || this.state === 'knocked_out') return;
        this.setState('knocked_out');
        this.knockoutTimer = KNOCKOUT_SECONDS;
    }

    get isAlive(): boolean { return this.state !== 'dead' && this.state !== 'dying'; }
    get isDying(): boolean { return this.state === 'dying'; }
    get isStunned(): boolean { return this.state === 'stunned'; }
    get isEngaged(): boolean {
        return this.state === 'alert' || this.state === 'combat_ready' || this.state === 'attacking' ||
            this.state === 'recovering' || this.state === 'blocking' || this.state === 'stunned' ||
            this.state === 'retreating';
    }
    get left(): number { return this.x; }
    get right(): number { return this.x + this.width; }
    get top(): number { return this.y; }
    get bottom(): number { return this.y + this.height; }
    get centerX(): number { return this.x + this.width / 2; }
}
