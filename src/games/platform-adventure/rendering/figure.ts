// A jointed person drawn from a pose. Kael, Korrin, the guardians and the
// Shadow are all this figure in different clothes. Origin at the feet, facing
// right.
//
// The skeleton is the pose's; everything here is how it is dressed: limbs that
// taper, boots with a toe, a tunic with a belt and a skirt, and a head with a
// jaw, a nose and an eye, so a figure still reads as a person at three times
// the size in the story scenes.
import { disc, fillPoly, glow, poly, rgba, stroke } from './paint';

/** [swing from straight down, bend at the middle joint], radians. */
export type Limb = readonly [number, number];

export interface Pose {
    /** Hip height above the feet. */
    hip: number;
    /** Torso tilt, positive forward. */
    lean: number;
    nod: number;
    legFront: Limb;
    legBack: Limb;
    armFront: Limb;
    armBack: Limb;
}

export interface Palette {
    outline: string;
    skin: string;
    hair: string;
    tunic: string;
    tunicShade: string;
    legs: string;
    boots: string;
    trim: string;
    eye: string;
}

export type Headgear = 'hair' | 'hood' | 'helm' | 'horned' | 'crystal' | 'bare';

export interface Gear {
    head: Headgear;
    armor?: string;
    /** Blade colour; absent means empty hands. */
    blade?: string;
    bladeLength?: number;
    /** Blade tilt relative to the forearm. */
    bladeAngle?: number;
    /** A blade worn across the back instead of held. */
    sheathed?: string;
    shield?: string;
    bootGlow?: string;
    heart?: string;
    bulk?: number;
    tatters?: string;
    /** Rank marks: each changes the outline, so it reads without colour. */
    hoodTail?: boolean;
    crest?: string;
    pauldrons?: string;
    cape?: string;
    axe?: boolean;
    towerShield?: boolean;
    /** A wrap of cloth at the neck; `scarfTail` hangs an end down the back. */
    scarf?: string;
    scarfTail?: boolean;
    /** A robe to the ankles, worn over the legs. */
    robe?: string;
    beard?: string;
    /** A walking staff in the leading hand, in this wood. */
    staff?: string;
    /** The light that catches his edges; the caverns' own by default. */
    rim?: string;
    /** How hard that light falls, 0..1. Unset, it is the faint light of the cave. */
    rimStrength?: number;
}

export const BASE_POSE: Pose = {
    hip: 22, lean: 0.03, nod: 0,
    legFront: [0.1, 0.05], legBack: [-0.12, 0.05],
    armFront: [0.14, 0.25], armBack: [-0.12, 0.2],
};

const THIGH = 11.5;
const SHIN = 11.5;
const UPPER = 9.5;
const FORE = 9.5;
const LINE = 2.6;
const CAVE_RIM = '#c8f4ff';

type Point = [number, number];

const reach = (from: Point, angle: number, length: number): Point =>
    [from[0] + Math.sin(angle) * length, from[1] + Math.cos(angle) * length];

const between = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** A limb segment that narrows from one joint to the next. */
function taper(ctx: CanvasRenderingContext2D, a: Point, b: Point, wa: number, wb: number, color: string): void {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const d = Math.hypot(dx, dy) || 1;
    const nx = -dy / d;
    const ny = dx / d;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(a[0] + nx * wa / 2, a[1] + ny * wa / 2);
    ctx.lineTo(b[0] + nx * wb / 2, b[1] + ny * wb / 2);
    ctx.lineTo(b[0] - nx * wb / 2, b[1] - ny * wb / 2);
    ctx.lineTo(a[0] - nx * wa / 2, a[1] - ny * wa / 2);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(a[0], a[1], wa / 2, 0, Math.PI * 2);
    ctx.moveTo(b[0] + wb / 2, b[1]);
    ctx.arc(b[0], b[1], wb / 2, 0, Math.PI * 2);
    ctx.fill();
}

/** A shape with the figure's dark line around it. */
function inked(ctx: CanvasRenderingContext2D, points: ReadonlyArray<Point>, fill: string, outline: string, width = LINE): void {
    poly(ctx, points);
    ctx.lineJoin = 'round';
    ctx.lineWidth = width;
    ctx.strokeStyle = outline;
    ctx.stroke();
    ctx.fillStyle = fill;
    ctx.fill();
}

const bright = (hex: string): boolean => {
    const n = parseInt(hex.slice(1), 16);
    return ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 > 150;
};

export interface Joints {
    hand: Point;
    tip: Point;
    neck: Point;
    head: Point;
}

export function drawFigure(ctx: CanvasRenderingContext2D, pose: Pose, palette: Palette, gear: Gear, time: number): Joints {
    const bulk = gear.bulk ?? 1;
    const rim = gear.rim ?? CAVE_RIM;
    const hip: Point = [0, -pose.hip];
    const up = (from: Point, length: number): Point =>
        [from[0] + Math.sin(pose.lean) * length, from[1] - Math.cos(pose.lean) * length];
    /** Forward across the body, square to the spine. */
    const across = (from: Point, length: number): Point =>
        [from[0] + Math.cos(pose.lean) * length, from[1] + Math.sin(pose.lean) * length];
    const chest = up(hip, 12);
    const neck = up(hip, 16);
    const head: Point = [neck[0] + Math.sin(pose.lean + pose.nod) * 7, neck[1] - Math.cos(pose.lean + pose.nod) * 7];
    const shoulder: Point = [chest[0], chest[1] + 1];

    const leg = (limb: Limb, dx: number): { top: Point; knee: Point; foot: Point } => {
        const top: Point = [hip[0] + dx, hip[1]];
        const knee = reach(top, limb[0], THIGH);
        return { top, knee, foot: reach(knee, limb[0] - limb[1], SHIN) };
    };
    const arm = (limb: Limb, dx: number): { top: Point; elbow: Point; hand: Point; angle: number } => {
        const top: Point = [shoulder[0] + dx, shoulder[1]];
        const elbow = reach(top, limb[0], UPPER);
        const angle = limb[0] + limb[1];
        return { top, elbow, hand: reach(elbow, angle, FORE), angle };
    };

    /** Two segments through a joint: the line first, so none is drawn across the joint. */
    const limbShape = (a: Point, joint: Point, b: Point, widths: readonly [number, number, number], color: string): void => {
        taper(ctx, a, joint, widths[0] + LINE, widths[1] + LINE, palette.outline);
        taper(ctx, joint, b, widths[1] + LINE, widths[2] + LINE, palette.outline);
        taper(ctx, a, joint, widths[0], widths[1], color);
        taper(ctx, joint, b, widths[1], widths[2], color);
    };

    const drawLeg = (l: { top: Point; knee: Point; foot: Point }, color: string, far: boolean): void => {
        limbShape(l.top, l.knee, l.foot, [6.6 * bulk, 5.4 * bulk, 4.4 * bulk], color);
        // The boot: shin, heel and a toe that follows the shin round
        const d = Math.hypot(l.foot[0] - l.knee[0], l.foot[1] - l.knee[1]) || 1;
        const sx = (l.foot[0] - l.knee[0]) / d;
        const sy = (l.foot[1] - l.knee[1]) / d;
        const fx = sy * 0.55 + 0.45;
        const fy = -sx * 0.55;
        const fl = Math.hypot(fx, fy) || 1;
        const toe: Point = [l.foot[0] + (fx / fl) * 5.6 * bulk, l.foot[1] + (fy / fl) * 5.6 * bulk];
        const cuff = between(l.knee, l.foot, 0.42);
        taper(ctx, cuff, l.foot, 5.6 * bulk + LINE, 5 * bulk + LINE, palette.outline);
        taper(ctx, l.foot, toe, 5 * bulk + LINE, 3.6 * bulk + LINE, palette.outline);
        taper(ctx, cuff, l.foot, 5.6 * bulk, 5 * bulk, palette.boots);
        taper(ctx, l.foot, toe, 5 * bulk, 3.6 * bulk, palette.boots);
        if (!far) {
            // A turned-down cuff
            stroke(ctx, [[cuff[0] - sy * 2.6 * bulk, cuff[1] + sx * 2.6 * bulk], [cuff[0] + sy * 2.6 * bulk, cuff[1] - sx * 2.6 * bulk]], palette.trim, 1.5);
        }
        if (gear.bootGlow) glow(ctx, gear.bootGlow, l.foot[0] + 2, l.foot[1] - 2, 11, 0.8);
    };

    const drawArm = (limb: Limb, dx: number, color: string, far: boolean): { hand: Point; angle: number } => {
        const a = arm(limb, dx);
        limbShape(a.top, a.elbow, a.hand, [5.2 * bulk, 4.5 * bulk, 3.7 * bulk], color);
        if (!far) {
            const wrist = between(a.elbow, a.hand, 0.68);
            const d = Math.hypot(a.hand[0] - a.elbow[0], a.hand[1] - a.elbow[1]) || 1;
            const nx = -(a.hand[1] - a.elbow[1]) / d;
            const ny = (a.hand[0] - a.elbow[0]) / d;
            stroke(ctx, [[wrist[0] + nx * 1.9 * bulk, wrist[1] + ny * 1.9 * bulk], [wrist[0] - nx * 1.9 * bulk, wrist[1] - ny * 1.9 * bulk]], palette.trim, 1.6);
        }
        disc(ctx, a.hand[0], a.hand[1], 3.1 * bulk, palette.outline);
        disc(ctx, a.hand[0], a.hand[1], 2.3 * bulk, palette.skin);
        return a;
    };

    if (gear.sheathed) {
        const top: Point = [chest[0] - 10, chest[1] - 3];
        const bottom: Point = [hip[0] + 2, hip[1] + 11];
        stroke(ctx, [bottom, top], palette.outline, 5);
        stroke(ctx, [bottom, top], gear.sheathed, 2.6);
        stroke(ctx, [[top[0] - 3, top[1] + 3], [top[0] + 3, top[1] - 1]], palette.trim, 2.5);
        disc(ctx, top[0] - 1.2, top[1] - 1.6, 1.5, palette.trim);
    }

    if (gear.cape) {
        // Broad and nearly to the floor
        const sway = Math.sin(time * 1.9) * 2.5;
        const hem: Point[] = [[hip[0] - 23 + sway, -2], [hip[0] - 16 + sway, -7], [hip[0] - 11 + sway, -1], [hip[0] - 3, -8]];
        const cloth: Point[] = [[neck[0] - 7 * bulk, neck[1] + 1], [neck[0] + 4, neck[1] + 1], ...hem.reverse()];
        inked(ctx, cloth, gear.cape, palette.outline, 2.5);
        stroke(ctx, [[neck[0] - 5 * bulk, neck[1] + 6], [hip[0] - 15 + sway, -9]], 'rgba(0,0,0,0.28)', 1.6);
    }

    if (gear.scarf && gear.scarfTail) {
        const sway = Math.sin(time * 2.1) * 1.2;
        inked(ctx, [
            [neck[0] - 3, neck[1] + 1], [neck[0] - 9 - sway, neck[1] + 5], [neck[0] - 12 - sway, neck[1] + 15],
            [neck[0] - 8.5 - sway, neck[1] + 13], [neck[0] - 7 - sway * 0.5, neck[1] + 17], [neck[0] - 5, neck[1] + 6],
        ], gear.scarf, palette.outline, 2.2);
    }

    drawArm(pose.armBack, -2 * bulk, palette.tunicShade, true);
    drawLeg(leg(pose.legBack, -2), palette.tunicShade, true);

    if (gear.tatters) {
        const sway = Math.sin(time * 2.3) * 2;
        fillPoly(ctx, [
            [neck[0] - 3, neck[1] + 2], [chest[0] - 9 * bulk, chest[1] + 8], [hip[0] - 13 * bulk + sway, -5],
            [hip[0] - 9 * bulk + sway, -11], [hip[0] - 7 * bulk + sway, -3], [hip[0] - 3 + sway * 0.5, -12], [hip[0] + 1, hip[1]],
        ], gear.tatters);
    }

    drawLeg(leg(pose.legFront, 2), palette.legs, false);

    const side = 6 * bulk;
    if (gear.robe) {
        // It hangs straight whatever the legs do, and sways a little at the hem
        const sway = Math.sin(time * 1.6) * 0.8;
        inked(ctx, [
            [hip[0] - side * 1.02, hip[1] - 1], [hip[0] + side * 1.06, hip[1] - 1],
            [hip[0] + side * 1.5 + sway, -2], [hip[0] + side * 0.4 + sway, -1], [hip[0] - side * 0.5 + sway * 0.5, -2.5], [hip[0] - side * 1.6 + sway * 0.5, -1.5],
        ], gear.robe, palette.outline);
        fillPoly(ctx, [
            [hip[0] - side * 1.02, hip[1] - 1], [hip[0] - side * 0.1, hip[1] - 1], [hip[0] - side * 0.5 + sway * 0.5, -2.5], [hip[0] - side * 1.6 + sway * 0.5, -1.5],
        ], palette.tunicShade);
        stroke(ctx, [[hip[0] + side * 0.35, hip[1] + 3], [hip[0] + side * 0.7 + sway, -4]], 'rgba(0,0,0,0.25)', 1.3);
        stroke(ctx, [[hip[0] - side * 1.5 + sway * 0.5, -3.2], [hip[0] + side * 1.42 + sway, -3.6]], palette.trim, 1.3);
    }

    // Tunic: shoulders, a waist, and a skirt that hangs whichever way he leans
    const top = up(hip, 13.6);
    const waist = up(hip, 3.2);
    const tl = across(top, -side * 1.06);
    const tr = across(top, side);
    const wl = across(waist, -side * 0.8);
    const wr = across(waist, side * 0.86);
    const hemL: Point = [hip[0] - side * 0.98, hip[1] + 5.5];
    const hemR: Point = [hip[0] + side * 1.04, hip[1] + 5.5];
    const hemMid: Point = [hip[0] + 0.5, hip[1] + 4.2];
    inked(ctx, [tl, tr, wr, hemR, hemMid, hemL, wl], palette.tunic, palette.outline);
    fillPoly(ctx, [tl, across(top, -1), across(waist, -0.6), [hip[0] - 0.6, hip[1] + 4.4], hemL, wl], palette.tunicShade);
    // The light from ahead, along his front
    stroke(ctx, [across(top, side - 1.3), across(waist, side * 0.86 - 1.3)], rgba(rim, gear.rimStrength ?? 0.32), gear.rimStrength ? 2 : 1.1);
    stroke(ctx, [across(top, -1.6), across(up(hip, 10.6), 1), across(top, 3.4)], palette.trim, 1.3);
    stroke(ctx, [wl, wr], palette.outline, 3.4);
    stroke(ctx, [wl, wr], palette.trim, 2.1);
    disc(ctx, across(waist, 1.6)[0], across(waist, 1.6)[1], 1.5, palette.outline);
    disc(ctx, across(waist, 1.6)[0], across(waist, 1.6)[1], 0.9, '#f4ead0');

    if (gear.armor) {
        fillPoly(ctx, [
            across(top, -side + 0.6), across(top, side - 1.2),
            across(up(hip, 6.6), side * 0.86 - 1.1), across(up(hip, 4.6), 0), across(up(hip, 6.6), -side * 0.8 + 0.8),
        ], gear.armor);
        fillPoly(ctx, [across(top, -side + 0.6), across(top, -0.6), across(up(hip, 4.6), 0), across(up(hip, 6.6), -side * 0.8 + 0.8)], 'rgba(0,0,0,0.2)');
        stroke(ctx, [across(top, 1.4), across(up(hip, 6), 1.2)], 'rgba(255,255,255,0.45)', 1.2);
    }
    if (gear.heart) {
        glow(ctx, gear.heart, chest[0] + 2, chest[1] + 2, 12, 0.9);
        fillPoly(ctx, [[chest[0] + 2, chest[1] - 2], [chest[0] + 5, chest[1] + 2], [chest[0] + 2, chest[1] + 6], [chest[0] - 1, chest[1] + 2]], gear.heart);
    }

    // Neck, then the wrap around it
    stroke(ctx, [top, between(neck, head, 0.45)], palette.outline, 4.4 * bulk + 1.8);
    stroke(ctx, [top, between(neck, head, 0.45)], palette.skin, 4.4 * bulk - 0.6);

    drawHead(ctx, head, palette, gear, rim);

    if (gear.scarf) {
        inked(ctx, [
            [neck[0] - 5.2 * bulk, neck[1] - 0.8], [neck[0] + 4.8 * bulk, neck[1] + 0.4],
            [neck[0] + 4.2 * bulk, neck[1] + 4.6], [neck[0] - 1, neck[1] + 5.4], [neck[0] - 5.4 * bulk, neck[1] + 3.8],
        ], gear.scarf, palette.outline, 2.2);
        stroke(ctx, [[neck[0] - 3.4, neck[1] + 2.6], [neck[0] + 3, neck[1] + 3.2]], 'rgba(0,0,0,0.2)', 1);
    }

    if (gear.pauldrons) {
        // Spiked plates that stand out past the shoulders
        for (const [dx, way] of [[-6 * bulk, -1], [6 * bulk, 1]] as const) {
            const [x, y] = [shoulder[0] + dx, shoulder[1]];
            fillPoly(ctx, [[x - 6, y + 3], [x - 5, y - 4], [x + way * 8, y - 11], [x + 5, y - 3], [x + 6, y + 3]], palette.outline);
            fillPoly(ctx, [[x - 4, y + 1.5], [x - 3.5, y - 3], [x + way * 6.5, y - 8.5], [x + 3.5, y - 2], [x + 4, y + 1.5]], gear.pauldrons);
            stroke(ctx, [[x - 2.5, y - 2.4], [x + way * 5.4, y - 7.2]], 'rgba(255,255,255,0.4)', 1);
        }
    } else if (gear.armor) {
        disc(ctx, shoulder[0] + 3, shoulder[1], 4.6 * bulk, palette.outline);
        disc(ctx, shoulder[0] + 3, shoulder[1], 3.6 * bulk, gear.armor);
        stroke(ctx, [[shoulder[0] + 1.2, shoulder[1] - 1.8], [shoulder[0] + 4.2, shoulder[1] - 2.4]], 'rgba(255,255,255,0.5)', 1);
    }

    if (gear.shield && gear.towerShield) {
        const s = arm(pose.armBack, -2).hand;
        const [x, y] = [s[0] + 6, s[1] - 1];
        fillPoly(ctx, [[x - 8, y - 17], [x, y - 20], [x + 8, y - 17], [x + 8, y + 17], [x - 8, y + 17]], palette.outline);
        fillPoly(ctx, [[x - 6, y - 15.5], [x, y - 18], [x + 6, y - 15.5], [x + 6, y + 15], [x - 6, y + 15]], gear.shield);
        fillPoly(ctx, [[x - 6, y - 15.5], [x, y - 18], [x, y + 15], [x - 6, y + 15]], 'rgba(0,0,0,0.2)');
        stroke(ctx, [[x, y - 16], [x, y + 13]], palette.trim, 2);
        stroke(ctx, [[x - 6, y - 6], [x + 6, y - 6]], palette.trim, 2);
        disc(ctx, x, y - 6, 2.4, palette.trim);
    } else if (gear.shield) {
        const s = arm(pose.armBack, -2).hand;
        const sx = s[0] + 7;
        const sy = s[1];
        fillPoly(ctx, [[sx - 6, sy - 10], [sx + 6, sy - 10], [sx + 5, sy + 4], [sx, sy + 12], [sx - 5, sy + 4]], palette.outline);
        fillPoly(ctx, [[sx - 4.5, sy - 8.5], [sx + 4.5, sy - 8.5], [sx + 3.5, sy + 3], [sx, sy + 9.5], [sx - 3.5, sy + 3]], gear.shield);
        stroke(ctx, [[sx, sy - 8], [sx, sy + 8]], palette.trim, 1.5);
    }

    const front = arm(pose.armFront, 2);
    let tip = front.hand;
    if (gear.staff) {
        const foot: Point = [front.hand[0] + 2.5, 0];
        const crown: Point = [front.hand[0] - 2, Math.min(front.hand[1] - 24, head[1] - 12)];
        stroke(ctx, [foot, crown], palette.outline, 4.6);
        stroke(ctx, [foot, crown], gear.staff, 2.4);
        stroke(ctx, [[crown[0] - 0.4, crown[1] + 7], [crown[0] + 0.2, crown[1] + 2]], palette.trim, 3.2);
        glow(ctx, rim, crown[0], crown[1] - 2, 9, 0.7);
        fillPoly(ctx, [[crown[0], crown[1] - 6], [crown[0] + 2.6, crown[1] - 1], [crown[0], crown[1] + 2.4], [crown[0] - 2.6, crown[1] - 1]], rim);
    }
    if (gear.blade) {
        const angle = front.angle + (gear.bladeAngle ?? 1.2);
        const length = gear.bladeLength ?? 25;
        tip = reach(front.hand, angle, length);
        glow(ctx, gear.blade, (front.hand[0] + tip[0]) / 2, (front.hand[1] + tip[1]) / 2, length * 0.75, 0.35);
        if (gear.axe) {
            drawAxe(ctx, front.hand, angle, length, palette, gear.blade);
        } else {
            // A blade with a point, an edge that catches the light, and a guard
            const root = reach(front.hand, angle, 3);
            const shoulderOf = reach(front.hand, angle, length - 4.5);
            const edge = angle + Math.PI / 2;
            const shape: Point[] = [
                reach(root, edge, 1.7), reach(shoulderOf, edge, 1.5), tip, reach(shoulderOf, edge, -1.5), reach(root, edge, -1.7),
            ];
            inked(ctx, shape, gear.blade, palette.outline, 2.4);
            stroke(ctx, [reach(front.hand, angle, 5), reach(front.hand, angle, length - 4)], 'rgba(255,255,255,0.85)', 1);
            stroke(ctx, [reach(root, edge, 4.4), reach(root, edge, -4.4)], palette.outline, 4.4);
            stroke(ctx, [reach(root, edge, 4.2), reach(root, edge, -4.2)], palette.trim, 2.4);
            const pommel = reach(front.hand, angle + Math.PI, 3.4);
            disc(ctx, pommel[0], pommel[1], 2.1, palette.outline);
            disc(ctx, pommel[0], pommel[1], 1.3, palette.trim);
        }
    }
    drawArm(pose.armFront, 2 * bulk, palette.tunic, false);

    return { hand: front.hand, tip, neck, head };
}

/** A long haft with a crescent head: nothing else is that shape. */
function drawAxe(ctx: CanvasRenderingContext2D, hand: Point, angle: number, length: number, palette: Palette, edge: string): void {
    const butt = reach(hand, angle + Math.PI, 7);
    const tip = reach(hand, angle, length);
    stroke(ctx, [butt, tip], palette.outline, 5.5);
    stroke(ctx, [butt, tip], '#6b543f', 3);
    const neck = reach(hand, angle, length - 6);
    const side = angle - Math.PI / 2;
    const blade: Point[] = [
        reach(neck, angle, -4), reach(reach(neck, angle, -7), side, 11), reach(reach(neck, angle, 1), side, 14),
        reach(reach(neck, angle, 9), side, 10), reach(neck, angle, 7),
    ];
    inked(ctx, blade, edge, palette.outline, 2.5);
    stroke(ctx, [reach(reach(neck, angle, -5.4), side, 10.2), reach(reach(neck, angle, 1), side, 12.6), reach(reach(neck, angle, 7.6), side, 9.4)], 'rgba(255,255,255,0.7)', 1);
}

/** A face in profile: brow, eye, nose and jaw, then whatever is worn over it. */
function drawHead(ctx: CanvasRenderingContext2D, [x, y]: Point, palette: Palette, gear: Gear, rim: string): void {
    const r = 6.6 * (gear.bulk ?? 1);
    const at = (dx: number, dy: number): Point => [x + dx * r, y + dy * r];
    const jaw: Point[] = [at(-0.25, 0.5), at(0.96, 0.1), at(0.86, 0.86), at(0.2, 1.16), at(-0.5, 0.86)];
    const nose: Point[] = [at(0.9, -0.16), at(1.34, 0.26), at(0.9, 0.42)];
    const spirit = bright(palette.eye);

    // One line round the whole head, then the skin over it
    disc(ctx, x, y, r + 1.4, palette.outline);
    for (const shape of [jaw, nose]) {
        poly(ctx, shape);
        ctx.lineJoin = 'round';
        ctx.lineWidth = LINE;
        ctx.strokeStyle = palette.outline;
        ctx.stroke();
    }
    disc(ctx, x, y, r, palette.skin);
    fillPoly(ctx, jaw, palette.skin);
    fillPoly(ctx, nose, palette.skin);
    // The far cheek and under the jaw fall away from the light
    fillPoly(ctx, [at(-0.98, -0.1), at(-0.3, -0.2), at(-0.18, 0.55), at(0.2, 1.12), at(-0.5, 0.86), at(-0.9, 0.4)], 'rgba(0,0,0,0.16)');
    disc(ctx, at(-0.2, 0.16)[0], at(-0.2, 0.16)[1], r * 0.2, 'rgba(0,0,0,0.22)');

    const eye = (dy = 0): void => {
        const [ex, ey] = at(0.44, -0.04 + dy);
        if (spirit) {
            glow(ctx, palette.eye, ex, ey, r * 1.15, 0.9);
            disc(ctx, ex, ey, r * 0.21, palette.eye);
            return;
        }
        ctx.beginPath();
        ctx.ellipse(ex, ey, r * 0.24, r * 0.19, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#f6f1ea';
        ctx.fill();
        disc(ctx, ex + r * 0.07, ey, r * 0.14, palette.eye);
    };
    const mouth = (): void => stroke(ctx, [at(0.42, 0.66), at(0.78, 0.6)], 'rgba(60,24,20,0.6)', 0.9);

    switch (gear.head) {
        case 'hair': {
            eye();
            stroke(ctx, [at(0.12, -0.42), at(0.8, -0.3)], palette.hair, 1.3);
            mouth();
            // Swept back and never combed: tufts break the outline, a lock falls over the brow
            const hair: Point[] = [
                at(-0.84, 0.9), at(-1.2, 0.46), at(-1.56, 0.2), at(-1.18, -0.06), at(-1.58, -0.5), at(-1.06, -0.66),
                at(-1.16, -1.22), at(-0.56, -1.14), at(-0.3, -1.52), at(0.22, -1.24), at(0.8, -1.38), at(0.94, -0.92),
                at(1.34, -0.62), at(0.74, -0.5), at(0.56, -0.2), at(0.36, -0.5), at(0.06, -0.38), at(-0.24, -0.02), at(-0.4, 0.54),
            ];
            inked(ctx, hair, palette.hair, palette.outline, 2.2);
            stroke(ctx, [at(-0.6, -0.84), at(0.06, -1), at(0.6, -0.82)], 'rgba(255,255,255,0.22)', 1.3);
            stroke(ctx, [at(-0.9, -0.3), at(-0.6, 0.3)], 'rgba(0,0,0,0.2)', 1.2);
            break;
        }
        case 'hood': {
            if (gear.hoodTail) inked(ctx, [at(-0.3, -1.16), at(-3.1, -0.14), at(-3.3, 1.36), at(-1, 0.46)], palette.hair, palette.outline, 2.2);
            // The face sits back in its shadow
            fillPoly(ctx, [at(-0.2, -0.7), at(1, -0.5), at(0.96, 0.1), at(0.86, 0.86), at(0.2, 1.16), at(-0.2, 0.6)], 'rgba(0,0,0,0.38)');
            eye(0.04);
            inked(ctx, [
                at(-1.28, 0.96), at(-1.2, -0.56), at(-0.2, -1.42), at(0.96, -1.02), at(1.22, -0.2),
                at(0.5, -0.5), at(0.06, -0.26), at(-0.04, 0.9),
            ], palette.hair, palette.outline, 2.2);
            stroke(ctx, [at(-0.16, -1.2), at(0.78, -0.88)], 'rgba(255,255,255,0.16)', 1.2);
            break;
        }
        case 'helm':
        case 'horned': {
            if (gear.crest) inked(ctx, [at(0.46, -1), at(0.3, -2.66), at(-1.06, -2.5), at(-1.9, -0.16), at(-1, -0.3)], gear.crest, palette.outline, 2.2);
            // A dome, a cheek plate and a slit to see through
            inked(ctx, [
                at(-1.18, 0.66), at(-1.06, -0.5), at(-0.46, -1.18), at(0.46, -1.18), at(1.04, -0.5),
                at(1.18, 0.02), at(0.5, 0.1), at(0.38, 0.86), at(-0.3, 0.9),
            ], palette.hair, palette.outline, 2.2);
            fillPoly(ctx, [at(0.02, -0.26), at(1.14, -0.2), at(1.16, 0.06), at(0.02, 0.12)], '#04060a');
            eye(0.02);
            stroke(ctx, [at(-1.02, -0.36), at(1.12, -0.32)], palette.trim, 1.6);
            stroke(ctx, [at(-0.36, -1), at(0.3, -1.02)], 'rgba(255,255,255,0.3)', 1.2);
            if (gear.head === 'horned') {
                for (const way of [-1, 1]) {
                    const horn: Point[] = [at(way * 0.52, -0.86), at(way * 1.92, -1.46), at(way * 1.9, -2.86)];
                    stroke(ctx, horn, palette.outline, 5);
                    stroke(ctx, horn, palette.trim, 3);
                }
            }
            break;
        }
        case 'crystal':
            // The Captain's face, turned to stone and light
            mouth();
            fillPoly(ctx, [at(-1, 0.6), at(-1.3, -0.6), at(-0.76, -2.2), at(-0.3, -1), at(0.3, -2.66), at(0.76, -1), at(1.46, -1.76), at(1, 0.3), at(0.3, 1.16)], palette.trim);
            fillPoly(ctx, [at(0, -0.7), at(1, -0.16), at(0.3, 0.86)], 'rgba(255,255,255,0.5)');
            fillPoly(ctx, [at(-1, 0.46), at(-1, -0.46), at(-0.16, -0.86), at(-0.16, 0.7)], palette.hair);
            stroke(ctx, [at(-0.76, -2.2), at(-0.3, -1), at(0.3, -2.66)], 'rgba(255,255,255,0.7)', 1);
            glow(ctx, palette.eye, x + 3, y, 9, 1);
            disc(ctx, x + 3, y, 1.6, palette.eye);
            break;
        case 'bare': {
            // Bald on top, with what is left worn long at the back
            eye();
            stroke(ctx, [at(0.06, -0.46), at(0.86, -0.3)], palette.hair, 2);
            if (gear.beard) {
                inked(ctx, [
                    at(-0.36, 0.42), at(0.5, 0.5), at(1.02, 0.42), at(1.08, 0.96), at(0.8, 2.2), at(0.3, 2.86), at(-0.06, 1.9), at(-0.5, 1.1),
                ], gear.beard, palette.outline, 2.2);
                stroke(ctx, [at(0.36, 1), at(0.4, 2.3)], 'rgba(0,0,0,0.16)', 1.1);
                stroke(ctx, [at(0.5, 0.52), at(1.1, 0.62)], gear.beard, 2.2);
            } else {
                mouth();
            }
            inked(ctx, [at(-0.7, 1), at(-1.2, 0.5), at(-1.18, -0.3), at(-0.76, -0.8), at(-0.4, -0.36), at(-0.34, 0.36)], palette.hair, palette.outline, 2.2);
            break;
        }
    }
    // Light from above, along the crown
    ctx.beginPath();
    ctx.arc(x, y, r * 1.02, -2.2, -0.75);
    ctx.lineWidth = gear.rimStrength ? 2 : 1.1;
    ctx.lineCap = 'round';
    ctx.strokeStyle = rgba(rim, gear.rimStrength ?? 0.34);
    ctx.stroke();
}
