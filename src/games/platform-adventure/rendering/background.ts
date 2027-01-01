// The cavern behind the chamber: two parallax depths, painted at the screen's
// own resolution so that putting them up is a straight copy.
import { createRng } from '@/games/shared/fx/juice';
import { VIEW_H, VIEW_W } from '../core/config';
import { crystalShard, drawLayer, fillPoly, glow, makeLayer, onPixel, rgba, screenScale, stroke, type Layer } from './paint';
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

/** How far above the view the far layer starts, so it can drift. */
const SKY_TOP = 20;
/** The middle distance sits this much higher than the sky it is painted on. */
const MID_RISE = 20;
/** The nearest layer is only rock at the ceiling and the floor. */
const NEAR_TOP = 190;
const NEAR_BOTTOM = 220;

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
        shaft.addColorStop(0, rgba(theme.crystal, a * 2));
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
            for (let i = 0; i < 9; i++) cluster(ctx, rng, 60 + rng() * (SPAN - 120), DEPTH - 170 - rng() * 100, 24 + rng() * 26, i % 3 ? theme.crystal : theme.crystal2, 0.5);
            ctx.translate(0, -MID_RISE);
            ridge(ctx, rng, theme.midRock, true, 34, 70, 60);
            if (level === 0 || level === 3 || level === 4) {
                for (let i = 0; i < 3; i++) arch(ctx, 180 + i * 400, DEPTH - 100, 130 + rng() * 50, 190 + rng() * 80, theme.midRock, rgba(theme.crystal, 0.2));
            }
            for (let i = 0; i < 3; i++) column(ctx, rng, 40 + i * 400 + 190 + rng() * 80, 50 + rng() * 30, theme.midRock, rgba(theme.crystal, 0.18));
            ridge(ctx, rng, theme.midRock, false, 90, 80, 80);
            for (let i = 0; i < 7; i++) cluster(ctx, rng, 90 + i * 160 + rng() * 60, DEPTH - 100 - rng() * 60, 40 + rng() * 40, i % 3 === 1 ? theme.crystal2 : theme.crystal, 0.55);
            for (let i = 0; i < 5; i++) cluster(ctx, rng, 130 + i * 230 + rng() * 80, 40 + rng() * 40, 26 + rng() * 24, theme.crystal, 0.45, true);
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
            for (let i = 0; i < 4; i++) cluster(ctx, rng, 150 + i * 300 + rng() * 80, DEPTH - 44 - rng() * 24, 44 + rng() * 30, i % 2 ? theme.crystal2 : theme.crystal, 0.8);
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

    private tiled(ctx: CanvasRenderingContext2D, layer: Layer | null, offset: number, y: number): void {
        if (!layer) return;
        const scale = this.paintedAt;
        for (let x = -(((offset % SPAN) + SPAN) % SPAN); x < VIEW_W; x += SPAN) {
            drawLayer(ctx, layer, onPixel(x, scale), onPixel(y, scale));
        }
    }
}
