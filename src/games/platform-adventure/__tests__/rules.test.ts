import { ACHIEVEMENTS } from '@/data/Achievements';
import { initGame, type Harness } from '@/games/shared/gameTestHarness';
import { SCORING } from '../core/config';
import { TILE_SIZE as T } from '../data/TileTypes';
import { Guard } from '../entities/Guard';
import { emptyInventory, Player, type PlayerIntent, type PlayerInventory } from '../entities/Player';
import { STORY_BY_LEVEL } from '../levels/StoryData';
import { PlatformGame } from '../PlatformGame';
import { resolveCombat, type CombatEvent } from '../systems/combat';
import { LevelSession, type SessionEvent } from '../systems/level';
import { PAGE_CHARS, paginate, StoryDirector } from '../systems/story';
import { LEGACY_KEYS } from '../systems/legacySave';
import { cavernSave } from '../systems/persistence';
import { Run } from '../systems/run';
import type { TileWorld } from '../world/physics';

const DT = 1 / 60;
const still: PlayerIntent = {
    move: 0, down: false, jumpPressed: false, jumpHeld: false, strikePressed: false,
    guardPressed: false, guardHeld: false, stancePressed: false,
};
const intent = (over: Partial<PlayerIntent>): PlayerIntent => ({ ...still, ...over });

/** A floor along row 10 from column 0 to `last`. */
const ledge = (last: number): TileWorld => ({
    solidityAt: (col, row) => (row === 10 && col >= 0 && col <= last ? 'solid' : 'none'),
});
const onFloor = (x: number): Player => new Player(x, 10 * T - 48);

const run = (player: Player, world: TileWorld, frames: number, over: Partial<PlayerIntent> = {}): void => {
    for (let i = 0; i < frames; i++) player.update(DT, intent(over), world);
};

describe('how Kael moves', () => {
    const offTheEdge = (wait: number): Player => {
        const player = onFloor(4 * T);
        const world = ledge(4);
        for (let i = 0; i < 120 && player.isGrounded; i++) player.update(DT, intent({ move: 1 }), world);
        run(player, world, wait, { move: 1 });
        player.update(DT, intent({ move: 1, jumpPressed: true, jumpHeld: true }), world);
        return player;
    };

    test('a jump just after leaving a ledge still counts, a late one does not', () => {
        expect(offTheEdge(3).vy).toBeLessThan(0);
        expect(offTheEdge(20).vy).toBeGreaterThan(0);
    });

    test('a jump pressed just before landing happens on touchdown', () => {
        const player = new Player(2 * T, 10 * T - 48 - 8);
        player.isGrounded = false;
        player.vy = 200;
        const world = ledge(8);
        player.update(DT, intent({ jumpPressed: true, jumpHeld: true }), world);
        let rose = false;
        for (let i = 0; i < 20; i++) {
            player.update(DT, intent({ jumpHeld: true }), world);
            rose ||= player.vy < 0;
        }
        expect(rose).toBe(true);
    });

    test('holding the jump goes higher than tapping it', () => {
        const apex = (held: number): number => {
            const player = onFloor(2 * T);
            const world = ledge(8);
            let top = player.y;
            player.update(DT, intent({ jumpPressed: true, jumpHeld: true }), world);
            for (let i = 0; i < 60; i++) {
                player.update(DT, intent({ jumpHeld: i < held }), world);
                top = Math.min(top, player.y);
            }
            return top;
        };
        expect(apex(40)).toBeLessThan(apex(3) - 16);
    });
});

describe('steel and fists', () => {
    const duel = (inventory: Partial<PlayerInventory>, type: 'recruit' | 'soldier' = 'soldier') => {
        const player = onFloor(2 * T);
        player.inventory = { ...emptyInventory(), ...inventory };
        const guard = new Guard(2 * T + 30, 10 * T - 48, 3, type);
        return { player, guard, world: ledge(8) };
    };
    const strike = ({ player, guard, world }: ReturnType<typeof duel>): CombatEvent[] => {
        const seen: CombatEvent[] = [];
        if (player.inventory.hasBlade) player.update(DT, intent({ stancePressed: true }), world);
        player.update(DT, intent({ strikePressed: true }), world);
        for (let i = 0; i < 40; i++) {
            player.update(DT, still, world);
            seen.push(...resolveCombat(player, [guard]));
        }
        return seen;
    };

    test('Z lands one wound per swing, blade or not', () => {
        const armed = duel({ hasBlade: true });
        const before = armed.guard.health;
        expect(strike(armed).filter(e => e.type === 'wound')).toHaveLength(1);
        expect(armed.guard.health).toBe(before - 1);

        const bare = duel({}, 'recruit');
        expect(strike(bare).map(e => e.type)).toEqual(['wound']);
    });

    test('a raised guard turns a blow aside', () => {
        const { player, guard, world } = duel({ hasBlade: true });
        player.update(DT, intent({ stancePressed: true }), world);
        guard.facingRight = false;
        guard.startAttack('normal');
        const sense = {
            playerX: player.x, playerY: player.y, playerAttacking: false, playerBlocking: true,
            playerNoise: false, playerHasSword: true, playerAlive: true,
        };
        const seen: CombatEvent[] = [];
        for (let i = 0; i < 90 && seen.length === 0; i++) {
            player.update(DT, intent({ guardHeld: true }), world);
            guard.update(DT, sense, world);
            seen.push(...resolveCombat(player, [guard]));
        }
        expect(seen).toEqual([{ type: 'parry', guard, scored: true }]);
        expect(player.health).toBe(player.maxHealth);
    });
});

describe('a chamber', () => {
    const open = (level: number): LevelSession =>
        new LevelSession(level, new Run(level), { ...emptyInventory(), hasBlade: true }, { totalBlocksEver: 0, totalGemsEver: 0 });
    const tick = (session: LevelSession, frames = 2): SessionEvent['type'][] => {
        const seen: SessionEvent['type'][] = [];
        for (let i = 0; i < frames; i++) seen.push(...session.update(DT, still).map(e => e.type));
        return seen;
    };
    const stand = (session: LevelSession, x: number, y: number): void => {
        session.player.x = x;
        session.player.y = y;
    };

    test('the Captain holds the door until he falls', () => {
        const session = open(2);
        const door = session.world.door!;
        const captain = session.guards.find(g => g.type === 'captain')!;
        const atDoor = (): void => stand(session, door.tileX * T + 12, door.tileY * T);
        atDoor();
        expect(tick(session)).not.toContain('exit');
        // One blow left in him, and it lands
        captain.takeDamage(captain.health - 1);
        // Past the moment in which a second wound is ignored
        for (let i = 0; i < 20; i++) {
            session.story.skip();
            tick(session, 1);
        }
        captain.stagger();
        stand(session, captain.x - 30, captain.y);
        session.player.update(DT, intent({ stancePressed: true }), session.world);
        session.story.skip();
        session.update(DT, intent({ strikePressed: true }));
        for (let i = 0; i < 40; i++) {
            session.story.skip();
            tick(session, 1);
        }
        expect(captain.isAlive).toBe(false);
        session.story.skip();
        atDoor();
        expect(tick(session, 5)).toContain('exit');
    });

    test('Kael answers the Captain when the two first meet', () => {
        const session = open(2);
        const captain = session.guards.find(g => g.type === 'captain')!;
        stand(session, captain.x - 120, captain.y);
        const speakers: string[] = [];
        for (let i = 0; i < 600 && !speakers.includes('kael'); i++) {
            const line = session.story.active;
            if (!line) {
                session.player.invulnTimer = 1;
                tick(session, 1);
                continue;
            }
            speakers.push(line.speaker);
            session.story.update(1);
            session.story.advance();
            session.story.advance();
        }
        expect(speakers.indexOf('kael')).toBeGreaterThan(speakers.indexOf('captain'));
        expect(speakers).toContain('captain');
    });

    test('the Owl cannot be taken while the Shadow stands', () => {
        const session = open(4);
        const owl = session.world.owl!;
        const shadow = session.guards.find(g => g.type === 'shadow')!;
        stand(session, owl.x - 12, owl.y - 24);
        expect(tick(session)).not.toContain('owl');
        shadow.takeDamage(shadow.health);
        session.story.skip();
        stand(session, owl.x - 12, owl.y - 24);
        expect(tick(session)).toContain('owl');
    });
});

describe('what is kept', () => {
    test('a retried chamber starts from how it was entered', () => {
        const runState = new Run(0);
        runState.enterLevel(120);
        const time = runState.time;
        runState.gem();
        runState.guardDown();
        runState.retryLevel(10);
        expect(runState).toMatchObject({ score: 0, gems: 0, guardsDefeated: 0, time: time - 10 });
    });

    test('every achievement waits on a number the game really sends', () => {
        const sent = new Set([...Object.keys(new Run().metrics({ totalBlocksEver: 0, totalGemsEver: 0 })), 'score']);
        const wanted = ACHIEVEMENTS.filter(a => a.gameId === 'platform-adventure').map(a => a.requirement.type);
        expect(wanted.filter(type => !sent.has(type))).toEqual([]);
        expect(SCORING.GEM_VALUE).toBeGreaterThan(0);
    });

    test('damaged saves fall back to a fresh start, good ones come back', () => {
        for (const key of ['hna-save:platform-adventure:guest', ...Object.values(LEGACY_KEYS)]) localStorage.setItem(key, '{"oh');
        const save = cavernSave.load();
        expect(save.stats).toEqual({ totalBlocksEver: 0, totalGemsEver: 0 });
        expect(save.progress.unlockedLevels).toBe(1);
        expect(save.inventory).toEqual(emptyInventory());
        cavernSave.store({ ...save, inventory: { ...emptyInventory(), hasBoots: true } });
        expect(cavernSave.load().inventory.hasBoots).toBe(true);
    });

    test('the old device-wide keys load without an account, are left alone, and never leak into one', () => {
        localStorage.setItem(LEGACY_KEYS.progress, '{"unlockedLevels":4,"levelBestScores":[900]}');
        localStorage.setItem(LEGACY_KEYS.leaderboard, '[{"name":"KAE","score":900}]');
        const old = { ...localStorage };
        const save = cavernSave.load();
        expect(save.progress.unlockedLevels).toBe(4);
        expect(save.leaderboard[0].name).toBe('KAE');
        cavernSave.store(save);
        expect({ ...localStorage }).toMatchObject(old);

        localStorage.setItem('hacktivate-session-owner', 'account-a');
        expect(cavernSave.load().progress.unlockedLevels).toBe(1);
    });
});

describe('through the game loop', () => {
    const boot = () => {
        const game = new PlatformGame();
        const harness: Harness = initGame(game);
        const held = new Set<string>();
        harness.services.input.isKeyPressed = code => held.has(code);
        const press = (code: string, frames = 12): void => {
            held.add(code);
            game.update(DT);
            held.delete(code);
            for (let i = 0; i < frames; i++) game.update(DT);
        };
        const screen = (): string => (game as unknown as { screen: string }).screen;
        game.update(DT);
        return { game, press, screen };
    };

    test('the opening can be skipped, and a restart offers the chamber again', () => {
        const { game, press, screen } = boot();
        press('Enter');
        expect(screen()).toBe('cutscene');
        press('Escape', 30);
        expect(screen()).toBe('intro');
        press('Space');
        expect(screen()).toBe('playing');

        game.finishRun();
        expect(game.getScore()).toMatchObject({ levels_completed: 0, owl_found: 0, pacifist_level1: 0 });
        game.restart();
        expect(screen()).toBe('title');
        expect(game.getScore().score).toBe(0);
        game.update(DT);
        press('Enter');
        expect(screen()).toBe('intro');
    });
});

describe('dialogue pages', () => {
    const events = Object.values(STORY_BY_LEVEL).flat();

    test('every line is cut into short pages with nothing lost', () => {
        for (const text of events.flatMap(e => [e.text, e.touchText ?? e.text])) {
            const pages = paginate(text);
            expect(pages.join(' ')).toBe(text);
            for (const page of pages) {
                expect(page.length).toBeLessThanOrEqual(PAGE_CHARS);
                expect(page.length).toBeGreaterThanOrEqual(Math.min(20, text.length));
            }
        }
    });

    test('a long line is read a page at a time, in the wording for the device', () => {
        const long = events.find(e => e.touchText && paginate(e.text).length > 1)!;
        const story = new StoryDirector(events);
        story.touch = true;
        story.say(long);
        const read: string[] = [];
        while (story.open) {
            story.update(10);
            read.push(story.text);
            story.advance();
        }
        expect(read.join(' ')).toBe(long.touchText);
    });
});
