// The story's set scenes: the tower, the abbey, the pedestal and the palace.
import { VIEW_H, VIEW_W } from '../core/config';
import { createRng } from '@/games/shared/fx/juice';
import type { CutsceneLine } from '../levels/StoryData';
import { drawFigure, type Palette } from './figure';
import { breathingPose, KAEL, KAEL_GEAR } from './hero';
import { crystalShard, disc, fillPoly, glow, rgba, stroke } from './paint';
import { drawPortrait, SPEAKER_COLOR } from './portraits';
import { drawOwl } from './props';
import { DIALOGUE_SIZE } from './screens';
import { themeFor } from './theme';
import { buttons, INK, MUTED, outlined, panel, paragraph, text, type Rect } from './ui';
import { lettering, TALL_TAP, view } from './view';

const KORRIN: Palette = {
    outline: '#0a0710', skin: '#d9ac8c', hair: '#e8e6ef', tunic: '#5a4670', tunicShade: '#3d3050',
    legs: '#2e2540', boots: '#241c30', trim: '#c9b88a', eye: '#1e1420',
};

/** The story's box: low on the screen, under the people it is about. */
function cutBox(): Rect {
    return view.tall ? { x: 16, y: view.h - 310 - 16, w: VIEW_W - 32, h: 310 } : { x: 24, y: 400, w: VIEW_W - 48, h: 188 };
}

/** Drawn for those who want out; any press leaves the story. */
export function cutSkip(): Rect {
    const box = cutBox();
    return view.tall ? { x: box.x + 16, y: box.y + 188, w: 150, h: TALL_TAP } : { x: VIEW_W - 164, y: 16, w: 146, h: 46 };
}

/**
 * Sets are painted on 800 wide with the floor at 392. Upright, the floor
 * drops to just above the box and the set is drawn larger about it.
 */
interface Set {
    /** Where the floor is on the canvas, and how much larger the set is drawn. */
    floor: number;
    k: number;
    /** The canvas's top and bottom edges, in the set's own units. */
    top: number;
    bottom: number;
}

const FLOOR = 392;

function setFor(): Set {
    if (!view.tall) return { floor: FLOOR, k: 1, top: 0, bottom: VIEW_H };
    const floor = cutBox().y - 6;
    const k = Math.min(1.7, Math.max(1, floor / FLOOR));
    return { floor, k, top: FLOOR - floor / k, bottom: FLOOR + (view.h - floor) / k };
}

type Who = 'kael' | 'korrin';

function person(ctx: CanvasRenderingContext2D, x: number, facing: number, who: Who, time: number, rim: string): void {
    // Each stands on a shadow, so they are in the room and not on it
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(x, FLOOR + 1, 46, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(x, FLOOR);
    ctx.scale(facing * 3.1, 3.1);
    if (who === 'korrin') {
        drawFigure(ctx, { ...breathingPose(time), lean: 0.13, nod: 0.06, armFront: [0.62, 1.05], armBack: [-0.05, 0.3] }, KORRIN,
            { head: 'bare', bulk: 1.08, robe: KORRIN.tunic, beard: KORRIN.hair, staff: '#7a5a3c', rim }, time);
    } else {
        drawFigure(ctx, breathingPose(time + 1), KAEL, { ...KAEL_GEAR, sheathed: '#9fd4e8', rim }, time);
    }
    ctx.restore();
}

function candle(ctx: CanvasRenderingContext2D, x: number, y: number, time: number): void {
    const f = Math.sin(time * 13 + x) * 1.4;
    // A brass saucer, the wax, the flame
    fillPoly(ctx, [[x - 9, y], [x + 9, y], [x + 6, y - 3], [x - 6, y - 3]], '#b08a3e');
    ctx.fillStyle = '#e6dcc0';
    ctx.fillRect(x - 3, y - 19, 6, 16);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(x + 1, y - 19, 2, 16);
    glow(ctx, '#ffb454', x, y - 26, 96 + f * 3, 0.5);
    fillPoly(ctx, [[x - 4, y - 21], [x + f * 0.7, y - 36], [x + 4, y - 21], [x, y - 18]], '#ffc865');
    fillPoly(ctx, [[x - 2, y - 21], [x + f * 0.4, y - 30], [x + 2, y - 21], [x, y - 19]], '#fff3cf');
}

const BOOKS = ['#7a2f2f', '#2f5a7a', '#3d6b45', '#8a6a2a', '#5a3a6e', '#8c7a5a', '#a0522d'];

/** A case of books from the floor up to `top`. */
function shelf(ctx: CanvasRenderingContext2D, x: number, w: number, top: number, seed: number): void {
    const rng = createRng(seed);
    ctx.fillStyle = '#1c110c';
    ctx.fillRect(x - 6, top - 6, w + 12, FLOOR - top + 6);
    ctx.fillStyle = '#0d0807';
    ctx.fillRect(x, top, w, FLOOR - top);
    for (let y = FLOOR - 8; y > top + 30; y -= 48) {
        let bx = x + 3;
        while (bx < x + w - 8) {
            const bw = 6 + rng() * 6;
            const bh = 24 + rng() * 13;
            if (rng() < 0.12) {
                bx += bw;
                continue;
            }
            ctx.fillStyle = BOOKS[Math.floor(rng() * BOOKS.length)];
            ctx.fillRect(bx, y - bh, bw - 1, bh);
            ctx.fillStyle = 'rgba(255,225,170,0.22)';
            ctx.fillRect(bx + 1, y - bh + 4, bw - 3, 2);
            ctx.fillStyle = 'rgba(0,0,0,0.3)';
            ctx.fillRect(bx + bw - 3, y - bh, 2, bh);
            bx += bw;
        }
        ctx.fillStyle = '#3a2416';
        ctx.fillRect(x - 2, y, w + 4, 6);
        ctx.fillStyle = 'rgba(255,210,150,0.16)';
        ctx.fillRect(x - 2, y, w + 4, 1.5);
    }
}

/** Dark falling in from the sides and from above. */
function vignette(ctx: CanvasRenderingContext2D, s: Set, tint: string, side = 0.7): void {
    for (const [from, to] of [[0, 230], [VIEW_W, VIEW_W - 230]] as const) {
        const g = ctx.createLinearGradient(from, 0, to, 0);
        g.addColorStop(0, `rgba(${tint},${side})`);
        g.addColorStop(1, `rgba(${tint},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(Math.min(from, to), s.top, 230, s.bottom - s.top);
    }
    const g = ctx.createLinearGradient(0, s.top, 0, s.top + 200);
    g.addColorStop(0, `rgba(${tint},0.75)`);
    g.addColorStop(1, `rgba(${tint},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, s.top, VIEW_W, 200);
}

function fillFloor(ctx: CanvasRenderingContext2D, s: Set, color: string, edge = 'rgba(255,255,255,0.08)'): void {
    ctx.fillStyle = color;
    ctx.fillRect(0, FLOOR, VIEW_W, s.bottom - FLOOR);
    ctx.fillStyle = edge;
    ctx.fillRect(0, FLOOR, VIEW_W, 3);
}

/** Korrin's study at the top of the palace tower: rain on the glass, maps on the table. */
function tower(ctx: CanvasRenderingContext2D, s: Set, time: number): void {
    ctx.fillStyle = '#1b1524';
    ctx.fillRect(0, s.top, VIEW_W, FLOOR - s.top);
    // Courses of stone, no two blocks quite alike
    const rng = createRng(77);
    for (let y = FLOOR - 46, row = 0; y > s.top - 46; y -= 46, row++) {
        for (let x = (row % 2) * 40 - 40; x < VIEW_W; x += 80) {
            const shade = rng();
            ctx.fillStyle = shade < 0.34 ? 'rgba(255,226,190,0.055)' : shade < 0.67 ? 'rgba(255,226,190,0.025)' : 'rgba(0,0,0,0.16)';
            ctx.fillRect(x + 2, y + 2, 76, 42);
            ctx.fillStyle = 'rgba(255,232,200,0.05)';
            ctx.fillRect(x + 2, y + 2, 76, 2);
        }
    }
    // Candlelight pools on the wall behind the table
    glow(ctx, '#ff9a3c', 470, 300, 460, 0.26);

    // Rafters, and a lantern hung from them on either side of the window
    const apex = Math.max(-96, Math.min(38, s.top + 66));
    ctx.fillStyle = '#1d120c';
    ctx.fillRect(0, s.top, VIEW_W, 22);
    ctx.fillStyle = 'rgba(255,200,140,0.12)';
    ctx.fillRect(0, s.top + 20, VIEW_W, 2);
    for (const x of [300, 500]) {
        const y = apex + 40;
        stroke(ctx, [[x, s.top + 22], [x, y - 15]], '#0c0912', 2);
        glow(ctx, '#ffb454', x, y, 120, 0.4);
        fillPoly(ctx, [[x - 4, y - 15], [x + 4, y - 15], [x + 9, y - 8], [x + 8, y + 10], [x - 8, y + 10], [x - 9, y - 8]], '#0c0912');
        fillPoly(ctx, [[x - 6, y - 7], [x + 6, y - 7], [x + 5, y + 7], [x - 5, y + 7]], '#ffc865');
        fillPoly(ctx, [[x - 2, y - 4], [x + 2, y - 4], [x + 2, y + 5], [x - 2, y + 5]], '#fff3cf');
        stroke(ctx, [[x, y - 7], [x, y + 7]], '#0c0912', 1.2);
    }

    // The window: a deep arch, night and rain beyond it. Upright, it is taller
    fillPoly(ctx, [[346, 264], [346, apex + 60], [400, apex], [454, apex + 60], [454, 264]], '#0c0912');
    fillPoly(ctx, [[354, 256], [354, apex + 64], [400, apex + 12], [446, apex + 64], [446, 256]], '#3a3046');
    const sky = ctx.createLinearGradient(0, apex + 22, 0, 250);
    sky.addColorStop(0, '#0d1830');
    sky.addColorStop(1, '#2c4a78');
    const pane: Array<[number, number]> = [[366, 250], [366, apex + 70], [400, apex + 30], [434, apex + 70], [434, 250]];
    fillPoly(ctx, pane, '#14233f');
    ctx.save();
    ctx.beginPath();
    pane.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = sky;
    ctx.fillRect(360, apex + 20, 80, 236 - apex);
    glow(ctx, '#cfe0ff', 418, apex + 74, 46, 0.55);
    disc(ctx, 418, apex + 74, 10, '#e9f0ff');
    disc(ctx, 423, apex + 71, 9, '#1a2b4c');
    // The city's roofs, far below
    fillPoly(ctx, [[360, 256], [360, 226], [374, 212], [384, 226], [392, 204], [398, 186], [404, 204], [414, 228], [426, 216], [440, 232], [440, 256]], '#0a1222');
    disc(ctx, 380, 232, 1.3, '#ffcf7a');
    disc(ctx, 398, 214, 1.3, '#ffcf7a');
    disc(ctx, 422, 236, 1.3, '#ffcf7a');
    // Rain streaks the glass
    for (let i = 0; i < 14; i++) {
        const fall = (time * (150 + (i % 4) * 30) + i * 53) % (248 - apex);
        const x = 364 + ((i * 29) % 72);
        stroke(ctx, [[x, apex + 18 + fall], [x - 3, apex + 32 + fall]], 'rgba(190,215,255,0.5)', 1.1);
    }
    ctx.restore();
    stroke(ctx, [[400, apex + 32], [400, 250]], '#0c0912', 4);
    for (let y = 202; y > apex + 76; y -= 52) stroke(ctx, [[366, y], [434, y]], '#0c0912', 3);
    fillPoly(ctx, [[340, 256], [460, 256], [466, 268], [334, 268]], '#4a3e58');
    ctx.fillStyle = 'rgba(255,220,170,0.2)';
    ctx.fillRect(340, 256, 120, 2);
    // Moonlight falls through it across the floor
    fillPoly(ctx, [[366, apex + 70], [434, apex + 70], [590, FLOOR], [410, FLOOR]], 'rgba(150,190,255,0.045)');

    shelf(ctx, 58, 112, 96, 5);
    shelf(ctx, 648, 112, 132, 9);
    // A map pinned to the wall, and a chart beside the window
    fillPoly(ctx, [[252, 118], [334, 114], [338, 180], [256, 186]], '#cdbb8e');
    stroke(ctx, [[264, 136], [284, 144], [296, 164], [318, 158], [326, 170]], '#8a4a3a', 1.6);
    stroke(ctx, [[268, 166], [288, 156]], 'rgba(60,40,30,0.6)', 1.2);
    disc(ctx, 326, 170, 2.6, '#b8332e');
    disc(ctx, 256, 120, 2, '#d8c9a6');
    disc(ctx, 334, 116, 2, '#d8c9a6');
    fillPoly(ctx, [[492, 158], [560, 160], [558, 226], [490, 222]], '#b9a77c');
    ctx.beginPath();
    ctx.arc(525, 192, 22, 0, Math.PI * 2);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = 'rgba(70,50,36,0.75)';
    ctx.stroke();
    stroke(ctx, [[503, 192], [547, 192]], 'rgba(70,50,36,0.6)', 1);
    stroke(ctx, [[525, 170], [525, 214]], 'rgba(70,50,36,0.6)', 1);

    fillFloor(ctx, s, '#17100d', 'rgba(255,200,140,0.16)');
    for (let i = 0; i < 12; i++) {
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(i * 70 + 12, FLOOR + 3, 2, s.bottom - FLOOR);
    }

    // The table, and everything Korrin has found
    ctx.fillStyle = '#2c1c12';
    ctx.fillRect(304, 352, 12, 40);
    ctx.fillRect(484, 352, 12, 40);
    ctx.fillRect(312, 372, 176, 5);
    fillPoly(ctx, [[292, 338], [508, 338], [522, 350], [278, 350]], '#6e4a30');
    fillPoly(ctx, [[278, 350], [522, 350], [520, 358], [280, 358]], '#452c1c');
    ctx.fillStyle = 'rgba(255,205,140,0.28)';
    ctx.fillRect(292, 338, 216, 1.5);
    fillPoly(ctx, [[324, 337], [440, 333], [452, 342], [316, 345]], '#e6d6ae');
    fillPoly(ctx, [[440, 333], [452, 342], [446, 344], [436, 336]], '#c2b084');
    stroke(ctx, [[336, 341], [362, 338], [382, 342], [410, 337], [430, 340]], '#8a4a3a', 1.6);
    disc(ctx, 430, 340, 2.4, '#b8332e');
    // Books, an inkwell and a quill
    ctx.fillStyle = '#5a3a6e';
    ctx.fillRect(296, 329, 26, 5);
    ctx.fillStyle = '#7a2f2f';
    ctx.fillRect(298, 324, 22, 5);
    ctx.fillStyle = '#14101a';
    ctx.fillRect(496, 329, 8, 9);
    stroke(ctx, [[500, 330], [512, 306]], '#e8e2d0', 1.8);
    candle(ctx, 468, 338, time);

    person(ctx, 226, 1, 'korrin', time, '#ffc27a');
    person(ctx, 572, -1, 'kael', time, '#ffc27a');
    vignette(ctx, s, '8,5,10');
}

/** Thornhold Abbey: a fallen floor, and stairs going down into blue light. */
function abbey(ctx: CanvasRenderingContext2D, s: Set, time: number): void {
    const sky = ctx.createLinearGradient(0, s.top, 0, FLOOR);
    sky.addColorStop(0, '#060c1a');
    sky.addColorStop(0.7, '#13284a');
    sky.addColorStop(1, '#24406a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, s.top, VIEW_W, FLOOR - s.top);
    const rng = createRng(31);
    for (let i = 0; i < 70; i++) {
        const x = rng() * VIEW_W;
        const y = s.top + rng() * (300 - s.top);
        const size = 0.7 + rng() * 1.1;
        const blink = 0.55 + 0.45 * Math.sin(time * (0.6 + rng() * 1.4) + i);
        disc(ctx, x, y, size, rgba('#dbe8ff', 0.35 + blink * 0.5));
    }
    // The moon, and cloud drawn thin across it. Upright, it rides higher
    const moon = 96 + Math.max(-150, s.top * 0.7);
    glow(ctx, '#bcd4ff', 548, moon, 210, 0.5);
    disc(ctx, 548, moon, 34, '#e6eeff');
    disc(ctx, 537, moon - 8, 6, 'rgba(150,170,210,0.45)');
    disc(ctx, 558, moon + 10, 8, 'rgba(150,170,210,0.35)');
    disc(ctx, 552, moon - 14, 3.5, 'rgba(150,170,210,0.4)');
    for (const [x, y, w] of [[470, moon + 22, 190], [250, moon + 74, 240], [600, moon - 32, 150]] as const) {
        ctx.fillStyle = 'rgba(120,150,200,0.13)';
        ctx.beginPath();
        ctx.ellipse(x, y, w / 2, 7, 0, 0, Math.PI * 2);
        ctx.fill();
    }
    // Upright there is more sky: cloud lies across it in long bands
    for (let y = moon - 120, i = 0; y > s.top + 30; y -= 86, i++) {
        ctx.fillStyle = 'rgba(120,150,200,0.1)';
        ctx.beginPath();
        ctx.ellipse(i % 2 ? 290 : 520, y, 150 + (i % 3) * 40, 6, 0, 0, Math.PI * 2);
        ctx.fill();
    }
    // Hills, and what is left of the village on them
    fillPoly(ctx, [[0, FLOOR], [0, 300], [90, 270], [190, 296], [300, 262], [420, 300], [540, 278], [660, 306], [800, 268], [800, FLOOR]], '#0d1a30');
    for (const [x, h] of [[120, 26], [148, 18], [334, 30], [690, 22], [716, 34]] as const) {
        ctx.fillStyle = '#0a1426';
        ctx.fillRect(x, 300 - h - (x % 40), 14, h + 20);
    }

    // The abbey's arches: moonlit on the side the moon is on
    const stone = '#070d19';
    const lit = 'rgba(160,190,240,0.42)';
    const column = (x: number, top: number, w: number): void => {
        ctx.fillStyle = stone;
        ctx.fillRect(x - w / 2, top, w, FLOOR - top);
        ctx.fillRect(x - w / 2 - 5, top - 8, w + 10, 10);
        ctx.fillRect(x - w / 2 - 5, FLOOR - 12, w + 10, 12);
        ctx.fillStyle = lit;
        ctx.fillRect(x + w / 2 - 3, top + 2, 3, FLOOR - top - 14);
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        for (let y = top + 30; y < FLOOR - 14; y += 34) ctx.fillRect(x - w / 2, y, w, 1.5);
    };
    const span = (x1: number, x2: number, spring: number, broken: number): void => {
        const mid = (x1 + x2) / 2;
        const r = (x2 - x1) / 2;
        // A pointed arch, from its left springing as far as it still stands
        ctx.lineWidth = 20;
        ctx.strokeStyle = stone;
        ctx.beginPath();
        ctx.arc(mid + r * 0.45, spring, r * 1.45, Math.PI, Math.PI + 1.02 * broken);
        ctx.stroke();
        if (broken >= 1) {
            ctx.beginPath();
            ctx.arc(mid - r * 0.45, spring, r * 1.45, -1.02, 0);
            ctx.stroke();
        }
        ctx.lineWidth = 2;
        ctx.strokeStyle = lit;
        ctx.beginPath();
        ctx.arc(mid + r * 0.45, spring, r * 1.45 - 10, Math.PI + 0.1, Math.PI + 0.96 * broken);
        ctx.stroke();
    };
    column(64, 150, 30);
    column(212, 120, 30);
    column(628, 168, 30);
    column(756, 236, 30);
    span(64, 212, 150, 1);
    span(212, 360, 120, 0.72);
    span(628, 756, 236, 0.5);
    // A wall with the window still in it, behind the stairs
    fillPoly(ctx, [[296, FLOOR], [296, 214], [318, 196], [336, 206], [352, 176], [400, 150], [452, 178], [470, 210], [492, 202], [508, 230], [508, FLOOR]], '#0a1322');
    fillPoly(ctx, [[372, 300], [372, 236], [400, 204], [428, 236], [428, 300]], '#1a3154');
    stroke(ctx, [[400, 208], [400, 300]], '#0a1322', 4);
    stroke(ctx, [[372, 254], [428, 254]], '#0a1322', 3);
    stroke(ctx, [[296, 214], [318, 196], [336, 206], [352, 176], [400, 150], [452, 178], [470, 210], [492, 202], [508, 230]], 'rgba(160,190,240,0.3)', 1.6);

    fillFloor(ctx, s, '#050a13', 'rgba(170,200,250,0.14)');
    // The fallen floor: old stairs going down, and the Caverns' light coming up
    const breath = 0.86 + Math.sin(time * 1.3) * 0.14;
    glow(ctx, '#6fe8ff', 400, FLOOR - 6, 230 * breath, 0.62);
    fillPoly(ctx, [[322, FLOOR + 1], [478, FLOOR + 1], [456, FLOOR - 26], [344, FLOOR - 26]], '#02060c');
    for (let i = 0; i < 4; i++) {
        const w = 52 - i * 8;
        const y = FLOOR - 22 + i * 6;
        ctx.fillStyle = rgba('#7fe9ff', 0.16 + i * 0.13);
        ctx.fillRect(400 - w, y, w * 2, 2);
    }
    glow(ctx, '#aef4ff', 400, FLOOR - 4, 90, 0.5 * breath);
    for (const [x, h, lean] of [[336, 34, -0.4], [350, 20, -0.15], [458, 28, 0.35], [444, 16, 0.1]] as const) {
        crystalShard(ctx, x, FLOOR - 24, h * 0.3, h, '#6fe8ff', lean);
    }
    // Broken flags of the old floor, heaped at the lip
    fillPoly(ctx, [[300, FLOOR], [312, FLOOR - 14], [338, FLOOR - 18], [346, FLOOR]], '#0c1524');
    fillPoly(ctx, [[454, FLOOR], [462, FLOOR - 16], [486, FLOOR - 12], [500, FLOOR]], '#0c1524');
    stroke(ctx, [[312, FLOOR - 14], [338, FLOOR - 18]], 'rgba(130,230,255,0.5)', 1.5);
    stroke(ctx, [[462, FLOOR - 16], [486, FLOOR - 12]], 'rgba(130,230,255,0.5)', 1.5);
    // Grass has taken the nave
    for (let i = 0; i < 46; i++) {
        const x = rng() * VIEW_W;
        if (x > 300 && x < 500) continue;
        const h = 5 + rng() * 9;
        stroke(ctx, [[x, FLOOR + 1], [x + (rng() - 0.5) * 6, FLOOR - h]], 'rgba(40,78,86,0.9)', 1.5);
    }
    // Motes rise out of the dark below
    for (let i = 0; i < 10; i++) {
        const rise = (time * (14 + (i % 3) * 6) + i * 41) % 150;
        disc(ctx, 352 + ((i * 37) % 96) + Math.sin(time + i) * 4, FLOOR - 12 - rise, 1.5, rgba('#aef4ff', 0.75 * (1 - rise / 150)));
    }

    person(ctx, 244, 1, 'korrin', time, '#a9c8ff');
    person(ctx, 556, -1, 'kael', time, '#8fe9ff');
    vignette(ctx, s, '3,6,12', 0.6);
}

function backdrop(ctx: CanvasRenderingContext2D, scene: CutsceneLine['scene'], time: number): void {
    const s = setFor();
    // The title's words must stay inside the canvas, so that one grows less
    const k = scene === 'title' ? Math.min(s.k, 1.3) : s.k;
    const top = FLOOR - s.floor / k;
    const bottom = FLOOR + (view.h - s.floor) / k;
    const set: Set = { ...s, k, top, bottom };
    const fill = (color: string): void => {
        ctx.fillStyle = color;
        ctx.fillRect(0, top, VIEW_W, bottom - top);
    };
    ctx.save();
    ctx.translate(VIEW_W / 2, s.floor);
    ctx.scale(k, k);
    ctx.translate(-VIEW_W / 2, -FLOOR);
    switch (scene) {
        case 'tower':
            tower(ctx, set, time);
            break;
        case 'abbey':
            abbey(ctx, set, time);
            break;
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
            // Light stands in shafts around the Owl
            for (const [x, w] of [[310, 26], [372, 40], [452, 30], [508, 22]] as const) {
                fillPoly(ctx, [[x, top], [x + w, top], [x + w * 0.5 + 24, FLOOR], [x + w * 0.5 - 24, FLOOR]], 'rgba(255,224,150,0.05)');
            }
            for (const [x, h, lean] of [[168, 120, -0.2], [204, 70, 0.15], [600, 140, 0.22], [640, 84, -0.1]] as const) {
                glow(ctx, '#8f9cff', x, FLOOR - h * 0.5, h, 0.35);
                crystalShard(ctx, x, FLOOR, h * 0.26, h, '#8f9cff', lean);
            }
            fillFloor(ctx, set, '#14122e');
            fillPoly(ctx, [[338, FLOOR], [344, 372], [456, 372], [462, FLOOR]], '#23234a');
            fillPoly(ctx, [[350, 372], [366, 280], [434, 280], [450, 372]], '#2b2b52');
            fillPoly(ctx, [[350, 372], [366, 280], [384, 280], [376, 372]], 'rgba(255,224,150,0.14)');
            ctx.fillStyle = '#8a8fd0';
            ctx.fillRect(356, 276, 88, 6);
            drawOwl(ctx, VIEW_W / 2, 230, time, 2.4);
            person(ctx, 262, 1, 'kael', time, '#ffd978');
            break;
        }
        case 'palace': {
            fill('#3a2408');
            glow(ctx, '#ffd978', VIEW_W / 2, 130, 420, 0.6);
            for (const x of [70, 200, 600, 730]) {
                ctx.fillStyle = '#21140a';
                ctx.fillRect(x - 24, top, 48, FLOOR - top);
                ctx.fillRect(x - 32, FLOOR - 16, 64, 16);
                ctx.fillStyle = 'rgba(255,217,120,0.35)';
                ctx.fillRect(x - 24, top, 6, FLOOR - top - 16);
            }
            // Banners hang between the pillars again
            for (const x of [135, 665]) {
                fillPoly(ctx, [[x - 26, top], [x + 26, top], [x + 26, 208], [x, 236], [x - 26, 208]], '#7a2a2a');
                fillPoly(ctx, [[x - 26, top], [x - 18, top], [x - 18, 216], [x - 26, 208]], 'rgba(0,0,0,0.25)');
                disc(ctx, x, 150, 11, '#ffd978');
                disc(ctx, x, 150, 6, '#7a2a2a');
            }
            fillFloor(ctx, set, '#241608', 'rgba(255,217,120,0.3)');
            drawOwl(ctx, VIEW_W / 2, 140, time, 2);
            person(ctx, 284, 1, 'korrin', time, '#ffd978');
            person(ctx, 516, -1, 'kael', time, '#ffd978');
            break;
        }
        case 'epilogue': {
            fill('#160f08');
            glow(ctx, '#ffd978', VIEW_W / 2, 220, 280, 0.6);
            drawOwl(ctx, VIEW_W / 2, 230, time, 3);
            const reach = 420 - top;
            for (let i = 0; i < 40; i++) {
                const rise = (time * 16 + i * 37) % reach;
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
    ctx.restore();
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
        ctx.fillRect(0, 0, VIEW_W, view.h);
    }
    const tall = view.tall;
    const color = SPEAKER_COLOR[line.speaker];
    const box = cutBox();
    panel(ctx, box, color, 'rgba(5,7,14,0.93)');
    if (line.speaker === 'narrator') {
        paragraph(ctx, line.text, VIEW_W / 2, box.y + (tall ? 50 : 48), box.w - 80, DIALOGUE_SIZE, INK, 'center', visible);
    } else {
        const size = tall ? 150 : 112;
        const frame = { x: box.x + 16, y: box.y + (tall ? 16 : 22), w: size, h: size };
        drawPortrait(ctx, line.speaker, frame.x, frame.y, size, time, themeFor(0));
        ctx.lineWidth = 2;
        ctx.strokeStyle = rgba(color, 0.7);
        ctx.strokeRect(frame.x, frame.y, size, size);
        const left = frame.x + size + 20;
        text(ctx, line.name ?? '', left, box.y + (tall ? 34 : 28), tall ? 30 : 25, color, 'sans', 'left', 800);
        paragraph(ctx, line.text, left, box.y + (tall ? 82 : 70), box.x + box.w - 18 - left, DIALOGUE_SIZE, INK, 'left', visible);
    }
    text(ctx, prompt, box.x + box.w - 20, box.y + box.h - (tall ? 26 : 14), tall ? 28 : 20, MUTED, 'sans', 'right');
    buttons(ctx, [{ label: 'Skip' }], [cutSkip()], -1, lettering(23));
}
