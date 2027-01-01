// Kael: how each thing he does looks, and the scarf that follows him.
import { getPlayerSettings } from '@/lib/playerSettings';
import { TILE_SIZE } from '../data/TileTypes';
import type { Player } from '../entities/Player';
import type { TileWorld } from '../world/physics';
import { BASE_POSE, drawFigure, type Gear, type Joints, type Palette, type Pose } from './figure';
import { glow, rgba, stroke } from './paint';

export const KAEL: Palette = {
    outline: '#070b12', skin: '#e8b895', hair: '#6b3f2a', tunic: '#3d77a8', tunicShade: '#27506f',
    legs: '#33425c', boots: '#6a4a33', trim: '#d2b98a', eye: '#1a1210',
};

const SCARF = '#f3e6c4';

/** What Kael always wears: the scarf at his neck. */
export const KAEL_GEAR: Gear = { head: 'hair', scarf: SCARF };

const ease = (t: number): number => t * t * (3 - 2 * t);

/** The pose of anyone running: legs and arms in opposition. */
export function runPose(time: number, rate: number): Pose {
    const p = time * rate;
    const s = Math.sin(p);
    const c = Math.cos(p);
    return {
        hip: 21 + Math.abs(c) * 2.2,
        lean: 0.24,
        nod: -0.1,
        legFront: [s * 0.85, 0.25 + Math.max(0, c) * 1.5],
        legBack: [-s * 0.85, 0.25 + Math.max(0, -c) * 1.5],
        armFront: [-s * 0.95, 1.3],
        armBack: [s * 0.95, 1.3],
    };
}

export function breathingPose(time: number): Pose {
    const b = Math.sin(time * 2.2);
    return { ...BASE_POSE, hip: 22 + b * 0.5, armFront: [0.14 + b * 0.03, 0.25], nod: b * 0.02 };
}

export function guardStance(time: number): Pose {
    const b = Math.sin(time * 3.4);
    return {
        hip: 19 + b * 0.5, lean: 0.14, nod: -0.06,
        legFront: [0.62, 0.62], legBack: [-0.5, 0.35],
        armFront: [0.75, 0.95], armBack: [0.25, 1.3],
    };
}

export function poseFor(player: Player, time: number): Pose {
    switch (player.state) {
        case 'run': return runPose(player.animTimer, player.inCombatMode ? 9 : 13.5);
        case 'jump':
            return { ...BASE_POSE, hip: 23, lean: 0.12, legFront: [0.85, 1.7], legBack: [-0.25, 0.9], armFront: [2.3, 0.4], armBack: [-0.9, 0.5] };
        case 'fall':
            return { ...BASE_POSE, hip: 22, lean: 0.05, nod: 0.15, legFront: [0.45, 0.6], legBack: [-0.35, 0.9], armFront: [1.9, 0.3], armBack: [-1.7, -0.3] };
        case 'mantle': {
            const t = ease(player.mantleProgress);
            return { ...BASE_POSE, hip: 22 - t * 3, lean: t * 0.6, legFront: [1.5 * t, 2 * t], legBack: [-0.2, 0.4 + t * 0.6], armFront: [2.9 - t * 2.5, t], armBack: [2.6 - t * 2.3, t] };
        }
        case 'dash':
            return { hip: 17, lean: 0.85, nod: -0.5, legFront: [0.9, 1.1], legBack: [-1.25, 0.3], armFront: [-1.2, 0.3], armBack: [-1.5, 0.2] };
        case 'combat_idle': return guardStance(time);
        case 'block':
            return { ...guardStance(time), lean: -0.08, hip: 18, armFront: [1.15, 1.25], armBack: [0.9, 1.2] };
        case 'attack': {
            const t = player.attackProgress;
            const cut = ease(Math.min(1, t / 0.5));
            const base = guardStance(time);
            if (!player.attackBlade) {
                const out = Math.sin(Math.min(1, t * 1.6) * Math.PI / 2) * (t < 0.7 ? 1 : (1 - t) / 0.3);
                return { ...base, lean: 0.05 + out * 0.3, armFront: [0.4 + out * 1.15, 1.9 - out * 1.85], armBack: [-0.3 - out * 0.6, 1.4] };
            }
            // Overhead to low-forward, with the body following the blade
            return {
                ...base,
                lean: -0.2 + cut * 0.55,
                hip: 20 - cut * 2,
                legFront: [0.5 + cut * 0.4, 0.6 + cut * 0.3],
                armFront: [3.3 - cut * 2.7, 0.5 - cut * 0.4],
                armBack: [-0.4 - cut * 0.5, 0.8],
            };
        }
        case 'hurt':
            return { hip: 20, lean: -0.4, nod: -0.25, legFront: [0.7, 0.4], legBack: [-0.1, 0.8], armFront: [2.2, -0.4], armBack: [-1.4, -0.5] };
        case 'item_raise':
            return { ...BASE_POSE, hip: 22, nod: -0.25, armFront: [3.05, 0], armBack: [-0.3, 0.3] };
        default:
            return breathingPose(time);
    }
}

export function gearFor(player: Player): Gear {
    const owned = player.inventory;
    const inHand = owned.hasBlade && (player.state === 'attack' ? player.attackBlade : player.inCombatMode);
    const slash = player.state === 'attack';
    return {
        ...KAEL_GEAR,
        armor: owned.hasArmor ? '#93a9c0' : undefined,
        blade: inHand || (player.state === 'item_raise' && owned.hasBlade) ? '#bfefff' : undefined,
        bladeAngle: player.state === 'block' ? 1.45 : slash ? 0.5 : player.state === 'item_raise' ? 0.05 : 1.25,
        sheathed: owned.hasBlade && !inHand && player.state !== 'item_raise' ? '#9fd4e8' : undefined,
        bootGlow: owned.hasBoots ? '#7fdcff' : undefined,
        heart: owned.hasHeart ? '#ff7ac8' : undefined,
    };
}

/** Room a fallen body needs beside its feet. */
const BODY_LENGTH = 48;

export type Lie = 'back' | 'forward' | 'slump';

/** Which way a falling body can lie down without going into stone. */
export function lieFor(world: TileWorld, player: { centerX: number; feetY: number; facingRight: boolean }): Lie {
    const col = Math.floor(player.centerX / TILE_SIZE);
    // Where he will come to rest, not where he is when struck
    let row = Math.floor((player.feetY - 6) / TILE_SIZE);
    for (let i = 0; i < 24 && world.solidityAt(col, row + 1) === 'none'; i++) row++;
    const clear = (dir: number): boolean => {
        for (let reach = 8; reach <= BODY_LENGTH; reach += 8) {
            const at = Math.floor((player.centerX + dir * reach) / TILE_SIZE);
            if (world.solidityAt(at, row) === 'solid') return false;
        }
        return true;
    };
    const behind = player.facingRight ? -1 : 1;
    return clear(behind) ? 'back' : clear(-behind) ? 'forward' : 'slump';
}

interface Link {
    x: number;
    y: number;
}

const LINKS = 6;
const LINK = 4.6;

/** A trailing length of cloth: each link follows the one before and sags. */
export class Scarf {
    private links: Link[] = Array.from({ length: LINKS }, () => ({ x: 0, y: 0 }));

    update(dt: number, x: number, y: number, facing: number, vx: number, vy: number, time: number): void {
        const head = this.links[0];
        if (Math.hypot(head.x - x, head.y - y) > 80) for (const link of this.links) { link.x = x; link.y = y; }
        head.x = x;
        head.y = y;
        const drift = -facing * 34 - vx * 0.5;
        const sag = 70 - Math.abs(vx) * 0.3 - vy * 0.35;
        for (let i = 1; i < LINKS; i++) {
            const link = this.links[i];
            const prev = this.links[i - 1];
            link.x += drift * dt * (1 + i * 0.15);
            link.y += (sag + Math.sin(time * 7 - i * 1.1) * (22 + Math.abs(vx) * 0.25)) * dt;
            const dx = link.x - prev.x;
            const dy = link.y - prev.y;
            const d = Math.hypot(dx, dy) || 1;
            link.x = prev.x + (dx / d) * LINK;
            link.y = prev.y + (dy / d) * LINK;
        }
    }

    draw(ctx: CanvasRenderingContext2D, camX: number, camY: number, color = SCARF): void {
        for (let i = LINKS - 1; i > 0; i--) {
            const a = this.links[i - 1];
            const b = this.links[i];
            const width = 6.5 - i * 0.7;
            const from: [number, number] = [a.x - camX, a.y - camY];
            const to: [number, number] = [b.x - camX, b.y - camY];
            stroke(ctx, [from, to], KAEL.outline, width + 2);
            stroke(ctx, [from, to], color, width);
        }
    }
}

/** How long the light of a cut hangs behind the blade: a third of the swing. */
const TRAIL = 0.33;

interface Swept {
    at: number;
    tip: readonly [number, number];
    hand: readonly [number, number];
}

export class HeroArt {
    private readonly scarf = new Scarf();
    /** Where the blade has been in this swing, in Kael's own space. */
    private swept: Swept[] = [];
    private sweptSwing = -1;
    /** Chosen once, as he falls. */
    private lie: Lie | null = null;

    update(dt: number, player: Player, time: number): void {
        const facing = player.facingRight ? 1 : -1;
        const pose = poseFor(player, time);
        const neckX = player.centerX + facing * Math.sin(pose.lean) * 15;
        const neckY = player.feetY - pose.hip - Math.cos(pose.lean) * 14;
        this.scarf.update(dt, neckX, neckY, facing, player.vx, player.vy, time);
    }

    draw(ctx: CanvasRenderingContext2D, player: Player, world: TileWorld, camX: number, camY: number, time: number, highContrast: boolean, atRest = false): void {
        const x = player.centerX - camX;
        const y = player.feetY - camY;
        // Blink while the last hit still protects him
        const blinking = player.invulnTimer > 0 && player.state !== 'dash' && player.isAlive && Math.floor(player.invulnTimer * 14) % 2 === 0;
        ctx.save();
        const { flashes } = getPlayerSettings();
        const guarded = player.invulnTimer > 0 && player.state !== 'dash' && player.isAlive;
        // With flashes off he stays faded for as long as he cannot be hurt
        if (flashes ? blinking : guarded) ctx.globalAlpha = flashes ? 0.45 : 0.65;
        if (highContrast) glow(ctx, '#ffffff', x, y - 26, 36, 0.35);

        const dying = player.state === 'dying' || player.state === 'dead';
        if (!dying) this.scarf.draw(ctx, camX, camY);
        this.lie = dying ? this.lie ?? lieFor(world, player) : null;

        ctx.translate(x, y);
        const squash = player.landingSquash * 0.22;
        const stretch = player.stretch * 0.14;
        ctx.scale((player.facingRight ? 1 : -1) * (1 + squash - stretch * 0.7), 1 - squash + stretch);
        if (dying) {
            const t = Math.min(1, player.state === 'dead' ? 1 : player.animTimer / 0.6);
            if (this.lie === 'slump') {
                // No room to stretch out: he crumples where he stands
                ctx.rotate(-ease(t) * 0.25);
                ctx.scale(1, 1 - ease(t) * 0.5);
            } else {
                const way = this.lie === 'forward' ? 1 : -1;
                // Lifted by half his girth, so he rests on the floor and not in it
                ctx.translate(way * 8 * t, -9 * t);
                ctx.rotate(way * ease(t) * 1.45);
            }
        }
        // Someone being spoken to stands and listens, wherever the words caught him
        const pose = atRest && player.isGrounded ? breathingPose(time) : poseFor(player, time);
        const joints = drawFigure(ctx, dying ? { ...pose, armFront: [1.6, 0.3], armBack: [-1.2, 0.4] } : pose, KAEL, gearFor(player), time);
        this.trail(ctx, player, joints, dying);
        if (flashes && player.flashTimer > 0) glow(ctx, '#ffffff', 0, -26, 34, player.flashTimer * 8);
        if (player.state === 'item_raise') glow(ctx, '#ffffff', joints.tip[0], joints.tip[1], 30, 0.9);
        ctx.restore();

        if (player.isBlocking) {
            // The guard, drawn as an arc of light in front of him
            const dir = player.facingRight ? 1 : -1;
            ctx.beginPath();
            ctx.arc(x + dir * 6, y - 28, 22, dir > 0 ? -1.1 : Math.PI - 1.1, dir > 0 ? 1.1 : Math.PI + 1.1);
            ctx.strokeStyle = rgba('#bfefff', 0.75);
            ctx.lineWidth = 3;
            ctx.stroke();
        }
    }

    /**
     * The arc a cut leaves in the air. It is measured on the swing's own
     * clock, so a blow that lands holds its arc for as long as the hit holds.
     */
    private trail(ctx: CanvasRenderingContext2D, player: Player, joints: Joints, dying: boolean): void {
        if (player.state !== 'attack' || !player.attackBlade || dying) {
            this.swept.length = 0;
            return;
        }
        if (player.swingCount !== this.sweptSwing) {
            this.sweptSwing = player.swingCount;
            this.swept.length = 0;
        }
        const now = player.attackProgress;
        const last = this.swept[this.swept.length - 1];
        if (!last || now > last.at) this.swept.push({ at: now, tip: joints.tip, hand: joints.hand });
        while (this.swept.length > 1 && now - this.swept[1].at > TRAIL) this.swept.shift();
        const n = this.swept.length;
        if (n < 3) return;
        // A crescent: nothing at its tail, a third of the blade wide where the steel is now
        ctx.beginPath();
        this.swept.forEach((s, i) => (i ? ctx.lineTo(s.tip[0], s.tip[1]) : ctx.moveTo(s.tip[0], s.tip[1])));
        for (let i = n - 1; i >= 0; i--) {
            const s = this.swept[i];
            const f = 1 - 0.36 * (i / (n - 1));
            ctx.lineTo(s.hand[0] + (s.tip[0] - s.hand[0]) * f, s.hand[1] + (s.tip[1] - s.hand[1]) * f);
        }
        ctx.closePath();
        ctx.fillStyle = 'rgba(223,252,255,0.5)';
        ctx.fill();
        stroke(ctx, this.swept.map((s): [number, number] => [s.tip[0], s.tip[1]]), 'rgba(255,255,255,0.8)', 1.2);
    }
}
