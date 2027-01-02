// The dark of the cavern, with holes cut in it wherever something shines.
import { VIEW_W } from '../core/config';
import { makeLayer, type Layer } from './paint';
import type { Theme } from './theme';
import { view } from './view';

export interface Light {
    x: number;
    y: number;
    radius: number;
    /** 0..1, how completely it clears the dark. */
    strength: number;
}

/** Soft light needs no detail: half resolution is plenty. */
const SHRINK = 2;

export class Lighting {
    private shade: Layer | null = null;
    private hole: Layer | null = null;
    /** The canvas height the dark was last cut for. */
    private height = 0;

    /** Canvases are made on first use, never while the game is being constructed. */
    private prepare(): void {
        if (this.height !== view.h) {
            // A turned phone needs a sheet of dark its own shape
            this.height = view.h;
            this.shade = makeLayer(VIEW_W / SHRINK, view.h / SHRINK, () => {}, 1);
        }
        if (this.hole) return;
        this.hole = makeLayer(128, 128, ctx => {
            const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
            g.addColorStop(0, 'rgba(0,0,0,1)');
            g.addColorStop(0.4, 'rgba(0,0,0,0.85)');
            g.addColorStop(0.75, 'rgba(0,0,0,0.35)');
            g.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, 128, 128);
        }, 1);
    }

    draw(ctx: CanvasRenderingContext2D, theme: Theme, lights: readonly Light[], count: number, extraGloom = 0): void {
        this.prepare();
        const shade = this.shade?.canvas.getContext('2d');
        if (!this.shade || !this.hole || !shade) return;
        const w = VIEW_W / SHRINK;
        const h = view.h / SHRINK;
        shade.globalCompositeOperation = 'source-over';
        shade.clearRect(0, 0, w, h);
        shade.fillStyle = `rgba(${theme.dark},${Math.min(0.9, theme.gloom + extraGloom)})`;
        shade.fillRect(0, 0, w, h);
        shade.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < count; i++) {
            const light = lights[i];
            const r = light.radius / SHRINK;
            const x = light.x / SHRINK;
            const y = light.y / SHRINK;
            if (x + r < 0 || x - r > w || y + r < 0 || y - r > h) continue;
            shade.globalAlpha = light.strength;
            shade.drawImage(this.hole.canvas, x - r, y - r, r * 2, r * 2);
        }
        shade.globalAlpha = 1;
        // Soft gradients look the same without filtering, at a fraction of the cost
        const smooth = ctx.imageSmoothingEnabled;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(this.shade.canvas, 0, 0, VIEW_W, view.h);
        ctx.imageSmoothingEnabled = smooth;
    }
}
