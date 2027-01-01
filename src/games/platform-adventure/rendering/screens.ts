// Title, menus, dialogue and end screens. Pure drawing: the game passes in
// what to show and keeps the rectangles for taps.
import { VIEW_H, VIEW_W } from '../core/config';
import { ENDED_TYPE, inMenuSpace, lettering, MENU_SCALE, menuBottom, menuTop, TALL_TAP, view } from './view';
import type { CollectibleType } from '../entities/Collectible';
import { ALL_LEVELS } from '../levels/LevelData';
import type { StoryEvent } from '../levels/StoryData';
import { LEVEL_COUNT, type LeaderboardEntry, type Progress } from '../systems/persistence';
import type { BreakdownLine } from '../systems/run';
import { drawFigure } from './figure';
import { breathingPose, KAEL, KAEL_GEAR, Scarf } from './hero';
import { crystalShard, fillPoly, glow, rgba, stroke } from './paint';
import { drawPortrait, SPEAKER_COLOR, SPEAKER_NAME } from './portraits';
import { drawOwl } from './props';
import { themeFor, type Theme } from './theme';
import { ACCENT, BAD, buttons, column, dim, INK, MUTED, outlined, panel, paragraph, text, type Choice, type Rect } from './ui';

export const NUMERALS = ['I', 'II', 'III', 'IV', 'V'];

const titleScarf = new Scarf();

/** The least height of a menu button, in menu units: a thumb's width when upright. */
const tapH = (height: number): number => (view.tall ? Math.max(height, Math.ceil(TALL_TAP / MENU_SCALE)) : height);

/** The lip of rock Kael stands on, looking out over the cavern. */
function ledge(ctx: CanvasRenderingContext2D, kx: number, top: number, floor: number, theme: Theme): void {
    fillPoly(ctx, [[-200, top + 4], [kx + 38, top - 4], [kx + 74, top + 12], [kx + 62, top + 72], [kx + 80, top + 150], [kx + 48, floor], [-200, floor]], theme.rock);
    // Planes of the broken face, each taking the light differently
    fillPoly(ctx, [[kx + 38, top - 4], [kx + 74, top + 12], [kx + 62, top + 72], [kx + 18, top + 44]], 'rgba(0,0,0,0.22)');
    fillPoly(ctx, [[kx + 62, top + 72], [kx + 80, top + 150], [kx + 48, floor], [kx + 6, floor], [kx + 18, top + 44]], 'rgba(0,0,0,0.36)');
    fillPoly(ctx, [[kx - 96, top + 34], [kx - 30, top + 24], [kx - 12, top + 96], [kx - 74, top + 124]], 'rgba(255,255,255,0.045)');
    fillPoly(ctx, [[kx - 150, top + 70], [kx - 108, top + 58], [kx - 100, top + 140], [kx - 160, top + 168]], 'rgba(0,0,0,0.14)');
    stroke(ctx, [[kx + 18, top + 44], [kx - 4, top + 84], [kx + 8, top + 132]], 'rgba(0,0,0,0.35)', 1.6);
    stroke(ctx, [[kx - 52, top + 12], [kx - 44, top + 40], [kx - 62, top + 66]], 'rgba(0,0,0,0.3)', 1.4);
    // The worn top, catching the cavern's light
    fillPoly(ctx, [[-200, top + 4], [kx + 38, top - 4], [kx + 74, top + 12], [kx + 64, top + 18], [kx + 34, top + 5], [-200, top + 13]], rgba(theme.rockLip, 0.9));
    stroke(ctx, [[-200, top + 4], [kx + 38, top - 4], [kx + 74, top + 12]], 'rgba(255,255,255,0.4)', 1.5);
    for (const [x, h] of [[kx - 84, 9], [kx - 78, 13], [kx - 72, 8], [kx + 46, 7], [kx + 52, 10]] as const) {
        stroke(ctx, [[x, top + 2], [x + (x % 3) - 1, top - h]], rgba(theme.moss, 0.9), 1.6);
    }
    glow(ctx, theme.crystal, kx - 112, top - 6, 40, 0.4);
    crystalShard(ctx, kx - 116, top + 5, 6, 19, theme.crystal, -0.22);
    crystalShard(ctx, kx - 106, top + 5, 5, 12, theme.crystal2, 0.3);
    crystalShard(ctx, kx + 64, top + 92, 6, 20, theme.crystal, 1.9);
}

export function drawTitle(
    ctx: CanvasRenderingContext2D,
    time: number,
    items: readonly Choice[],
    rects: readonly Rect[],
    selected: number,
    hint: string,
): void {
    inMenuSpace(ctx, () => {
        const theme = themeFor(0);
        // Upright, the picture's two sides come in to where the canvas still shows them
        const ax = (x: number): number => (view.tall ? 400 + (x - 400) * 0.85 : x);
        const floor = menuBottom();
        // and the words go up, leaving the Owl the middle of the screen
        const words = Math.min(78, menuTop() + 100);
        const room = rects[0].y - (words + 116);
        // The Owl: the thing all of this is for
        if (room > 150) {
            const y = (words + 116 + rects[0].y) / 2 + 2;
            glow(ctx, '#ffd978', VIEW_W / 2, y, 170, 0.3);
            drawOwl(ctx, VIEW_W / 2, y, time, 1.7);
        } else {
            drawOwl(ctx, ax(640), 250, time, 1.1);
        }
        for (const [x, h, lean, hue] of [[40, 150, 0.25, theme.crystal], [96, 90, -0.1, theme.crystal2], [762, 170, -0.3, theme.crystal], [712, 80, 0.15, theme.crystal2]] as const) {
            glow(ctx, hue, ax(x), floor - 40 - h * 0.5, h * 0.9, 0.5);
            crystalShard(ctx, ax(x), floor - 10, h * 0.26, h, hue, lean);
        }
        // Kael on the lip of the cavern, looking across. With room under the
        // buttons he stands lower and larger
        const kx = ax(152);
        const top = Math.max(466, floor - 176);
        const size = 2.6 + Math.min(0.9, (top - 466) / 130);
        ledge(ctx, kx, top, floor, theme);
        titleScarf.update(1 / 60, kx + 4, top - 37.7 * size, 1, 0, 0, time);
        titleScarf.draw(ctx, 0, 0);
        ctx.save();
        ctx.translate(kx, top);
        ctx.scale(size, size);
        drawFigure(ctx, breathingPose(time), KAEL, { ...KAEL_GEAR, sheathed: '#9fd4e8', rim: '#ffd9a0' }, time);
        ctx.restore();
        glow(ctx, '#ffd9a0', kx + 18, top - 29 * size, 150, 0.22);

        glow(ctx, theme.crystal, VIEW_W / 2, words + 34, 250, 0.22 + Math.sin(time * 1.4) * 0.03);
        outlined(ctx, 'CRYSTAL', VIEW_W / 2, words, 58, '#eaffff', 'display');
        outlined(ctx, 'CAVERNS', VIEW_W / 2, words + 62, 58, '#9ff6ec', 'display');
        outlined(ctx, 'Seek the light. Face the shadow.', VIEW_W / 2, words + 116, 21, '#cfe0f5');

        buttons(ctx, items, rects, selected);
        const last = rects[rects.length - 1];
        outlined(ctx, hint, VIEW_W / 2, view.tall ? last.y + last.h + 34 : VIEW_H - 24, 20, MUTED);
    });
}

export const titleRects = (count: number): Rect[] => column(count, 236, 300, tapH(52), 12, 280);

export const levelRects = (): Rect[] => (view.tall ? column(LEVEL_COUNT, 66, 552, 80, 8) : column(LEVEL_COUNT, 100, 560, 74, 12));

export const backRect = (): Rect => (view.tall ? { x: 310, y: 506, w: 180, h: 80 } : { x: 310, y: 538, w: 180, h: 48 });

export function drawLevelSelect(ctx: CanvasRenderingContext2D, progress: Progress, selected: number, back: Rect): void {
    inMenuSpace(ctx, () => {
        dim(ctx, 0.55);
        outlined(ctx, 'CHOOSE A CHAMBER', VIEW_W / 2, view.tall ? 36 : 56, 34, '#eaffff', 'display');
        const items = ALL_LEVELS.map((level, i): Choice => {
            const open = i < progress.unlockedLevels;
            const best = progress.levelBestScores[i];
            return {
                label: open ? `${NUMERALS[i]}  ${level.name}` : `${NUMERALS[i]}  Sealed`,
                detail: open ? (best > 0 ? `Best ${best.toLocaleString('en-US')}` : 'Not yet cleared') : 'Clear the chamber before it',
                disabled: !open,
            };
        });
        buttons(ctx, items, levelRects(), selected);
        buttons(ctx, [{ label: 'Back' }], [back], -1);
    });
}

export const pauseRects = (): Rect[] => column(3, view.tall ? 200 : 214, 320, tapH(52));

export function drawPause(ctx: CanvasRenderingContext2D, selected: number, rects: readonly Rect[], chamber: string): void {
    inMenuSpace(ctx, () => {
        dim(ctx, 0.66);
        const top = view.tall ? 96 : 118;
        const last = rects[rects.length - 1];
        panel(ctx, { x: 200, y: top, w: 400, h: last.y + last.h + 22 - top });
        outlined(ctx, 'HALT', VIEW_W / 2, top + 38, 34, '#eaffff', 'display');
        text(ctx, chamber, VIEW_W / 2, top + 72, view.tall ? 20 : 18, MUTED);
        buttons(ctx, [{ label: 'Resume' }, { label: 'Restart Chamber' }, { label: 'End Run' }], rects, selected);
    });
}

export const CHAMBER_CARD_SECONDS = 2;

/** The chamber's name on a band clear of Kael; the chamber plays on behind it. */
export function drawChamberCard(ctx: CanvasRenderingContext2D, level: number, left: number, low: boolean): void {
    const fade = Math.max(0, Math.min(1, (CHAMBER_CARD_SECONDS - left) * 4 + 0.25, left * 3));
    const tall = view.tall;
    const band = tall ? 160 : 124;
    const top = low ? view.h - (tall ? 250 : 190) : tall ? 206 : 108;
    ctx.globalAlpha = fade;
    ctx.fillStyle = 'rgba(4,6,12,0.66)';
    ctx.fillRect(0, top, VIEW_W, band);
    const theme = themeFor(level);
    glow(ctx, theme.crystal, VIEW_W / 2, top + band * 0.45, 190, 0.3);
    outlined(ctx, `CHAMBER ${NUMERALS[level]}`, VIEW_W / 2, top + (tall ? 30 : 22), lettering(22), theme.crystal, 'display');
    outlined(ctx, ALL_LEVELS[level].name, VIEW_W / 2, top + (tall ? 78 : 58), lettering(34), '#ffffff', 'display');
    for (let i = 0; i < LEVEL_COUNT; i++) {
        const x = VIEW_W / 2 + (i - 2) * (tall ? 44 : 34);
        crystalShard(ctx, x, top + band - 12, tall ? 12 : 9, (i === level ? 26 : 17) * (tall ? 1.3 : 1), i <= level ? theme.crystal : '#46506a');
    }
    ctx.globalAlpha = 1;
}

export function drawTally(
    ctx: CanvasRenderingContext2D,
    level: number,
    lines: readonly BreakdownLine[],
    shown: number,
    total: number,
    ready: boolean,
    prompt: string,
): void {
    inMenuSpace(ctx, () => {
        dim(ctx, 0.78);
        const height = 190 + lines.length * 38;
        const top = (VIEW_H - height) / 2;
        panel(ctx, { x: 160, y: top, w: 480, h: height });
        outlined(ctx, `CHAMBER ${NUMERALS[level]} CLEARED`, VIEW_W / 2, top + 40, 28, '#9ff6ec', 'display');
        lines.forEach((line, i) => {
            if (i >= shown) return;
            const y = top + 92 + i * 38;
            text(ctx, line.label, 192, y, 21, INK, 'sans', 'left');
            text(ctx, `+${line.value.toLocaleString('en-US')}`, 608, y, 21, ACCENT, 'mono', 'right');
        });
        const foot = top + 92 + lines.length * 38 + 8;
        ctx.fillStyle = rgba('#8ff3e8', 0.4);
        ctx.fillRect(192, foot - 18, 416, 2);
        text(ctx, 'Score', 192, foot + 12, 23, '#ffffff', 'sans', 'left', 800);
        text(ctx, total.toLocaleString('en-US'), 608, foot + 12, 28, '#ffffff', 'mono', 'right', 800);
        if (ready) text(ctx, prompt, VIEW_W / 2, foot + 56, 20, MUTED);
    });
}

export interface FallView {
    title: string;
    reason: string;
    epilogue: string | null;
    score: number;
    items: Choice[];
    rects: Rect[];
    selected: number;
}

/** Upright, the picture left by a run ended from the menu: where, and the score, large. */
export function drawRunEnded(ctx: CanvasRenderingContext2D, level: number, score: number): void {
    dim(ctx, 0.55);
    const mid = view.h / 2;
    outlined(ctx, `CHAMBER ${NUMERALS[level]}`, VIEW_W / 2, mid - 62, ENDED_TYPE, themeFor(level).crystal, 'display');
    outlined(ctx, score.toLocaleString('en-US'), VIEW_W / 2, mid + 6, 64, '#ffffff', 'mono');
    outlined(ctx, 'points', VIEW_W / 2, mid + 62, ENDED_TYPE, MUTED);
}

// On a wide screen the first has two lines, and room above and below them
export const fallRects = (): Rect[] => (view.tall ? column(2, 372, 400, tapH(58), 14) : column(2, 362, 400, 70, 12));

export function drawFall(ctx: CanvasRenderingContext2D, view_: FallView, age: number): void {
    // With no buttons this is the picture left when the run is over: the shell
    // shows that one small, so upright it says less and says it larger
    const last = view.tall && view_.items.length === 0;
    inMenuSpace(ctx, () => {
        dim(ctx, Math.min(0.86, age * 1.6), '10,3,9');
        ctx.globalAlpha = Math.min(1, age * 2);
        glow(ctx, '#7b2cff', VIEW_W / 2, 150, 230, 0.3);
        outlined(ctx, view_.title, VIEW_W / 2, 132, 42, BAD, 'display');
        text(ctx, view_.reason, VIEW_W / 2, last ? 204 : 184, last ? 30 : 22, INK);
        if (view_.epilogue && !last) paragraph(ctx, view_.epilogue, VIEW_W / 2, 236, 560, 20, '#c9b8e8', 'center');
        text(ctx, `Score ${view_.score.toLocaleString('en-US')}`, VIEW_W / 2, last ? 290 : 326, last ? 32 : 24, '#ffffff', 'mono', 'center', 800);
        buttons(ctx, view_.items, view_.rects, view_.selected);
        ctx.globalAlpha = 1;
    });
}

export interface VictoryView {
    stats: Array<[string, string]>;
    board: readonly LeaderboardEntry[];
    prompt: string;
}

/** `last` is the picture left when the run is over: the shell shows that one small. */
export function drawVictory(ctx: CanvasRenderingContext2D, victory: VictoryView, time: number, last = false): void {
    inMenuSpace(ctx, () => {
        dim(ctx, 0.7, '10,8,2');
        if (!view.tall) {
            drawOwl(ctx, VIEW_W / 2, 92, time, 1.4);
            outlined(ctx, 'THE LIGHT RETURNS', VIEW_W / 2, 172, 36, '#ffe29a', 'display');
            const left = victory.board.length ? 70 : 200;
            panel(ctx, { x: left, y: 208, w: 400, h: 46 + victory.stats.length * 36 }, '#ffd978');
            victory.stats.forEach(([label, value], i) => {
                const y = 244 + i * 36;
                text(ctx, label, left + 28, y, 21, INK, 'sans', 'left');
                text(ctx, value, left + 372, y, 21, '#ffe29a', 'mono', 'right', 800);
            });
            if (victory.board.length) {
                panel(ctx, { x: 490, y: 208, w: 250, h: 46 + 6 * 36 }, '#ffd978');
                text(ctx, 'Best seekers', 615, 234, 20, '#ffe29a', 'sans', 'center', 800);
                victory.board.slice(0, 5).forEach((entry, i) => {
                    const y = 272 + i * 36;
                    text(ctx, `${i + 1}. ${entry.name}`, 510, y, 20, INK, 'mono', 'left');
                    text(ctx, entry.score.toLocaleString('en-US'), 722, y, 20, INK, 'mono', 'right');
                });
            }
            outlined(ctx, victory.prompt, VIEW_W / 2, VIEW_H - 40, 21, MUTED);
            return;
        }
        // Upright: one column, the run's figures over the wall of names
        drawOwl(ctx, VIEW_W / 2, 6, time, 1.1);
        outlined(ctx, 'THE LIGHT RETURNS', VIEW_W / 2, 70, 36, '#ffe29a', 'display');
        const size = last ? 30 : 21;
        const pitch = last ? 46 : 36;
        panel(ctx, { x: 180, y: 100, w: 440, h: 40 + victory.stats.length * pitch }, '#ffd978');
        victory.stats.forEach(([label, value], i) => {
            const y = 100 + 20 + pitch / 2 + i * pitch;
            text(ctx, label, 204, y, size, INK, 'sans', 'left');
            text(ctx, value, 596, y, size, '#ffe29a', 'mono', 'right', 800);
        });
        if (last) return;
        const top = 112 + 40 + victory.stats.length * pitch;
        if (victory.board.length) {
            const rows = victory.board.slice(0, 4);
            panel(ctx, { x: 210, y: top, w: 380, h: 52 + rows.length * 36 }, '#ffd978');
            text(ctx, 'Best seekers', VIEW_W / 2, top + 26, 20, '#ffe29a', 'sans', 'center', 800);
            rows.forEach((entry, i) => {
                const y = top + 64 + i * 36;
                text(ctx, `${i + 1}. ${entry.name}`, 234, y, 20, INK, 'mono', 'left');
                text(ctx, entry.score.toLocaleString('en-US'), 566, y, 20, INK, 'mono', 'right');
            });
        }
        outlined(ctx, victory.prompt, VIEW_W / 2, VIEW_H - 22, 21, MUTED);
    });
}

export interface NameRects {
    up: Rect[];
    down: Rect[];
    done: Rect;
}

export const nameRects = (): NameRects => (view.tall
    ? {
        up: [0, 1, 2].map(i => ({ x: 270 + i * 90, y: 186, w: 80, h: 80 })),
        down: [0, 1, 2].map(i => ({ x: 270 + i * 90, y: 350, w: 80, h: 80 })),
        done: { x: 300, y: 446, w: 200, h: 80 },
    }
    : {
        up: [0, 1, 2].map(i => ({ x: 280 + i * 90, y: 232, w: 60, h: 48 })),
        down: [0, 1, 2].map(i => ({ x: 280 + i * 90, y: 368, w: 60, h: 48 })),
        done: { x: 300, y: 446, w: 200, h: 54 },
    });

export function drawNameEntry(ctx: CanvasRenderingContext2D, letters: readonly string[], cursor: number, score: number): void {
    inMenuSpace(ctx, () => {
        dim(ctx, 0.84);
        outlined(ctx, 'A NAME FOR THE WALL', VIEW_W / 2, view.tall ? 96 : 110, 32, '#ffe29a', 'display');
        text(ctx, `${score.toLocaleString('en-US')} points`, VIEW_W / 2, view.tall ? 148 : 166, 24, INK, 'mono');
        const rects = nameRects();
        letters.forEach((letter, i) => {
            const on = i === cursor;
            const up = rects.up[i];
            const down = rects.down[i];
            const cx = up.x + up.w / 2;
            const top = up.y + up.h + 6;
            const bottom = down.y - 6;
            panel(ctx, { x: cx - 30, y: top, w: 60, h: bottom - top }, on ? ACCENT : '#5a6a88', on ? 'rgba(30,74,86,0.94)' : 'rgba(10,15,27,0.9)', 8);
            text(ctx, letter, cx, (top + bottom) / 2 + 2, 38, '#ffffff', 'mono', 'center', 800);
            const uy = up.y + up.h / 2;
            const dy = down.y + down.h / 2;
            fillPoly(ctx, [[cx, uy - 14], [cx + 18, uy + 10], [cx - 18, uy + 10]], on ? ACCENT : '#5a6a88');
            fillPoly(ctx, [[cx, dy + 14], [cx + 18, dy - 10], [cx - 18, dy - 10]], on ? ACCENT : '#5a6a88');
        });
        buttons(ctx, [{ label: 'Carve it' }], [rects.done], 0);
    });
}

/** Upright, the box holds a larger portrait over a Skip a thumb can hit. */
export const DIALOGUE_TALL = { top: 130, h: 290 };

/** Where the dialogue box sits: low unless that would hide Kael. */
function dialogueBox(atTop: boolean): Rect {
    if (view.tall) return { x: 16, y: atTop ? DIALOGUE_TALL.top : view.h - DIALOGUE_TALL.h - 16, w: VIEW_W - 32, h: DIALOGUE_TALL.h };
    return { x: 24, y: atTop ? 112 : VIEW_H - 214 - 14, w: VIEW_W - 48, h: 214 };
}

/** A dialogue box with a portrait; drawn low unless that would hide Kael. */
export function drawDialogue(
    ctx: CanvasRenderingContext2D,
    line: StoryEvent,
    body: string,
    visible: number,
    time: number,
    theme: Theme,
    atTop: boolean,
    prompt: string,
    skip: Rect,
): void {
    const box = dialogueBox(atTop);
    const tall = view.tall;
    const color = SPEAKER_COLOR[line.speaker];
    panel(ctx, box, color, 'rgba(6,9,18,0.94)');
    const item = line.trigger.type === 'item_pickup' ? (line.trigger.itemType as CollectibleType) : undefined;
    const size = tall ? 150 : 112;
    const frame = { x: box.x + 16, y: box.y + (tall ? 12 : 20), w: size, h: size };
    drawPortrait(ctx, line.speaker, frame.x, frame.y, frame.w, time, theme, item);
    ctx.lineWidth = 2;
    ctx.strokeStyle = rgba(color, 0.7);
    ctx.strokeRect(frame.x, frame.y, frame.w, frame.h);
    const left = frame.x + size + 18;
    text(ctx, line.title ?? SPEAKER_NAME[line.speaker], left, box.y + (tall ? 36 : 28), tall ? 30 : 25, color, 'sans', 'left', 800);
    // Pages are cut short enough for three rows of this
    paragraph(ctx, body, left, box.y + (tall ? 88 : 72), box.x + box.w - 22 - left, DIALOGUE_SIZE, INK, 'left', visible);
    text(ctx, prompt, box.x + box.w - 20, box.y + box.h - (tall ? 26 : 18), tall ? 28 : 20, MUTED, 'sans', 'right');
    buttons(ctx, [{ label: 'Skip' }], [skip], -1, lettering(23));
}

export const DIALOGUE_SIZE = 28;

export function dialogueSkip(atTop: boolean): Rect {
    const box = dialogueBox(atTop);
    return view.tall ? { x: box.x + 16, y: box.y + 172, w: 150, h: TALL_TAP } : { x: 40, y: box.y + 154, w: 112, h: 40 };
}

export const choiceRects = (): Rect[] => (view.tall ? column(3, 262, 540, 80, 10) : column(3, 278, 600, 68, 12));

export function drawChoice(ctx: CanvasRenderingContext2D, choices: readonly Choice[], selected: number, time: number): void {
    inMenuSpace(ctx, () => {
        dim(ctx, 0.76);
        const theme = themeFor(3);
        const quote = '"Take what strength I have left - do not let my failure be meaningless."';
        if (view.tall) {
            panel(ctx, { x: 118, y: 20, w: 564, h: 536 }, '#ffc58a');
            drawPortrait(ctx, 'seeker', 136, 36, 112, time, theme);
            outlined(ctx, 'The Fallen Seeker', 264, 56, 22, '#ffd2a6', 'display', 'left');
            paragraph(ctx, quote, 264, 94, 400, 20, INK);
            text(ctx, 'What does Kael do?', VIEW_W / 2, 234, 22, '#ffffff', 'sans', 'center', 800);
        } else {
            panel(ctx, { x: 70, y: 70, w: 660, h: 460 }, '#ffc58a');
            drawPortrait(ctx, 'seeker', 100, 100, 130, time, theme);
            outlined(ctx, 'The Fallen Seeker', 260, 118, 28, '#ffd2a6', 'display', 'left');
            paragraph(ctx, quote, 260, 158, 448, 24, INK);
            text(ctx, 'What does Kael do?', VIEW_W / 2, 252, 25, '#ffffff', 'sans', 'center', 800);
        }
        buttons(ctx, choices, choiceRects(), selected);
    });
}
