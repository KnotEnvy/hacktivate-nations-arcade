// Test-only player with human hands. It knows the chamber as someone who has
// walked it does: which ledge comes next, where a jump likes to start and how it
// arcs. It never rehearses the attempt it is about to make: it runs, presses and
// steers in real time, reacts late, and every button edge is early or late by a
// random amount. Where it takes off is off by the distance Kael runs in that time.
import { createRng } from '@/games/shared/fx/juice';
import { PHYSICS } from '../core/config';
import { TILE_SIZE as T } from '../data/TileTypes';
import { CHOMPER, type Trap } from '../entities/Trap';
import type { Guard, GuardState } from '../entities/Guard';
import { IDLE_INTENT } from '../entities/Player';
import type { Screen } from '../PlatformGame';
import type { LevelSession } from '../systems/level';
import type { LevelWorld } from '../world/LevelWorld';
import { Bot, type Goal } from './bot';
import { DT, findRoute, playerAt, simulate, type Spot, type Step } from './navigator';

export interface Hands {
    name: string;
    /** Seconds before anything new can be answered. */
    reaction: number;
    /** Standard deviation, in seconds, of every button edge. */
    jitter: number;
}

export const HANDS: Record<'beginner' | 'average' | 'good', Hands> = {
    beginner: { name: 'beginner', reaction: 0.3, jitter: 0.085 },
    average: { name: 'average', reaction: 0.25, jitter: 0.05 },
    good: { name: 'good', reaction: 0.2, jitter: 0.028 },
};

export interface Death {
    chamber: number;
    col: number;
    row: number;
    cause: 'guard' | 'trap' | 'clock';
}

/** Deaths in one chamber after which this player would put the game down. */
const PATIENCE = 12;
/** Seconds of holding that give the full jump. */
const FULL_HOLD = 0.5;

interface Leg {
    step: Step;
    /** A stroll is for a goal on the ledge already underfoot. */
    stage: 'stroll' | 'approach' | 'ready' | 'act';
    t: number;
    /** Where this player means to push off, which is not quite where they should. */
    aim: number;
    moveAt: number;
    stopAt: number;
    release: number;
    dashAt: number;
    think: number;
    steer: -1 | 0 | 1 | null;
    steerIn: number;
    /** Left the ground since the move began. */
    flew: boolean;
    misjudge: number;
    committed: boolean;
}

interface Memory {
    state: GuardState;
    was: GuardState;
    since: number;
    guardAt: number;
    opening: number;
}

/**
 * What somebody who has walked a chamber remembers: the move to make from each
 * ledge on the way to a goal. That is knowledge rather than skill, so every
 * player shares it.
 */
const known = new Map<string, Map<string, Step | null>>();

interface Crossing {
    trap: Trap;
    /** Seconds into the move between which Kael is inside the blade's reach. */
    from: number;
    until: number;
}

const arcs = new WeakMap<Step, { tx: number; ty: number; from: number; until: number }[]>();

/** Which blades a known move passes through, and when. */
function crossings(session: LevelSession, step: Step): Crossing[] {
    const blades = session.world.traps.filter(t => t.type === 'chomper');
    let arc = arcs.get(step);
    if (!arc) {
        const ghost = playerAt(step.from, session.player.inventory);
        const inside = new Map<Trap, { from: number; until: number }>();
        for (let n = 0; n < 120; n++) {
            ghost.update(DT, step.move.frame(n, ghost) ?? IDLE_INTENT, session.world);
            for (const b of blades) {
                if (ghost.right <= b.x + 10 || ghost.left >= b.x + T - 10 || ghost.bottom <= b.y + 4 || ghost.top >= b.y + T - 4) continue;
                const span = inside.get(b);
                if (span) span.until = n * DT;
                else inside.set(b, { from: n * DT, until: n * DT });
            }
        }
        arc = [...inside].map(([b, span]) => ({ tx: b.x, ty: b.y, ...span }));
        arcs.set(step, arc);
    }
    return arc.map(a => ({ trap: blades.find(b => b.x === a.tx && b.y === a.ty)!, from: a.from, until: a.until }));
}

/** Would standing at x still put some of a boot on the floor? */
function supported(world: LevelWorld, x: number, spot: Spot): boolean {
    const row = Math.floor((spot.y + 49) / T);
    return [x + 2, x + 21].some(foot => world.solidityAt(Math.floor(foot / T), row) !== 'none');
}

/**
 * Where on its ledge a jump likes to start: the middle of the longest run of
 * take-off points that work. Anyone who has made the jump knows roughly this.
 */
function sweetSpot(sketch: LevelWorld, session: LevelSession, step: Step): Step {
    const { move, from, to } = step;
    if (move.technique.kind !== 'jump' || move.technique.dir === 0) return step;
    const { traps } = session.world;
    const home = ledgeOf(session.world, traps, from);
    const landing = ledgeOf(session.world, traps, to);
    const works = (x: number): boolean => {
        const spot = { x, y: from.y };
        if (!supported(session.world, x, spot) || ledgeOf(session.world, traps, spot) !== home) return false;
        const p = playerAt(spot, session.player.inventory);
        const { ok } = simulate(sketch, p, move);
        return ok && (ledgeOf(session.world, traps, p) === landing || Math.abs(p.x - to.x) < 24 && Math.abs(p.y - to.y) < 10);
    };
    if (!works(from.x)) return step;
    let low = from.x;
    let high = from.x;
    while (low > from.x - 96 && works(low - 6)) low -= 6;
    while (high < from.x + 96 && works(high + 6)) high += 6;
    return { move, from: { x: (low + high) / 2, y: from.y }, to };
}

/** The stretch of floor under a spot, as far as it can be walked. */
function ledgeOf(world: LevelWorld, traps: readonly Trap[], spot: Spot): string {
    const row = Math.floor((spot.y + 49) / T);
    const walkable = (c: number): boolean =>
        world.solidityAt(c, row) !== 'none' && world.solidityAt(c, row - 1) !== 'solid' &&
        !traps.some(t => t.type === 'chomper' && t.x === c * T && t.y >= (row - 2) * T && t.y < row * T);
    // Whichever tile is taking the weight: the middle of a boot can hang over a gap
    const under = [spot.x + 12, spot.x, spot.x + 23].map(x => Math.floor(x / T));
    let col = under.find(walkable) ?? under[0];
    while (col > 0 && walkable(col - 1)) col--;
    return `${row}:${col}`;
}

export class HumanBot extends Bot {
    readonly deaths: Death[] = [];
    readonly chamberSeconds = [0, 0, 0, 0, 0];
    /** Every time hearts were lost, and to what. */
    readonly wounds: (Death & { hearts: number })[] = [];
    private health = 0;
    private readonly tries = new Map<Step, number>();
    gaveUpIn: number | null = null;
    private readonly rng: () => number;
    private leg: Leg | null = null;
    private readonly memory = new Map<Guard, Memory>();
    private clock = 0;
    private playMark = 0;
    private goalSince = 0;
    private shuffle: { dir: -1 | 1; left: number } | null = null;
    private seenFor = 0;
    private balk = 0;
    private ignore = 0;

    constructor(readonly hands: Hands, seed: number) {
        super();
        this.rng = createRng(seed);
    }

    /** A normally distributed slip of the fingers, in seconds. */
    private slip(): number {
        const u = Math.max(1e-6, this.rng());
        return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * this.rng()) * this.hands.jitter;
    }

    protected reset(): void {
        super.reset();
        this.leg = null;
        this.shuffle = null;
        this.seenFor = 0;
    }

    protected decide(screen: Screen): void {
        if (screen !== 'fall') return super.decide(screen);
        const chamber = this.level + 1;
        const here = this.deaths.filter(d => d.chamber === chamber).length;
        if (this.screenFrames === 1) {
            const session = this.state.session!;
            this.deaths.push({
                chamber,
                col: Math.floor(session.player.centerX / T),
                row: Math.floor((session.player.feetY - 1) / T),
                cause: this.state.run.time <= 0 ? 'clock' : this.state.lastHurtBy,
            });
        }
        if (here < PATIENCE) return this.tap('Space', 60);
        // Enough: take the second button and end the run
        this.gaveUpIn = chamber;
        if (this.screenFrames === 30) this.keys.add('ArrowDown');
        if (this.screenFrames % 60 === 0) this.keys.add('Space');
    }

    protected playing(): void {
        const session = this.state.session;
        if (!session) return;
        if (session.index !== this.level) {
            this.level = session.index;
            this.gaveUp.clear();
            this.tries.clear();
            this.health = session.player.health;
            this.reset();
        }
        const { health, centerX, feetY } = session.player;
        if (health < this.health) {
            this.wounds.push({
                chamber: session.index + 1, col: Math.floor(centerX / T), row: Math.floor((feetY - 1) / T),
                cause: this.state.lastHurtBy, hearts: this.health - health,
            });
        }
        this.health = health;
        this.clock += DT;
        const seconds = this.state.run.playSeconds;
        this.chamberSeconds[session.index] += Math.max(0, seconds - this.playMark);
        this.playMark = seconds;

        if (session.story.blocking) return this.tap('Space', 30);
        if (session.choiceOpen) {
            if (this.screenFrames % 40 === 0) this.keys.add(this.screenFrames % 120 === 0 ? 'Space' : 'ArrowDown');
            return;
        }
        const player = session.player;
        if (!player.isAlive) return;

        this.ignore = Math.max(0, this.ignore - DT);
        const guard = this.ignore > 0 ? null : this.threat(session);
        this.seenFor = guard ? this.seenFor + DT : 0;
        const midMove = this.leg?.stage === 'act' || !player.isGrounded;
        if (guard && !midMove && this.seenFor >= this.hands.reaction) {
            this.leg = null;
            return this.duel(session, guard);
        }
        this.journey(session);
    }

    private walk(dir: number): void {
        if (dir !== 0) this.keys.add(dir > 0 ? 'ArrowRight' : 'ArrowLeft');
    }

    private duel(session: LevelSession, guard: Guard): void {
        const p = session.player;
        const dx = guard.centerX - p.centerX;
        const side = dx > 0 ? 1 : -1;
        const gap = Math.abs(dx);
        const blade = p.inventory.hasBlade;
        if (p.inCombatMode !== blade && p.state !== 'attack') {
            if (this.screenFrames % 12 === 0) this.keys.add('ShiftLeft');
            return;
        }

        let mind = this.memory.get(guard);
        if (!mind) {
            mind = { state: guard.state, was: guard.state, since: this.clock, guardAt: Infinity, opening: 0 };
            this.memory.set(guard, mind);
        }
        if (guard.state !== mind.state) {
            mind.was = mind.state;
            mind.state = guard.state;
            mind.since = this.clock;
            if (guard.state === 'attacking') {
                // Time the parry to the tell, if there is time to see it at all
                const tell = guard.windupFor(guard.attackVariant);
                mind.guardAt = this.clock + Math.max(this.hands.reaction, tell - 0.1) + this.slip();
            }
        }
        const seen = this.clock - mind.since >= this.hands.reaction ? mind.state : mind.was;
        const unblockable = guard.attackVariant === 'bash' || guard.attackVariant === 'charge' || guard.attackVariant === 'spin';

        if (guard.state === 'attacking') {
            if (blade && !unblockable) {
                const length = guard.attackVariant === 'double' ? 0.75 : 0.35;
                if (this.clock >= mind.guardAt && this.clock < mind.guardAt + length) this.keys.add('KeyX');
            } else if (seen === 'attacking' && gap < 110) {
                this.tread(session, -side);
            }
            return;
        }
        if ((p.facingRight ? 1 : -1) !== side && p.state !== 'attack') {
            this.walk(side);
            return;
        }
        if (gap > (blade ? 40 : 28)) {
            if (!this.hazard(session, side)) return this.walk(side);
            // A stand-off across a pit: give up on the fight and go round
            this.balk += DT;
            if (this.balk > 1.5) {
                this.balk = 0;
                this.ignore = 4;
            }
            return;
        }
        const open = seen === 'stunned' || seen === 'recovering' || !guard.isBlocking;
        mind.opening -= DT;
        if (open && mind.opening <= 0 && p.state !== 'attack') {
            this.keys.add('KeyZ');
            mind.opening = (blade ? 0.42 : 0.36) + Math.abs(this.slip());
        }
    }

    /** A step in a fight: not into a pit that can be seen. */
    private tread(session: LevelSession, dir: number): void {
        if (!this.hazard(session, dir)) this.walk(dir);
    }

    private journey(session: LevelSession): void {
        const player = session.player;
        if (this.leg) return this.perform(session, this.leg);
        if (!player.isGrounded) return;
        if (player.inCombatMode) {
            if (this.screenFrames % 12 === 0) this.keys.add('ShiftLeft');
            return;
        }
        if (this.shuffle) {
            this.shuffle.left -= DT;
            this.tread(session, this.shuffle.dir);
            if (this.shuffle.left <= 0) this.shuffle = null;
            return;
        }
        if (Math.abs(player.vx) > 30) return;

        if (this.goal?.done() || !this.goal) {
            this.goal = this.goals(session).find(g => !g.done() && !this.gaveUp.has(g.name)) ?? null;
            this.goalSince = this.clock;
        }
        if (!this.goal) return;
        const next = this.wayFrom(session, this.goal);
        if (!next) {
            if (this.goal.optional && this.clock - this.goalSince > 8) {
                this.gaveUp.add(this.goal.name);
                this.goal = null;
            }
            this.shuffle = { dir: this.rng() < 0.5 ? -1 : 1, left: 0.3 };
            return;
        }
        this.tries.set(next, (this.tries.get(next) ?? 0) + 1);
        this.leg = this.startLeg(session, next);
        const here = ledgeOf(session.world, session.world.traps, player);
        if (ledgeOf(session.world, session.world.traps, next.to) === here && Math.abs(next.to.x - player.x) > 10) {
            this.leg.stage = 'stroll';
        }
    }

    private wayFrom(session: LevelSession, goal: Goal): Step | null {
        const p = session.player;
        const gates = session.world.gates.map(g => (g.open ? 1 : 0)).join('');
        const key = `${session.index}|${goal.name}|${gates}|${p.inventory.hasBoots}`;
        let ways = known.get(key);
        if (!ways) known.set(key, (ways = new Map()));
        const here = ledgeOf(session.world, session.world.traps, p);
        let step = ways.get(here);
        // A move that keeps failing is worth thinking about again
        if (step && (this.tries.get(step) ?? 0) > 12) {
            this.tries.delete(step);
            step = undefined;
            ways.delete(here);
        }
        if (step === undefined) {
            const world = this.sketch(session);
            const path = findRoute(world, p.inventory, { x: p.x, y: p.y }, goal.reach(), 2500, 12).path ?? [];
            // The last move made from a ledge is the one that leaves it
            const leaving = new Map(path.map(s => [ledgeOf(session.world, session.world.traps, s.from), s]));
            for (const [ledge, move] of leaving) if (!ways.get(ledge)) ways.set(ledge, sweetSpot(world, session, move));
            if (!ways.has(here)) ways.set(here, null);
            step = ways.get(here) ?? null;
        }
        return step;
    }

    private startLeg(session: LevelSession, step: Step): Leg {
        const t = step.move.technique;
        const aim = step.from.x + this.slip() * PHYSICS.runSpeed;
        return {
            step,
            stage: 'approach',
            t: 0,
            // Nobody strolls off the edge while lining a jump up
            aim: supported(session.world, aim, step.from) ? aim : step.from.x,
            moveAt: Math.max(0, (t.from ?? 0) * DT + (t.from ? this.slip() : 0)),
            stopAt: (t.until ?? 90) >= 90 ? 9 : Math.max(0.05, (t.until ?? 0) * DT + this.slip()),
            release: t.high ? FULL_HOLD + this.slip() : Math.max(0.02, Math.abs(this.slip())),
            dashAt: (t.dashAt ?? -1) >= 0 ? Math.max(0.05, t.dashAt! * DT + this.slip()) : -1,
            think: 0.08 + Math.abs(this.slip()),
            steer: null,
            steerIn: this.hands.reaction,
            flew: false,
            misjudge: this.slip(),
            committed: false,
        };
    }

    /**
     * The blades keep a rhythm that anyone can learn, so the question is whether
     * they will be open when the move gets to them, judged with this player's
     * own sense of timing.
     */
    private bladesClear(session: LevelSession, leg: Leg, delay: number): boolean {
        return crossings(session, leg.step).every(({ trap, from, until }) => {
            for (let t = from; t <= until; t += 0.05) {
                const phase = (trap.phase + delay + leg.misjudge + t + CHOMPER.cycle) % CHOMPER.cycle;
                if (phase >= CHOMPER.bite - 0.05 && phase < CHOMPER.release + 0.05) return false;
            }
            return true;
        });
    }

    private perform(session: LevelSession, leg: Leg): void {
        const p = session.player;
        const { to } = leg.step;
        const move = leg.step.move.technique;
        leg.t += DT;

        if (leg.stage === 'stroll') {
            const gap = to.x - p.x;
            if (Math.abs(gap) < 4 || leg.t > 6) this.leg = null;
            else this.walk(Math.sign(gap));
            return;
        }
        if (leg.stage === 'approach') {
            const gap = leg.aim - p.x;
            if (Math.abs(gap) > 7 && leg.t < 4) return this.walk(Math.sign(gap));
            leg.stage = 'ready';
            leg.t = 0;
            return;
        }
        if (leg.stage === 'ready') {
            if (!leg.committed) {
                if (!this.bladesClear(session, leg, leg.think)) return;
                leg.committed = true;
                leg.t = 0;
            }
            if (leg.t < leg.think) return;
            leg.stage = 'act';
            leg.t = 0;
            if (move.kind === 'jump') this.keys.add('KeyC');
            return;
        }

        if (move.kind === 'walk') {
            const gap = to.x - p.x;
            const dropping = to.y > leg.step.from.y + 8 && p.y <= leg.step.from.y + 8;
            if (dropping) return this.walk(move.dir);
            const arrived = p.isGrounded && (Math.abs(gap) < 3 || Math.sign(gap) !== move.dir || leg.t > 2);
            if (arrived) this.leg = null;
            else this.walk(Math.sign(gap));
            return;
        }
        if (move.kind === 'drop') {
            if (leg.t < 0.08) this.keys.add('ArrowDown');
        } else if (move.kind === 'jump') {
            if (leg.t < leg.release) this.keys.add('KeyC');
        }
        if (leg.dashAt >= 0 && leg.t >= leg.dashAt && leg.t < leg.dashAt + 0.08) this.keys.add('KeyX');
        if (move.kind === 'dash' && leg.t >= 0.05 && leg.t < 0.13) this.keys.add('KeyX');

        // Keys as planned at first, then by eye on the way down
        let dir: number = leg.t >= leg.moveAt && leg.t < leg.stopAt ? move.dir : 0;
        leg.steerIn -= DT;
        if (leg.steerIn <= 0 && (p.vy > 0 || p.y <= to.y)) {
            const gap = to.x - (p.x + p.vx * 0.12);
            leg.steer = Math.abs(gap) < 9 ? 0 : gap > 0 ? 1 : -1;
            leg.steerIn = this.hands.reaction / 2;
        }
        if (leg.steer !== null) dir = leg.steer;
        if (move.kind === 'drop' && leg.t < 0.16) dir = 0;
        this.walk(dir);
        if (!p.isGrounded) leg.flew = true;
        // A drop is a walk off the edge; give it as long as the route did
        const patience = move.kind === 'drop' ? 0.75 : 0.25;
        if (!p.isGrounded || (!leg.flew && leg.t <= patience) || p.state === 'mantle' || p.state === 'dash') return;
        // Some moves land, run on and go off the far edge
        const { world } = session;
        const carrying = leg.t < Math.min(leg.stopAt, 1.5) && to.y > p.y + 8 && Math.abs(to.x - p.x) > 12 &&
            ledgeOf(world, world.traps, p) === ledgeOf(world, world.traps, leg.step.from);
        if (!carrying) this.leg = null;
    }
}
