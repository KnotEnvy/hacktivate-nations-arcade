// The game's own chrome: slate panels with a crystal edge, and type big enough
// to read on an upright phone.
import { displayFont, monoFont, sansFont, UI } from '@/games/shared/hud/canvasUi';
import { VIEW_W } from '../core/config';
import { fillPoly, poly, rgba, wrapText } from './paint';

export const INK = '#eef4ff';
export const MUTED = '#a9b6cc';
export const ACCENT = '#8ff3e8';
export const BAD = UI.bad;

export interface Rect {
    x: number;
    y: number;
    w: number;
    h: number;
}

export const inside = (r: Rect, p: { x: number; y: number }): boolean =>
    p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

/** A panel with clipped corners, like a cut stone. */
export function panel(ctx: CanvasRenderingContext2D, r: Rect, edge = ACCENT, fill = 'rgba(8,12,22,0.88)', cut = 12): void {
    poly(ctx, [
        [r.x + cut, r.y], [r.x + r.w - cut, r.y], [r.x + r.w, r.y + cut], [r.x + r.w, r.y + r.h - cut],
        [r.x + r.w - cut, r.y + r.h], [r.x + cut, r.y + r.h], [r.x, r.y + r.h - cut], [r.x, r.y + cut],
    ]);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = rgba(edge, 0.55);
    ctx.stroke();
}

export type Face = 'display' | 'sans' | 'mono';

export function text(
    ctx: CanvasRenderingContext2D,
    value: string,
    x: number,
    y: number,
    size: number,
    color = INK,
    face: Face = 'sans',
    align: CanvasTextAlign = 'center',
    weight?: number,
): void {
    ctx.font = face === 'display' ? displayFont(size, weight) : face === 'mono' ? monoFont(size, weight) : sansFont(size, weight);
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
}

/** Text with a dark rim, for drawing straight over the world. */
export function outlined(
    ctx: CanvasRenderingContext2D,
    value: string,
    x: number,
    y: number,
    size: number,
    color = INK,
    face: Face = 'sans',
    align: CanvasTextAlign = 'center',
): void {
    ctx.font = face === 'display' ? displayFont(size, 800) : face === 'mono' ? monoFont(size, 800) : sansFont(size, 700);
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(3, size / 5);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(3,5,10,0.88)';
    ctx.strokeText(value, x, y);
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
}

/** Wrapped text from the top; returns the height used. */
export function paragraph(
    ctx: CanvasRenderingContext2D,
    value: string,
    x: number,
    y: number,
    width: number,
    size: number,
    color = INK,
    align: CanvasTextAlign = 'left',
    visible = value.length,
): number {
    ctx.font = sansFont(size, 500);
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    const lineHeight = Math.round(size * 1.38);
    let left = visible;
    const lines = wrapText(ctx, value, width);
    lines.forEach((line, i) => {
        if (left > 0) ctx.fillText(line.slice(0, left), x, y + i * lineHeight);
        left -= line.length + 1;
    });
    return lines.length * lineHeight;
}

export interface Choice {
    label: string;
    detail?: string;
    disabled?: boolean;
}

/** Where a centred column of buttons sits; used for drawing and for taps. */
export function column(count: number, top: number, width = 360, height = 52, gap = 12, x = (VIEW_W - width) / 2): Rect[] {
    return Array.from({ length: count }, (_, i) => ({ x, y: top + i * (height + gap), w: width, h: height }));
}

export function buttons(ctx: CanvasRenderingContext2D, items: readonly Choice[], rects: readonly Rect[], selected: number, size = 23): void {
    items.forEach((item, i) => {
        const r = rects[i];
        const on = i === selected;
        panel(ctx, r, on ? ACCENT : '#5a6a88', on ? 'rgba(30,74,86,0.94)' : 'rgba(10,15,27,0.9)', 10);
        const color = item.disabled ? '#77849c' : on ? '#ffffff' : INK;
        const mid = r.y + r.h / 2;
        text(ctx, item.label, r.x + r.w / 2, item.detail ? mid - 12 : mid, size, color, 'sans', 'center', 700);
        if (item.detail) text(ctx, item.detail, r.x + r.w / 2, mid + 15, 20, on ? '#cdeff0' : MUTED);
        if (on) {
            // Selection is a shape too, not only a colour
            fillPoly(ctx, [[r.x + 14, mid - 7], [r.x + 24, mid], [r.x + 14, mid + 7]], ACCENT);
            fillPoly(ctx, [[r.x + r.w - 14, mid - 7], [r.x + r.w - 24, mid], [r.x + r.w - 14, mid + 7]], ACCENT);
        }
    });
}

/** Darkens everything behind a menu, whatever space it is drawn in. */
export function dim(ctx: CanvasRenderingContext2D, alpha: number, tint = '3,5,11'): void {
    ctx.fillStyle = `rgba(${tint},${alpha})`;
    ctx.fillRect(-800, -1800, 2400, 4200);
}
