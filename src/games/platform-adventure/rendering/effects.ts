// Sparks, dust, shards, floating numbers and flashes. All in world space
// except the flash.
import { getPlayerSettings } from '@/lib/playerSettings';
import { screenFlash } from '@/games/shared/fx/comfort';
import { ParticlePool } from '@/games/shared/fx/juice';
import { monoFont } from '@/games/shared/hud/canvasUi';
import { VIEW_W, ZOOM } from '../core/config';
import { disc, fillPoly, glow, rgba, stroke } from './paint';
import { view } from './view';

const DOT = 0;
const SHARD = 1;
const DUST = 2;
const SPARK = 3;

/** A mark left where something struck: it grows and is gone, and never drifts. */
interface Mark {
    kind: 'star' | 'ring';
    x: number;
    y: number;
    color: string;
    size: number;
    life: number;
    max: number;
}

interface Popup {
    x: number;
    y: number;
    text: string;
    color: string;
    life: number;
}

export class Effects {
    private readonly pool = new ParticlePool(360);
    private popups: Popup[] = [];
    private marks: Mark[] = [];
    private flash = { color: '#ffffff', alpha: 0, fade: 1 };
    private moteTimer = 0;

    clear(): void {
        this.pool.clear();
        this.popups = [];
        this.marks = [];
        this.flash.alpha = 0;
    }

    burst(x: number, y: number, color: string, count: number, speed: number, kind: 'dot' | 'shard' | 'spark' = 'dot', dir = 0): void {
        for (let i = 0; i < count; i++) {
            const angle = dir ? (dir > 0 ? 0 : Math.PI) + (Math.random() - 0.5) * 1.8 : Math.random() * Math.PI * 2;
            const v = speed * (0.35 + Math.random() * 0.65);
            this.pool.spawn({
                x, y,
                vx: Math.cos(angle) * v,
                vy: Math.sin(angle) * v - speed * 0.2,
                life: 0.3 + Math.random() * 0.45,
                size: kind === 'shard' ? 4 + Math.random() * 4 : 1.6 + Math.random() * 2,
                color,
                gravity: kind === 'shard' ? 620 : 300,
                drag: 2,
                spin: (Math.random() - 0.5) * 14,
                kind: kind === 'shard' ? SHARD : kind === 'spark' ? SPARK : DOT,
            });
        }
    }

    dust(x: number, y: number, count: number, spread: number): void {
        for (let i = 0; i < count; i++) {
            this.pool.spawn({
                x: x + (Math.random() - 0.5) * 18,
                y: y - 2,
                vx: (Math.random() - 0.5) * spread,
                vy: -8 - Math.random() * 30,
                life: 0.25 + Math.random() * 0.35,
                size: 2.5 + Math.random() * 3,
                color: '#8fa0b4',
                drag: 4,
                kind: DUST,
            });
        }
    }

    /** Slow motes hanging in the air around the view. */
    ambience(dt: number, camX: number, camY: number, color: string): void {
        if (getPlayerSettings().reducedMotion) return;
        this.moteTimer -= dt;
        if (this.moteTimer > 0) return;
        this.moteTimer = 0.14;
        this.pool.spawn({
            x: camX + (Math.random() * VIEW_W) / ZOOM,
            y: camY + (Math.random() * view.h) / ZOOM,
            vx: (Math.random() - 0.5) * 9,
            vy: -5 - Math.random() * 9,
            life: 2.5 + Math.random() * 2,
            size: 0.8 + Math.random() * 1.2,
            color,
            kind: DOT,
        });
    }

    /** The point of a blow: a four-pointed star inside a widening ring. */
    impact(x: number, y: number, color: string, size = 1): void {
        this.marks.push({ kind: 'star', x, y, color, size, life: 0.2, max: 0.2 });
        if (this.marks.length > 10) this.marks.shift();
    }

    /** Weight coming down on stone: a flat ring running out along the floor. */
    thud(x: number, y: number, size = 1): void {
        this.marks.push({ kind: 'ring', x, y, color: '#c3cfdf', size, life: 0.26, max: 0.26 });
        if (this.marks.length > 10) this.marks.shift();
    }

    popup(x: number, y: number, text: string, color = '#eaf6ff'): void {
        this.popups.push({ x, y, text, color, life: 1.1 });
        if (this.popups.length > 8) this.popups.shift();
    }

    flashScreen(color: string, alpha: number, seconds: number): void {
        this.flash = { color, alpha, fade: alpha / seconds };
    }

    update(dt: number): void {
        this.pool.update(dt);
        const rise = getPlayerSettings().reducedMotion ? 0 : 34;
        for (const p of this.popups) {
            p.life -= dt;
            p.y -= rise * dt;
        }
        this.popups = this.popups.filter(p => p.life > 0);
        if (this.marks.length) {
            for (const m of this.marks) m.life -= dt;
            this.marks = this.marks.filter(m => m.life > 0);
        }
        this.flash.alpha = Math.max(0, this.flash.alpha - this.flash.fade * dt);
    }

    draw(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
        // Reduce motion keeps the sparks of a blow; nothing that drifts.
        const calm = getPlayerSettings().reducedMotion;
        this.pool.forEach((p, t) => {
            if (calm && p.kind !== SPARK) return;
            const x = p.x - camX;
            const y = p.y - camY;
            if (x < -20 || x > VIEW_W + 20 || y < -20 || y > view.h + 20) return;
            ctx.globalAlpha = Math.min(1, t * 1.8);
            if (p.kind === SHARD) {
                const c = Math.cos(p.rotation) * p.size;
                const s = Math.sin(p.rotation) * p.size;
                fillPoly(ctx, [[x + c, y + s], [x - s * 0.5, y + c * 0.5], [x - c, y - s]], p.color);
            } else if (p.kind === SPARK) {
                stroke(ctx, [[x, y], [x - p.vx * 0.035, y - p.vy * 0.035]], p.color, p.size);
            } else if (p.kind === DUST) {
                ctx.globalAlpha = t * 0.45;
                disc(ctx, x, y, p.size * (1.6 - t * 0.6), p.color);
            } else {
                if (p.life > 1) ctx.globalAlpha = Math.min(0.8, (p.maxLife - p.life) * 1.5);
                disc(ctx, x, y, p.size, p.color);
                if (p.size > 2.4) glow(ctx, '#ffffff', x, y, p.size * 3, 0.25);
            }
        });
        for (const m of this.marks) {
            const x = m.x - camX;
            const y = m.y - camY;
            if (x < -60 || x > VIEW_W + 60 || y < -60 || y > view.h + 60) continue;
            // With Reduce motion on it is one still shape that fades
            const t = calm ? 0.5 : 1 - m.life / m.max;
            const fade = m.life / m.max;
            if (m.kind === 'ring') {
                if (calm) continue;
                ctx.globalAlpha = fade * 0.6;
                ctx.lineWidth = 2;
                ctx.strokeStyle = m.color;
                ctx.beginPath();
                ctx.ellipse(x, y, (8 + t * 36) * m.size, (2 + t * 3) * m.size, 0, 0, Math.PI * 2);
                ctx.stroke();
                continue;
            }
            const reach = (10 + t * 12) * m.size;
            const waist = 2.2 * m.size * fade + 0.6;
            ctx.globalAlpha = Math.min(1, fade * 1.5);
            fillPoly(ctx, [
                [x - reach, y], [x - waist, y - waist], [x, y - reach * 0.8], [x + waist, y - waist],
                [x + reach, y], [x + waist, y + waist], [x, y + reach * 0.8], [x - waist, y + waist],
            ], m.color);
            fillPoly(ctx, [[x - reach * 0.5, y], [x, y - waist], [x + reach * 0.5, y], [x, y + waist]], '#ffffff');
            ctx.globalAlpha = fade * 0.7;
            ctx.lineWidth = 1.5 + fade * 2;
            ctx.strokeStyle = m.color;
            ctx.beginPath();
            ctx.arc(x, y, (7 + t * 20) * m.size, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.globalAlpha = 1;
    }

    drawPopups(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
        // Drawn inside the chamber's zoom: upright, 23 there is 28 on the canvas
        ctx.font = monoFont(view.tall ? 23 : 19, 800);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const p of this.popups) {
            ctx.globalAlpha = Math.min(1, p.life * 2.5);
            ctx.lineWidth = 4;
            ctx.strokeStyle = 'rgba(4,6,10,0.85)';
            ctx.strokeText(p.text, p.x - camX, p.y - camY);
            ctx.fillStyle = p.color;
            ctx.fillText(p.text, p.x - camX, p.y - camY);
        }
        ctx.globalAlpha = 1;
    }

    drawFlash(ctx: CanvasRenderingContext2D): void {
        const alpha = screenFlash(this.flash.alpha);
        if (alpha <= 0.005) return;
        ctx.fillStyle = rgba(this.flash.color, alpha);
        ctx.fillRect(0, 0, VIEW_W, view.h);
    }
}
