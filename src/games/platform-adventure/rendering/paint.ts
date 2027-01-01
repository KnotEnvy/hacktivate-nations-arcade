// Small drawing helpers and the offscreen caches everything static goes through.

/** Backing pixels per logical pixel for cached art. */
export const CACHE_SCALE = 2;

export interface Layer {
    canvas: HTMLCanvasElement;
    width: number;
    height: number;
}

/** An offscreen drawing in logical units. Null where there is no canvas. */
export function makeLayer(
    width: number,
    height: number,
    paint: (ctx: CanvasRenderingContext2D) => void,
    scale = CACHE_SCALE,
    opaque = false,
): Layer | null {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(width * scale);
    canvas.height = Math.ceil(height * scale);
    // A layer with nothing behind it is much cheaper to put on screen
    const ctx = canvas.getContext('2d', { alpha: !opaque });
    if (!ctx) return null;
    ctx.save();
    ctx.scale(scale, scale);
    paint(ctx);
    ctx.restore();
    return { canvas, width, height };
}

export const drawLayer = (ctx: CanvasRenderingContext2D, layer: Layer | null, x: number, y: number): void => {
    if (layer) ctx.drawImage(layer.canvas, x, y, layer.width, layer.height);
};

/**
 * Backing pixels per logical pixel on screen. `canvas.width` reads as the
 * logical width, so ask the element's own property for the real one.
 */
export function screenScale(ctx: CanvasRenderingContext2D): number {
    if (typeof HTMLCanvasElement === 'undefined') return 1;
    const native = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'width')?.get;
    const canvas = ctx.canvas;
    if (!native || !(canvas instanceof HTMLCanvasElement) || !canvas.width) return 1;
    const scale = (native.call(canvas) as number) / canvas.width;
    return Number.isFinite(scale) && scale > 0 ? scale : 1;
}

/** A position that lands on a whole pixel, so a cached image is copied, not resampled. */
export const onPixel = (value: number, scale: number): number => Math.round(value * scale) / scale;

export function rgba(hex: string, alpha: number): string {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

const glows = new Map<string, Layer | null>();

/** A soft round light in one colour, built once. */
export function glowSprite(color: string): Layer | null {
    let sprite = glows.get(color);
    if (sprite === undefined) {
        sprite = makeLayer(128, 128, ctx => {
            const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
            g.addColorStop(0, rgba(color, 1));
            g.addColorStop(0.3, rgba(color, 0.5));
            g.addColorStop(0.65, rgba(color, 0.14));
            g.addColorStop(1, rgba(color, 0));
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, 128, 128);
        }, 1);
        glows.set(color, sprite);
    }
    return sprite;
}

/** Additive light. */
export function glow(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, radius: number, alpha = 1): void {
    const sprite = glowSprite(color);
    if (!sprite || alpha <= 0) return;
    const before = ctx.globalCompositeOperation;
    const wasAlpha = ctx.globalAlpha;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = wasAlpha * Math.min(1, alpha);
    ctx.drawImage(sprite.canvas, x - radius, y - radius, radius * 2, radius * 2);
    ctx.globalAlpha = wasAlpha;
    ctx.globalCompositeOperation = before;
}

export function poly(ctx: CanvasRenderingContext2D, points: ReadonlyArray<readonly [number, number]>): void {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
}

export function fillPoly(ctx: CanvasRenderingContext2D, points: ReadonlyArray<readonly [number, number]>, color: string): void {
    poly(ctx, points);
    ctx.fillStyle = color;
    ctx.fill();
}

export function disc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
}

/** A thick rounded stroke through points: the building block of limbs. */
export function stroke(
    ctx: CanvasRenderingContext2D,
    points: ReadonlyArray<readonly [number, number]>,
    color: string,
    width: number,
): void {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
}

/** A faceted crystal standing on (x, y), pointing along `lean` radians from upright. */
export function crystalShard(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    color: string,
    lean = 0,
): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(lean);
    const w = width / 2;
    fillPoly(ctx, [[-w, 0], [-w * 0.8, -height * 0.72], [0, -height], [0, 0]], rgba(color, 0.9));
    fillPoly(ctx, [[0, 0], [0, -height], [w * 0.8, -height * 0.7], [w, 0]], rgba(color, 0.55));
    stroke(ctx, [[-w * 0.8, -height * 0.72], [0, -height], [0, -height * 0.1]], 'rgba(255,255,255,0.65)', 1);
    ctx.restore();
}

/** Word wrap for canvas text in the current font. */
export function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
    const lines: string[] = [];
    let line = '';
    for (const word of text.split(' ')) {
        const next = line ? `${line} ${word}` : word;
        if (line && ctx.measureText(next).width > maxWidth) {
            lines.push(line);
            line = word;
        } else {
            line = next;
        }
    }
    if (line) lines.push(line);
    return lines;
}
