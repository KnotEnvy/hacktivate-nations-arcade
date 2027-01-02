// An upright phone sees the same width of chamber and more of its height,
// with words and buttons large enough for it. Nothing else changes: the same
// run from the same inputs, and a run that carries on when the phone turns.

import { initGame, type Harness } from '@/games/shared/gameTestHarness';
import { VIEW_H, VIEW_W, ZOOM } from '../core/config';
import { definition } from '../definition';
import { ALL_LEVELS } from '../levels/LevelData';
import { HOMECOMING, INTRO_SCENES, OWL_APPROACH, type CutsceneLine } from '../levels/StoryData';
import { PlatformGame } from '../PlatformGame';
import { Camera } from '../rendering/Camera';
import { cutSkip } from '../rendering/cutscenes';
import {
    backRect, choiceRects, DIALOGUE_TALL, dialogueSkip, fallRects, levelRects, nameRects, pauseRects, titleRects,
} from '../rendering/screens';
import { drawCaption } from '../rendering/hud';
import { LANTERN } from '../rendering/props';
import { THEMES } from '../rendering/theme';
import type { Rect } from '../rendering/ui';
import {
    ENDED_TYPE, lettering, MENU_SCALE, menuBottom, menuPoint, menuTop, setViewHeight, TALL_TAP, TALL_TYPE, view,
} from '../rendering/view';
import type { LevelSession } from '../systems/level';

const DT = 1 / 60;
/** Canvas heights the shell hands an upright game: from 800 with the pad under it, to 1650. */
const TALL = [800, 840, 1000, 1240, 1310, 1650];

afterEach(() => {
    setViewHeight(VIEW_H);
});

describe('the tall view', () => {
    it('is asked for', () => {
        expect(definition.upright).toBe(true);
    });

    it('follows the canvas, and leaves the 4:3 picture as it was', () => {
        expect(view).toEqual({ h: VIEW_H, tall: false });
        expect(lettering(20)).toBe(20);
        expect(menuPoint({ x: 123, y: 456 })).toEqual({ x: 123, y: 456 });
        expect([menuTop(), menuBottom()]).toEqual([0, VIEW_H]);
        expect(setViewHeight(1240)).toBe(true);
        expect(view).toEqual({ h: 1240, tall: true });
        expect(setViewHeight(1240)).toBe(false);
        expect(setViewHeight(600)).toBe(true);
        expect(view.tall).toBe(false);
    });

    it('letters for a 320 px phone, and sizes buttons for a thumb', () => {
        expect(TALL_TYPE * 0.4).toBeGreaterThanOrEqual(11);
        expect(TALL_TAP * 0.4).toBeGreaterThanOrEqual(44);
        // The shell shows the ended picture at 0.27
        expect(ENDED_TYPE * 0.27).toBeGreaterThanOrEqual(11);
        setViewHeight(1240);
        for (const size of [12, 19, 22, 25, 34]) expect(lettering(size)).toBeGreaterThanOrEqual(TALL_TYPE);
    });

    it('maps a tap on a menu back to the layout the menu was drawn from', () => {
        for (const height of TALL) {
            setViewHeight(height);
            for (const p of [{ x: 400, y: 300 }, { x: 150, y: 90 }, { x: 640, y: 560 }]) {
                // Where the menu's own transform puts the point on the canvas
                const drawn = { x: VIEW_W / 2 + (p.x - VIEW_W / 2) * MENU_SCALE, y: height / 2 + (p.y - VIEW_H / 2) * MENU_SCALE };
                const back = menuPoint(drawn);
                expect(back.x).toBeCloseTo(p.x, 6);
                expect(back.y).toBeCloseTo(p.y, 6);
            }
        }
    });
});

describe('the camera on an upright phone', () => {
    const target = (x: number, y: number) => ({ centerX: x, centerY: y, facingRight: true, vy: 0, isGrounded: true });

    it('shows the same width of chamber, from the same place, at every height', () => {
        for (const level of ALL_LEVELS) {
            for (const height of TALL) {
                const wide = new Camera(VIEW_W / ZOOM, VIEW_H / ZOOM);
                wide.setLevelBounds(level.width * 48, level.height * 48);
                wide.snapTo(target(300, 400));
                const tall = new Camera(VIEW_W / ZOOM, VIEW_H / ZOOM);
                tall.setView(VIEW_W / ZOOM, height / ZOOM);
                tall.setLevelBounds(level.width * 48, level.height * 48);
                tall.snapTo(target(300, 400));
                for (let i = 0; i < 240; i++) {
                    const at = target(300 + i * 2.8, 400);
                    wide.update(DT, at);
                    tall.update(DT, at);
                    // Danger ahead comes into view at the same moment on both
                    expect(tall.getOffset().x).toBe(wide.getOffset().x);
                }
            }
        }
    });

    it('rests a view taller than the chamber on the chamber floor', () => {
        const camera = new Camera(VIEW_W / ZOOM, 1650 / ZOOM);
        camera.setLevelBounds(2400, 720);
        camera.snapTo(target(300, 100));
        expect(camera.getOffset().y).toBe(720 - 1650 / ZOOM);
        camera.update(DT, target(300, 700));
        expect(camera.getOffset().y + 1650 / ZOOM).toBe(720);
    });

    it('never shows past the floor or the roof of a chamber taller than the view', () => {
        const camera = new Camera(VIEW_W / ZOOM, 840 / ZOOM);
        camera.setLevelBounds(3840, 1056);
        for (const y of [0, 300, 1056]) {
            camera.snapTo(target(600, y));
            expect(camera.getOffset().y).toBeGreaterThanOrEqual(0);
            expect(camera.getOffset().y + 840 / ZOOM).toBeLessThanOrEqual(1056);
        }
    });

    it('keeps Kael where he was between top and bottom when the phone turns', () => {
        const camera = new Camera(VIEW_W / ZOOM, VIEW_H / ZOOM);
        camera.setLevelBounds(3840, 4000);
        camera.snapTo(target(900, 2000));
        const before = camera.getOffset();
        camera.setView(VIEW_W / ZOOM, 1240 / ZOOM);
        const after = camera.getOffset();
        expect(after.x).toBe(before.x);
        expect(2000 - after.y).toBeCloseTo(1240 / ZOOM / 2, 6);
        camera.setView(VIEW_W / ZOOM, VIEW_H / ZOOM);
        expect(camera.getOffset()).toEqual(before);
    });
});

interface Inner {
    screen: string;
    age: number;
    session: LevelSession;
    run: { score: number; time: number; deaths: number; gems: number };
    hud: { toast: unknown; bark: unknown; banner: unknown; hint: string | null };
    tally: { lines: Array<{ label: string; value: number }>; counted: number };
    fall: { title: string; reason: string; epilogue: string | null; timeUp: boolean };
    board: Array<{ name: string; score: number; timeRemaining: number; deaths: number; date: number }>;
    startFrom(level: number): void;
    playScenes(lines: readonly CutsceneLine[], then: () => void): void;
    endGame(): void;
}

/** A context that draws nothing and keeps nothing, so long runs stay quick. */
function quiet(h: Harness): void {
    const source = h.ctx as unknown as Record<string, unknown>;
    const gradient = { addColorStop: () => {} };
    const returns: Record<string, () => unknown> = {
        createLinearGradient: () => gradient,
        createRadialGradient: () => gradient,
        createPattern: () => null,
        measureText: () => ({ width: 0 }),
        getLineDash: () => [],
    };
    const made: Record<string, unknown> = {};
    for (const name of Object.keys(source)) {
        const value = source[name];
        made[name] = typeof value === 'function' ? (returns[name] ?? (() => {})) : value;
    }
    h.ctx = made as unknown as CanvasRenderingContext2D;
}

/**
 * A chamber played on a canvas this tall, from a fixed seed and a fixed
 * pattern of keys. `turn` turns the phone on that frame; `draw` renders too.
 */
function play(level: number, height: number, frames: number, options: { turn?: { frame: number; height: number }; draw?: boolean } = {}) {
    let seed = 20270101;
    const random = jest.spyOn(Math, 'random').mockImplementation(() => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
    });
    localStorage.clear();
    const game = new PlatformGame();
    const h = initGame(game);
    quiet(h);
    game.resize(VIEW_W, height);
    const held = new Set<string>();
    h.services.input.isKeyPressed = code => held.has(code);
    const inner = game as unknown as Inner;
    game.update(DT);
    inner.startFrom(level);
    const hold = (code: string, on: boolean): void => {
        if (on) held.add(code);
        else held.delete(code);
    };
    for (let i = 0; i < frames; i++) {
        if (options.turn && i === options.turn.frame) game.resize(VIEW_W, options.turn.height);
        // Run right, with a few steps back; jump, cut and guard on their own rhythms
        hold('ArrowRight', i % 400 < 330);
        hold('ArrowLeft', i % 400 >= 350);
        hold('KeyC', i % 47 < 12);
        hold('KeyZ', i % 31 < 3);
        hold('KeyX', i % 173 > 150);
        hold('ShiftLeft', i % 900 === 40);
        game.update(DT);
        if (options.draw) game.render(h.ctx);
    }
    random.mockRestore();
    const { session, run } = inner;
    const p = session.player;
    return {
        game,
        h,
        inner,
        facts: {
            screen: inner.screen,
            level: session.index,
            score: run.score,
            time: run.time,
            deaths: run.deaths,
            gems: run.gems,
            player: [p.x, p.y, p.vx, p.vy, p.health, p.state, p.facingRight],
            guards: session.guards.map(g => [g.type, g.x, g.y, g.health, g.isAlive]),
            taken: session.world.collectibles.filter(c => c.collected).length,
            traps: session.world.traps.map(t => t.state),
        },
    };
}

describe('the rules on an upright phone', () => {
    const FRAMES = 1500;

    it.each([0, 2])('play the same run of chamber %i from the same inputs', level => {
        const desktop = play(level, 600, FRAMES).facts;
        // Something happened: he ran, and the clock ran
        expect(desktop.player[0]).toBeGreaterThan(200);
        expect(desktop.time).toBeLessThan(ALL_LEVELS[level].timeBonus + 400);
        for (const height of [800, 1240, 1650]) expect(play(level, height, FRAMES).facts).toEqual(desktop);
    });

    it('play the same run whether or not the picture is drawn', () => {
        const desktop = play(0, 600, 600).facts;
        expect(play(0, 1240, 600, { draw: true }).facts).toEqual(desktop);
    });

    it('keep the run when the phone turns', () => {
        const desktop = play(2, 600, FRAMES).facts;
        expect(play(2, 1240, FRAMES, { turn: { frame: 400, height: 600 } }).facts).toEqual(desktop);
        expect(play(2, 600, FRAMES, { turn: { frame: 700, height: 1310 } }).facts).toEqual(desktop);
    });
});

/**
 * What a drawing letters, as sizes on the canvas: the type's own size times
 * whatever the drawing has scaled itself by.
 */
function lettered(h: Harness, draw: () => void): number[] {
    const ctx = h.ctx;
    const sizes: number[] = [];
    let scale = 1;
    const stack: number[] = [];
    const note = (): void => {
        sizes.push(Number(/(\d+(\.\d+)?)px/.exec(ctx.font)![1]) * scale);
    };
    const spies = [
        jest.spyOn(ctx, 'save').mockImplementation(() => void stack.push(scale)),
        jest.spyOn(ctx, 'restore').mockImplementation(() => void (scale = stack.pop() ?? 1)),
        jest.spyOn(ctx, 'scale').mockImplementation((_x: number, y: number) => void (scale *= Math.abs(y))),
        jest.spyOn(ctx, 'fillText').mockImplementation(note),
        jest.spyOn(ctx, 'strokeText').mockImplementation(note),
    ];
    draw();
    for (const spy of spies) spy.mockRestore();
    return sizes;
}

/** A game on a canvas this tall, a few frames into a chamber. */
function boot(height: number, level = 0) {
    localStorage.clear();
    const game = new PlatformGame();
    const h = initGame(game);
    game.resize(VIEW_W, height);
    h.services.input.isKeyPressed = () => false;
    const inner = game as unknown as Inner;
    game.update(DT);
    inner.startFrom(level);
    for (let i = 0; i < 5; i++) game.update(DT);
    return { game, h, inner };
}

const ALL_SCENES: CutsceneLine[] = [
    ...INTRO_SCENES, ...OWL_APPROACH, ...HOMECOMING,
    { scene: 'epilogue', speaker: 'narrator', text: 'The light returned to Aethermoor, and with it, hope.' },
    { scene: 'dark', speaker: 'narrator', text: 'The flame went dark.' },
];

/** Puts every screen the game has in front of `see`, one after another. */
function everyScreen(height: number, see: (name: string, h: Harness, game: PlatformGame) => void): void {
    const { game, h, inner } = boot(height, 3);
    const show = (name: string): void => see(name, h, game);

    inner.hud.toast = { text: 'Achievement: Keeper of the Last Light', left: 3 };
    show('playing, with a toast');
    inner.hud.toast = null;
    inner.hud.bark = { speaker: 'captain', text: 'You will go no further, seeker.', left: 3 };
    inner.hud.banner = { text: 'THE CAPTAIN STIRS', left: 2 };
    show('playing, with a shout');
    inner.hud.bark = null;
    inner.hud.banner = null;
    inner.hud.hint = 'STRIKE to cut, hold GUARD to parry';
    show('playing, with a hint');
    inner.session.choiceOpen = true;
    show('the seeker\'s choice');
    inner.session.choiceOpen = false;

    inner.screen = 'pause';
    show('pause');
    inner.screen = 'tally';
    inner.tally = { lines: [{ label: 'Time to spare', value: 1200 }, { label: 'Gems', value: 300 }, { label: 'No falls', value: 500 }], counted: 3 };
    show('tally');
    inner.screen = 'fall';
    inner.age = 2;
    inner.fall = { title: 'THE FLAME GOES DARK', reason: 'Your time ran out', epilogue: 'The kingdom waited, and no one came back up the stairs.', timeUp: true };
    show('fall');
    inner.screen = 'name';
    show('name');
    inner.board = [1, 2, 3, 4, 5].map(i => ({ name: 'AAA', score: 9000 - i * 700, timeRemaining: 60, deaths: i, date: 0 }));
    inner.screen = 'victory';
    show('victory');
    inner.screen = 'triumph';
    show('triumph');
    inner.screen = 'levels';
    show('levels');
    inner.screen = 'title';
    show('title');
    for (const line of ALL_SCENES) {
        inner.playScenes([line], () => {});
        game.update(DT);
        show(`story: ${line.scene}, ${line.speaker}`);
    }
}

describe('every screen on every canvas', () => {
    it.each([600, ...TALL])('draws at %i tall without a fault', height => {
        everyScreen(height, (name, h, game) => {
            expect(() => game.render(h.ctx)).not.toThrow();
            expect(name).toBeTruthy();
        });
    });

    it.each(TALL)('letters at least 11 CSS px on a 320 px phone at %i tall', height => {
        let seen = 0;
        everyScreen(height, (name, h, game) => {
            const sizes = lettered(h, () => game.render(h.ctx));
            seen += sizes.length;
            for (const size of sizes) {
                if (size < TALL_TYPE - 0.001) throw new Error(`${name} at ${height}: lettering of ${size}`);
            }
        });
        expect(seen).toBeGreaterThan(120);
    });

    it.each(TALL)('letters a conversation that stops the chamber as large, at %i tall', height => {
        const { game, h, inner } = boot(height, 2);
        const story = inner.session.story as unknown as {
            blocking: boolean;
            events: Array<{ id: string; speaker: string; trigger: { type: string } }>;
            say(event: unknown): void;
        };
        // Any line, spoken as the Captain's challenge is: the chamber waits for it
        story.say({ ...story.events[0], id: 'test-card', speaker: 'captain', trigger: { type: 'boss_alert' } });
        for (let i = 0; i < 90; i++) game.update(DT);
        expect(story.blocking).toBe(true);
        const sizes = lettered(h, () => game.render(h.ctx));
        expect(sizes.length).toBeGreaterThan(4);
        expect(Math.min(...sizes)).toBeGreaterThanOrEqual(TALL_TYPE);
    });

    it.each(TALL)('leaves an ended picture that reads when the shell shrinks it, at %i tall', height => {
        const ended = (prepare: (inner: Inner) => void): number[] => {
            const { game, h, inner } = boot(height, 1);
            prepare(inner);
            inner.endGame();
            return lettered(h, () => game.render(h.ctx));
        };
        const quit = ended(inner => { inner.screen = 'pause'; });
        const fell = ended(inner => {
            inner.screen = 'fall';
            inner.age = 2;
            inner.fall = { title: 'YOU HAVE FALLEN', reason: 'Cut down by a guardian', epilogue: null, timeUp: false };
        });
        const won = ended(inner => { inner.screen = 'victory'; });
        for (const sizes of [quit, fell, won]) {
            expect(sizes.length).toBeGreaterThan(2);
            expect(Math.min(...sizes)).toBeGreaterThanOrEqual(ENDED_TYPE - 0.001);
        }
    });
});

describe('buttons on an upright phone', () => {
    /** A menu rectangle, as it lands on the canvas. */
    const onCanvas = (r: Rect): Rect => ({
        x: VIEW_W / 2 + (r.x - VIEW_W / 2) * MENU_SCALE,
        y: view.h / 2 + (r.y - VIEW_H / 2) * MENU_SCALE,
        w: r.w * MENU_SCALE,
        h: r.h * MENU_SCALE,
    });

    it.each(TALL)('are a thumb high and inside the canvas at %i tall', height => {
        setViewHeight(height);
        const names = nameRects();
        const menus: Rect[] = [
            ...titleRects(2), ...titleRects(3), ...levelRects(), backRect(), ...pauseRects(), ...fallRects(),
            ...choiceRects(), ...names.up, ...names.down, names.done,
        ].map(onCanvas);
        const direct = [dialogueSkip(true), dialogueSkip(false), cutSkip()];
        for (const r of [...menus, ...direct]) {
            expect(r.h).toBeGreaterThanOrEqual(TALL_TAP);
            expect(r.w).toBeGreaterThanOrEqual(TALL_TAP);
            expect(r.x).toBeGreaterThanOrEqual(0);
            expect(r.x + r.w).toBeLessThanOrEqual(VIEW_W);
            expect(r.y).toBeGreaterThanOrEqual(0);
            expect(r.y + r.h).toBeLessThanOrEqual(height + 1);
        }
    });

    it('do not overlap one another in a column', () => {
        setViewHeight(1240);
        for (const rects of [titleRects(3), levelRects(), pauseRects(), fallRects(), choiceRects()]) {
            for (let i = 1; i < rects.length; i++) expect(rects[i].y).toBeGreaterThanOrEqual(rects[i - 1].y + rects[i - 1].h + 8);
        }
        expect(backRect().y).toBeGreaterThanOrEqual(levelRects()[4].y + levelRects()[4].h + 8);
    });

    it('a tap on a drawn button picks that button', () => {
        const { game, h, inner } = boot(1240);
        inner.screen = 'pause';
        const resume = onCanvas(pauseRects()[0]);
        const input = h.services.input as unknown as Record<string, unknown>;
        let down = false;
        input.isMouseDown = () => down;
        input.isMousePressed = () => down;
        input.getMousePosition = () => ({ x: resume.x + resume.w / 2, y: resume.y + resume.h / 2 });
        game.update(DT);
        down = true;
        game.update(DT);
        down = false;
        game.update(DT);
        expect(inner.screen).toBe('playing');
    });

    it('puts the chamber conversation where Kael is not', () => {
        setViewHeight(800);
        // Low, the box starts under feet that are above it; high, it ends over his head
        const low = dialogueSkip(false);
        expect(low.y).toBeGreaterThan(800 - DIALOGUE_TALL.h - 20);
        expect(DIALOGUE_TALL.top + DIALOGUE_TALL.h).toBeLessThanOrEqual(800 - DIALOGUE_TALL.h - 20 - 60);
    });

    it('leaves the wide layouts where they were', () => {
        expect(titleRects(2)[0]).toEqual({ x: 280, y: 236, w: 300, h: 52 });
        expect(levelRects()[0]).toEqual({ x: 120, y: 100, w: 560, h: 74 });
        expect(backRect()).toEqual({ x: 310, y: 538, w: 180, h: 48 });
        expect(pauseRects()[0]).toEqual({ x: 240, y: 214, w: 320, h: 52 });
        // Taller since round two: its first button carries two lines
        expect(fallRects()[0]).toEqual({ x: 200, y: 362, w: 400, h: 70 });
        expect(choiceRects()[0]).toEqual({ x: 100, y: 278, w: 600, h: 68 });
        expect(nameRects().done).toEqual({ x: 300, y: 446, w: 200, h: 54 });
        expect(dialogueSkip(false)).toEqual({ x: 40, y: 526, w: 112, h: 40 });
        expect(dialogueSkip(true)).toEqual({ x: 40, y: 266, w: 112, h: 40 });
        expect(cutSkip()).toEqual({ x: 636, y: 16, w: 146, h: 46 });
    });
});

describe('chamber text on a wide screen', () => {
    const line = { id: 'test', speaker: 'narrator', title: 'The Forgotten Threshold', text: '', trigger: { type: 'level_start' } } as unknown as Parameters<typeof drawCaption>[1];
    const words = '"The air smells of centuries. The crystals remember everyone who came before - their hopes, their failures."';

    function strip(low = false, crowded = false, height = VIEW_H): Rect {
        const { ctx } = initGame(new PlatformGame());
        setViewHeight(height);
        // Letters about half as wide as they are tall, as the face is
        const measure = jest.spyOn(ctx, 'measureText').mockImplementation((t: string) => ({ width: t.length * parseFloat(/(\d+(\.\d+)?)px/.exec(ctx.font)![1]) * 0.52 }) as TextMetrics);
        const box = drawCaption(ctx, line, words, words.length, low, crowded);
        measure.mockRestore();
        return box;
    }

    it('is a strip under the top bar, not a box over the play', () => {
        const box = strip();
        // Under the score panel, which ends at 84, and done by a quarter of the way down
        expect(box.y).toBeGreaterThanOrEqual(88);
        expect(box.y + box.h).toBeLessThanOrEqual(VIEW_H * 0.3);
        expect(box.h).toBeLessThanOrEqual(84);
    });

    it('moves down for a toast and to the foot when Kael is at the top', () => {
        expect(strip(false, true).y).toBeGreaterThanOrEqual(112);
        const low = strip(true);
        expect(low.y + low.h).toBeLessThanOrEqual(VIEW_H - 40);
        expect(low.y).toBeGreaterThan(VIEW_H * 0.7);
    });

    it('is still a thumb deep on a phone', () => {
        expect(strip(false, false, 1240).h).toBeGreaterThanOrEqual(TALL_TAP);
    });
});

describe('what shines', () => {
    it('gives the lanterns a light no chamber uses for its gems', () => {
        for (const theme of THEMES) {
            expect(theme.crystal.toLowerCase()).not.toBe(LANTERN);
            expect(theme.crystal2.toLowerCase()).not.toBe(LANTERN);
        }
    });
});
