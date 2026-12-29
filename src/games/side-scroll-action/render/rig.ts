// A small jointed figure. Poses are built facing right with the feet at (0,0);
// limbs are solved from where hands and feet need to be, then painted as one
// ink silhouette with a coloured edge so the figure reads on any backdrop.

import { INK } from './palette';

type Ctx = CanvasRenderingContext2D;

export interface Joint {
  x: number;
  y: number;
}

export interface Pose {
  hip: Joint;
  chest: Joint;
  head: Joint;
  handF: Joint;
  handB: Joint;
  footF: Joint;
  footB: Joint;
}

export interface Build {
  /** Overall size relative to a 50 px runner. */
  scale: number;
  thigh: number;
  shin: number;
  upper: number;
  fore: number;
  leg: number;
  arm: number;
  shoulder: number;
  waist: number;
  head: number;
}

export const LEAN_BUILD: Build = {
  scale: 1.04,
  thigh: 13.5,
  shin: 13.5,
  upper: 10,
  fore: 10,
  leg: 7.6,
  arm: 5.6,
  shoulder: 13,
  waist: 7.5,
  head: 5.9,
};

export const HEAVY_BUILD: Build = {
  scale: 1.1,
  thigh: 12.5,
  shin: 12.5,
  upper: 10,
  fore: 10,
  leg: 10,
  arm: 8,
  shoulder: 21,
  waist: 13,
  head: 6,
};

/** Where the middle joint goes so that two bones reach from a to b. */
export function solveLimb(a: Joint, b: Joint, l1: number, l2: number, bend: 1 | -1): Joint {
  let dx = b.x - a.x;
  let dy = b.y - a.y;
  let d = Math.hypot(dx, dy) || 0.001;
  const reach = l1 + l2 - 0.01;
  if (d > reach) {
    dx *= reach / d;
    dy *= reach / d;
    d = reach;
  }
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const out = Math.sqrt(Math.max(0, l1 * l1 - along * along)) * bend;
  return {
    x: a.x + (dx / d) * along + (-dy / d) * out,
    y: a.y + (dy / d) * along + (dx / d) * out,
  };
}

/** A tapered limb segment with rounded ends. */
function bone(ctx: Ctx, a: Joint, b: Joint, w0: number, w1: number): void {
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const nx = -(b.y - a.y) / d;
  const ny = (b.x - a.x) / d;
  ctx.beginPath();
  ctx.moveTo(a.x + (nx * w0) / 2, a.y + (ny * w0) / 2);
  ctx.lineTo(b.x + (nx * w1) / 2, b.y + (ny * w1) / 2);
  ctx.lineTo(b.x - (nx * w1) / 2, b.y - (ny * w1) / 2);
  ctx.lineTo(a.x - (nx * w0) / 2, a.y - (ny * w0) / 2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(a.x, a.y, w0 / 2, 0, Math.PI * 2);
  ctx.arc(b.x, b.y, w1 / 2, 0, Math.PI * 2);
  ctx.fill();
}

export function shape(ctx: Ctx, points: number[], grow: number): void {
  ctx.beginPath();
  ctx.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  ctx.closePath();
  ctx.fill();
  if (grow > 0) {
    ctx.lineWidth = grow;
    ctx.stroke();
  }
}

function leg(ctx: Ctx, hip: Joint, foot: Joint, b: Build, grow: number): void {
  const knee = solveLimb(hip, foot, b.thigh, b.shin, -1);
  const ankle = { x: foot.x, y: foot.y - 4 };
  bone(ctx, hip, knee, b.leg + grow, b.leg * 0.7 + grow);
  bone(ctx, knee, ankle, b.leg * 0.72 + grow, b.leg * 0.5 + grow);
  // Boot: flat sole, heel and a blunt toe.
  const k = b.leg / 7.6;
  shape(
    ctx,
    [foot.x - 3 * k, foot.y - 6, foot.x + 2 * k, foot.y - 6, foot.x + 3.5 * k, foot.y - 3.4, foot.x + 7 * k, foot.y - 2.4, foot.x + 7 * k, foot.y, foot.x - 3.6 * k, foot.y],
    grow
  );
}

function arm(ctx: Ctx, shoulder: Joint, hand: Joint, b: Build, grow: number): void {
  const elbow = solveLimb(shoulder, hand, b.upper, b.fore, 1);
  bone(ctx, shoulder, elbow, b.arm + grow, b.arm * 0.72 + grow);
  bone(ctx, elbow, hand, b.arm * 0.82 + grow, b.arm * 0.56 + grow);
  ctx.beginPath();
  ctx.arc(hand.x, hand.y, b.arm * 0.46 + grow / 2, 0, Math.PI * 2);
  ctx.fill();
}

function torso(ctx: Ctx, pose: Pose, b: Build, grow: number): void {
  const { hip, chest } = pose;
  const dx = chest.x - hip.x;
  const dy = chest.y - hip.y;
  const len = Math.hypot(dx, dy) || 1;
  // Across the body, towards the front.
  const nx = -dy / len;
  const ny = dx / len;
  const ux = dx / len;
  const uy = dy / len;
  const at = (up: number, across: number): [number, number] => [hip.x + ux * up + nx * across, hip.y + uy * up + ny * across];
  shape(
    ctx,
    [
      ...at(-1, b.waist * 0.55),
      ...at(len * 0.45, b.waist * 0.46),
      ...at(len * 0.85, b.shoulder * 0.54),
      ...at(len + 3.5, b.shoulder * 0.3),
      ...at(len + 4, -b.shoulder * 0.26),
      ...at(len * 0.82, -b.shoulder * 0.5),
      ...at(len * 0.35, -b.waist * 0.48),
      ...at(-1, -b.waist * 0.58),
    ],
    grow
  );
}

/** A head in profile: brow, nose and chin, facing right. */
function headShape(ctx: Ctx, at: Joint, r: number, grow: number): void {
  const { x, y } = at;
  shape(
    ctx,
    [
      x - r, y - r * 0.3,
      x - r * 0.6, y - r,
      x + r * 0.45, y - r * 1.02,
      x + r * 0.95, y - r * 0.35,
      x + r * 1.2, y + r * 0.2,
      x + r * 0.82, y + r * 0.42,
      x + r * 0.78, y + r * 0.92,
      x + r * 0.1, y + r * 1.05,
      x - r * 0.45, y + r * 0.7,
      x - r, y + r * 0.35,
    ],
    grow
  );
}

export const shoulderOf = (pose: Pose, front: boolean): Joint => ({
  x: pose.chest.x + (front ? 2 : -3),
  y: pose.chest.y - 1,
});

export interface PaintOptions {
  /** Edge light colour; null for none. */
  rim: string | null;
  fill?: string;
  /** Extra shapes that are part of the silhouette (hats, packs, coats). */
  behind?: (ctx: Ctx, grow: number) => void;
  front?: (ctx: Ctx, grow: number) => void;
  /** Hide an arm when something else is drawn in its place. */
  noBackArm?: boolean;
}

function mass(ctx: Ctx, pose: Pose, b: Build, o: PaintOptions, grow: number): void {
  o.behind?.(ctx, grow);
  if (!o.noBackArm) arm(ctx, shoulderOf(pose, false), pose.handB, b, grow);
  leg(ctx, { x: pose.hip.x - 2, y: pose.hip.y }, pose.footB, b, grow);
  leg(ctx, { x: pose.hip.x + 2, y: pose.hip.y }, pose.footF, b, grow);
  torso(ctx, pose, b, grow);
  bone(ctx, pose.chest, pose.head, 4.4 + grow, 3.6 + grow);
  headShape(ctx, pose.head, b.head, grow);
  o.front?.(ctx, grow);
}

const dimmed = new Map<string, string>();

/** A darker shade of a rim colour, for the shadow side of the edge. */
export function dim(color: string): string {
  let out = dimmed.get(color);
  if (!out) {
    const n = parseInt(color.slice(1), 16);
    const part = (shift: number) => Math.round(((n >> shift) & 255) * 0.58);
    out = `rgb(${part(16)},${part(8)},${part(0)})`;
    dimmed.set(color, out);
  }
  return out;
}

/**
 * Edge first, ink on top: a thin shaded line all round keeps the shape legible,
 * and a copy shifted towards the lamp leaves a bright rim on one side only.
 */
export function rimmed(ctx: Ctx, rim: string | null, fill: string, draw: (grow: number) => void): void {
  const ink = (color: string, grow: number) => {
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    draw(grow);
  };
  if (rim) {
    ink(dim(rim), 2.2);
    ctx.translate(1.3, -1.3);
    ink(rim, 0.6);
    ctx.translate(-1.3, 1.3);
  }
  ink(fill, 0);
}

/** Body without the front arm, which is painted over the weapon. */
export function paintBody(ctx: Ctx, pose: Pose, b: Build, o: PaintOptions): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  rimmed(ctx, o.rim, o.fill ?? INK, grow => mass(ctx, pose, b, o, grow));
}

export function paintFrontArm(ctx: Ctx, pose: Pose, b: Build, rim: string | null, fill = INK): void {
  ctx.lineCap = 'round';
  const s = shoulderOf(pose, true);
  rimmed(ctx, rim, fill, grow => arm(ctx, s, pose.handF, b, grow));
}

export interface PoseInput {
  t: number;
  runPhase: number;
  speed: number;
  grounded: boolean;
  vy: number;
  /** 0..1 squash after a hard landing. */
  land: number;
  crouch: boolean;
  dash: boolean;
  hurt: boolean;
  hover: boolean;
}

/** Legs and trunk for a runner in any state; hands are placed afterwards. */
export function basePose(i: PoseInput): Pose {
  const breathe = Math.sin(i.t * 3) * 0.6;
  let hip: Joint = { x: 0, y: -25 };
  let chest: Joint = { x: 1.5, y: -38 + breathe * 0.4 };
  let head: Joint = { x: 3, y: -49 + breathe };
  let footF: Joint = { x: 7.5, y: 0 };
  let footB: Joint = { x: -7.5, y: 0 };

  if (i.dash) {
    hip = { x: -3, y: -20 };
    chest = { x: 9, y: -28 };
    head = { x: 18, y: -34 };
    footF = { x: -8, y: -4 };
    footB = { x: -22, y: -11 };
  } else if (i.hurt) {
    // Knocked back: hips forward, shoulders and head thrown behind them.
    hip = { x: 4, y: -23 };
    chest = { x: -7, y: -33 };
    head = { x: -15, y: -40 };
    footF = { x: 15, y: -10 };
    footB = { x: -2, y: -1 };
  } else if (i.crouch) {
    hip = { x: -3, y: -12 };
    chest = { x: 3, y: -20 };
    head = { x: 8, y: -28 };
    footF = { x: 10, y: 0 };
    footB = { x: -11, y: 0 };
  } else if (!i.grounded) {
    if (i.hover) {
      footF = { x: 4, y: -2 };
      footB = { x: -6, y: -5 };
      chest = { x: 1, y: -37 };
    } else if (i.vy < 0) {
      // Rising: knees drive up.
      hip = { x: 0, y: -25 };
      footF = { x: 8, y: -12 };
      footB = { x: -8, y: -6 };
      chest = { x: 2.5, y: -37.5 };
      head = { x: 4, y: -48 };
    } else {
      // Falling: legs reach for the deck.
      footF = { x: 9, y: -3 };
      footB = { x: -9, y: -8 };
      chest = { x: 0, y: -37 };
      head = { x: 1.5, y: -48 };
    }
  } else if (Math.abs(i.speed) > 30) {
    const stride = 14;
    const foot = (offset: number): Joint => {
      const u = (i.runPhase + offset) % 1;
      if (u < 0.5) return { x: stride - (u / 0.5) * stride * 2, y: 0 };
      const k = (u - 0.5) / 0.5;
      return { x: -stride + k * stride * 2, y: -Math.sin(k * Math.PI) * 11 };
    };
    footF = foot(0);
    footB = foot(0.5);
    const bob = Math.abs(Math.sin(i.runPhase * Math.PI * 2)) * 2.4;
    hip = { x: 0, y: -23.5 - bob };
    chest = { x: 5, y: -36 - bob };
    head = { x: 8.5, y: -46.5 - bob };
  }

  if (i.land > 0 && i.grounded) {
    const k = i.land;
    hip = { x: hip.x, y: hip.y + 8 * k };
    chest = { x: chest.x + 2 * k, y: chest.y + 9 * k };
    head = { x: head.x + 3 * k, y: head.y + 10 * k };
    footF = { x: footF.x + 3 * k, y: footF.y };
    footB = { x: footB.x - 3 * k, y: footB.y };
  }

  return { hip, chest, head, footF, footB, handF: { x: 12, y: -30 }, handB: { x: 5, y: -30 } };
}
