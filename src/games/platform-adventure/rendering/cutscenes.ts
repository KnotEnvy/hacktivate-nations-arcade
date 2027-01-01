// The story's set scenes: the tower, the abbey, the pedestal and the palace.
import { VIEW_H, VIEW_W } from '../core/config';
import type { CutsceneLine } from '../levels/StoryData';
import { drawFigure, type Palette } from './figure';
import { breathingPose, KAEL } from './hero';
import { crystalShard, disc, fillPoly, glow, rgba, stroke } from './paint';
import { drawPortrait, SPEAKER_COLOR } from './portraits';
import { drawOwl } from './props';
import { DIALOGUE_SIZE } from './screens';
import { themeFor } from './theme';
import { buttons, INK, MUTED, outlined, panel, paragraph, text, type Rect } from './ui';

const KORRIN: Palette = {
    outline: '#0a0710', skin: '#d9ac8c', hair: '#e8e6ef', tunic: '#5a4670', tunicShade: '#3d3050',
    legs: '#2e2540', boots: '#241c30', trim: '#c9b88a', eye: '#1e1420',
};

export const CUT_SKIP: Rect = { x: VIEW_W - 164, y: 16, w: 146, h: 46 };

function person(ctx: CanvasRenderingContext2D, x: number, y: number, facing: number, who: 'kael' | 'korrin', time: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(facing * 3.1, 3.1);
    if (who === 'korrin') {
        drawFigure(ctx, { ...breathingPose(time), lean: 0.14, armFront: [0.7, 0.9] }, KORRIN, { head: 'bare', bulk: 1.08, tatters: '#3d3050' }, time);
        fillPoly(ctx, [[2, -43], [9, -42], [7, -31], [4, -34], [2, -30]], '#e8e6ef');
    } else {
        drawFigure(ctx, breathingPose(time + 1), KAEL, { head: 'hair', sheathed: '#9fd4e8' }, time);
        fillPoly(ctx, [[-5, -40], [6, -40], [5, -35], [-4, -35]], '#f3e6c4');
    }
    ctx.restore();
}

function candle(ctx: CanvasRenderingContext2D, x: number, y: number, time: number): void {
    const f = Math.sin(time * 13 + x) * 1.4;
    ctx.fillStyle = '#d8c9a6';
    ctx.fillRect(x - 3, y - 18, 6, 18);
    glow(ctx, '#ffb454', x, y - 24, 90 + f * 3, 0.45);
    fillPoly(ctx, [[x - 4, y - 21], [x + f, y - 34], [x + 4, y - 21], [x, y - 18]], '#ffd98a');
}

function backdrop(ctx: CanvasRenderingContext2D, scene: CutsceneLine['scene'], time: number): void {
    const fill = (color: string): void => {
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    };
    const floor = 392;
    switch (scene) {
        case 'tower': {
            fill('#140f1c');
            for (let y = 40; y < floor; y += 46) {
                for (let x = ((y / 46) % 2) * 40 - 40; x < VIEW_W; x += 80) {
                    ctx.fillStyle = 'rgba(255,255,255,0.025)';
                    ctx.fillRect(x + 2, y + 2, 76, 42);
                }
            }
            // A narrow window and the night outside it
            fillPoly(ctx, [[370, 250], [370, 100], [400, 66], [430, 100], [430, 250]], '#1d3052');
            for (let i = 0; i < 9; i++) disc(ctx, 378 + ((i * 23) % 46), 96 + ((i * 41) % 140), 1.4, '#dbe8ff');
            stroke(ctx, [[400, 70], [400, 250]], '#0a0812', 5);
            fillFloor(ctx, floor, '#0e0a14');
            fillPoly(ctx, [[300, 342], [500, 342], [520, 356], [280, 356]], '#5a3c28');
            ctx.fillStyle = '#3a2618';
            ctx.fillRect(306, 356, 12, 40);
            ctx.fillRect(482, 356, 12, 40);
            fillPoly(ctx, [[330, 341], [440, 337], [452, 344], [322, 346]], '#e2d2aa');
            stroke(ctx, [[342, 343], [366, 340], [384, 344], [412, 339], [430, 343]], '#8a4a3a', 1.6);
            candle(ctx, 468, 342, time);
            person(ctx, 232, floor, 1, 'korrin', time);
            person(ctx, 566, floor, -1, 'kael', time);
            break;
        }
        case 'abbey': {
            fill('#0b1526');
            glow(ctx, '#bcd4ff', 610, 110, 160, 0.5);
            disc(ctx, 610, 110, 38, '#dfe9ff');
            for (const [x, h] of [[90, 260], [250, 310], [470, 280], [680, 230]] as const) {
                ctx.fillStyle = '#060c17';
                ctx.fillRect(x - 46, floor - h, 24, h);
                ctx.fillRect(x + 22, floor - h * 0.8, 24, h * 0.8);
                ctx.beginPath();
                ctx.arc(x, floor - h, 34, Math.PI, Math.PI * 1.75);
                ctx.lineWidth = 22;
                ctx.strokeStyle = '#060c17';
                ctx.stroke();
            }
            fillFloor(ctx, floor, '#050a12');
            person(ctx, 270, floor, 1, 'korrin', time);
            person(ctx, 524, floor, -1, 'kael', time);
            break;
        }
        case 'title': {
            const theme = themeFor(4);
            fill(theme.skyTop);
            glow(ctx, theme.crystal, VIEW_W / 2, 250, 320, 0.45);
            for (let i = 0; i < 9; i++) crystalShard(ctx, 80 + i * 80, 420 + (i % 2) * 14, 24, 60 + ((i * 53) % 90), i % 3 ? theme.crystal : theme.crystal2, (i - 4) * 0.07);
            outlined(ctx, 'CRYSTAL CAVERNS', VIEW_W / 2, 176, 52, '#eaffff', 'display');
            break;
        }
        case 'pedestal': {
            fill('#0c0a22');
            glow(ctx, '#ffd978', VIEW_W / 2, 220, 330, 0.55);
            fillFloor(ctx, floor, '#14122e');
            fillPoly(ctx, [[350, floor], [366, 280], [434, 280], [450, floor]], '#2b2b52');
            ctx.fillStyle = '#8a8fd0';
            ctx.fillRect(356, 276, 88, 6);
            drawOwl(ctx, VIEW_W / 2, 230, time, 2.4);
            person(ctx, 232, floor, 1, 'kael', time);
            break;
        }
        case 'palace': {
            fill('#3a2408');
            glow(ctx, '#ffd978', VIEW_W / 2, 130, 420, 0.6);
            for (const x of [70, 200, 600, 730]) {
                ctx.fillStyle = '#21140a';
                ctx.fillRect(x - 24, 40, 48, floor - 40);
                ctx.fillStyle = 'rgba(255,217,120,0.35)';
                ctx.fillRect(x - 24, 40, 6, floor - 40);
            }
            fillFloor(ctx, floor, '#241608');
            drawOwl(ctx, VIEW_W / 2, 140, time, 2);
            person(ctx, 280, floor, 1, 'korrin', time);
            person(ctx, 520, floor, -1, 'kael', time);
            break;
        }
        case 'epilogue': {
            fill('#160f08');
            glow(ctx, '#ffd978', VIEW_W / 2, 220, 280, 0.6);
            drawOwl(ctx, VIEW_W / 2, 230, time, 3);
            for (let i = 0; i < 40; i++) {
                const rise = (time * 16 + i * 37) % 420;
                disc(ctx, 60 + ((i * 131) % 690), 420 - rise, 1.6, rgba('#ffe7a8', 0.7));
            }
            break;
        }
        case 'dark': {
            fill('#05040a');
            drawOwl(ctx, VIEW_W / 2, 220, time, 1.6);
            break;
        }
    }
}

function fillFloor(ctx: CanvasRenderingContext2D, y: number, color: string): void {
    ctx.fillStyle = color;
    ctx.fillRect(0, y, VIEW_W, VIEW_H - y);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, y, VIEW_W, 3);
}

export function drawCutscene(
    ctx: CanvasRenderingContext2D,
    line: CutsceneLine,
    visible: number,
    age: number,
    time: number,
    prompt: string,
): void {
    backdrop(ctx, line.scene, time);
    // Each new scene arrives out of black
    if (age < 0.6) {
        ctx.fillStyle = `rgba(3,3,7,${1 - age / 0.6})`;
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    const color = SPEAKER_COLOR[line.speaker];
    const box = { x: 24, y: 400, w: VIEW_W - 48, h: 188 };
    panel(ctx, box, color, 'rgba(5,7,14,0.93)');
    if (line.speaker === 'narrator') {
        paragraph(ctx, line.text, VIEW_W / 2, box.y + 48, box.w - 80, DIALOGUE_SIZE, INK, 'center', visible);
    } else {
        drawPortrait(ctx, line.speaker, box.x + 16, box.y + 22, 112, time, themeFor(0));
        text(ctx, line.name ?? '', box.x + 148, box.y + 28, 25, color, 'sans', 'left', 800);
        paragraph(ctx, line.text, box.x + 148, box.y + 70, box.w - 166, DIALOGUE_SIZE, INK, 'left', visible);
    }
    text(ctx, prompt, box.x + box.w - 20, box.y + box.h - 14, 20, MUTED, 'sans', 'right');
    buttons(ctx, [{ label: 'Skip' }], [CUT_SKIP], -1);
}
