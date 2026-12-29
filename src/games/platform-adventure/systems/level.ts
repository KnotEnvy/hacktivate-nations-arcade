// One chamber being played. Advances the rules and reports what happened, so
// the game can add sound and light. No drawing, no audio, no browser.
import { SCORING, SPIKE_GRAZE, TIMER } from '../core/config';
import { TILE_SIZE } from '../data/TileTypes';
import { Collectible } from '../entities/Collectible';
import { Guard, type GuardEvent } from '../entities/Guard';
import { Player, type PlayerEvent, type PlayerIntent, type PlayerInventory } from '../entities/Player';
import type { Trap, TrapEvent } from '../entities/Trap';
import { ALL_LEVELS } from '../levels/LevelData';
import { SECRETS } from '../levels/secrets';
import {
    CONFRONTATION, KAEL_BARKS, SEEKER_CRY, SHADOW_BARKS, SHADOW_WARNING, STORY_BY_LEVEL, type Speaker,
} from '../levels/StoryData';
import { LevelWorld, type Gate, type Plate } from '../world/LevelWorld';
import { resolveCombat, type CombatEvent } from './combat';
import type { LifetimeStats } from './persistence';
import type { Run, RunMark, SeekerChoice } from './run';
import { anchorsFor, StoryDirector, type Anchor } from './story';

export type SessionEvent =
    | { type: 'player'; event: PlayerEvent }
    | { type: 'guard'; guard: Guard; event: GuardEvent }
    | { type: 'combat'; event: CombatEvent }
    | { type: 'trap'; event: TrapEvent; trap: Trap }
    | { type: 'trapHit'; trap: Trap }
    | { type: 'graze'; trap: Trap }
    | { type: 'checkpoint'; checkpoint: Checkpoint }
    | { type: 'collect'; item: Collectible; points: number }
    | { type: 'plate'; plate: Plate }
    | { type: 'gate'; gate: Gate }
    | { type: 'secret'; x: number; y: number }
    | { type: 'bossEngaged' | 'bossLost' | 'bossDown'; guard: Guard }
    | { type: 'banner'; text: string }
    | { type: 'bark'; speaker: Speaker; text: string }
    | { type: 'exit' | 'locked' | 'owl' | 'died' | 'timeUp' };

/** Solved ground: where Kael gets up again, and what stays done behind him. */
export interface Checkpoint {
    x: number;
    y: number;
    maxHealth: number;
    plates: string[];
    collected: string[];
    secrets: boolean[];
    fallen: number[];
    run: RunMark;
}

const itemKey = (item: Collectible): string => `${item.type}:${item.x},${item.y}`;

const BARK_EVERY = 8;
const BOSS_FORGET = 3;

const isBoss = (guard: Guard): boolean => guard.type === 'captain' || guard.type === 'shadow';

export class LevelSession {
    readonly world: LevelWorld;
    readonly player: Player;
    readonly guards: Guard[];
    readonly story: StoryDirector;
    boss: Guard | null = null;
    doorLocked = false;
    /** The trapped seeker is waiting on an answer. */
    choiceOpen = false;
    /** Set when the chamber is over, one way or another. */
    finished = false;
    /** Where the carried seeker now rests, if Kael carried them. */
    seekerMoved = false;

    private readonly anchors: Anchor[];
    private pending: Array<{ left: number; run: (out: SessionEvent[]) => void }> = [];
    private slowLeft = 0;
    private slowScale = 1;
    private pendingRaise = false;
    private bossAway = 0;
    private barkTimer = BARK_EVERY;
    private barkCount = 0;
    private cries = 0;
    private cryTimer = 0;
    private warnedAtOwl = false;
    private atLockedDoor = false;

    constructor(
        readonly index: number,
        readonly run: Run,
        inventory: PlayerInventory,
        private readonly stats: LifetimeStats,
        heard?: Set<string>,
    ) {
        const definition = ALL_LEVELS[index];
        this.world = new LevelWorld(definition, index, inventory, SECRETS[index]);
        this.player = new Player(this.world.spawn.x, this.world.spawn.y);
        this.player.inventory = inventory;
        this.player.spawn(this.world.spawn.x, this.world.spawn.y);
        this.guards = this.world.guardSpawns.map(g => new Guard(g.x, g.y, 3, g.type));
        this.doorLocked = this.guards.some(g => g.type === 'captain');
        const events = STORY_BY_LEVEL[index] ?? [];
        this.story = new StoryDirector(events, heard);
        this.anchors = anchorsFor(definition, events);
        // A seeker who skipped the blade finds it again, so no chamber is unwinnable.
        if (index > 0 && !inventory.hasBlade) {
            this.world.collectibles.push(
                new Collectible(this.world.spawn.x + TILE_SIZE * 2, this.world.spawn.y + 28, 'item_sword'),
            );
        }
    }

    /** Called when the chamber's title card has passed. */
    begin(): void {
        this.story.play(t => t.type === 'level_start');
    }

    /** The chamber as it stood at a checkpoint. Call before `begin`. */
    restore(mark: Checkpoint, deathCost: number): void {
        const { player, world, run } = this;
        run.rewind(mark.run, deathCost);
        world.restore(new Set(mark.plates), mark.secrets);
        const collected = new Set(mark.collected);
        for (const item of world.collectibles) if (collected.has(itemKey(item))) item.collected = true;
        for (const i of mark.fallen) {
            const guard = this.guards[i];
            guard.health = 0;
            guard.state = 'dead';
        }
        this.doorLocked = this.guards.some(g => g.type === 'captain' && g.isAlive);
        this.seekerMoved = run.seekerChoice === 'carried';
        player.spawn(mark.x, mark.y);
        player.maxHealth = player.health = Math.max(player.maxHealth, mark.maxHealth);
        // A moment to find his feet
        player.invulnTimer = 1.3;
    }

    private checkpoint(x: number, floor: number): Checkpoint {
        const { player, world, run } = this;
        return {
            x: x - player.width / 2,
            y: floor - player.height,
            maxHealth: player.maxHealth,
            plates: world.plates.filter(p => p.pressed).map(p => `${p.tileX},${p.tileY}`),
            collected: world.collectibles.filter(c => c.collected).map(itemKey),
            secrets: world.secrets.map(s => s.found),
            fallen: this.guards.flatMap((g, i) => (g.isAlive ? [] : [i])),
            run: run.mark(),
        };
    }

    choose(choice: SeekerChoice): void {
        if (!this.choiceOpen) return;
        this.choiceOpen = false;
        this.run.seekerChoice = choice;
        if (choice === 'carried') {
            this.run.time = Math.max(1, this.run.time - TIMER.carrySeeker);
            this.seekerMoved = true;
        } else if (choice === 'left') {
            this.cries = 3;
            this.cryTimer = 3;
        }
    }

    /** 1 at full speed; less while a moment is being savoured. */
    get timeScale(): number {
        return this.slowLeft > 0 ? this.slowScale : 1;
    }

    update(dt: number, intent: PlayerIntent): SessionEvent[] {
        const out: SessionEvent[] = [];
        if (this.finished || this.story.blocking || this.choiceOpen) return out;

        const { player, world, run } = this;
        const step = dt * this.timeScale;
        this.slowLeft = Math.max(0, this.slowLeft - dt);
        if (player.isAlive) run.tick(dt);
        this.runPending(dt, out);
        if (this.story.blocking) return out;

        if (this.pendingRaise) {
            this.pendingRaise = false;
            player.startItemRaise();
        }

        for (const event of player.update(step, intent, world)) {
            if (event.type === 'draw') run.level.swordDrawn = true;
            if (event.type === 'swing' && event.blade) run.level.swordDrawn = true;
            out.push({ type: 'player', event });
        }
        if (player.isAlive && player.y > world.pixelHeight) player.die();

        this.updateGuards(step, out);
        this.updateTraps(step, out);
        this.updateCombat(out);

        if (player.isAlive) {
            const blade = this.collect(out);
            const plate = this.press(out);
            this.updateBoss(dt, out);
            this.updateStoryTriggers();
            if (!this.story.blocking) this.updateSeeker(dt, out);
            this.checkDoor(out);
            // Taken once the whole frame is settled, gates and all
            const spot = blade ?? plate;
            if (spot && !this.finished) out.push({ type: 'checkpoint', checkpoint: this.checkpoint(spot.x, spot.floor) });
        }

        if (player.state === 'dead') {
            this.finished = true;
            run.deaths++;
            out.push({ type: 'died' });
        } else if (run.time <= 0 && player.isAlive) {
            this.finished = true;
            out.push({ type: 'timeUp' });
        }
        return out;
    }

    private runPending(dt: number, out: SessionEvent[]): void {
        const due = this.pending.filter(task => (task.left -= dt) <= 0);
        this.pending = this.pending.filter(task => task.left > 0);
        for (const task of due) task.run(out);
    }

    private after(seconds: number, run: (out: SessionEvent[]) => void): void {
        this.pending.push({ left: seconds, run });
    }

    private slow(scale: number, seconds: number): void {
        this.slowScale = scale;
        this.slowLeft = seconds;
    }

    private updateGuards(step: number, out: SessionEvent[]): void {
        const player = this.player;
        const sense = {
            playerX: player.x,
            playerY: player.y,
            playerAttacking: player.state === 'attack',
            playerBlocking: player.isBlocking,
            playerNoise: player.state === 'run' || player.state === 'jump' || player.state === 'fall' || player.state === 'attack',
            playerHasSword: player.hasSword,
            playerAlive: player.isAlive,
        };
        for (const guard of this.guards) {
            for (const event of guard.update(step, sense, this.world)) {
                out.push({ type: 'guard', guard, event });
                if (event.type === 'phase') this.enterPhase(event.phase, out);
            }
        }
    }

    private enterPhase(phase: number, out: SessionEvent[]): void {
        out.push({ type: 'banner', text: phase === 2 ? 'THE FURY AWAKENS' : 'DESPERATION' });
        this.slow(0.3, 0.5);
        this.after(1.1, () => {
            this.story.play(t => t.type === 'boss_phase' && t.bossType === 'shadow' && t.phase === phase);
            this.story.play(t => t.type === 'kael_response' && t.phase === phase);
        });
    }

    private updateTraps(step: number, out: SessionEvent[]): void {
        const player = this.player;
        for (const { event, trap } of this.world.update(step, player)) out.push({ type: 'trap', event, trap });
        for (const trap of this.world.traps) {
            const rect = trap.hurtRect();
            if (!rect || !player.isAlive || player.invulnTimer > 0) continue;
            if (player.right <= rect.left || player.left >= rect.right ||
                player.bottom <= rect.top || player.top >= rect.bottom) continue;
            const lip = trap.type === 'spikes' ? this.world.lipBeside(trap, player.centerX, SPIKE_GRAZE) : null;
            player.takeDamage(lip ? 1 : 3, true);
            if (lip) {
                const stand = lip.side < 0 ? lip.x - player.width - 2 : lip.x + 2;
                player.catchLip(stand, lip.y - player.height);
            } else if (trap.type === 'spikes') player.bounce();
            this.run.level.damages++;
            out.push({ type: lip && player.isAlive ? 'graze' : 'trapHit', trap });
        }
    }

    private updateCombat(out: SessionEvent[]): void {
        for (const event of resolveCombat(this.player, this.guards)) {
            out.push({ type: 'combat', event });
            if (event.type === 'wound' && event.killed) {
                this.run.guardDown();
                if (isBoss(event.guard)) this.bossDefeated(event.guard, out);
            } else if (event.type === 'parry') {
                this.run.block(event.scored);
                this.stats.totalBlocksEver++;
            } else if (event.type === 'hurt') {
                this.run.level.damages++;
            }
        }
    }

    private bossDefeated(guard: Guard, out: SessionEvent[]): void {
        const shadow = guard.type === 'shadow';
        this.run.score += shadow ? SCORING.SHADOW_KILL : SCORING.CAPTAIN_KILL;
        if (shadow) this.run.deeds.shadow = true;
        else {
            this.run.deeds.captain = true;
            this.doorLocked = false;
        }
        this.boss = null;
        this.pending = [];
        this.slow(0.25, shadow ? 2 : 1.2);
        out.push({ type: 'bossDown', guard });
        out.push({ type: 'banner', text: shadow ? 'THE SHADOW IS VANQUISHED' : 'THE CAPTAIN FALLS' });
        this.after(shadow ? 2.2 : 1.4, () => {
            this.story.play(t => t.type === 'boss_defeat' && t.bossType === guard.type);
            if (shadow) this.after(0.1, next => next.push({ type: 'banner', text: 'THE PATH IS OPEN' }));
        });
    }

    /** Where a checkpoint belongs, if the blade was just taken up. */
    private collect(out: SessionEvent[]): { x: number; floor: number } | null {
        const { player, run } = this;
        let blade: { x: number; floor: number } | null = null;
        for (const item of this.world.collectibles) {
            if (!item.touches(player.left, player.top, player.right, player.bottom)) continue;
            if (item.type === 'owl') {
                this.touchOwl(item, out);
                continue;
            }
            // A heal waits until there is something to heal
            if (item.type === 'potion_hp' && player.health >= player.maxHealth) continue;
            item.collected = true;
            let points = 0;
            switch (item.type) {
                case 'gem':
                    run.gem();
                    this.stats.totalGemsEver++;
                    points = SCORING.GEM_VALUE;
                    break;
                case 'time':
                    run.time = Math.min(TIMER.max, run.time + TIMER.crystalBonus);
                    run.score += SCORING.TIME_CRYSTAL;
                    points = SCORING.TIME_CRYSTAL;
                    break;
                case 'potion_hp': player.heal(1); break;
                case 'potion_max': player.increaseMaxHealth(); break;
                case 'item_sword':
                    player.inventory.hasBlade = true;
                    player.inCombatMode = true;
                    blade = {
                        x: item.x,
                        floor: this.world.floorUnder(Math.floor(item.x / TILE_SIZE), Math.floor(item.y / TILE_SIZE)),
                    };
                    break;
                case 'item_armor': player.wearArmor(); break;
                case 'item_boots': player.inventory.hasBoots = true; break;
                case 'item_heart': player.inventory.hasHeart = true; break;
            }
            out.push({ type: 'collect', item, points });
            if (item.type.startsWith('item_')) {
                this.story.play(t => t.type === 'item_pickup' && t.itemType === item.type);
                this.pendingRaise = true;
            }
        }
        return blade;
    }

    private touchOwl(owl: Collectible, out: SessionEvent[]): void {
        if (this.guards.some(g => g.type === 'shadow' && g.isAlive)) {
            if (!this.warnedAtOwl) out.push({ type: 'bark', speaker: 'shadow', text: SHADOW_WARNING });
            this.warnedAtOwl = true;
            return;
        }
        owl.collected = true;
        this.run.takeOwl(this.world.totalGems);
        this.finished = true;
        out.push({ type: 'owl' });
    }

    /**
     * Plates and false rock respond to where Kael is. Returns where a checkpoint
     * belongs, if a switch was just thrown.
     */
    private press(out: SessionEvent[]): { x: number; floor: number } | null {
        const { player, world, run } = this;
        let thrown: { x: number; floor: number } | null = null;
        if (player.isGrounded) {
            const { clicked, opened } = world.pressPlates(player.centerX, player.feetY);
            for (const plate of clicked) {
                out.push({ type: 'plate', plate });
                thrown = { x: (plate.tileX + 0.5) * TILE_SIZE, floor: (plate.tileY + 1) * TILE_SIZE };
            }
            for (const gate of opened) out.push({ type: 'gate', gate });
        }
        for (const secret of world.revealSecrets(player.left, player.top, player.right, player.bottom)) {
            run.secrets++;
            run.score += SCORING.SECRET;
            const cell = secret.cells[0];
            out.push({ type: 'secret', x: (cell.x + 0.5) * TILE_SIZE, y: (cell.y + 0.5) * TILE_SIZE });
        }
        return thrown;
    }

    private updateBoss(dt: number, out: SessionEvent[]): void {
        const engaged = this.guards.find(g => isBoss(g) && g.isAlive && g.isEngaged) ?? null;
        if (engaged) {
            this.bossAway = 0;
            if (this.boss !== engaged) {
                this.boss = engaged;
                out.push({ type: 'bossEngaged', guard: engaged });
                this.greet(engaged);
            }
        } else if (this.boss) {
            this.bossAway += dt;
            if (this.bossAway > BOSS_FORGET) {
                out.push({ type: 'bossLost', guard: this.boss });
                this.boss = null;
            }
        }

        if (this.boss?.type !== 'shadow') return;
        this.barkTimer -= dt;
        if (this.barkTimer > 0) return;
        this.barkTimer = BARK_EVERY;
        const healthShare = this.boss.health / this.boss.maxHealth;
        const phase = healthShare > 0.7 ? 1 : healthShare > 0.3 ? 2 : 3;
        const lines = SHADOW_BARKS[phase];
        const turn = this.barkCount++;
        if (turn % 3 === 2) out.push({ type: 'bark', speaker: 'kael', text: KAEL_BARKS[phase] });
        else out.push({ type: 'bark', speaker: 'shadow', text: lines[turn % lines.length] });
    }

    private greet(boss: Guard): void {
        const fresh = this.story.play(t => t.type === 'boss_alert' && t.bossType === boss.type);
        if (!fresh || boss.type !== 'shadow') return;
        this.story.play(t => t.type === 'kael_response' && t.phase === 1);
        const choice = this.run.seekerChoice;
        if (!choice) return;
        const { taunt, reply } = CONFRONTATION[choice];
        const trigger = { type: 'boss_alert', bossType: 'shadow' } as const;
        this.story.say({ id: `confront-${choice}-taunt`, speaker: 'shadow', title: 'The Shadow', text: taunt, trigger });
        this.story.say({ id: `confront-${choice}-reply`, speaker: 'kael', title: 'Kael', text: reply, trigger });
    }

    private updateStoryTriggers(): void {
        const { centerX, centerY } = this.player;
        for (const anchor of this.anchors) {
            if (this.story.seen.has(anchor.event.id)) continue;
            if (Math.hypot(centerX - anchor.x, centerY - anchor.y) > anchor.radius) continue;
            this.story.play((_, event) => event === anchor.event);
        }
    }

    private updateSeeker(dt: number, out: SessionEvent[]): void {
        const seeker = this.world.seeker;
        if (!seeker) return;
        // The plea is heard first; the question follows it.
        const near = Math.hypot(this.player.centerX - seeker.x, this.player.feetY - (seeker.y + TILE_SIZE)) < TILE_SIZE * 2.5;
        if (near && !this.run.seekerChoice && this.story.seen.has('l4-trapped-seeker')) this.choiceOpen = true;
        if (this.cries === 0) return;
        this.cryTimer -= dt;
        if (this.cryTimer > 0 || Math.abs(this.player.centerX - seeker.x) < TILE_SIZE * 3) return;
        this.cryTimer = 7;
        this.cries--;
        out.push({ type: 'bark', speaker: 'seeker', text: SEEKER_CRY });
    }

    private checkDoor(out: SessionEvent[]): void {
        const inside = this.world.atDoor(this.player.centerX, this.player.feetY);
        if (!inside) {
            this.atLockedDoor = false;
            return;
        }
        if (this.doorLocked) {
            if (!this.atLockedDoor) out.push({ type: 'locked' });
            this.atLockedDoor = true;
            return;
        }
        this.finished = true;
        this.run.completeLevel(this.index, this.world.totalGems);
        out.push({ type: 'exit' });
    }
}
