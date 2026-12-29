// Test-only player. It sees what a player sees (positions, wind-ups, menus),
// reacts no faster than a person, and acts only by holding and releasing keys.
import { initGame, type Harness } from '@/games/shared/gameTestHarness';
import { TILE_SIZE } from '../data/TileTypes';
import type { Guard } from '../entities/Guard';
import type { Player, PlayerIntent } from '../entities/Player';
import { Trap } from '../entities/Trap';
import { ALL_LEVELS } from '../levels/LevelData';
import { SECRETS } from '../levels/secrets';
import { PlatformGame, type Screen } from '../PlatformGame';
import type { LevelSession } from '../systems/level';
import type { LifetimeStats } from '../systems/persistence';
import type { Run } from '../systems/run';
import { LevelWorld } from '../world/LevelWorld';
import { DT, findRoute, playerAt, reachDoor, reachPlate, reachPoint, type Spot, type Step } from './navigator';

/** Seconds before the bot can answer something new on screen. */
const REACTION = 0.18;

export interface Internals {
    screen: Screen;
    session: LevelSession | null;
    run: Run;
    stats: LifetimeStats;
    lastHurtBy: 'guard' | 'trap';
}

export interface BotOptions {
    /** Pick up every gem before leaving these chambers. */
    gemsIn?: number[];
    /** Never draw the blade in the first chamber. */
    pacifist?: boolean;
    /** Only parry until this many blocks are on record. */
    parries?: number;
}

export interface Goal {
    name: string;
    done: () => boolean;
    reach: () => (p: Player) => boolean;
    optional?: boolean;
}

export class Bot {
    readonly game = new PlatformGame();
    readonly harness: Harness;
    readonly log: string[] = [];
    frames = 0;
    protected readonly keys = new Set<string>();
    private plan: Step[] = [];
    private step: { index: number; frame: number } | null = null;
    protected goal: Goal | null = null;
    protected readonly gaveUp = new Set<string>();
    protected level = -1;
    private threatSeen = 0;
    private strikeWait = 0;
    private stuck = 0;
    protected screenFrames = 0;
    private balked = 0;
    private passBy = 0;
    private lastScreen: Screen | null = null;

    constructor(private readonly options: BotOptions = {}) {
        this.harness = initGame(this.game);
        const input = this.harness.services.input;
        input.isKeyPressed = (code: string) => this.keys.has(code);
        input.isMousePressed = () => false;
        input.getTouches = () => [];
        input.getMousePosition = () => ({ x: 0, y: 0 });
        this.harness.services.audio.playSfx = () => {};
    }

    get state(): Internals {
        return this.game as unknown as Internals;
    }

    /** Play until `until` is true; false if the frame budget runs out. */
    play(until: (s: Internals) => boolean, seconds: number): boolean {
        const budget = this.frames + seconds / DT;
        while (this.frames < budget) {
            if (until(this.state) || this.game.isGameOver()) return until(this.state);
            this.frame();
        }
        return false;
    }

    frame(): void {
        const screen = this.state.screen;
        if (screen !== this.lastScreen) {
            this.lastScreen = screen;
            this.screenFrames = 0;
            this.reset();
        }
        this.screenFrames++;
        this.keys.clear();
        this.decide(screen);
        this.game.update(DT);
        this.frames++;
        // Draw now and then, so a broken screen cannot hide
        if (this.frames % 45 === 0) {
            this.game.render(this.harness.ctx);
            jest.clearAllMocks();
        }
    }

    /** One clean press every so often, as a person tapping a key would. */
    protected tap(code: string, every = 24): void {
        if (this.screenFrames % every === 0) this.keys.add(code);
    }

    protected reset(): void {
        this.plan = [];
        this.step = null;
        this.goal = null;
        this.threatSeen = 0;
    }

    protected decide(screen: Screen): void {
        switch (screen) {
            case 'title': return this.tap('Enter');
            case 'cutscene': return this.tap('Escape');
            case 'intro': return this.tap('Space');
            case 'tally': return this.tap('Space', 40);
            case 'name': return this.tap('Space', 40);
            case 'victory': return this.tap('Space', 90);
            case 'fall':
                if (this.screenFrames === 1) this.log.push(`fell in chamber ${this.level + 1}`);
                return this.tap('Space', 60);
            case 'playing': return this.playing();
            default: return;
        }
    }

    protected playing(): void {
        const session = this.state.session;
        if (!session) return;
        if (session.index !== this.level) {
            this.level = session.index;
            this.gaveUp.clear();
            this.reset();
        }
        if (session.story.open) return this.tap('Space', 16);
        // Carrying the seeker is the third answer
        if (session.choiceOpen) {
            if (this.screenFrames % 30 === 0) this.keys.add(this.screenFrames % 90 === 0 ? 'Space' : 'ArrowDown');
            return;
        }
        const player = session.player;
        if (!player.isAlive) return;
        const pit = session.world.traps.find(t => t.type === 'spikes' &&
            player.right > t.x && player.left < t.x + TILE_SIZE && player.bottom > t.y + 24 && player.top < t.y + TILE_SIZE);
        if (pit) {
            // Jump out, towards whichever side is nearer firm ground
            const beside = (dir: number): boolean => session.world.traps.some(t => t.type === 'spikes' && t.y === pit.y && t.x === pit.x + dir * TILE_SIZE);
            this.plan = [];
            this.step = null;
            this.keys.add(beside(1) && !beside(-1) ? 'ArrowLeft' : 'ArrowRight');
            if (this.frames % 30 < 24) this.keys.add('KeyC');
            return;
        }

        this.passBy = Math.max(0, this.passBy - DT);
        const threat = this.passBy > 0 ? null : this.threat(session);
        if (threat) {
            this.plan = [];
            this.step = null;
            this.threatSeen += DT;
            return this.fight(session, threat);
        }
        this.threatSeen = 0;
        this.travel(session);
    }

    protected threat(session: LevelSession): Guard | null {
        const p = session.player;
        let best: Guard | null = null;
        for (const g of session.guards) {
            if (!g.isAlive || g.state === 'knocked_out') continue;
            const dx = Math.abs(g.x - p.x);
            const dy = Math.abs(g.y - p.y);
            if (dy > 44 || dx > (g.isEngaged ? 150 : 90)) continue;
            if (!best || dx < Math.abs(best.x - p.x)) best = g;
        }
        return best;
    }

    /** Would a step that way put a boot on spikes or under a blade? */
    protected hazard(session: LevelSession, dir: number): boolean {
        const p = session.player;
        const x = p.centerX + dir * 30;
        return session.world.traps.some(t => t.type !== 'loose_floor' &&
            x > t.x - 6 && x < t.x + TILE_SIZE + 6 && p.feetY >= t.y - 1 && p.feetY <= t.y + TILE_SIZE + 1);
    }

    private walkKey(session: LevelSession, dir: number): void {
        if (!this.hazard(session, dir)) {
            this.keys.add(dir > 0 ? 'ArrowRight' : 'ArrowLeft');
            return;
        }
        // A stand-off over a pit: stop waiting and jump past
        this.balked += DT;
        if (this.balked > 1.5) {
            this.balked = 0;
            this.passBy = 3;
        }
    }

    private fight(session: LevelSession, guard: Guard): void {
        const p = session.player;
        const dx = guard.centerX - p.centerX;
        const side = dx > 0 ? 1 : -1;
        const toward = dx > 0 ? 'ArrowRight' : 'ArrowLeft';
        const gap = Math.abs(dx);
        const peaceful = this.options.pacifist === true && session.index === 0;
        const useBlade = p.inventory.hasBlade && !peaceful;
        if (this.strikeWait > 0) this.strikeWait -= DT;

        if (p.isGrounded && p.inCombatMode !== useBlade && p.state !== 'attack') {
            if (this.frames % 8 === 0) this.keys.add('ShiftLeft');
            return;
        }
        if (this.threatSeen < REACTION) return;

        const winding = guard.state === 'attacking' && guard.windupProgress < 1;
        const swinging = guard.state === 'attacking' && !winding;
        if (guard.state === 'attacking') {
            const unblockable = guard.attackVariant === 'bash' || guard.attackVariant === 'charge' || guard.attackVariant === 'spin';
            if (useBlade && !unblockable) {
                if (swinging || guard.windupProgress > 0.55) this.keys.add('KeyX');
                if ((p.facingRight ? 1 : -1) !== side) this.keys.add(toward);
            } else if (gap < 100) {
                this.walkKey(session, -side);
            }
            return;
        }
        if ((p.facingRight ? 1 : -1) !== side && p.state !== 'attack') {
            this.keys.add(toward);
            return;
        }
        const reach = useBlade ? 40 : 28;
        if (gap > reach) {
            this.walkKey(session, side);
            return;
        }
        if (useBlade && this.state.stats.totalBlocksEver < (this.options.parries ?? 0)) return;
        const open = guard.state === 'stunned' || guard.state === 'recovering' || !guard.isBlocking;
        if (open && this.strikeWait <= 0 && p.state !== 'attack') {
            this.keys.add('KeyZ');
            this.strikeWait = useBlade ? 0.36 : 0.3;
        }
    }

    protected goals(session: LevelSession): Goal[] {
        const { world, guards, index } = session;
        const goals: Goal[] = [];
        for (const plate of world.plates) {
            goals.push({ name: `plate ${plate.color}`, done: () => plate.pressed, reach: () => reachPlate(plate.tileX, plate.tileY) });
        }
        for (const [i, item] of world.collectibles.entries()) {
            const wanted = item.type.startsWith('item_') && item.type !== 'item_boots';
            const gem = item.type === 'gem' && this.options.gemsIn?.includes(index);
            if (!wanted && !gem) continue;
            goals.push({ name: `${item.type} ${i}`, done: () => item.collected, reach: () => reachPoint(item.x, item.y), optional: true });
        }
        const boss = guards.find(g => g.type === 'captain' || g.type === 'shadow');
        if (boss) {
            goals.push({
                name: 'boss',
                done: () => !boss.isAlive,
                reach: () => p => Math.abs(p.x - boss.x) < 120 && Math.abs(p.y - boss.y) < 40,
            });
        }
        if (index === ALL_LEVELS.length - 1 && world.owl) {
            const owl = world.owl;
            goals.push({ name: 'owl', done: () => false, reach: () => reachPoint(owl.x, owl.y) });
        } else {
            goals.push({ name: 'door', done: () => false, reach: () => reachDoor(world) });
        }
        return goals;
    }

    /** A private copy of the chamber to try moves in, as it stands now. */
    protected sketch(session: LevelSession): LevelWorld {
        const copy = new LevelWorld(ALL_LEVELS[session.index], session.index, session.player.inventory, SECRETS[session.index]);
        copy.gates.forEach((gate, i) => (gate.open = session.world.gates[i].open));
        return copy;
    }

    private travel(session: LevelSession): void {
        const p = session.player;
        const still = p.isGrounded && Math.abs(p.vx) < 1 && (p.state === 'idle' || p.state === 'combat_idle');

        if (this.step) {
            const current = this.plan[this.step.index];
            const intent = current.move.frame(this.step.frame++, p);
            if (intent) return this.hold(intent);
            if (!still && this.step.frame < 200) return;
            const off = Math.abs(p.x - current.to.x) > 10 || Math.abs(p.y - current.to.y) > 6;
            const next = this.step.index + 1;
            this.step = null;
            if (off || next >= this.plan.length) this.plan = [];
            else this.plan = this.plan.slice(next);
            return;
        }
        if (!still) return;
        if (p.inCombatMode) {
            if (this.frames % 8 === 0) this.keys.add('ShiftLeft');
            return;
        }

        if (this.plan.length === 0 || this.goal?.done()) {
            this.goal = this.goals(session).find(g => !g.done() && !this.gaveUp.has(g.name)) ?? null;
            if (!this.goal) return;
            const route = findRoute(this.sketch(session), p.inventory, { x: p.x, y: p.y }, this.goal.reach(), 2500);
            if (!route.path || route.path.length === 0) {
                // Optional things may wait behind a gate; try the rest first
                if (this.goal.optional) this.gaveUp.add(this.goal.name);
                else if (++this.stuck > 30) {
                    this.log.push(`no route to ${this.goal.name} in chamber ${session.index + 1} from ${Math.round(p.x)},${Math.round(p.y)}`);
                    this.gaveUp.add(this.goal.name);
                }
                this.plan = [];
                // Shuffle and look again
                this.keys.add(this.frames % 2 ? 'ArrowLeft' : 'ArrowRight');
                return;
            }
            this.stuck = 0;
            this.plan = route.path;
        }
        // Wait out the blades before committing
        if (!this.safe(session, this.plan[0])) return;
        this.step = { index: 0, frame: 0 };
    }

    /** Try the next move against the chomper timing as it is right now. */
    private safe(session: LevelSession, step: Step): boolean {
        const blades = session.world.traps.filter(t => t.type === 'chomper').map(t => new Trap(t.x, t.y, 'chomper', t.phase));
        if (blades.length === 0) return true;
        const world = this.sketch(session);
        const from: Spot = { x: session.player.x, y: session.player.y };
        const ghost = playerAt(from, session.player.inventory);
        for (let n = 0; n < 90; n++) {
            const intent = step.move.frame(n, ghost);
            ghost.update(DT, intent ?? { move: 0, down: false, jumpPressed: false, jumpHeld: false, strikePressed: false, guardPressed: false, guardHeld: false, stancePressed: false }, world);
            for (const blade of blades) {
                blade.update(DT, ghost.centerX, ghost.feetY, ghost.isGrounded);
                const rect = blade.hurtRect();
                if (rect && ghost.right > rect.left - 4 && ghost.left < rect.right + 4 && ghost.bottom > rect.top && ghost.top < rect.bottom) return false;
            }
        }
        return true;
    }

    private hold(intent: PlayerIntent): void {
        if (intent.move < 0) this.keys.add('ArrowLeft');
        if (intent.move > 0) this.keys.add('ArrowRight');
        if (intent.down) this.keys.add('ArrowDown');
        if (intent.jumpHeld || intent.jumpPressed) this.keys.add('KeyC');
        if (intent.guardHeld || intent.guardPressed) this.keys.add('KeyX');
    }
}
