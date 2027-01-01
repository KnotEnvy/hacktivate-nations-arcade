// The cavern behind the chamber: two parallax depths, painted at the screen's
// own resolution so that putting them up is a straight copy.
import { createRng } from '@/games/shared/fx/juice';
import { VIEW_H, VIEW_W } from '../core/config';
import { crystalShard, disc, drawLayer, fillPoly, glow, makeLayer, onPixel, rgba, screenScale, stroke, type Layer } from './paint';
import type { Theme } from './theme';
import { view } from './view';

const SPAN = 1200;
/**
 * How deep the painted cavern is: the view and room to drift. Set before each
 * painting, since an upright phone's view is taller.
 */
let DEPTH = 700;
/** The view the cavern is painted for. */
let SEEN = VIEW_H;

/** Depth for a canvas this tall, in steps so a small change repaints nothing. */
const depthFor = (height: number): number => (height <= VIEW_H ? 700 : Math.ceil((height + 100) / 50) * 50);

type Rng = () => number;

interface Twinkle {
    x: number;
    y: number;
    size: number;
    speed: number;
    phase: number;
}

/** A jagged band hanging from the top or heaped on the floor. */
function ridge(ctx: CanvasRenderingContext2D, rng: Rng, color: string, fromTop: boolean, base: number, jag: number, step: number): void {
    const edge = fromTop ? -10 : DEPTH + 10;
    const dir = fromTop ? 1 : -1;
    const start = base + rng() * jag;
    const points: Array<[number, number]> = [[0, edge], [0, edge + dir * start]];
    for (let x = step; x < SPAN; x += step * (0.6 + rng() * 0.8)) {
        const spike = rng() < 0.3 ? jag * 1.7 : jag * rng();
        points.push([x - step * 0.3, edge + dir * (base + jag * 0.2 * rng())], [x, edge + dir * (base + spike)]);
    }
    // Ends where it began, so copies meet without a seam.
    points.push([SPAN, edge + dir * start], [SPAN, edge]);
    fillPoly(ctx, points, color);
}

function cluster(ctx: CanvasRenderingContext2D, rng: Rng, x: number, y: number, size: number, color: string, alpha: number, hanging = false): void {
    glow(ctx, color, x, y - (hanging ? -size : size) * 0.45, size * 2.2, 0.35 * alpha);
    ctx.save();
    ctx.globalAlpha = alpha;
    const count = 3 + Math.floor(rng() * 3);
    for (let i = 0; i < count; i++) {
        const spread = (i - (count - 1) / 2) / count;
        const h = size * (0.55 + rng() * 0.6) * (1 - Math.abs(spread) * 0.6);
        const lean = spread * 1.3 + (rng() - 0.5) * 0.25 + (hanging ? Math.PI : 0);
        crystalShard(ctx, x + spread * size * 0.7 * (hanging ? -1 : 1), y, h * 0.3, h, color, hanging ? Math.PI - spread * 1.3 : lean);
    }
    ctx.restore();
}

function column(ctx: CanvasRenderingContext2D, rng: Rng, x: number, width: number, color: string, lip: string): void {
    const waist = width * (0.35 + rng() * 0.3);
    const pinch = DEPTH * (0.3 + rng() * 0.4);
    fillPoly(ctx, [
        [x - width / 2, -10], [x + width / 2, -10], [x + waist / 2, pinch - 60], [x + waist / 2 + 4, pinch + 40],
        [x + width * 0.6, DEPTH + 10], [x - width * 0.6, DEPTH + 10], [x - waist / 2 - 4, pinch + 30], [x - waist / 2, pinch - 70],
    ], color);
    stroke(ctx, [[x - width / 2 + 3, -10], [x - waist / 2 + 2, pinch - 70], [x - waist / 2 - 2, pinch + 30], [x - width * 0.6 + 3, DEPTH]], lip, 2);
}

/** A ruined arch: somebody built here once. */
function arch(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, color: string, lip: string): void {
    ctx.fillStyle = color;
    ctx.fillRect(x - width / 2 - 14, y - height, 22, height);
    ctx.fillRect(x + width / 2 - 8, y - height * 0.72, 22, height * 0.72);
    ctx.beginPath();
    ctx.arc(x, y - height, width / 2 + 8, Math.PI, Math.PI * 1.72);
    ctx.lineWidth = 20;
    ctx.strokeStyle = color;
    ctx.stroke();
    stroke(ctx, [[x - width / 2 - 13, y], [x - width / 2 - 13, y - height]], lip, 2);
    // The capital and keystone of old stonework
    ctx.fillRect(x - width / 2 - 20, y - height - 8, 34, 10);
    ctx.fillRect(x + width / 2 - 14, y - height * 0.72 - 8, 34, 10);
    stroke(ctx, [[x - width / 2 - 20, y - height - 8], [x - width / 2 + 14, y - height - 8]], lip, 2);
}

type Pt = [number, number];

/** A slab of old masonry: a face, its shadowed side, and a lit edge. */
function block(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, theme: Theme): void {
    ctx.fillStyle = theme.midRock;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(x + w * 0.62, y, w * 0.38, h);
    ctx.fillStyle = rgba(theme.rockLip, 0.3);
    ctx.fillRect(x, y, 2.5, h);
    ctx.fillRect(x, y, w, 2.5);
}

/**
 * The one thing in each chamber that is not rock: what was built here, and
 * what the chamber is named for. It stands in the middle distance where the
 * first screen opens on it, with a shaft of light on it and its own glow.
 * (x, y) is the middle of its foot.
 */
function landmark(ctx: CanvasRenderingContext2D, level: number, theme: Theme, x: number, y: number): void {
    const lip = rgba(theme.rockLip, 0.42);
    // The light that finds it
    const beam = ctx.createLinearGradient(0, y - 620, 0, y);
    beam.addColorStop(0, rgba(theme.crystal, 0.2));
    beam.addColorStop(1, rgba(theme.crystal, 0.02));
    ctx.beginPath();
    ctx.moveTo(x + 40, y - 640);
    ctx.lineTo(x + 150, y - 640);
    ctx.lineTo(x + 120, y);
    ctx.lineTo(x - 170, y);
    ctx.closePath();
    ctx.fillStyle = beam;
    ctx.fill();

    switch (level) {
        case 0: {
            // The Forgotten Threshold: a sealed gate under the Owl's eyes, a
            // line of light down the seam of its doors
            glow(ctx, theme.crystal2, x, y - 190, 260, 0.2);
            for (let i = 0; i < 4; i++) block(ctx, x - 150 + i * 16, y - 16 * (i + 1), 300 - i * 32, 16, theme);
            block(ctx, x - 104, y - 318, 48, 256, theme);
            block(ctx, x + 56, y - 318, 48, 256, theme);
            fillPoly(ctx, [[x - 128, y - 318], [x + 128, y - 318], [x + 110, y - 352], [x - 110, y - 352]], theme.midRock);
            fillPoly(ctx, [[x - 100, y - 352], [x + 100, y - 352], [x, y - 410]], theme.midRock);
            fillPoly(ctx, [[x, y - 352], [x + 100, y - 352], [x, y - 410]], 'rgba(0,0,0,0.22)');
            stroke(ctx, [[x - 128, y - 318], [x + 128, y - 318]], lip, 2.5);
            stroke(ctx, [[x - 100, y - 352], [x, y - 410]], lip, 2.5);
            // The doors, darker than the wall, and the seam between them
            ctx.fillStyle = theme.nearRock;
            ctx.fillRect(x - 56, y - 300, 112, 238);
            for (const side of [-1, 1]) {
                stroke(ctx, [[x + side * 28, y - 280], [x + side * 28, y - 84]], rgba(theme.rockLip, 0.16), 2);
                stroke(ctx, [[x + side * 48, y - 230], [x + side * 10, y - 230]], rgba(theme.rockLip, 0.16), 2);
                stroke(ctx, [[x + side * 48, y - 140], [x + side * 10, y - 140]], rgba(theme.rockLip, 0.16), 2);
            }
            glow(ctx, '#ffe6b0', x, y - 180, 150, 0.32);
            ctx.fillStyle = 'rgba(255,236,196,0.85)';
            ctx.fillRect(x - 1.5, y - 298, 3, 234);
            // The Owl's eyes, watching the way in
            for (const side of [-1, 1]) {
                disc(ctx, x + side * 17, y - 368, 9, theme.nearRock);
                glow(ctx, '#ffd978', x + side * 17, y - 368, 20, 0.7);
                disc(ctx, x + side * 17, y - 368, 3.2, '#ffe9a8');
            }
            fillPoly(ctx, [[x - 5, y - 362], [x + 5, y - 362], [x, y - 350]], theme.nearRock);
            break;
        }
        case 1: {
            // Hall of Whispers: a great head of stone, buried to the chin,
            // with the voices' light in its eyes and its open mouth
            glow(ctx, theme.crystal, x, y - 180, 250, 0.2);
            const head: Pt[] = [[x - 112, y], [x - 122, y - 150], [x - 96, y - 256], [x - 44, y - 312], [x + 44, y - 312], [x + 96, y - 256], [x + 122, y - 150], [x + 112, y]];
            fillPoly(ctx, head, theme.midRock);
            fillPoly(ctx, [[x + 10, y - 312], [x + 44, y - 312], [x + 96, y - 256], [x + 122, y - 150], [x + 112, y], [x + 24, y]], 'rgba(0,0,0,0.22)');
            stroke(ctx, [[x - 112, y], [x - 122, y - 150], [x - 96, y - 256], [x - 44, y - 312], [x + 44, y - 312]], lip, 2.5);
            // Brow, and the nose's lit plane
            fillPoly(ctx, [[x - 100, y - 214], [x - 12, y - 196], [x + 12, y - 196], [x + 100, y - 214], [x + 96, y - 232], [x, y - 216], [x - 96, y - 232]], theme.nearRock);
            fillPoly(ctx, [[x - 12, y - 196], [x + 4, y - 196], [x + 6, y - 112], [x - 22, y - 112]], rgba(theme.rockLip, 0.22));
            for (const side of [-1, 1]) {
                fillPoly(ctx, [[x + side * 24, y - 192], [x + side * 82, y - 204], [x + side * 76, y - 172], [x + side * 34, y - 166]], theme.nearRock);
                glow(ctx, theme.crystal, x + side * 54, y - 184, 34, 0.75);
                stroke(ctx, [[x + side * 40, y - 184], [x + side * 68, y - 186]], '#f3e6ff', 2.4);
            }
            fillPoly(ctx, [[x - 40, y - 84], [x, y - 96], [x + 40, y - 84], [x + 30, y - 44], [x - 30, y - 44]], theme.nearRock);
            glow(ctx, theme.crystal, x, y - 64, 46, 0.45);
            // What it says, going out into the hall
            ctx.lineCap = 'round';
            for (let i = 0; i < 3; i++) {
                ctx.beginPath();
                ctx.arc(x, y - 66, 70 + i * 34, -0.5, 0.35);
                ctx.strokeStyle = rgba(theme.crystal, 0.26 - i * 0.07);
                ctx.lineWidth = 3;
                ctx.stroke();
                ctx.beginPath();
                ctx.arc(x, y - 66, 70 + i * 34, Math.PI - 0.35, Math.PI + 0.5);
                ctx.stroke();
            }
            stroke(ctx, [[x - 60, y - 300], [x - 48, y - 262], [x - 66, y - 236]], 'rgba(0,0,0,0.4)', 2);
            break;
        }
        case 2: {
            // Gauntlet of the Fallen: a sword taller than a house, driven into
            // the floor, with the banners of the fallen hung from its guard
            glow(ctx, theme.crystal, x, y - 170, 250, 0.22);
            fillPoly(ctx, [[x - 19, y], [x - 19, y - 262], [x + 19, y - 262], [x + 19, y]], theme.midRock);
            fillPoly(ctx, [[x - 19, y], [x - 19, y - 262], [x - 2, y - 262], [x - 2, y]], rgba(theme.rockLip, 0.3));
            fillPoly(ctx, [[x + 3, y], [x + 3, y - 262], [x + 19, y - 262], [x + 19, y]], 'rgba(0,0,0,0.25)');
            stroke(ctx, [[x - 19, y], [x - 19, y - 262]], rgba(theme.crystal, 0.55), 2);
            fillPoly(ctx, [[x - 92, y - 262], [x + 92, y - 262], [x + 104, y - 282], [x - 104, y - 282]], theme.midRock);
            stroke(ctx, [[x - 104, y - 282], [x + 104, y - 282]], lip, 2.5);
            ctx.fillStyle = theme.midRock;
            ctx.fillRect(x - 8, y - 350, 16, 70);
            for (let i = 0; i < 4; i++) stroke(ctx, [[x - 8, y - 340 + i * 15], [x + 8, y - 334 + i * 15]], rgba(theme.rockLip, 0.3), 2);
            disc(ctx, x, y - 362, 15, theme.midRock);
            glow(ctx, theme.crystal2, x, y - 362, 24, 0.6);
            disc(ctx, x, y - 362, 5, '#ffe2c8');
            for (const [side, long] of [[-1, 120], [1, 96]] as const) {
                const bx = x + side * 84;
                fillPoly(ctx, [[bx - 15, y - 262], [bx + 15, y - 262], [bx + 15, y - 262 + long], [bx + 5, y - 274 + long], [bx - 4, y - 258 + long], [bx - 15, y - 270 + long]], rgba(side < 0 ? theme.crystal : theme.crystal2, 0.42));
                stroke(ctx, [[bx, y - 250], [bx, y - 280 + long]], 'rgba(0,0,0,0.3)', 2);
            }
            // The helms of those who got this far
            for (const [dx, r] of [[-60, 9], [-38, 7], [44, 8], [70, 10]] as const) {
                disc(ctx, x + dx, y - r * 0.6, r, theme.nearRock);
                stroke(ctx, [[x + dx - r * 0.5, y - r * 0.6], [x + dx + r * 0.6, y - r * 0.6]], rgba(theme.crystal, 0.4), 1.6);
            }
            break;
        }
        case 3: {
            // Labyrinth of Choices: one wall, two ways through it, each with
            // its own light
            glow(ctx, theme.crystal, x - 66, y - 120, 190, 0.2);
            glow(ctx, theme.crystal2, x + 66, y - 120, 190, 0.18);
            fillPoly(ctx, [[x - 160, y], [x - 160, y - 262], [x - 128, y - 306], [x + 128, y - 306], [x + 160, y - 262], [x + 160, y]], theme.midRock);
            fillPoly(ctx, [[x + 100, y - 306], [x + 128, y - 306], [x + 160, y - 262], [x + 160, y], [x + 124, y]], 'rgba(0,0,0,0.24)');
            stroke(ctx, [[x - 160, y], [x - 160, y - 262], [x - 128, y - 306], [x + 128, y - 306]], lip, 2.5);
            stroke(ctx, [[x - 150, y - 244], [x + 150, y - 244]], rgba(theme.rockLip, 0.22), 3);
            for (const [side, hue] of [[-1, theme.crystal], [1, theme.crystal2]] as const) {
                const dx = x + side * 66;
                ctx.beginPath();
                ctx.moveTo(dx - 38, y - 20);
                ctx.lineTo(dx - 38, y - 160);
                ctx.arc(dx, y - 160, 38, Math.PI, 0);
                ctx.lineTo(dx + 38, y - 20);
                ctx.closePath();
                ctx.fillStyle = theme.nearRock;
                ctx.fill();
                ctx.fillStyle = rgba(hue, 0.3);
                ctx.fill();
                glow(ctx, hue, dx, y - 110, 86, 0.6);
                ctx.lineWidth = 3;
                ctx.strokeStyle = rgba(hue, 0.55);
                ctx.stroke();
                // Its mark over the arch
                if (side < 0) disc(ctx, dx, y - 222, 8, rgba(hue, 0.8));
                else fillPoly(ctx, [[dx, y - 233], [dx + 9, y - 222], [dx, y - 211], [dx - 9, y - 222]], rgba(hue, 0.8));
            }
            // A stair up to each, parting at the foot
            for (let i = 0; i < 3; i++) {
                block(ctx, x - 118 + i * 8, y - 10 * (i + 1), 104 - i * 16, 10, theme);
                block(ctx, x + 14 + i * 8, y - 10 * (i + 1), 104 - i * 16, 10, theme);
            }
            break;
        }
        default: {
            // Heart of Crystal: the heart itself, hung in chains over its
            // plinth, with the Owl's gold in the middle of it
            glow(ctx, theme.crystal2, x, y - 215, 280, 0.3);
            for (const side of [-1, 1]) {
                for (let i = 0; i < 15; i++) {
                    const t = i / 14;
                    ctx.fillStyle = rgba(theme.rockLip, 0.5);
                    ctx.fillRect(x + side * (64 + t * 170) - 2.5, y - 236 - t * 330 - 5, 5, 10);
                }
            }
            for (let i = 0; i < 3; i++) block(ctx, x - 76 + i * 18, y - 18 * (i + 1), 152 - i * 36, 18, theme);
            const heart: Pt[] = [[x, y - 352], [x + 76, y - 246], [x + 50, y - 128], [x, y - 82], [x - 50, y - 128], [x - 76, y - 246]];
            fillPoly(ctx, heart, rgba(theme.crystal, 0.62));
            fillPoly(ctx, [[x, y - 352], [x - 76, y - 246], [x - 50, y - 128], [x, y - 82], [x - 14, y - 210]], 'rgba(255,255,255,0.2)');
            fillPoly(ctx, [[x, y - 352], [x + 76, y - 246], [x + 50, y - 128], [x, y - 82], [x + 14, y - 210]], 'rgba(10,8,40,0.26)');
            stroke(ctx, [[x, y - 352], [x - 76, y - 246], [x - 50, y - 128], [x, y - 82]], 'rgba(255,255,255,0.6)', 2);
            stroke(ctx, [[x - 76, y - 246], [x - 14, y - 210], [x, y - 352]], 'rgba(255,255,255,0.32)', 1.5);
            stroke(ctx, [[x + 76, y - 246], [x + 14, y - 210], [x, y - 82]], 'rgba(255,255,255,0.22)', 1.5);
            // The gold at its middle is solid first, so it stays gold through the blue
            fillPoly(ctx, [[x, y - 250], [x + 22, y - 214], [x, y - 178], [x - 22, y - 214]], rgba(theme.crystal2, 0.9));
            fillPoly(ctx, [[x, y - 250], [x - 22, y - 214], [x, y - 178]], 'rgba(255,255,255,0.35)');
            glow(ctx, theme.crystal2, x, y - 214, 110, 0.8);
            glow(ctx, '#ffffff', x, y - 214, 26, 0.6);
            for (const [dx, dy, lean] of [[-118, -150, -0.5], [112, -190, 0.4], [-96, -300, 0.3], [130, -292, -0.3]] as const) {
                crystalShard(ctx, x + dx, y + dy, 9, 24, theme.crystal, lean);
            }
            break;
        }
    }
}

/** Where the landmark stands on the far sheet: on screen when a chamber opens. */
const LANDMARK_X = 470;

/** How far above the view the far layer starts, so it can drift. */
const SKY_TOP = 20;
/** The middle distance sits this much higher than the sky it is painted on. */
const MID_RISE = 20;
/** The nearest layer is only rock at the ceiling and the floor. */
const NEAR_TOP = 190;
const NEAR_BOTTOM = 220;
/** The rock in front of the play is only a fringe at each edge. */
const FRONT_TOP = 84;
const FRONT_BOTTOM = 40;

function paintSky(ctx: CanvasRenderingContext2D, theme: Theme): void {
    const g = ctx.createLinearGradient(0, SKY_TOP, 0, SKY_TOP + SEEN);
    g.addColorStop(0, theme.skyTop);
    g.addColorStop(0.62, theme.skyBottom);
    g.addColorStop(1, theme.skyTop);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, SPAN, DEPTH);
    glow(ctx, theme.crystal, SPAN * 0.45, SKY_TOP + SEEN * 0.55, 420, 0.16);
    glow(ctx, theme.crystal2, SPAN * 0.85, SKY_TOP + SEEN * 0.3, 300, 0.1);
    // Shafts of light falling from cracks far above
    for (const [x, w, a] of [[190, 46, 0.05], [520, 90, 0.045], [690, 30, 0.06], [990, 64, 0.05]] as const) {
        const shaft = ctx.createLinearGradient(0, 0, 0, SEEN * 0.85);
        shaft.addColorStop(0, rgba(theme.crystal, a * 3.6));
        shaft.addColorStop(1, rgba(theme.crystal, 0));
        ctx.fillStyle = shaft;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + w, 0);
        ctx.lineTo(x + w - 90, SEEN * 0.85);
        ctx.lineTo(x - 150, SEEN * 0.85);
        ctx.closePath();
        ctx.fill();
    }
}

export class Background {
    private far: Layer | null = null;
    private nearTop: Layer | null = null;
    private nearBottom: Layer | null = null;
    private frontTop: Layer | null = null;
    private frontBottom: Layer | null = null;
    private twinkles: Twinkle[] = [];
    private theme: Theme | null = null;
    private level = 0;
    /** The screen scale the layers were painted for; 0 means not yet. */
    private paintedAt = 0;
    private depth = 0;

    build(level: number, theme: Theme): void {
        this.level = level;
        this.theme = theme;
        this.paintedAt = 0;
    }

    private paint(theme: Theme, scale: number): void {
        const level = this.level;
        const rng = createRng(1009 + level * 77);
        this.paintedAt = scale;
        DEPTH = this.depth = depthFor(view.h);
        SEEN = DEPTH - 100;
        // Far rock and middle distance share one opaque sheet: two see-through
        // full-screen layers cost more than the depth between them was worth
        this.far = makeLayer(SPAN, DEPTH, ctx => {
            paintSky(ctx, theme);
            ridge(ctx, rng, theme.farRock, true, 80, 90, 70);
            ridge(ctx, rng, theme.farRock, false, 150, 100, 90);
            for (let i = 0; i < 6; i++) column(ctx, rng, 100 + i * 200 + rng() * 60, 36 + rng() * 36, theme.farRock, rgba(theme.crystal, 0.1));
            // The cavern's own crystals are dim and far: the bright ones are gems
            for (let i = 0; i < 9; i++) cluster(ctx, rng, 60 + rng() * (SPAN - 120), DEPTH - 170 - rng() * 100, 24 + rng() * 26, i % 3 ? theme.crystal : theme.crystal2, 0.32);
            ctx.translate(0, -MID_RISE);
            ridge(ctx, rng, theme.midRock, true, 34, 70, 60);
            if (level === 0 || level === 3 || level === 4) {
                for (let i = 0; i < 3; i++) {
                    const wide = 130 + rng() * 50;
                    const high = 190 + rng() * 80;
                    // The middle one would stand across the landmark
                    if (i !== 1) arch(ctx, 180 + i * 400, DEPTH - 100, wide, high, theme.midRock, rgba(theme.crystal, 0.2));
                }
            }
            landmark(ctx, level, theme, LANDMARK_X, DEPTH - 88);
            for (let i = 0; i < 3; i++) column(ctx, rng, 40 + i * 400 + 190 + rng() * 80, 50 + rng() * 30, theme.midRock, rgba(theme.crystal, 0.18));
            ridge(ctx, rng, theme.midRock, false, 90, 80, 80);
            for (let i = 0; i < 7; i++) cluster(ctx, rng, 90 + i * 160 + rng() * 60, DEPTH - 100 - rng() * 60, 40 + rng() * 40, i % 3 === 1 ? theme.crystal2 : theme.crystal, 0.36);
            for (let i = 0; i < 5; i++) cluster(ctx, rng, 130 + i * 230 + rng() * 80, 40 + rng() * 40, 26 + rng() * 24, theme.crystal, 0.32, true);
            if (level === 2) {
                // Swords left standing by those who came before
                for (let i = 0; i < 9; i++) {
                    const x = 70 + i * 128 + rng() * 50;
                    const lean = (rng() - 0.5) * 30;
                    stroke(ctx, [[x, DEPTH - 100], [x + lean, DEPTH - 168]], rgba(theme.crystal2, 0.35), 4);
                    stroke(ctx, [[x + lean - 10, DEPTH - 150], [x + lean + 10, DEPTH - 152]], rgba(theme.crystal2, 0.35), 4);
                }
            }
        }, scale, true);

        this.nearTop = makeLayer(SPAN, NEAR_TOP, ctx => ridge(ctx, rng, theme.nearRock, true, 8, 46, 46), scale);
        this.nearBottom = makeLayer(SPAN, NEAR_BOTTOM, ctx => {
            ctx.translate(0, NEAR_BOTTOM - DEPTH);
            ridge(ctx, rng, theme.nearRock, false, 36, 56, 60);
            for (let i = 0; i < 4; i++) cluster(ctx, rng, 150 + i * 300 + rng() * 80, DEPTH - 44 - rng() * 24, 44 + rng() * 30, i % 2 ? theme.crystal : theme.crystal2, 0.5);
        }, scale);

        // Nearer than the chamber itself: black rock along the top and the
        // foot of the picture, which the play is seen through
        const black = `rgb(${theme.dark})`;
        this.frontTop = makeLayer(SPAN, FRONT_TOP, ctx => {
            ridge(ctx, rng, black, true, 2, 24, 44);
            for (let i = 0; i < 5; i++) {
                const x = 90 + i * 236 + rng() * 90;
                const long = 40 + rng() * 34;
                const wide = 12 + rng() * 10;
                fillPoly(ctx, [[x - wide, -10], [x + wide, -10], [x + wide * 0.3, long * 0.6], [x, long], [x - wide * 0.35, long * 0.55]], black);
            }
        }, scale);
        this.frontBottom = makeLayer(SPAN, FRONT_BOTTOM, ctx => {
            ctx.translate(0, FRONT_BOTTOM - DEPTH);
            ridge(ctx, rng, black, false, 0, 13, 52);
        }, scale);

        this.twinkles = Array.from({ length: 34 }, () => ({
            x: rng() * SPAN, y: 80 + rng() * (DEPTH - 270), size: 2 + rng() * 3, speed: 0.6 + rng() * 1.6, phase: rng() * 7,
        }));
    }

    draw(ctx: CanvasRenderingContext2D, camX: number, camY: number, time: number, still: boolean): void {
        const theme = this.theme;
        if (!theme) return;
        const scale = screenScale(ctx);
        if (scale !== this.paintedAt || this.depth !== depthFor(view.h)) this.paint(theme, scale);
        const cx = still ? 0 : camX;
        // A view resting on a short chamber's floor has a camera above zero:
        // the cavern behind it does not follow it up and leave a gap
        const cy = still ? 0 : Math.max(0, camY);
        this.tiled(ctx, this.far, cx * 0.18, -SKY_TOP - cy * 0.06);
        for (const t of this.twinkles) {
            const x = ((t.x - cx * 0.2) % SPAN + SPAN) % SPAN - 100;
            if (x < -10 || x > VIEW_W + 10) continue;
            const pulse = still ? 0.6 : Math.max(0, Math.sin(time * t.speed + t.phase));
            glow(ctx, theme.crystal, x, t.y - cy * 0.08, t.size * 4, pulse * pulse * 0.7);
        }
        const nearY = -60 - cy * 0.08;
        this.tiled(ctx, this.nearTop, cx * 0.55, nearY);
        this.tiled(ctx, this.nearBottom, cx * 0.55, nearY + this.depth - NEAR_BOTTOM);
    }

    /** The rock in front of everything. Drawn last, after the dark. */
    drawFront(ctx: CanvasRenderingContext2D, camX: number, still: boolean): void {
        const cx = still ? 0 : camX;
        this.tiled(ctx, this.frontTop, cx * 1.3, -6);
        this.tiled(ctx, this.frontBottom, cx * 1.3, view.h - FRONT_BOTTOM + 8);
    }

    private tiled(ctx: CanvasRenderingContext2D, layer: Layer | null, offset: number, y: number): void {
        if (!layer) return;
        const scale = this.paintedAt;
        for (let x = -(((offset % SPAN) + SPAN) % SPAN); x < VIEW_W; x += SPAN) {
            drawLayer(ctx, layer, onPixel(x, scale), onPixel(y, scale));
        }
    }
}
