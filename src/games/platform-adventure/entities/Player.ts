// Kael's rules: movement, stance, strikes, guard, dash and health. No drawing.
import { PHYSICS } from '../core/config';
import { findLedge, moveBody, standsOnOneWay, type TileWorld } from '../world/physics';

export type PlayerState =
    | 'idle' | 'run' | 'jump' | 'fall' | 'mantle' | 'dash'
    | 'combat_idle' | 'attack' | 'block' | 'hurt' | 'dying' | 'dead' | 'item_raise';

export interface PlayerInventory {
    hasBlade: boolean;
    hasArmor: boolean;
    hasBoots: boolean;
    hasHeart: boolean;
}

export const emptyInventory = (): PlayerInventory => ({
    hasBlade: false, hasArmor: false, hasBoots: false, hasHeart: false,
});

export interface PlayerIntent {
    move: -1 | 0 | 1;
    down: boolean;
    jumpPressed: boolean;
    jumpHeld: boolean;
    strikePressed: boolean;
    guardPressed: boolean;
    guardHeld: boolean;
    stancePressed: boolean;
}

export const IDLE_INTENT: PlayerIntent = {
    move: 0, down: false, jumpPressed: false, jumpHeld: false,
    strikePressed: false, guardPressed: false, guardHeld: false, stancePressed: false,
};

export type PlayerEvent =
    | { type: 'jump' | 'mantle' | 'dash' | 'drop' | 'block' | 'stance' | 'raised' }
    | { type: 'land'; impact: number }
    | { type: 'draw' | 'sheathe' }
    | { type: 'swing'; blade: boolean };

export interface Hitbox {
    x: number;
    y: number;
    w: number;
    h: number;
    /** Changes with every swing, so one swing lands once on each foe. */
    swing: number;
}

const SWING = {
    blade: { total: 0.3, from: 0.06, to: 0.17, reach: 32, top: 8, height: 32 },
    punch: { total: 0.22, from: 0.04, to: 0.12, reach: 18, top: 12, height: 22 },
} as const;

const STRIKE_BUFFER = 0.14;
const BLOCK_MIN = 0.25;
const BASE_HEALTH = 3;
const ARMOR_HEALTH = 5;

export class Player {
    x: number;
    y: number;
    readonly width = 24;
    readonly height = 48;
    vx = 0;
    vy = 0;

    state: PlayerState = 'idle';
    facingRight = true;
    isGrounded = true;
    /** Weapon hand up: slower, can hold a guard, blade out if owned. */
    inCombatMode = false;
    isBlocking = false;
    isDashing = false;
    inventory: PlayerInventory = emptyInventory();

    health = BASE_HEALTH;
    maxHealth = BASE_HEALTH;
    invulnTimer = 0;
    flashTimer = 0;
    hurtDirection = 0;

    animTimer = 0;
    landingSquash = 0;
    /** Extra height while taking off, for the drawn stretch. */
    stretch = 0;

    swingCount = 0;
    attackBlade = false;
    private attackTime = 0;
    private strikeBuffer = 0;
    private blockTime = 0;
    private hurtTime = 0;
    private dashTime = 0;
    private dashCooldown = 0;
    private airDashUsed = false;
    private coyote = 0;
    private jumpBuffer = 0;
    private jumpCutAvailable = false;
    private dropTime = 0;
    private recovery = 0;
    private mantleTime = 0;
    private mantleFrom = { x: 0, y: 0 };
    private mantleTo = { x: 0, y: 0 };

    constructor(x: number, y: number) {
        this.x = x;
        this.y = y;
    }

    /** Put Kael at a spot, alive and standing, keeping the inventory. */
    spawn(x: number, y: number): void {
        this.x = x;
        this.y = y;
        this.vx = this.vy = 0;
        this.state = 'idle';
        this.facingRight = true;
        this.isGrounded = true;
        this.inCombatMode = false;
        this.isBlocking = false;
        this.isDashing = false;
        this.maxHealth = this.inventory.hasArmor ? ARMOR_HEALTH : BASE_HEALTH;
        this.health = this.maxHealth;
        this.invulnTimer = this.flashTimer = this.hurtDirection = 0;
        this.animTimer = this.landingSquash = this.stretch = 0;
        this.attackTime = this.strikeBuffer = this.blockTime = this.hurtTime = 0;
        this.dashTime = this.dashCooldown = this.coyote = this.jumpBuffer = 0;
        this.dropTime = this.recovery = this.mantleTime = 0;
        this.airDashUsed = false;
        this.jumpCutAvailable = false;
    }

    wearArmor(): void {
        this.inventory.hasArmor = true;
        this.maxHealth = Math.max(this.maxHealth, ARMOR_HEALTH);
        this.health = this.maxHealth;
    }

    get hasSword(): boolean {
        return this.inCombatMode && this.inventory.hasBlade;
    }

    get isAlive(): boolean {
        return this.state !== 'dying' && this.state !== 'dead';
    }

    get attackHitbox(): Hitbox | null {
        if (this.state !== 'attack') return null;
        const s = this.attackBlade ? SWING.blade : SWING.punch;
        if (this.attackTime < s.from || this.attackTime > s.to) return null;
        return {
            x: this.facingRight ? this.x + this.width - 2 : this.x - s.reach + 2,
            y: this.y + s.top,
            w: s.reach,
            h: s.height,
            swing: this.swingCount,
        };
    }

    /** 0..1 through the current swing. */
    get attackProgress(): number {
        const s = this.attackBlade ? SWING.blade : SWING.punch;
        return this.state === 'attack' ? Math.min(1, this.attackTime / s.total) : 0;
    }

    get mantleProgress(): number {
        return this.state === 'mantle' ? Math.min(1, this.mantleTime / PHYSICS.mantleTime) : 0;
    }

    private get canAct(): boolean {
        return this.state !== 'hurt' && this.state !== 'dying' && this.state !== 'dead' &&
            this.state !== 'item_raise' && this.state !== 'mantle';
    }

    update(dt: number, intent: PlayerIntent, world: TileWorld): PlayerEvent[] {
        const events: PlayerEvent[] = [];
        this.tickTimers(dt);

        if (this.state === 'dying' || this.state === 'dead') {
            this.fall(dt, world, 0);
            if (this.state === 'dying' && this.animTimer > 1) this.state = 'dead';
            return events;
        }
        if (this.state === 'mantle') {
            this.updateMantle(dt);
            return events;
        }
        if (this.state === 'item_raise') {
            this.fall(dt, world, 0);
            if (this.animTimer > 1.3) {
                this.setState('idle');
                events.push({ type: 'raised' });
            }
            return events;
        }
        if (this.state === 'hurt') {
            this.fall(dt, world, this.hurtDirection * 120 * Math.max(0, this.hurtTime / 0.3));
            if (this.hurtTime <= 0) this.setState(this.isGrounded ? 'idle' : 'fall');
            return events;
        }

        if (intent.stancePressed && this.isGrounded && this.state !== 'attack') {
            this.inCombatMode = !this.inCombatMode;
            events.push({ type: this.inventory.hasBlade ? (this.inCombatMode ? 'draw' : 'sheathe') : 'stance' });
        }

        this.updateStrike(dt, intent, events);
        this.updateGuard(dt, intent, events);
        this.updateJump(dt, intent, world, events);
        this.updateMovement(dt, intent, world, events);
        this.updatePose();
        return events;
    }

    private tickTimers(dt: number): void {
        this.animTimer += dt;
        if (this.invulnTimer > 0) this.invulnTimer -= dt;
        if (this.flashTimer > 0) this.flashTimer -= dt;
        if (this.hurtTime > 0) this.hurtTime -= dt;
        if (this.dashCooldown > 0) this.dashCooldown -= dt;
        if (this.dropTime > 0) this.dropTime -= dt;
        if (this.recovery > 0) this.recovery -= dt;
        this.landingSquash = Math.max(0, this.landingSquash - dt * 4.5);
        this.stretch = Math.max(0, this.stretch - dt * 4);
    }

    private updateStrike(dt: number, intent: PlayerIntent, events: PlayerEvent[]): void {
        this.strikeBuffer = intent.strikePressed ? STRIKE_BUFFER : Math.max(0, this.strikeBuffer - dt);
        if (this.state === 'attack') {
            this.attackTime += dt;
            const total = this.attackBlade ? SWING.blade.total : SWING.punch.total;
            if (this.attackTime < total) return;
            this.setState('idle');
        }
        if (this.strikeBuffer <= 0 || this.isDashing) return;
        this.strikeBuffer = 0;
        this.isBlocking = false;
        this.attackBlade = this.hasSword;
        this.attackTime = 0;
        this.swingCount++;
        this.setState('attack');
        events.push({ type: 'swing', blade: this.attackBlade });
    }

    private updateGuard(dt: number, intent: PlayerIntent, events: PlayerEvent[]): void {
        const dashes = !this.inCombatMode && this.inventory.hasBoots;
        if (intent.guardPressed && dashes && !this.isDashing && this.dashCooldown <= 0 &&
            !(this.airDashUsed && !this.isGrounded)) {
            this.isDashing = true;
            this.dashTime = PHYSICS.dashTime;
            this.dashCooldown = PHYSICS.dashCooldown;
            if (!this.isGrounded) this.airDashUsed = true;
            this.invulnTimer = Math.max(this.invulnTimer, PHYSICS.dashTime + 0.05);
            if (intent.move !== 0) this.facingRight = intent.move > 0;
            this.setState('dash');
            events.push({ type: 'dash' });
            return;
        }

        if (this.isBlocking) {
            this.blockTime += dt;
            if (this.blockTime >= BLOCK_MIN && !intent.guardHeld) {
                this.isBlocking = false;
                this.setState('idle');
            }
            return;
        }
        if (!dashes && !this.isDashing && intent.guardHeld && this.isGrounded && this.state !== 'attack') {
            this.isBlocking = true;
            this.blockTime = 0;
            this.setState('block');
            events.push({ type: 'block' });
        }
    }

    private updateJump(dt: number, intent: PlayerIntent, world: TileWorld, events: PlayerEvent[]): void {
        this.coyote = this.isGrounded ? PHYSICS.coyoteTime : Math.max(0, this.coyote - dt);
        this.jumpBuffer = intent.jumpPressed ? PHYSICS.jumpBuffer : Math.max(0, this.jumpBuffer - dt);

        if (this.jumpBuffer > 0 && this.coyote > 0 && !this.isDashing && this.state !== 'attack') {
            if (intent.down && standsOnOneWay(this, world)) return;
            this.jumpBuffer = 0;
            this.coyote = 0;
            this.isBlocking = false;
            if (this.inCombatMode) {
                this.inCombatMode = false;
                if (this.inventory.hasBlade) events.push({ type: 'sheathe' });
            }
            this.vy = -PHYSICS.jumpVelocity;
            this.isGrounded = false;
            this.jumpCutAvailable = true;
            this.recovery = 0;
            this.stretch = 1;
            this.setState('jump');
            events.push({ type: 'jump' });
        }

        if (this.jumpCutAvailable && !intent.jumpHeld && this.vy < 0) {
            this.vy *= PHYSICS.jumpCut;
            this.jumpCutAvailable = false;
        }
    }

    private updateMovement(dt: number, intent: PlayerIntent, world: TileWorld, events: PlayerEvent[]): void {
        if (intent.move !== 0 && this.state !== 'attack' && !this.isDashing) {
            this.facingRight = intent.move > 0;
        }

        if (this.isDashing) {
            this.dashTime -= dt;
            this.vx = (this.facingRight ? 1 : -1) * PHYSICS.dashSpeed;
            this.vy = 0;
            if (this.dashTime <= 0) {
                this.isDashing = false;
                this.vx *= 0.35;
                this.setState(this.isGrounded ? 'idle' : 'fall');
            }
        } else {
            let top = this.inCombatMode ? PHYSICS.stanceSpeed : PHYSICS.runSpeed;
            if (this.recovery > 0) top *= 0.35;
            const planted = this.isBlocking || (this.state === 'attack' && this.isGrounded);
            const target = planted ? 0 : intent.move * top;
            const rate = this.isGrounded
                ? (target === 0 ? PHYSICS.groundDecel : PHYSICS.groundAccel)
                : (target === 0 ? PHYSICS.airDecel : PHYSICS.airAccel);
            const step = rate * dt;
            this.vx = this.vx < target ? Math.min(target, this.vx + step) : Math.max(target, this.vx - step);
        }

        if (intent.down && this.isGrounded && this.dropTime <= 0 && standsOnOneWay(this, world)) {
            this.dropTime = PHYSICS.dropThroughTime;
            this.isGrounded = false;
            this.coyote = 0;
            this.y += 1;
            this.vy = 60;
            events.push({ type: 'drop' });
        }

        if (!this.isGrounded && !this.isDashing) {
            const hanging = intent.jumpHeld && Math.abs(this.vy) < PHYSICS.apexBand;
            const gravity = hanging ? PHYSICS.gravityApex : this.vy < 0 ? PHYSICS.gravityRise : PHYSICS.gravityFall;
            this.vy = Math.min(PHYSICS.maxFall, this.vy + gravity * dt);
        }

        const wasGrounded = this.isGrounded;
        const moved = moveBody(this, world, dt, this.dropTime > 0);
        if (moved.hitWall !== 0 && this.isDashing) {
            this.isDashing = false;
            this.setState(moved.grounded ? 'idle' : 'fall');
        }
        this.isGrounded = moved.grounded;
        if (this.isGrounded) {
            this.airDashUsed = false;
            if (!wasGrounded) {
                const impact = moved.impact;
                this.landingSquash = Math.min(1, impact / 640);
                if (impact >= PHYSICS.hardLanding) this.recovery = PHYSICS.hardLandingRecovery;
                events.push({ type: 'land', impact });
            }
            return;
        }

        const reaching = intent.move !== 0 || intent.jumpHeld;
        if (reaching && !intent.down && this.dropTime <= 0 && this.vy > -150 &&
            !this.isDashing && this.state !== 'attack') {
            const dir = intent.move !== 0 ? intent.move : this.facingRight ? 1 : -1;
            const ledge = findLedge(this, world, dir);
            if (ledge) this.startMantle(ledge.x, ledge.y, events);
        }
    }

    private startMantle(x: number, y: number, events: PlayerEvent[]): void {
        const rise = this.y - y;
        this.mantleFrom = { x: this.x, y: this.y };
        this.mantleTo = { x, y };
        this.mantleTime = rise <= PHYSICS.ledgeSnap ? PHYSICS.mantleTime * 0.7 : 0;
        this.vx = this.vy = 0;
        this.jumpCutAvailable = false;
        this.setState('mantle');
        events.push({ type: 'mantle' });
    }

    private updateMantle(dt: number): void {
        this.mantleTime += dt;
        const t = Math.min(1, this.mantleTime / PHYSICS.mantleTime);
        // Up first, then over the lip.
        const up = 1 - (1 - t) * (1 - t);
        const over = t * t;
        this.x = this.mantleFrom.x + (this.mantleTo.x - this.mantleFrom.x) * over;
        this.y = this.mantleFrom.y + (this.mantleTo.y - this.mantleFrom.y) * up;
        if (t >= 1) {
            this.isGrounded = true;
            this.airDashUsed = false;
            this.setState('idle');
        }
    }

    private fall(dt: number, world: TileWorld, vx: number): void {
        this.vx = vx;
        this.vy = Math.min(PHYSICS.maxFall, this.vy + PHYSICS.gravityFall * dt);
        this.isGrounded = moveBody(this, world, dt).grounded;
    }

    private updatePose(): void {
        if (this.state === 'attack' || this.state === 'mantle' || this.state === 'dash') return;
        if (this.isBlocking) return this.setState('block');
        if (!this.isGrounded) return this.setState(this.vy < 0 ? 'jump' : 'fall');
        if (Math.abs(this.vx) > 20) return this.setState('run');
        this.setState(this.inCombatMode ? 'combat_idle' : 'idle');
    }

    private setState(state: PlayerState): void {
        if (this.state === state) return;
        this.state = state;
        this.animTimer = 0;
    }

    /** True when the hit killed him. */
    takeDamage(amount = 1, ignoreBlock = false): boolean {
        if (this.invulnTimer > 0 || !this.isAlive) return false;
        if (this.isBlocking && !ignoreBlock) return false;
        this.isBlocking = false;
        this.isDashing = false;
        this.health -= amount;
        this.invulnTimer = 1.3;
        this.flashTimer = 0.12;
        if (this.health <= 0) {
            this.die();
            return true;
        }
        this.setState('hurt');
        this.hurtTime = 0.3;
        return false;
    }

    /** Thrown clear of a spike bed, if he survived it. */
    bounce(): void {
        if (!this.isAlive) return;
        this.vy = -340;
        this.isGrounded = false;
        this.hurtTime = 0;
        this.jumpCutAvailable = false;
        this.setState('jump');
    }

    /** Catch a ledge and haul up onto it, whatever just happened. */
    catchLip(x: number, y: number): void {
        if (!this.isAlive) return;
        this.hurtTime = 0;
        this.isGrounded = false;
        this.facingRight = x > this.x;
        this.mantleFrom = { x: this.x, y: this.y };
        this.mantleTo = { x, y };
        this.mantleTime = 0;
        this.vx = this.vy = 0;
        this.jumpCutAvailable = false;
        this.setState('mantle');
    }

    heal(amount = 1): void {
        this.health = Math.min(this.health + amount, this.maxHealth);
    }

    increaseMaxHealth(): void {
        this.maxHealth++;
        this.health = this.maxHealth;
    }

    startItemRaise(): void {
        this.setState('item_raise');
        this.vx = 0;
    }

    die(): void {
        this.health = 0;
        this.isBlocking = false;
        this.isDashing = false;
        this.setState('dying');
    }

    get centerX(): number { return this.x + this.width / 2; }
    get centerY(): number { return this.y + this.height / 2; }
    get feetY(): number { return this.y + this.height; }
    get left(): number { return this.x; }
    get right(): number { return this.x + this.width; }
    get top(): number { return this.y; }
    get bottom(): number { return this.y + this.height; }
}
