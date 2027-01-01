// The guardians: echoes of failed seekers. Each rank has its own silhouette,
// and every attack is announced by pose, glint and a mark overhead.
import { getPlayerSettings } from '@/lib/playerSettings';
import type { Guard, GuardType } from '../entities/Guard';
import { BASE_POSE, drawFigure, type Gear, type Palette, type Pose } from './figure';
import { guardStance, runPose } from './hero';
import { disc, fillPoly, glow, rgba, stroke } from './paint';
import { view } from './view';

interface Look {
    palette: Palette;
    gear: Gear;
    scale: number;
    /** How this rank carries itself, added to every standing pose. */
    stoop: number;
}

const echo = (tunic: string, shade: string, trim: string, eye: string): Palette => ({
    outline: '#05070c', skin: '#8f9bb0', hair: shade, tunic, tunicShade: shade,
    legs: '#2a3040', boots: '#1b1f2a', trim, eye,
});

const LOOKS: Record<GuardType, Look> = {
    // Small, stooped and ragged, with a knife and a hood that trails
    recruit: {
        palette: echo('#7a6a52', '#524635', '#b7a684', '#9ffcff'),
        gear: { head: 'hood', hoodTail: true, blade: '#aeb8c4', bladeLength: 13, bulk: 0.82, tatters: '#453a2c' },
        scale: 0.9,
        stoop: 0.24,
    },
    // Upright behind a tall shield, crest on the helm
    soldier: {
        palette: echo('#356a70', '#224449', '#b8d0c8', '#8dffe0'),
        gear: { head: 'helm', crest: '#e8785a', blade: '#c5d5dc', bladeLength: 24, shield: '#3f7f86', towerShield: true },
        scale: 1.02,
        stoop: -0.04,
    },
    // Wide: long horns, spiked shoulders and an axe
    veteran: {
        palette: echo('#6a4a72', '#452f4b', '#e8d6f0', '#e6a4ff'),
        gear: { head: 'horned', armor: '#6f6684', pauldrons: '#8d84a6', axe: true, blade: '#ddd0ee', bladeLength: 30, bulk: 1.3, tatters: '#35233b' },
        scale: 1.08,
        stoop: 0.08,
    },
    // Tallest: a crown of crystal and a cape to the floor
    captain: {
        palette: echo('#7a3a44', '#4f232b', '#8fe8ff', '#ffffff'),
        gear: { head: 'crystal', armor: '#57606f', blade: '#9ff0ff', bladeLength: 34, bulk: 1.18, cape: '#8c2436' },
        scale: 1.28,
        stoop: -0.02,
    },
    shadow: {
        // Kael's own shape, in the colours of the dark
        palette: { outline: '#040108', skin: '#2e1a48', hair: '#140a24', tunic: '#2a1650', tunicShade: '#1a0d34', legs: '#160b2a', boots: '#0d0618', trim: '#b478ff', eye: '#ff6ad5' },
        gear: { head: 'hair', blade: '#d08bff', bladeLength: 30, bulk: 1.05, tatters: '#1c0d38' },
        scale: 1.16,
        stoop: 0,
    },
};

/** The light along each rank's front and crown: its own eye colour, and hard. */
const LIT = Object.fromEntries(
    (Object.keys(LOOKS) as GuardType[]).map(type => [type, { rim: LOOKS[type].palette.eye, rimStrength: 0.9 }]),
) as Record<GuardType, { rim: string; rimStrength: number }>;

const WINDING: Pose = { hip: 20, lean: -0.22, nod: 0.05, legFront: [0.55, 0.55], legBack: [-0.55, 0.35], armFront: [3.35, 0.45], armBack: [1.1, 0.9] };
const CUTTING: Pose = { hip: 18, lean: 0.34, nod: 0, legFront: [0.95, 0.9], legBack: [-0.65, 0.25], armFront: [0.9, 0.15], armBack: [-0.9, 0.6] };
const CHARGING: Pose = { hip: 17, lean: 0.75, nod: -0.4, legFront: [1, 1.2], legBack: [-1.1, 0.4], armFront: [1.55, 0.05], armBack: [-1.2, 0.3] };

function poseFor(guard: Guard, time: number): Pose {
    switch (guard.state) {
        case 'patrol': return { ...runPose(guard.animTimer, 5), lean: 0.08, armFront: [0.3, 0.7], hip: 21.5 };
        case 'suspicious': return { ...runPose(guard.animTimer, 4), lean: 0.2, nod: 0.25, armFront: [0.7, 1], hip: 20.5 };
        case 'alert': return { ...runPose(guard.animTimer, 9), armFront: [0.9, 0.9] };
        case 'combat_ready': return guardStance(time + guard.x * 0.01);
        case 'blocking': return { ...guardStance(time), lean: -0.1, armFront: [1.2, 1.3], armBack: [1.35, 0.8] };
        case 'retreating': return { ...runPose(-guard.animTimer, 8), lean: -0.1, armFront: [1, 1] };
        case 'attacking': {
            if (guard.windupProgress < 1) {
                if (guard.attackVariant === 'charge') return { ...CHARGING, lean: 0.35, armFront: [-0.9, 0.4] };
                return WINDING;
            }
            if (guard.attackVariant === 'charge') return CHARGING;
            if (guard.attackVariant === 'spin') return { ...CUTTING, armFront: [1.55 + Math.sin(guard.stateTimer * 30) * 1.4, 0], armBack: [-1.55, 0] };
            if (guard.attackHitbox) return CUTTING;
            // Between the two cuts of a double, the blade comes back up
            return guard.attackVariant === 'double' ? WINDING : CUTTING;
        }
        case 'recovering': return { ...CUTTING, lean: 0.45, nod: 0.2, armFront: [0.35, 0.1] };
        case 'stunned': return { hip: 20, lean: -0.35, nod: 0.35, legFront: [0.4, 0.5], legBack: [-0.3, 0.6], armFront: [-0.4, 0.1], armBack: [-1, 0.2] };
        default: return { ...BASE_POSE, hip: 22 + Math.sin(time * 2 + guard.x) * 0.4 };
    }
}

function smoke(ctx: CanvasRenderingContext2D, time: number): void {
    for (let i = 0; i < 6; i++) {
        const rise = (time * 0.7 + i / 6) % 1;
        const x = -9 - rise * 9 + Math.sin(time * 3 + i * 2) * 3;
        disc(ctx, x, -14 - rise * 46, 6 * (1 - rise) + 1.5, rgba('#4a1f7a', 0.6 * (1 - rise)));
    }
}

/** Overhead marks: what is coming, told by shape as well as colour. */
function telegraph(ctx: CanvasRenderingContext2D, guard: Guard, x: number, top: number, time: number): void {
    const p = guard.windupProgress;
    const v = guard.attackVariant;
    const y = top - 16;
    const colour = v === 'bash' ? '#ff6b5e' : v === 'charge' || v === 'spin' ? '#ffb4f0' : '#ffffff';
    const size = 7 + p * 3;
    glow(ctx, colour, x, y, 16 + p * 14, 0.3 + p * 0.5);
    // A ring closing as the moment arrives
    ctx.beginPath();
    ctx.arc(x, y, size + (1 - p) * 14, 0, Math.PI * 2);
    ctx.strokeStyle = rgba(colour, 0.35 + p * 0.6);
    ctx.lineWidth = 2;
    ctx.stroke();
    if (v === 'bash') {
        // A broken shield: this one cannot be blocked
        fillPoly(ctx, [[x - 8, y - 8], [x - 1, y - 8], [x + 1, y - 2], [x - 2, y + 3], [x, y + 10], [x - 7, y + 3]], colour);
        fillPoly(ctx, [[x + 2, y - 8], [x + 8, y - 8], [x + 7, y + 3], [x + 2, y + 9], [x + 1, y + 3], [x + 4, y - 2]], colour);
    } else if (v === 'double') {
        stroke(ctx, [[x - 4, y - 7], [x - 4, y + 2]], colour, 3.5);
        stroke(ctx, [[x + 4, y - 7], [x + 4, y + 2]], colour, 3.5);
        disc(ctx, x - 4, y + 8, 2, colour);
        disc(ctx, x + 4, y + 8, 2, colour);
    } else if (v === 'charge') {
        const dir = guard.facingRight ? 1 : -1;
        for (let i = 0; i < 2; i++) stroke(ctx, [[x - 6 * dir + i * 8 * dir, y - 7], [x + 1 * dir + i * 8 * dir, y], [x - 6 * dir + i * 8 * dir, y + 7]], colour, 3);
    } else if (v === 'spin') {
        ctx.beginPath();
        ctx.arc(x, y, 7, time * 9, time * 9 + 4.7);
        ctx.strokeStyle = colour;
        ctx.lineWidth = 3.5;
        ctx.stroke();
    } else {
        stroke(ctx, [[x, y - 8], [x, y + 2]], colour, 4);
        disc(ctx, x, y + 8, 2.4, colour);
    }
}

export function drawGuard(ctx: CanvasRenderingContext2D, guard: Guard, camX: number, camY: number, time: number): void {
    if (guard.state === 'dead') return;
    const look = LOOKS[guard.type];
    const x = guard.centerX - camX;
    const y = guard.bottom - camY;
    if (x < -90 || x > 890 || y < -40 || y > view.h + 100) return;
    const dir = guard.facingRight ? 1 : -1;
    const boss = guard.type === 'captain' || guard.type === 'shadow';
    // Crests, horns and crowns need room for the marks above them
    const top = y - 56 * look.scale;

    ctx.save();
    if (boss) glow(ctx, guard.type === 'shadow' ? '#7b2cff' : '#58dfff', x, y - 28, 58, 0.3 + Math.sin(time * 3) * 0.06);
    // Every echo stands in a little of its own light, so a dark guard on dark
    // rock is a shape at once and not a surprise
    else if (guard.isAlive && guard.state !== 'knocked_out') glow(ctx, look.palette.eye, x, y - 27 * look.scale, 46 * look.scale, 0.26);
    ctx.translate(x, y);

    if (guard.state === 'knocked_out') {
        ctx.save();
        ctx.scale(dir * look.scale, look.scale);
        ctx.translate(14, -5);
        ctx.rotate(-1.5);
        drawFigure(ctx, { ...BASE_POSE, armFront: [0.9, 0.2], armBack: [-0.9, -0.2] }, look.palette, { ...look.gear, blade: undefined, shield: undefined, tatters: undefined, cape: undefined }, time);
        ctx.restore();
        for (let i = 0; i < 3; i++) {
            const a = time * 3 + (i * Math.PI * 2) / 3;
            disc(ctx, dir * -14 + Math.cos(a) * 11, -22 + Math.sin(a) * 4, 2.2, '#ffe9a0');
        }
        ctx.restore();
        return;
    }

    const fading = guard.state === 'dying' ? Math.max(0, 1 - guard.stateTimer) : 1;
    ctx.globalAlpha = fading;
    if (guard.state === 'dying') ctx.translate(0, guard.stateTimer * 10);
    // A tremble on the wind-up so the tell reads even at a glance
    const shiver = guard.state === 'attacking' && guard.windupProgress < 1 ? Math.sin(time * 70) * guard.windupProgress * 1.4 : 0;
    ctx.translate(shiver, 0);
    ctx.scale(dir * look.scale, look.scale);
    // The smoke that only the Shadow gives off
    if (guard.type === 'shadow' && guard.isAlive) smoke(ctx, time);
    const stance = poseFor(guard, time);
    const pose = { ...stance, lean: stance.lean + look.stoop };
    const winding = guard.state === 'attacking' && guard.windupProgress < 1;
    const joints = drawFigure(ctx, pose, look.palette, { ...look.gear, ...LIT[guard.type], bladeAngle: winding ? 0.5 : guard.state === 'blocking' ? 1.5 : 1.15 }, time);
    if (guard.flashTimer > 0 && getPlayerSettings().flashes) glow(ctx, '#ffffff', 0, -28, 40, Math.min(1, guard.flashTimer * 9));
    if (winding) {
        const flare = guard.windupProgress;
        glow(ctx, '#ffffff', joints.tip[0], joints.tip[1], 6 + flare * 12, flare);
    }
    if (guard.attackHitbox) {
        // The path the blade just took
        ctx.beginPath();
        if (guard.attackVariant === 'spin') ctx.ellipse(0, -24, 52, 17, 0, 0, Math.PI * 2);
        else ctx.arc(2, -30, guard.type === 'recruit' ? 22 : 34, -1.7, 0.75);
        ctx.strokeStyle = rgba(look.gear.blade ?? '#ffffff', 0.75);
        ctx.lineWidth = 7;
        ctx.stroke();
    }
    ctx.restore();

    if (winding) telegraph(ctx, guard, x, top, time);
    if (guard.state === 'stunned') {
        for (let i = 0; i < 3; i++) {
            const a = time * 8 + (i * Math.PI * 2) / 3;
            disc(ctx, x + Math.cos(a) * 12, top + Math.sin(a) * 4, 2.2, guard.parried ? '#bff6ff' : '#ffe9a0');
        }
    } else if (guard.state === 'alert' && guard.stateTimer < 0.6) {
        stroke(ctx, [[x, top - 16], [x, top - 7]], '#ffffff', 3.5);
        disc(ctx, x, top - 1, 2.2, '#ffffff');
    } else if (guard.state === 'suspicious') {
        ctx.beginPath();
        ctx.arc(x, top - 12, 5, Math.PI, Math.PI * 2.4);
        ctx.lineTo(x, top - 4);
        ctx.strokeStyle = '#ffe9a0';
        ctx.lineWidth = 3;
        ctx.stroke();
        disc(ctx, x, top + 2, 2, '#ffe9a0');
    }

    // Ordinary guards wear their wounds as pips; bosses have the bar below
    if (!boss && guard.isAlive && guard.health < guard.maxHealth) {
        const w = guard.maxHealth * 8 - 2;
        for (let i = 0; i < guard.maxHealth; i++) {
            const px = x - w / 2 + i * 8;
            ctx.fillStyle = '#05070c';
            ctx.fillRect(px - 1, top - 6, 8, 6);
            ctx.fillStyle = i < guard.health ? '#e9f6ff' : '#3a4152';
            ctx.fillRect(px, top - 5, 6, 4);
        }
    }
}
