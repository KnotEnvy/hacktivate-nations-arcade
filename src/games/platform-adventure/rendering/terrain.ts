// Rock, ledges and fixed decoration, painted into chunks the first time they
// come on screen.
import { createRng } from '@/games/shared/fx/juice';
import { VIEW_H, VIEW_W, ZOOM } from '../core/config';
import { view } from './view';
import { TILE_SIZE as T } from '../data/TileTypes';
import { getTileAt } from '../levels/LevelData';
import type { LevelWorld } from '../world/LevelWorld';
import { crystalShard, disc, drawLayer, fillPoly, glow, makeLayer, onPixel, rgba, screenScale, stroke, type Layer } from './paint';
import type { Theme } from './theme';

const CHUNK = 8;
const SPAN = CHUNK * T;
/** Art may spill over its tile; chunks carry this much margin. */
const BLEED = 16;
/** More than a screenful of chunks, and no more: they are large. An upright phone's screenful is taller. */
const kept = (): number => (view.tall ? 18 : 12);

const tileRng = (tx: number, ty: number): (() => number) => createRng(tx * 7919 + ty * 104729 + 13);

export class Terrain {
    private chunks = new Map<string, Layer | null>();
    /** Chunk pixels per world pixel: the world is drawn zoomed. */
    private scale = 0;

    constructor(private readonly world: LevelWorld, private readonly theme: Theme) {}

    private isRock(tx: number, ty: number): boolean {
        if (tx < 0 || ty < 0 || tx >= this.world.width || ty >= this.world.height) return true;
        const tile = getTileAt(this.world.definition, tx, ty);
        return tile === 'wall' || tile === 'floor';
    }

    draw(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
        const scale = screenScale(ctx) * ZOOM;
        if (scale !== this.scale) {
            this.scale = scale;
            this.chunks.clear();
        }
        const first = Math.floor(camX / SPAN);
        const last = Math.floor((camX + VIEW_W) / SPAN);
        const top = Math.floor(camY / SPAN);
        const bottom = Math.floor((camY + (view.tall ? view.h / ZOOM : VIEW_H)) / SPAN);
        for (let cy = top; cy <= bottom; cy++) {
            for (let cx = first; cx <= last; cx++) {
                drawLayer(ctx, this.chunk(cx, cy), onPixel(cx * SPAN - BLEED - camX, scale), onPixel(cy * SPAN - BLEED - camY, scale));
            }
        }
    }

    private chunk(cx: number, cy: number): Layer | null {
        const key = `${cx},${cy}`;
        let layer = this.chunks.get(key);
        if (layer !== undefined) {
            // Most recently used goes to the back of the queue.
            this.chunks.delete(key);
            this.chunks.set(key, layer);
            return layer;
        }
        layer = makeLayer(SPAN + BLEED * 2, SPAN + BLEED * 2, ctx => {
            ctx.translate(BLEED - cx * SPAN, BLEED - cy * SPAN);
            const each = (paint: (tx: number, ty: number) => void): void => {
                for (let ty = cy * CHUNK; ty < (cy + 1) * CHUNK; ty++) {
                    for (let tx = cx * CHUNK; tx < (cx + 1) * CHUNK; tx++) {
                        // Above the chamber is the rock it was cut from: an upright phone can see it
                        if (tx < this.world.width && ty < this.world.height && tx >= 0) paint(tx, ty);
                    }
                }
            };
            each((tx, ty) => ty >= 0 && this.decor(ctx, tx, ty));
            each((tx, ty) => {
                if (this.isRock(tx, ty) && !this.world.isSecretCell(tx, ty)) this.rock(ctx, tx, ty);
                else if (getTileAt(this.world.definition, tx, ty) === 'platform') this.ledge(ctx, tx, ty);
            });
        }, this.scale);
        this.chunks.set(key, layer);
        if (this.chunks.size > kept()) this.chunks.delete(this.chunks.keys().next().value as string);
        return layer;
    }

    private rock(ctx: CanvasRenderingContext2D, tx: number, ty: number): void {
        const theme = this.theme;
        const rng = tileRng(tx, ty);
        const x = tx * T;
        const y = ty * T;
        const open = {
            top: !this.isRock(tx, ty - 1),
            bottom: !this.isRock(tx, ty + 1),
            left: !this.isRock(tx - 1, ty),
            right: !this.isRock(tx + 1, ty),
        };
        const buried = !open.top && !open.bottom && !open.left && !open.right;
        ctx.fillStyle = buried ? theme.rockDeep : theme.rock;
        ctx.fillRect(x, y, T + 0.5, T + 0.5);

        // Broken stone faces
        for (let i = 0; i < 3; i++) {
            const sx = x + 4 + rng() * (T - 20);
            const sy = y + 6 + rng() * (T - 20);
            const w = 10 + rng() * 14;
            const h = 7 + rng() * 9;
            fillPoly(ctx, [[sx, sy + h * 0.4], [sx + w * 0.35, sy], [sx + w, sy + h * 0.25], [sx + w * 0.8, sy + h], [sx + w * 0.2, sy + h * 0.9]],
                i ? 'rgba(0,0,0,0.17)' : 'rgba(255,255,255,0.045)');
        }
        if (rng() < 0.09) stroke(ctx, [[x + 6 + rng() * 14, y + 8], [x + 18 + rng() * 10, y + 22 + rng() * 6], [x + 14 + rng() * 20, y + 40]], rgba(theme.crystal, 0.3), 1.2);

        if (open.left) {
            ctx.fillStyle = 'rgba(0,0,0,0.28)';
            ctx.fillRect(x + 5, y, 6, T);
            stroke(ctx, [[x + 1, y], [x + 2 + rng() * 2, y + T * 0.45], [x + 1, y + T]], rgba(theme.rockLip, 0.75), 2);
        }
        if (open.right) {
            ctx.fillStyle = 'rgba(0,0,0,0.28)';
            ctx.fillRect(x + T - 11, y, 6, T);
            stroke(ctx, [[x + T - 1, y], [x + T - 2 - rng() * 2, y + T * 0.55], [x + T - 1, y + T]], rgba(theme.rockLip, 0.75), 2);
        }
        if (open.bottom) {
            ctx.fillStyle = 'rgba(0,0,0,0.3)';
            ctx.fillRect(x, y + T - 8, T, 8);
            for (let i = 0; i < 3; i++) {
                if (rng() > 0.55) continue;
                const sx = x + 6 + i * 15 + rng() * 4;
                fillPoly(ctx, [[sx - 4, y + T - 1], [sx + 4, y + T - 1], [sx, y + T + 4 + rng() * 9]], theme.rockDeep);
            }
        }
        if (open.top) {
            const lip: Array<[number, number]> = [[x, y]];
            for (let i = 0; i <= 4; i++) lip.push([x + i * 12, y + 6 + rng() * 5]);
            lip.push([x + T, y]);
            fillPoly(ctx, lip, rgba(theme.rockLip, 0.62));
            ctx.fillStyle = theme.rockLip;
            ctx.fillRect(x, y, T + 0.5, 3);
            ctx.fillStyle = 'rgba(255,255,255,0.3)';
            ctx.fillRect(x, y, T + 0.5, 1);
            if (rng() < 0.4) {
                const mx = x + 8 + rng() * 30;
                for (let i = -2; i <= 2; i++) stroke(ctx, [[mx + i * 3, y + 1], [mx + i * 4 + (rng() - 0.5) * 3, y - 4 - rng() * 5]], rgba(theme.moss, 0.85), 1.6);
            }
            if (rng() < 0.13) {
                const gx = x + 10 + rng() * 28;
                glow(ctx, theme.crystal, gx, y - 5, 20, 0.35);
                crystalShard(ctx, gx, y + 2, 5, 9 + rng() * 6, theme.crystal, -0.3);
                crystalShard(ctx, gx + 4, y + 2, 4, 6 + rng() * 4, theme.crystal, 0.45);
            }
        }
    }

    private ledge(ctx: CanvasRenderingContext2D, tx: number, ty: number): void {
        const theme = this.theme;
        const rng = tileRng(tx, ty);
        const x = tx * T;
        const y = ty * T;
        const isLedge = (dx: number): boolean => getTileAt(this.world.definition, tx + dx, ty) === 'platform' || this.isRock(tx + dx, ty);
        const left = isLedge(-1);
        const right = isLedge(1);
        fillPoly(ctx, [
            [x + (left ? 0 : 3), y], [x + T - (right ? 0 : 3), y], [x + T - (right ? 0 : 6), y + 10],
            [x + 30 + rng() * 8, y + 14 + rng() * 5], [x + 12 + rng() * 8, y + 13 + rng() * 4], [x + (left ? 0 : 7), y + 10],
        ], theme.rock);
        fillPoly(ctx, [[x + (left ? 0 : 6), y + 8], [x + T - (right ? 0 : 6), y + 8], [x + T / 2, y + 15]], 'rgba(0,0,0,0.25)');
        ctx.fillStyle = theme.rockLip;
        ctx.fillRect(x + (left ? 0 : 3), y, T - (left ? 0 : 3) - (right ? 0 : 3) + 0.5, 4);
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(x + (left ? 0 : 3), y, T - (left ? 0 : 3) - (right ? 0 : 3) + 0.5, 1);
        stroke(ctx, [[x + 8, y + 7], [x + 18 + rng() * 6, y + 8], [x + 34, y + 6 + rng() * 3]], rgba(theme.crystal, 0.45), 1.2);
        // A crystal tooth under each free end
        if (!left) crystalShard(ctx, x + 9, y + 10, 5, 11, theme.crystal, Math.PI - 0.15);
        if (!right) crystalShard(ctx, x + T - 9, y + 10, 5, 9, theme.crystal, Math.PI + 0.15);
    }

    private decor(ctx: CanvasRenderingContext2D, tx: number, ty: number): void {
        const theme = this.theme;
        const x = tx * T;
        const y = ty * T;
        const cx = x + T / 2;
        const floor = y + T;
        switch (getTileAt(this.world.definition, tx, ty)) {
            case 'pillar':
                ctx.fillStyle = theme.rockDeep;
                ctx.fillRect(cx - 10, y, 20, T);
                ctx.fillStyle = rgba(theme.rockLip, 0.5);
                ctx.fillRect(cx - 14, y, 28, 5);
                ctx.fillRect(cx - 10, y + 5, 3, T - 5);
                ctx.fillRect(cx + 1, y + 5, 2, T - 5);
                break;
            case 'skeleton': {
                const bone = 'rgba(214,208,188,0.75)';
                disc(ctx, cx - 9, floor - 9, 6, bone);
                disc(ctx, cx - 11, floor - 10, 1.6, theme.rockDeep);
                disc(ctx, cx - 6, floor - 10, 1.6, theme.rockDeep);
                stroke(ctx, [[cx - 2, floor - 6], [cx + 14, floor - 4]], bone, 2.5);
                for (let i = 0; i < 4; i++) stroke(ctx, [[cx + i * 3, floor - 11], [cx + 2 + i * 3, floor - 6], [cx + i * 3, floor - 2]], bone, 1.5);
                stroke(ctx, [[cx - 18, floor - 2], [cx + 2, floor - 14]], 'rgba(160,170,185,0.7)', 2);
                break;
            }
            case 'inscription': {
                glow(ctx, theme.crystal, cx, floor - 24, 34, 0.3);
                fillPoly(ctx, [[cx - 16, floor], [cx - 16, floor - 34], [cx - 9, floor - 42], [cx + 9, floor - 42], [cx + 16, floor - 34], [cx + 16, floor]], theme.rock);
                stroke(ctx, [[cx - 16, floor], [cx - 16, floor - 34], [cx - 9, floor - 42], [cx + 9, floor - 42], [cx + 16, floor - 34], [cx + 16, floor]], theme.rockLip, 2);
                const rng = tileRng(tx, ty);
                for (let row = 0; row < 3; row++) {
                    for (let col = 0; col < 3; col++) {
                        const rx = cx - 10 + col * 8;
                        const ry = floor - 32 + row * 9;
                        stroke(ctx, [[rx, ry], [rx + 3 + rng() * 2, ry + (rng() - 0.5) * 5], [rx + 1, ry + 4]], rgba(theme.crystal, 0.9), 1.3);
                    }
                }
                break;
            }
            case 'journal':
                fillPoly(ctx, [[cx - 18, floor], [cx - 14, floor - 12], [cx + 14, floor - 12], [cx + 18, floor]], theme.rock);
                fillPoly(ctx, [[cx - 13, floor - 13], [cx - 1, floor - 17], [cx - 1, floor - 12]], '#e8dcc0');
                fillPoly(ctx, [[cx + 13, floor - 13], [cx + 1, floor - 17], [cx + 1, floor - 12]], '#d8c9a6');
                stroke(ctx, [[cx - 14, floor - 12], [cx, floor - 15], [cx + 14, floor - 12]], '#6b4a34', 2.5);
                break;
            default:
                break;
        }
    }

    /** False rock over a secret; it thins away once found. A glint gives it away. */
    drawSecrets(ctx: CanvasRenderingContext2D, camX: number, camY: number, time: number): void {
        for (const secret of this.world.secrets) {
            if (secret.reveal >= 1) continue;
            for (const cell of secret.cells) {
                const x = cell.x * T - camX;
                const y = cell.y * T - camY;
                if (x < -T || x > VIEW_W || y < -T || y > view.h) continue;
                ctx.save();
                ctx.globalAlpha = 1 - secret.reveal;
                ctx.translate(-camX, -camY);
                this.rock(ctx, cell.x, cell.y);
                ctx.restore();
                if (secret.found) continue;
                const rng = tileRng(cell.x, cell.y);
                stroke(ctx, [[x + 10 + rng() * 6, y + 6], [x + 22, y + 20 + rng() * 8], [x + 17 + rng() * 8, y + 42]], rgba(this.theme.crystal, 0.45), 1.2);
                const spark = Math.sin(time * 1.7 + cell.x) ;
                if (spark > 0.9) glow(ctx, this.theme.crystal, x + 22, y + 24, 16, (spark - 0.9) * 10);
            }
        }
    }
}
