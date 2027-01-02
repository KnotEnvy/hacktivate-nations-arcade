// Everything in a chamber that can change: pickups, traps, gates and lights.
import { SPIKE_GRAZE, VIEW_W } from '../core/config';
import { view } from './view';
import { TILE_SIZE as T } from '../data/TileTypes';
import type { Collectible, CollectibleType } from '../entities/Collectible';
import { LOOSE, type Trap } from '../entities/Trap';
import type { GateColor, LevelWorld, SpikeLip } from '../world/LevelWorld';
import { BASE_POSE, drawFigure } from './figure';
import { crystalShard, disc, fillPoly, glow, makeLayer, poly, rgba, stroke, type Layer } from './paint';
import type { Theme } from './theme';

const onScreen = (x: number, y: number, margin = T * 2): boolean =>
    x > -margin && x < VIEW_W + margin && y > -margin && y < view.h + margin;

/** Plates and their gates share a shape as well as a colour. */
export const GATE_STYLE: Record<GateColor, { color: string; shape: 'circle' | 'triangle' | 'square' | 'diamond' }> = {
    gray: { color: '#d5dde8', shape: 'circle' },
    red: { color: '#ff7a68', shape: 'triangle' },
    blue: { color: '#63b4ff', shape: 'square' },
    gold: { color: '#f5d76a', shape: 'diamond' },
};

export function sigil(ctx: CanvasRenderingContext2D, color: GateColor, x: number, y: number, r: number, fill: string): void {
    const shape = GATE_STYLE[color].shape;
    if (shape === 'circle') return disc(ctx, x, y, r, fill);
    if (shape === 'triangle') return fillPoly(ctx, [[x, y - r * 1.15], [x + r * 1.1, y + r * 0.8], [x - r * 1.1, y + r * 0.8]], fill);
    if (shape === 'square') return fillPoly(ctx, [[x - r * 0.85, y - r * 0.85], [x + r * 0.85, y - r * 0.85], [x + r * 0.85, y + r * 0.85], [x - r * 0.85, y + r * 0.85]], fill);
    fillPoly(ctx, [[x, y - r * 1.2], [x + r, y], [x, y + r * 1.2], [x - r, y]], fill);
}

/** Art that never changes, painted once and put up as one picture. */
const sprites = new Map<string, Layer | null>();

/**
 * Draws `paint` with its origin at (x, y), from a picture kept under `key`.
 * `reach` is how far the art goes left and right, up and down of its origin.
 * `squeeze` narrows it about the origin.
 */
function stamp(
    ctx: CanvasRenderingContext2D,
    key: string,
    x: number,
    y: number,
    reach: readonly [left: number, up: number, right: number, down: number],
    paint: (ctx: CanvasRenderingContext2D) => void,
    squeeze = 1,
): void {
    const [left, up, right, down] = reach;
    let layer = sprites.get(key);
    if (layer === undefined) {
        layer = makeLayer(left + right, up + down, c => {
            c.translate(left, up);
            paint(c);
        }, 3);
        sprites.set(key, layer);
    }
    if (layer) {
        ctx.drawImage(layer.canvas, x - left * squeeze, y - up, layer.width * squeeze, layer.height);
        return;
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(squeeze, 1);
    paint(ctx);
    ctx.restore();
}

/** The lanterns burn amber: the one warm light in a cold cavern, and no gem's colour. */
export const LANTERN = '#ffa64d';
const LANTERN_CORE = '#ffe3a6';

function paintLantern(ctx: CanvasRenderingContext2D): void {
    // An amber crystal in an iron cup, on its chain
    for (let i = 0; i < 6; i++) {
        ctx.globalAlpha = 0.85 - i * 0.13;
        ctx.fillStyle = '#4a5468';
        ctx.fillRect(-(i % 2 ? 2.5 : 1), -12 - i * 9, i % 2 ? 5 : 2, 7);
    }
    ctx.globalAlpha = 1;
    fillPoly(ctx, [[-8, 6], [8, 6], [3, 17], [-3, 17]], '#1a1d26');
    stroke(ctx, [[-9, 6], [9, 6]], '#6b6356', 2.5);
    crystalShard(ctx, -4, 6, 5, 10, '#ff8a3a', -0.45);
    crystalShard(ctx, 4, 6, 5, 9, '#ff8a3a', 0.45);
    crystalShard(ctx, 0, 6, 9, 18, LANTERN_CORE);
}

export function drawTorch(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, theme: Theme): void {
    if (!onScreen(x, y)) return;
    const f = Math.sin(time * 11 + x) * 0.5 + Math.sin(time * 17.3 + y) * 0.5;
    stamp(ctx, 'lantern', x, y, [12, 68, 12, 20], paintLantern);
    // The fire in it is light alone, so it can flicker for the price of two glows
    glow(ctx, LANTERN, x, y - 2, 36 + f * 5, 0.6);
    glow(ctx, LANTERN_CORE, x, y - 4, 10 + f * 2.5, 0.75);
    void theme;
}

export function drawSpectral(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, theme: Theme): void {
    if (!onScreen(x, y)) return;
    const bob = Math.sin(time * 1.5 + x * 0.01) * 5;
    const cy = y - 2 + bob;
    glow(ctx, theme.crystal2, x, cy, 68, 0.45 + Math.sin(time * 2.4) * 0.08);
    fillPoly(ctx, [[x, cy - 22], [x + 9, cy - 4], [x, cy + 22], [x - 9, cy - 4]], rgba(theme.crystal2, 0.8));
    fillPoly(ctx, [[x, cy - 22], [x + 9, cy - 4], [x, cy + 2]], 'rgba(255,255,255,0.55)');
    for (let i = 0; i < 3; i++) {
        const a = time * 1.1 + i * 2.1;
        crystalShard(ctx, x + Math.cos(a) * 19, cy + Math.sin(a) * 9 + 5, 4, 9, theme.crystal2, Math.cos(a) * 0.3);
    }
}

export function drawItem(ctx: CanvasRenderingContext2D, item: Collectible, camX: number, camY: number, theme: Theme): void {
    const x = item.x - camX;
    const bob = Math.sin(item.age * 3) * 3;
    const y = item.y - camY + bob;
    if (!onScreen(x, y)) return;
    if (item.type === 'owl') return drawOwl(ctx, x, item.y - camY + 4, item.age);
    drawItemIcon(ctx, item.type, x, y, item.age, theme);
    // An occasional glint says "take me"
    const t = (item.age % 2.6) / 0.35;
    if (t < 1) {
        const r = Math.sin(t * Math.PI) * 7;
        stroke(ctx, [[x + 6 - r, y - 8], [x + 6 + r, y - 8]], '#ffffff', 1.3);
        stroke(ctx, [[x + 6, y - 8 - r], [x + 6, y - 8 + r]], '#ffffff', 1.3);
    }
}

export function drawItemIcon(
    ctx: CanvasRenderingContext2D,
    type: CollectibleType,
    x: number,
    y: number,
    time: number,
    theme: Theme,
): void {
    switch (type) {
        case 'gem': {
            // Lit from within and ringed in dark: the scenery's crystals are
            // neither, so a gem is never one of them
            glow(ctx, theme.crystal, x, y, 30, 0.7);
            const turn = (7 + Math.abs(Math.sin(time * 1.8)) * 2) / 9;
            stamp(ctx, `gem${theme.crystal}`, x, y, [13, 13, 13, 14], c => paintGem(c, theme), turn);
            break;
        }
        case 'time':
            glow(ctx, '#8fd8ff', x, y, 26, 0.6);
            fillPoly(ctx, [[x - 8, y - 11], [x + 8, y - 11], [x + 1.5, y], [x + 8, y + 11], [x - 8, y + 11], [x - 1.5, y]], '#cdefff');
            fillPoly(ctx, [[x - 5, y + 9], [x + 5, y + 9], [x, y + 3]], '#3f8fd0');
            stroke(ctx, [[x - 9, y - 11], [x + 9, y - 11]], '#5a6b84', 3);
            stroke(ctx, [[x - 9, y + 11], [x + 9, y + 11]], '#5a6b84', 3);
            break;
        case 'potion_hp':
        case 'potion_max': {
            // Healing crystals, not bottles
            const big = type === 'potion_max' ? 1.35 : 1;
            glow(ctx, '#7dffb0', x, y + 2, 28 * big, 0.65);
            crystalShard(ctx, x - 5 * big, y + 11, 7 * big, 13 * big, '#6cf0a2', -0.35);
            crystalShard(ctx, x + 5 * big, y + 11, 7 * big, 12 * big, '#6cf0a2', 0.35);
            crystalShard(ctx, x, y + 12, 9 * big, 21 * big, '#a8ffcb');
            stroke(ctx, [[x - 3, y], [x + 3, y]], '#ffffff', 2.2);
            stroke(ctx, [[x, y - 3], [x, y + 3]], '#ffffff', 2.2);
            break;
        }
        case 'item_sword':
            glow(ctx, '#bfefff', x, y, 36, 0.75);
            stroke(ctx, [[x, y - 17], [x, y + 6]], '#d9f6ff', 4.5);
            stroke(ctx, [[x - 1, y - 15], [x - 1, y + 4]], '#ffffff', 1.2);
            stroke(ctx, [[x - 8, y + 7], [x + 8, y + 7]], '#c9a86a', 3.5);
            stroke(ctx, [[x, y + 9], [x, y + 15]], '#6a4a33', 4);
            break;
        case 'item_armor':
            glow(ctx, '#c4d6ea', x, y, 34, 0.6);
            fillPoly(ctx, [[x - 13, y - 9], [x - 5, y - 13], [x, y - 8], [x + 5, y - 13], [x + 13, y - 9], [x + 9, y - 2], [x + 8, y + 12], [x, y + 15], [x - 8, y + 12], [x - 9, y - 2]], '#93a9c0');
            stroke(ctx, [[x, y - 6], [x, y + 12]], '#e6f0fa', 1.6);
            break;
        case 'item_boots':
            glow(ctx, '#7fdcff', x, y, 34, 0.7);
            for (const dx of [-7, 5]) {
                fillPoly(ctx, [[x + dx - 3, y - 10], [x + dx + 3, y - 10], [x + dx + 3, y + 5], [x + dx + 9, y + 8], [x + dx + 9, y + 12], [x + dx - 3, y + 12]], '#8a6444');
                stroke(ctx, [[x + dx - 3, y - 6], [x + dx - 10, y - 10]], '#bfefff', 1.8);
                stroke(ctx, [[x + dx - 3, y - 2], [x + dx - 9, y - 3]], '#bfefff', 1.8);
            }
            break;
        case 'item_heart': {
            const beat = 1 + Math.max(0, Math.sin(time * 5)) * 0.1;
            glow(ctx, '#ff7ac8', x, y, 38 * beat, 0.85);
            fillPoly(ctx, [[x, y + 13 * beat], [x - 13 * beat, y - 2], [x - 8 * beat, y - 10 * beat], [x, y - 4], [x + 8 * beat, y - 10 * beat], [x + 13 * beat, y - 2]], '#ff7ac8');
            fillPoly(ctx, [[x - 8 * beat, y - 8 * beat], [x - 1, y - 3], [x - 6, y + 2]], 'rgba(255,255,255,0.7)');
            break;
        }
        case 'owl':
            drawOwl(ctx, x, y + 12, time);
            break;
    }
}

/** A cut gem, nine wide at its girdle, about its own middle. */
function paintGem(ctx: CanvasRenderingContext2D, theme: Theme): void {
    const w = 9;
    const shape: Array<[number, number]> = [[-w, -3], [-w * 0.5, -9], [w * 0.5, -9], [w, -3], [0, 10]];
    poly(ctx, shape);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4.2;
    ctx.strokeStyle = '#030a12';
    ctx.stroke();
    fillPoly(ctx, shape, theme.crystal);
    // The crown catches the light; the pavilion's far side is in shade
    fillPoly(ctx, [[-w, -3], [-w * 0.5, -9], [w * 0.5, -9], [w, -3]], '#f4ffff');
    fillPoly(ctx, [[0, -3], [w, -3], [0, 10]], rgba(theme.crystal2, 0.85));
    fillPoly(ctx, [[-w * 0.45, -3], [w * 0.45, -3], [0, 10]], 'rgba(255,255,255,0.5)');
    stroke(ctx, [[-w, -3], [w, -3]], 'rgba(3,10,18,0.35)', 1);
    // A hard white spark on its shoulder
    fillPoly(ctx, [[-5, -10.5], [-4.2, -7.3], [-1, -6.5], [-4.2, -5.7], [-5, -2.5], [-5.8, -5.7], [-9, -6.5], [-5.8, -7.3]], '#ffffff');
}

/** The Golden Owl on its perch. (x, y) is the middle of its tile. */
export function drawOwl(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, scale = 1): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    glow(ctx, '#ffd978', 0, -6, 76 + Math.sin(time * 1.6) * 6, 0.6);
    for (let i = 0; i < 8; i++) {
        const a = time * 0.25 + (i * Math.PI) / 4;
        stroke(ctx, [[Math.cos(a) * 24, -6 + Math.sin(a) * 24], [Math.cos(a) * 40, -6 + Math.sin(a) * 40]], 'rgba(255,217,120,0.3)', 2);
    }
    fillPoly(ctx, [[-14, 20], [14, 20], [10, 12], [-10, 12]], '#4a4260');
    // Body, wings, head
    fillPoly(ctx, [[-12, 12], [-14, -6], [-10, -16], [10, -16], [14, -6], [12, 12]], '#e9b64c');
    fillPoly(ctx, [[-14, -6], [-7, -3], [-6, 11], [-12, 12]], '#c48a2a');
    fillPoly(ctx, [[14, -6], [7, -3], [6, 11], [12, 12]], '#c48a2a');
    fillPoly(ctx, [[-11, -14], [-11, -27], [-5, -21], [5, -21], [11, -27], [11, -14], [6, -8], [-6, -8]], '#f7cc66');
    const blink = time % 4 < 0.14;
    for (const ex of [-5, 5]) {
        disc(ctx, ex, -15, 4, '#fff6d8');
        if (blink) stroke(ctx, [[ex - 3, -15], [ex + 3, -15]], '#3a2a10', 1.6);
        else disc(ctx, ex, -15, 1.9, '#2a1a08');
    }
    fillPoly(ctx, [[-2.5, -11], [2.5, -11], [0, -6]], '#a86a1a');
    for (let i = 0; i < 3; i++) stroke(ctx, [[-5 + i * 5, 0], [-3 + i * 5, 3], [-1 + i * 5, 0]], '#c48a2a', 1.3);
    ctx.restore();
}

/**
 * The edge of a spike bed: a striped cap on the footing, as wide as the slip
 * the ledge forgives, and a bright line down the wall of the pit.
 */
export function drawLip(ctx: CanvasRenderingContext2D, lip: SpikeLip, camX: number, camY: number): void {
    const x = lip.x - camX;
    const y = lip.y - camY;
    if (!onScreen(x - T / 2, y)) return;
    const block = SPIKE_GRAZE / 3;
    for (let i = 0; i < 3; i++) {
        ctx.fillStyle = i % 2 ? '#2a1a12' : '#ffd166';
        ctx.fillRect(lip.side < 0 ? x - block * (i + 1) : x + block * i, y, block, 6);
    }
    ctx.fillStyle = '#fff1c4';
    ctx.fillRect(lip.side < 0 ? x - 2.5 : x, y, 2.5, 20);
}

export function drawTrap(ctx: CanvasRenderingContext2D, trap: Trap, camX: number, camY: number, time: number, theme: Theme): void {
    let x = trap.x - camX;
    const y = trap.y - camY;
    if (!onScreen(x, y)) return;
    if (trap.type === 'spikes') {
        const rise = 9 + trap.extended * 22;
        // A red bed under pale steel: danger by shape and by colour
        glow(ctx, '#ff5a4e', x + T / 2, y + T - 6, 30, 0.55);
        ctx.fillStyle = theme.rockDeep;
        ctx.fillRect(x, y + T - 7, T, 7);
        ctx.fillStyle = '#e0564c';
        ctx.fillRect(x, y + T - 7, T, 2.5);
        for (let i = 0; i < 5; i++) {
            const h = rise * (i % 2 ? 0.8 : 1);
            const sx = x + 5 + i * 9.5;
            fillPoly(ctx, [[sx - 4.5, y + T - 4], [sx, y + T - 4 - h], [sx + 4.5, y + T - 4]], trap.extended > 0.6 ? '#f4fbff' : '#c3d6ea');
            fillPoly(ctx, [[sx, y + T - 4 - h], [sx + 4.5, y + T - 4], [sx, y + T - 4]], '#7d93ad');
            disc(ctx, sx, y + T - 4 - h, 1.3, '#ffffff');
        }
        return;
    }
    if (trap.type === 'chomper') {
        const warning = trap.biteWarning;
        const t = trap.phase % 1.7;
        // 0 open, 1 shut
        const shut = trap.deadly ? 1 : t > 0.95 && t < 1.2 ? 1 - (t - 0.95) / 0.25 : 0;
        const jitter = warning > 0 ? Math.sin(time * 80) * 2 : 0;
        const reach = 4 + shut * 20 + (warning > 0 ? 3 : 0);
        ctx.fillStyle = '#20222e';
        ctx.fillRect(x + 4, y - 3, T - 8, 8);
        ctx.fillRect(x + 4, y + T - 5, T - 8, 8);
        for (const [base, dir] of [[y + 4, 1], [y + T - 4, -1]] as const) {
            for (let i = 0; i < 3; i++) {
                const sx = x + 12 + i * 12 + jitter + (dir < 0 ? 6 : 0);
                fillPoly(ctx, [[sx - 7, base], [sx, base + dir * reach], [sx + 7, base]], '#cfd8e6');
                fillPoly(ctx, [[sx, base + dir * reach], [sx + 7, base], [sx, base]], '#76839a');
            }
        }
        // The lamp on the jaw goes bright just before it closes
        glow(ctx, '#ff6b5e', x + T / 2, y - 1, 12, warning > 0 || trap.deadly ? 1 : 0.15);
        disc(ctx, x + T / 2, y - 1, 2.6, warning > 0 || trap.deadly ? '#ffd0c8' : '#6a3a3a');
        return;
    }
    // Crumbling ledge
    if (trap.state === 'fallen') {
        if (trap.crackTime < 0.5) {
            ctx.globalAlpha = 1 - trap.crackTime * 2;
            const drop = trap.crackTime * trap.crackTime * 700;
            for (let i = 0; i < 4; i++) fillPoly(ctx, [[x + i * 12, y + drop + i * 6], [x + i * 12 + 10, y + drop + 2], [x + i * 12 + 8, y + drop + 12]], theme.rock);
            ctx.globalAlpha = 1;
        } else if (trap.crackTime > LOOSE.gone - 0.6) {
            ctx.globalAlpha = (trap.crackTime - (LOOSE.gone - 0.6)) / 0.6 * 0.6;
            ctx.fillStyle = theme.rockLip;
            ctx.fillRect(x, y, T, 4);
            ctx.globalAlpha = 1;
        }
        return;
    }
    if (trap.state === 'cracking') x += Math.sin(time * 90) * 2;
    fillPoly(ctx, [[x, y], [x + T, y], [x + T - 4, y + 11], [x + 27, y + 15], [x + 10, y + 12], [x + 2, y + 9]], theme.rock);
    ctx.fillStyle = theme.rockLip;
    ctx.fillRect(x, y, T, 3);
    // Cracks show it for what it is before anyone steps on it
    const dark = 'rgba(0,0,0,0.75)';
    stroke(ctx, [[x + 14, y], [x + 18, y + 6], [x + 15, y + 12]], dark, 2);
    stroke(ctx, [[x + 33, y], [x + 29, y + 7], [x + 35, y + 11]], dark, 2);
    if (trap.state === 'cracking') stroke(ctx, [[x + 3, y + 3], [x + 22, y + 9], [x + 45, y + 4]], dark, 2);
}

export function drawMechanisms(ctx: CanvasRenderingContext2D, world: LevelWorld, camX: number, camY: number, time: number, theme: Theme): void {
    for (const plate of world.plates) {
        const x = plate.tileX * T - camX;
        const y = plate.tileY * T - camY;
        if (!onScreen(x, y)) continue;
        const style = GATE_STYLE[plate.color];
        const sink = plate.pressed ? 4 : 0;
        const base = y + T;
        fillPoly(ctx, [[x + 4, base], [x + 9, base - 9 + sink], [x + T - 9, base - 9 + sink], [x + T - 4, base]], theme.rockDeep);
        stroke(ctx, [[x + 9, base - 9 + sink], [x + T - 9, base - 9 + sink]], style.color, 3);
        glow(ctx, style.color, x + T / 2, base - 10, 24, plate.pressed ? 0.8 : 0.3 + Math.sin(time * 3) * 0.15);
        sigil(ctx, plate.color, x + T / 2, base - 22 + (plate.pressed ? 6 : Math.sin(time * 2.5) * 2), 5, style.color);
    }
    for (const gate of world.gates) {
        const x = gate.tileX * T - camX;
        const y = gate.tileY * T - camY;
        if (!onScreen(x, y)) continue;
        const style = GATE_STYLE[gate.color];
        const lift = gate.openProgress * (T - 6);
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, T, T);
        ctx.clip();
        ctx.translate(0, -lift);
        ctx.fillStyle = '#2b303d';
        ctx.fillRect(x + 3, y, T - 6, T);
        for (let i = 0; i < 4; i++) {
            ctx.fillStyle = '#4c5366';
            ctx.fillRect(x + 6 + i * 10.5, y, 5, T - 5);
            fillPoly(ctx, [[x + 6 + i * 10.5, y + T - 5], [x + 11 + i * 10.5, y + T - 5], [x + 8.5 + i * 10.5, y + T]], '#4c5366');
        }
        ctx.fillStyle = '#1b1f2a';
        ctx.fillRect(x + 3, y + 8, T - 6, 4);
        ctx.fillRect(x + 3, y + T - 16, T - 6, 4);
        disc(ctx, x + T / 2, y + T / 2, 11, '#151823');
        sigil(ctx, gate.color, x + T / 2, y + T / 2, 6, style.color);
        ctx.restore();
        ctx.fillStyle = '#20242f';
        ctx.fillRect(x - 3, y, 6, T);
        ctx.fillRect(x + T - 3, y, 6, T);
        if (!gate.open) glow(ctx, style.color, x + T / 2, y + T / 2, 30, 0.35);
    }
}

export function drawDoor(ctx: CanvasRenderingContext2D, world: LevelWorld, locked: boolean, camX: number, camY: number, time: number, theme: Theme): void {
    if (!world.door) return;
    const x = world.door.tileX * T - camX;
    const y = world.door.tileY * T - camY;
    if (!onScreen(x, y, T * 3)) return;
    const cx = x + T / 2;
    const floor = y + T;
    const light = locked ? '#ff6b5e' : theme.crystal;
    glow(ctx, light, cx, floor - 34, 66, locked ? 0.3 : 0.55 + Math.sin(time * 2) * 0.08);
    const arch = (inset: number): void => {
        poly(ctx, [
            [cx - 26 + inset, floor], [cx - 26 + inset, floor - 48], [cx - 16 + inset * 0.6, floor - 66 + inset],
            [cx, floor - 74 + inset], [cx + 16 - inset * 0.6, floor - 66 + inset], [cx + 26 - inset, floor - 48], [cx + 26 - inset, floor],
        ]);
    };
    arch(0);
    ctx.fillStyle = theme.rock;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = theme.rockLip;
    ctx.stroke();
    arch(8);
    ctx.fillStyle = locked ? '#1a0d12' : rgba(theme.crystal, 0.75);
    ctx.fill();
    if (locked) {
        stroke(ctx, [[cx - 17, floor - 50], [cx + 17, floor - 10]], '#8a93a6', 4);
        stroke(ctx, [[cx + 17, floor - 50], [cx - 17, floor - 10]], '#8a93a6', 4);
        disc(ctx, cx, floor - 30, 8, '#3a404f');
        disc(ctx, cx, floor - 32, 2.6, '#ff8a7a');
    } else {
        for (let i = 0; i < 4; i++) {
            const rise = (time * 22 + i * 15) % 56;
            disc(ctx, cx - 10 + ((i * 13) % 22), floor - 4 - rise, 1.8, 'rgba(255,255,255,0.8)');
        }
    }
    crystalShard(ctx, cx, floor - 70, 8, 13, theme.crystal2);
}

/** The trapped seeker: pinned under stone, or resting where Kael set them. */
export function drawSeeker(ctx: CanvasRenderingContext2D, x: number, floor: number, time: number, freed: boolean, abandonedDark: boolean): void {
    if (!onScreen(x, floor)) return;
    ctx.save();
    ctx.translate(x, floor);
    if (freed) glow(ctx, '#7dffb0', 0, -16, 40, 0.5);
    else if (!abandonedDark) glow(ctx, '#ffc978', -12, -14, 44, 0.45 + Math.sin(time * 9) * 0.08);
    ctx.translate(freed ? 0 : 4, freed ? 2 : 4);
    drawFigure(
        ctx,
        { ...BASE_POSE, hip: 9, lean: -0.5, nod: 0.4, legFront: [1.45, 0.1], legBack: [1.2, 0.2], armFront: [0.5, 0.6], armBack: [-0.4, 0.2] },
        { outline: '#07090e', skin: '#c9a184', hair: '#4a3a52', tunic: '#6a5a7a', tunicShade: '#4a3d58', legs: '#3a3346', boots: '#2c2430', trim: '#b9a67a', eye: '#140e18' },
        { head: 'hood' },
        time,
    );
    ctx.restore();
    if (!freed) fillPoly(ctx, [[x + 8, floor], [x + 10, floor - 12], [x + 20, floor - 16], [x + 30, floor - 9], [x + 29, floor]], '#3c4052');
}
