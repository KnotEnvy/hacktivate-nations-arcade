// Title, menus, dialogue and end screens. Pure drawing: the game passes in
// what to show and keeps the rectangles for taps.
import { VIEW_H, VIEW_W } from '../core/config';
import type { CollectibleType } from '../entities/Collectible';
import { ALL_LEVELS } from '../levels/LevelData';
import type { StoryEvent } from '../levels/StoryData';
import { LEVEL_COUNT, type LeaderboardEntry, type Progress } from '../systems/persistence';
import type { BreakdownLine } from '../systems/run';
import { drawFigure } from './figure';
import { breathingPose, KAEL, Scarf } from './hero';
import { crystalShard, fillPoly, glow, rgba } from './paint';
import { drawPortrait, SPEAKER_COLOR, SPEAKER_NAME } from './portraits';
import { drawOwl } from './props';
import { themeFor, type Theme } from './theme';
import { ACCENT, BAD, buttons, column, dim, INK, MUTED, outlined, panel, paragraph, text, type Choice, type Rect } from './ui';

export const NUMERALS = ['I', 'II', 'III', 'IV', 'V'];

const titleScarf = new Scarf();

export function drawTitle(
    ctx: CanvasRenderingContext2D,
    time: number,
    items: readonly Choice[],
    rects: readonly Rect[],
    selected: number,
    hint: string,
): void {
    const theme = themeFor(0);
    // The Owl, far off: the thing all of this is for
    drawOwl(ctx, 640, 250, time, 1.1);
    for (const [x, h, lean, hue] of [[40, 150, 0.25, theme.crystal], [96, 90, -0.1, theme.crystal2], [762, 170, -0.3, theme.crystal], [712, 80, 0.15, theme.crystal2]] as const) {
        glow(ctx, hue, x, 560 - h * 0.5, h * 0.9, 0.5);
        crystalShard(ctx, x, 590, h * 0.26, h, hue, lean);
    }
    // Kael on the lip of the cavern, looking across
    fillPoly(ctx, [[0, 470], [190, 462], [226, 478], [200, 600], [0, 600]], theme.rock);
    ctx.fillStyle = theme.rockLip;
    ctx.fillRect(0, 466, 196, 4);
    titleScarf.update(1 / 60, 156, 368, 1, 0, 0, time);
    titleScarf.draw(ctx, 0, 0);
    ctx.save();
    ctx.translate(152, 466);
    ctx.scale(2.6, 2.6);
    drawFigure(ctx, breathingPose(time), KAEL, { head: 'hair', sheathed: '#9fd4e8' }, time);
    ctx.restore();
    glow(ctx, '#ffd9a0', 170, 390, 150, 0.22);

    glow(ctx, theme.crystal, VIEW_W / 2, 112, 250, 0.22 + Math.sin(time * 1.4) * 0.03);
    outlined(ctx, 'CRYSTAL', VIEW_W / 2, 78, 58, '#eaffff', 'display');
    outlined(ctx, 'CAVERNS', VIEW_W / 2, 140, 58, '#9ff6ec', 'display');
    outlined(ctx, 'Seek the light. Face the shadow.', VIEW_W / 2, 194, 21, '#cfe0f5');

    buttons(ctx, items, rects, selected);
    outlined(ctx, hint, VIEW_W / 2, VIEW_H - 24, 20, MUTED);
}

export const titleRects = (count: number): Rect[] => column(count, 236, 300, 52, 12, 280);

export const levelRects = (): Rect[] => column(LEVEL_COUNT, 100, 560, 74, 12);

export function drawLevelSelect(ctx: CanvasRenderingContext2D, progress: Progress, selected: number, back: Rect): void {
    dim(ctx, 0.55);
    outlined(ctx, 'CHOOSE A CHAMBER', VIEW_W / 2, 56, 34, '#eaffff', 'display');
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
}

export const BACK_RECT: Rect = { x: 310, y: 538, w: 180, h: 48 };

export const pauseRects = (): Rect[] => column(3, 214, 320);

export function drawPause(ctx: CanvasRenderingContext2D, selected: number, rects: readonly Rect[], chamber: string): void {
    dim(ctx, 0.66);
    panel(ctx, { x: 200, y: 118, w: 400, h: 316 });
    outlined(ctx, 'HALT', VIEW_W / 2, 156, 34, '#eaffff', 'display');
    text(ctx, chamber, VIEW_W / 2, 190, 18, MUTED);
    buttons(ctx, [{ label: 'Resume' }, { label: 'Restart Chamber' }, { label: 'End Run' }], rects, selected);
}

export const CHAMBER_CARD_SECONDS = 2;

/** The chamber's name on a band clear of Kael; the chamber plays on behind it. */
export function drawChamberCard(ctx: CanvasRenderingContext2D, level: number, left: number, low: boolean): void {
    const fade = Math.max(0, Math.min(1, (CHAMBER_CARD_SECONDS - left) * 4 + 0.25, left * 3));
    const top = low ? VIEW_H - 190 : 108;
    ctx.globalAlpha = fade;
    ctx.fillStyle = 'rgba(4,6,12,0.66)';
    ctx.fillRect(0, top, VIEW_W, 124);
    const theme = themeFor(level);
    glow(ctx, theme.crystal, VIEW_W / 2, top + 56, 190, 0.3);
    outlined(ctx, `CHAMBER ${NUMERALS[level]}`, VIEW_W / 2, top + 22, 22, theme.crystal, 'display');
    outlined(ctx, ALL_LEVELS[level].name, VIEW_W / 2, top + 58, 34, '#ffffff', 'display');
    for (let i = 0; i < LEVEL_COUNT; i++) {
        const x = VIEW_W / 2 + (i - 2) * 34;
        crystalShard(ctx, x, top + 112, 9, i === level ? 26 : 17, i <= level ? theme.crystal : '#46506a');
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

export const fallRects = (): Rect[] => column(2, 372, 400, 58, 14);

export function drawFall(ctx: CanvasRenderingContext2D, view: FallView, age: number): void {
    dim(ctx, Math.min(0.86, age * 1.6), '10,3,9');
    ctx.globalAlpha = Math.min(1, age * 2);
    glow(ctx, '#7b2cff', VIEW_W / 2, 150, 230, 0.3);
    outlined(ctx, view.title, VIEW_W / 2, 132, 42, BAD, 'display');
    text(ctx, view.reason, VIEW_W / 2, 184, 22, INK);
    if (view.epilogue) paragraph(ctx, view.epilogue, VIEW_W / 2, 236, 560, 20, '#c9b8e8', 'center');
    text(ctx, `Score ${view.score.toLocaleString('en-US')}`, VIEW_W / 2, 326, 24, '#ffffff', 'mono', 'center', 800);
    buttons(ctx, view.items, view.rects, view.selected);
    ctx.globalAlpha = 1;
}

export interface VictoryView {
    stats: Array<[string, string]>;
    board: readonly LeaderboardEntry[];
    prompt: string;
}

export function drawVictory(ctx: CanvasRenderingContext2D, view: VictoryView, time: number): void {
    dim(ctx, 0.7, '10,8,2');
    drawOwl(ctx, VIEW_W / 2, 92, time, 1.4);
    outlined(ctx, 'THE LIGHT RETURNS', VIEW_W / 2, 172, 36, '#ffe29a', 'display');
    const left = view.board.length ? 70 : 200;
    panel(ctx, { x: left, y: 208, w: 400, h: 46 + view.stats.length * 36 }, '#ffd978');
    view.stats.forEach(([label, value], i) => {
        const y = 244 + i * 36;
        text(ctx, label, left + 28, y, 21, INK, 'sans', 'left');
        text(ctx, value, left + 372, y, 21, '#ffe29a', 'mono', 'right', 800);
    });
    if (view.board.length) {
        panel(ctx, { x: 490, y: 208, w: 250, h: 46 + 6 * 36 }, '#ffd978');
        text(ctx, 'Best seekers', 615, 234, 20, '#ffe29a', 'sans', 'center', 800);
        view.board.slice(0, 5).forEach((entry, i) => {
            const y = 272 + i * 36;
            text(ctx, `${i + 1}. ${entry.name}`, 510, y, 20, INK, 'mono', 'left');
            text(ctx, entry.score.toLocaleString('en-US'), 722, y, 20, INK, 'mono', 'right');
        });
    }
    outlined(ctx, view.prompt, VIEW_W / 2, VIEW_H - 40, 21, MUTED);
}

export interface NameRects {
    up: Rect[];
    down: Rect[];
    done: Rect;
}

export const nameRects = (): NameRects => ({
    up: [0, 1, 2].map(i => ({ x: 280 + i * 90, y: 232, w: 60, h: 48 })),
    down: [0, 1, 2].map(i => ({ x: 280 + i * 90, y: 368, w: 60, h: 48 })),
    done: { x: 300, y: 446, w: 200, h: 54 },
});

export function drawNameEntry(ctx: CanvasRenderingContext2D, letters: readonly string[], cursor: number, score: number): void {
    dim(ctx, 0.84);
    outlined(ctx, 'A NAME FOR THE WALL', VIEW_W / 2, 110, 32, '#ffe29a', 'display');
    text(ctx, `${score.toLocaleString('en-US')} points`, VIEW_W / 2, 166, 24, INK, 'mono');
    const rects = nameRects();
    letters.forEach((letter, i) => {
        const on = i === cursor;
        const up = rects.up[i];
        const down = rects.down[i];
        panel(ctx, { x: up.x, y: 290, w: 60, h: 68 }, on ? ACCENT : '#5a6a88', on ? 'rgba(30,74,86,0.94)' : 'rgba(10,15,27,0.9)', 8);
        text(ctx, letter, up.x + 30, 326, 38, '#ffffff', 'mono', 'center', 800);
        fillPoly(ctx, [[up.x + 30, up.y + 10], [up.x + 48, up.y + 34], [up.x + 12, up.y + 34]], on ? ACCENT : '#5a6a88');
        fillPoly(ctx, [[down.x + 30, down.y + 38], [down.x + 48, down.y + 14], [down.x + 12, down.y + 14]], on ? ACCENT : '#5a6a88');
    });
    buttons(ctx, [{ label: 'Carve it' }], [rects.done], 0);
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
    const box = { x: 24, y: dialogueTop(atTop), w: VIEW_W - 48, h: DIALOGUE_H };
    const color = SPEAKER_COLOR[line.speaker];
    panel(ctx, box, color, 'rgba(6,9,18,0.94)');
    const item = line.trigger.type === 'item_pickup' ? (line.trigger.itemType as CollectibleType) : undefined;
    const frame = { x: box.x + 16, y: box.y + 20, w: 112, h: 112 };
    drawPortrait(ctx, line.speaker, frame.x, frame.y, frame.w, time, theme, item);
    ctx.lineWidth = 2;
    ctx.strokeStyle = rgba(color, 0.7);
    ctx.strokeRect(frame.x, frame.y, frame.w, frame.h);
    text(ctx, line.title ?? SPEAKER_NAME[line.speaker], box.x + 146, box.y + 28, 25, color, 'sans', 'left', 800);
    // Pages are cut short enough for three rows of this
    paragraph(ctx, body, box.x + 146, box.y + 72, box.w - 168, DIALOGUE_SIZE, INK, 'left', visible);
    text(ctx, prompt, box.x + box.w - 20, box.y + box.h - 18, 20, MUTED, 'sans', 'right');
    buttons(ctx, [{ label: 'Skip' }], [skip], -1);
}

const DIALOGUE_H = 214;
export const DIALOGUE_SIZE = 28;
const dialogueTop = (atTop: boolean): number => (atTop ? 112 : VIEW_H - DIALOGUE_H - 14);

export const dialogueSkip = (atTop: boolean): Rect => ({ x: 40, y: dialogueTop(atTop) + 154, w: 112, h: 40 });

export const choiceRects = (): Rect[] => column(3, 278, 600, 68, 12);

export function drawChoice(ctx: CanvasRenderingContext2D, choices: readonly Choice[], selected: number, time: number): void {
    dim(ctx, 0.76);
    const theme = themeFor(3);
    panel(ctx, { x: 70, y: 70, w: 660, h: 460 }, '#ffc58a');
    drawPortrait(ctx, 'seeker', 100, 100, 130, time, theme);
    outlined(ctx, 'The Fallen Seeker', 260, 118, 28, '#ffd2a6', 'display', 'left');
    paragraph(ctx, '"Take what strength I have left - do not let my failure be meaningless."', 260, 158, 448, 24, INK);
    text(ctx, 'What does Kael do?', VIEW_W / 2, 252, 25, '#ffffff', 'sans', 'center', 800);
    buttons(ctx, choices, choiceRects(), selected);
}
