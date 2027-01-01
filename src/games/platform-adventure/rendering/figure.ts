// A jointed person drawn from a pose. Kael, the guardians and the Shadow are
// all this figure in different clothes. Origin at the feet, facing right.
import { disc, fillPoly, glow, poly, stroke } from './paint';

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

type Point = [number, number];

const reach = (from: Point, angle: number, length: number): Point =>
    [from[0] + Math.sin(angle) * length, from[1] + Math.cos(angle) * length];

export interface Joints {
    hand: Point;
    tip: Point;
    neck: Point;
    head: Point;
}

export function drawFigure(ctx: CanvasRenderingContext2D, pose: Pose, palette: Palette, gear: Gear, time: number): Joints {
    const bulk = gear.bulk ?? 1;
    const hip: Point = [0, -pose.hip];
    const up = (from: Point, length: number): Point =>
        [from[0] + Math.sin(pose.lean) * length, from[1] - Math.cos(pose.lean) * length];
    const chest = up(hip, 12);
    const neck = up(hip, 16);
    const head: Point = [neck[0] + Math.sin(pose.lean + pose.nod) * 7, neck[1] - Math.cos(pose.lean + pose.nod) * 7];
    const shoulder: Point = [chest[0], chest[1] + 1];

    const leg = (limb: Limb, dx: number): { knee: Point; foot: Point } => {
        const top: Point = [hip[0] + dx, hip[1]];
        const knee = reach(top, limb[0], THIGH);
        return { knee, foot: reach(knee, limb[0] - limb[1], SHIN) };
    };
    const arm = (limb: Limb, dx: number): { elbow: Point; hand: Point; angle: number } => {
        const top: Point = [shoulder[0] + dx, shoulder[1]];
        const elbow = reach(top, limb[0], UPPER);
        const angle = limb[0] + limb[1];
        return { elbow, hand: reach(elbow, angle, FORE), angle };
    };

    const limbStroke = (points: Point[], color: string, width: number): void => {
        stroke(ctx, points, palette.outline, width + 2.5);
        stroke(ctx, points, color, width);
    };
    const drawLeg = (l: { knee: Point; foot: Point }, dx: number, color: string): void => {
        limbStroke([[hip[0] + dx, hip[1]], l.knee, l.foot], color, 5.5 * bulk);
        const shin: Point = [l.knee[0] + (l.foot[0] - l.knee[0]) * 0.45, l.knee[1] + (l.foot[1] - l.knee[1]) * 0.45];
        limbStroke([shin, l.foot, [l.foot[0] + 4, l.foot[1]]], palette.boots, 5 * bulk);
        if (gear.bootGlow) glow(ctx, gear.bootGlow, l.foot[0] + 2, l.foot[1] - 2, 11, 0.8);
    };
    const drawArm = (limb: Limb, dx: number, color: string): { hand: Point; angle: number } => {
        const a = arm(limb, dx);
        limbStroke([[shoulder[0] + dx, shoulder[1]], a.elbow, a.hand], color, 4.5 * bulk);
        disc(ctx, a.hand[0], a.hand[1], 2.6, palette.skin);
        return a;
    };

    if (gear.sheathed) {
        const top: Point = [chest[0] - 10, chest[1] - 3];
        const bottom: Point = [hip[0] + 2, hip[1] + 11];
        stroke(ctx, [bottom, top], palette.outline, 5);
        stroke(ctx, [bottom, top], gear.sheathed, 2.6);
        stroke(ctx, [[top[0] - 3, top[1] + 3], [top[0] + 3, top[1] - 1]], palette.trim, 2.5);
    }

    if (gear.cape) {
        // Broad and nearly to the floor
        const sway = Math.sin(time * 1.9) * 2.5;
        const hem: Point[] = [[hip[0] - 23 + sway, -2], [hip[0] - 16 + sway, -7], [hip[0] - 11 + sway, -1], [hip[0] - 3, -8]];
        const cloth: Point[] = [[neck[0] - 7 * bulk, neck[1] + 1], [neck[0] + 4, neck[1] + 1], ...hem.reverse()];
        poly(ctx, cloth);
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = palette.outline;
        ctx.stroke();
        ctx.fillStyle = gear.cape;
        ctx.fill();
    }

    drawArm(pose.armBack, -2 * bulk, palette.tunicShade);
    drawLeg(leg(pose.legBack, -2), -2, palette.tunicShade);

    if (gear.tatters) {
        const sway = Math.sin(time * 2.3) * 2;
        fillPoly(ctx, [
            [neck[0] - 3, neck[1] + 2], [chest[0] - 9 * bulk, chest[1] + 8], [hip[0] - 13 * bulk + sway, -5],
            [hip[0] - 9 * bulk + sway, -11], [hip[0] - 7 * bulk + sway, -3], [hip[0] - 3 + sway * 0.5, -12], [hip[0] + 1, hip[1]],
        ], gear.tatters);
    }

    drawLeg(leg(pose.legFront, 2), 2, palette.legs);

    // Torso
    const side = 6 * bulk;
    const torso: Point[] = [
        [neck[0] - side, neck[1] + 3], [neck[0] + side, neck[1] + 3],
        [hip[0] + side * 0.82, hip[1] + 1], [hip[0] - side * 0.82, hip[1] + 1],
    ];
    poly(ctx, torso);
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = palette.outline;
    ctx.stroke();
    ctx.fillStyle = palette.tunic;
    ctx.fill();
    fillPoly(ctx, [torso[0], [neck[0] - 1, neck[1] + 3], [hip[0] - 1, hip[1] + 1], torso[3]], palette.tunicShade);
    stroke(ctx, [[hip[0] - side * 0.8, hip[1]], [hip[0] + side * 0.8, hip[1]]], palette.trim, 2.5);
    if (gear.armor) {
        fillPoly(ctx, [
            [neck[0] - side + 1, neck[1] + 4], [neck[0] + side - 1, neck[1] + 4],
            [chest[0] + side - 1, chest[1] + 6], [chest[0], chest[1] + 10], [chest[0] - side + 1, chest[1] + 6],
        ], gear.armor);
        stroke(ctx, [[neck[0] + 1, neck[1] + 5], [chest[0] + 1, chest[1] + 8]], 'rgba(255,255,255,0.45)', 1.2);
    }
    if (gear.heart) {
        glow(ctx, gear.heart, chest[0] + 2, chest[1] + 2, 12, 0.9);
        fillPoly(ctx, [[chest[0] + 2, chest[1] - 2], [chest[0] + 5, chest[1] + 2], [chest[0] + 2, chest[1] + 6], [chest[0] - 1, chest[1] + 2]], gear.heart);
    }

    drawHead(ctx, head, palette, gear);
    if (gear.pauldrons) {
        // Spiked plates that stand out past the shoulders
        for (const [dx, side] of [[-6 * bulk, -1], [6 * bulk, 1]] as const) {
            const [x, y] = [shoulder[0] + dx, shoulder[1]];
            fillPoly(ctx, [[x - 6, y + 3], [x - 5, y - 4], [x + side * 8, y - 11], [x + 5, y - 3], [x + 6, y + 3]], palette.outline);
            fillPoly(ctx, [[x - 4, y + 1.5], [x - 3.5, y - 3], [x + side * 6.5, y - 8.5], [x + 3.5, y - 2], [x + 4, y + 1.5]], gear.pauldrons);
        }
    } else if (gear.armor) {
        disc(ctx, shoulder[0] + 3, shoulder[1], 4.6 * bulk, palette.outline);
        disc(ctx, shoulder[0] + 3, shoulder[1], 3.6 * bulk, gear.armor);
    }

    if (gear.shield && gear.towerShield) {
        const s = arm(pose.armBack, -2).hand;
        const [x, y] = [s[0] + 6, s[1] - 1];
        fillPoly(ctx, [[x - 8, y - 17], [x, y - 20], [x + 8, y - 17], [x + 8, y + 17], [x - 8, y + 17]], palette.outline);
        fillPoly(ctx, [[x - 6, y - 15.5], [x, y - 18], [x + 6, y - 15.5], [x + 6, y + 15], [x - 6, y + 15]], gear.shield);
        stroke(ctx, [[x, y - 16], [x, y + 13]], palette.trim, 2);
        stroke(ctx, [[x - 6, y - 6], [x + 6, y - 6]], palette.trim, 2);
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
    if (gear.blade) {
        const angle = front.angle + (gear.bladeAngle ?? 1.2);
        const length = gear.bladeLength ?? 25;
        tip = reach(front.hand, angle, length);
        glow(ctx, gear.blade, (front.hand[0] + tip[0]) / 2, (front.hand[1] + tip[1]) / 2, length * 0.75, 0.35);
        if (gear.axe) {
            drawAxe(ctx, front.hand, angle, length, palette, gear.blade);
        } else {
            stroke(ctx, [reach(front.hand, angle, 3), tip], palette.outline, 5);
            stroke(ctx, [reach(front.hand, angle, 3), tip], gear.blade, 2.8);
            stroke(ctx, [reach(front.hand, angle, 5), reach(front.hand, angle, length - 4)], 'rgba(255,255,255,0.85)', 1);
            stroke(ctx, [reach(front.hand, angle + Math.PI / 2, 4), reach(front.hand, angle - Math.PI / 2, 4)], palette.trim, 2.8);
        }
    }
    drawArm(pose.armFront, 2 * bulk, palette.tunic);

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
    poly(ctx, blade);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = palette.outline;
    ctx.stroke();
    ctx.fillStyle = edge;
    ctx.fill();
}

function drawHead(ctx: CanvasRenderingContext2D, [x, y]: Point, palette: Palette, gear: Gear): void {
    const r = 6.6 * (gear.bulk ?? 1);
    disc(ctx, x, y, r + 1.4, palette.outline);
    disc(ctx, x, y, r, palette.skin);
    switch (gear.head) {
        case 'hair':
            fillPoly(ctx, [[x - r - 1, y + 3], [x - r - 1, y - 3], [x - 3, y - r - 2], [x + 4, y - r - 1], [x + r + 1, y - 2], [x + 2, y - 3], [x - 2, y - 1], [x - 3, y + 4]], palette.hair);
            disc(ctx, x + 3, y, 1.2, palette.eye);
            break;
        case 'hood':
            if (gear.hoodTail) fillPoly(ctx, [[x - 2, y - r - 2], [x - r - 14, y - 1], [x - r - 15, y + 9], [x - r, y + 3]], palette.hair);
            fillPoly(ctx, [[x - r - 2, y + 6], [x - r - 1, y - 4], [x - 1, y - r - 3], [x + r, y - r + 1], [x + r + 1, y - 1], [x + 1, y - 2], [x, y + 6]], palette.hair);
            disc(ctx, x + 3, y + 0.5, 1.3, palette.eye);
            break;
        case 'helm':
        case 'horned':
            if (gear.crest) fillPoly(ctx, [[x + 3, y - r], [x + 2, y - r - 11], [x - 7, y - r - 10], [x - r - 6, y - 1], [x - r, y - 2]], gear.crest);
            fillPoly(ctx, [[x - r - 1, y + 4], [x - r, y - 3], [x - 3, y - r - 1], [x + 3, y - r - 1], [x + r, y - 3], [x + r + 1, y], [x - 1, y], [x - 2, y + 4]], palette.hair);
            stroke(ctx, [[x - r, y - 1], [x + r + 1, y - 1]], palette.trim, 1.6);
            if (gear.head === 'horned') {
                stroke(ctx, [[x - 4, y - r + 1], [x - 13, y - r - 4], [x - 13, y - r - 13]], palette.outline, 5);
                stroke(ctx, [[x + 3, y - r + 1], [x + 12, y - r - 4], [x + 12, y - r - 13]], palette.outline, 5);
                stroke(ctx, [[x - 4, y - r + 1], [x - 13, y - r - 4], [x - 13, y - r - 13]], palette.trim, 3);
                stroke(ctx, [[x + 3, y - r + 1], [x + 12, y - r - 4], [x + 12, y - r - 13]], palette.trim, 3);
            }
            glow(ctx, palette.eye, x + 3, y + 2, 7, 0.9);
            disc(ctx, x + 3, y + 2, 1.4, palette.eye);
            break;
        case 'crystal':
            // The Captain's face, turned to stone and light
            fillPoly(ctx, [[x - r, y + 4], [x - r - 2, y - 4], [x - 5, y - r - 8], [x - 2, y - r], [x + 2, y - r - 11], [x + 5, y - r], [x + r + 3, y - r - 5], [x + r, y + 2], [x + 2, y + r + 1]], palette.trim);
            fillPoly(ctx, [[x, y - r + 2], [x + r, y - 1], [x + 2, y + r - 1]], 'rgba(255,255,255,0.5)');
            fillPoly(ctx, [[x - r, y + 3], [x - r, y - 3], [x - 1, y - r + 1], [x - 1, y + r - 2]], palette.hair);
            glow(ctx, palette.eye, x + 3, y, 9, 1);
            disc(ctx, x + 3, y, 1.6, palette.eye);
            break;
        case 'bare':
            disc(ctx, x + 3, y, 1.2, palette.eye);
            break;
    }
}
