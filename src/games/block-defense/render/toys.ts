// The wind-up army, seen from the side so each kind has its own outline: tall
// hares and knights, low mice and moles, wide tortoises and crabs. Bodies are
// painted once facing right; wheels, legs, keys and rotors are drawn live so
// every toy visibly works. All shapes are measured in the toy's own radius.

import { idleTime } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { ENEMIES } from '../content/enemies';
import type { Enemy, EnemyKind } from '../sim/types';
import {
  C,
  CELL,
  box,
  cog,
  disc,
  makeLayer,
  ring,
  stamp,
  type Layer,
} from './kit';

type Ctx = CanvasRenderingContext2D;

const OUTLINE = '#231207';

/** How large a toy is drawn; a little bigger than the space it takes. */
export const toyRadius = (kind: EnemyKind): number =>
  ENEMIES[kind].size * CELL * (ENEMIES[kind].boss ? 1.05 : 1.2);

/** How far above its middle each kind reaches, in radii, where it is tall. */
const TALL: Partial<Record<EnemyKind, number>> = {
  hare: 1.75,
  knight: 1.75,
  drummer: 1.9,
  dancer: 1.4,
  spinner: 1.3,
  jack: 1.35,
  bunny: 1.3,
  tick: 1.8,
  roller: 1.4,
  musicbox: 1.45,
  clockmaker: 1.8,
};

export const toyTop = (kind: EnemyKind): number =>
  toyRadius(kind) * (TALL[kind] ?? 1.05);

/** How high a flyer rides above its shadow. */
export const flightHeight = (kind: EnemyKind): number =>
  ENEMIES[kind].flying ? 20 : 0;

function blob(
  ctx: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  fill: string,
  outline = true,
  turn = 0
): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (outline) {
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }
}

function poly(ctx: Ctx, pts: number[], fill: string, outline = true): void {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (outline) {
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.8;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

function slab(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string
): void {
  box(ctx, x, y, w, h, r, fill);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.8;
  ctx.stroke();
}

function line(
  ctx: Ctx,
  pts: number[],
  color: string,
  width: number,
  cap: CanvasLineCap = 'round'
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = cap;
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.stroke();
  ctx.lineCap = 'butt';
}

const gloss = (ctx: Ctx, x: number, y: number, rx: number, ry: number) =>
  blob(ctx, x, y, rx, ry, 'rgba(255,255,255,0.45)', false, -0.5);

/** A painted eye looking the way the toy walks. */
function eye(ctx: Ctx, x: number, y: number, r: number): void {
  disc(ctx, x, y, r, '#fffdf4');
  ring(ctx, x, y, r, OUTLINE, 1);
  disc(ctx, x + r * 0.3, y + r * 0.05, r * 0.55, '#160c06');
  disc(ctx, x + r * 0.45, y - r * 0.25, r * 0.18, '#fff');
}

function wheel(ctx: Ctx, x: number, y: number, r: number, turn: number): void {
  disc(ctx, x, y, r, OUTLINE);
  disc(ctx, x, y, r * 0.68, '#c99a62');
  line(
    ctx,
    [
      x - Math.cos(turn) * r * 0.6,
      y - Math.sin(turn) * r * 0.6,
      x + Math.cos(turn) * r * 0.6,
      y + Math.sin(turn) * r * 0.6,
    ],
    '#6b4320',
    1.6
  );
  disc(ctx, x, y, r * 0.2, C.brass);
}

/** A stubby leg with a foot, swinging from the hip. */
function leg(
  ctx: Ctx,
  x: number,
  y: number,
  len: number,
  swing: number,
  color: string,
  width: number
): void {
  const fx = x + Math.sin(swing) * len;
  const fy = y + Math.cos(swing) * len;
  line(ctx, [x, y, fx, fy], OUTLINE, width + 2.6);
  line(ctx, [x, y, fx, fy], color, width);
  blob(ctx, fx + width * 0.4, fy, width * 0.85, width * 0.55, color);
}

/** A winding key, turning edge on. */
function key(ctx: Ctx, x: number, y: number, r: number, turn: number): void {
  const w = Math.abs(Math.cos(turn)) * 0.85 + 0.15;
  line(ctx, [x + r * 0.28, y + r * 0.18, x, y], C.brassDark, 3);
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(
      x + s * r * 0.17 * w,
      y - r * 0.1,
      r * 0.17 * w,
      r * 0.22,
      0,
      0,
      Math.PI * 2
    );
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3.6;
    ctx.stroke();
    ctx.strokeStyle = C.brass;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

/** Bodies about (0, 0), facing right, standing on the line y = 0.85r. */
const BODY: Record<EnemyKind, (ctx: Ctx, r: number) => void> = {
  mouse(ctx, r) {
    line(
      ctx,
      [-r * 0.8, r * 0.35, -r * 1.3, r * 0.1, -r * 1.45, -r * 0.45],
      '#d9787f',
      2.4
    );
    ctx.beginPath();
    ctx.moveTo(r * 1.3, r * 0.4);
    ctx.quadraticCurveTo(r * 0.5, -r * 0.65, -r * 0.35, -r * 0.55);
    ctx.quadraticCurveTo(-r * 1.15, -r * 0.35, -r * 1.0, r * 0.55);
    ctx.lineTo(r * 0.5, r * 0.62);
    ctx.closePath();
    ctx.fillStyle = '#c3ced8';
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    gloss(ctx, -r * 0.35, -r * 0.3, r * 0.4, r * 0.15);
    blob(ctx, r * 0.15, -r * 0.55, r * 0.42, r * 0.45, '#c3ced8');
    blob(ctx, r * 0.18, -r * 0.55, r * 0.24, r * 0.27, '#f0a2a6', false);
    eye(ctx, r * 0.68, -r * 0.02, r * 0.17);
    disc(ctx, r * 1.3, r * 0.4, r * 0.14, '#d9606a');
  },
  beetle(ctx, r) {
    blob(ctx, r * 0.78, r * 0.2, r * 0.42, r * 0.42, '#2c3038');
    line(
      ctx,
      [r * 0.85, -r * 0.1, r * 1.0, -r * 0.7, r * 1.3, -r * 0.8],
      OUTLINE,
      2
    );
    disc(ctx, r * 1.3, -r * 0.8, 2.4, OUTLINE);
    eye(ctx, r * 0.94, r * 0.08, r * 0.18);
    ctx.beginPath();
    ctx.ellipse(-r * 0.15, r * 0.42, r * 1.02, r * 1.05, 0, Math.PI, 0);
    ctx.closePath();
    ctx.fillStyle = '#23a06f';
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    line(ctx, [-r * 0.15, -r * 0.62, -r * 0.05, r * 0.4], '#0f5c3e', 2);
    for (const [x, y] of [
      [-0.65, -0.05],
      [-0.4, 0.2],
      [0.3, -0.2],
      [0.5, 0.15],
    ]) {
      disc(ctx, x * r, y * r, r * 0.11, C.brass);
    }
    gloss(ctx, -r * 0.5, -r * 0.35, r * 0.34, r * 0.16);
  },
  hare(ctx, r) {
    for (const [x, lean] of [
      [0.05, -0.34],
      [0.42, -0.06],
    ]) {
      blob(ctx, x * r, -r * 1.12, r * 0.2, r * 0.62, '#f4ead8', true, lean);
      blob(ctx, x * r, -r * 1.12, r * 0.08, r * 0.42, '#ee9ea0', false, lean);
    }
    blob(ctx, -r * 0.2, r * 0.22, r * 0.68, r * 0.56, '#f4ead8');
    disc(ctx, -r * 0.88, r * 0.05, r * 0.22, '#fff');
    blob(ctx, r * 0.38, -r * 0.38, r * 0.5, r * 0.46, '#f4ead8');
    eye(ctx, r * 0.56, -r * 0.46, r * 0.17);
    disc(ctx, r * 0.88, -r * 0.3, r * 0.1, '#d9606a');
    poly(
      ctx,
      [r * 0.0, -r * 0.05, r * 0.66, r * 0.04, r * 0.3, r * 0.42],
      '#d8503f'
    );
  },
  tortoise(ctx, r) {
    blob(ctx, r * 1.0, r * 0.18, r * 0.4, r * 0.34, '#9cbf5e');
    eye(ctx, r * 1.12, r * 0.08, r * 0.15);
    ctx.beginPath();
    ctx.ellipse(-r * 0.12, r * 0.45, r * 1.12, r * 1.0, 0, Math.PI, 0);
    ctx.closePath();
    ctx.fillStyle = '#8a6636';
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Riveted tin plates.
    poly(
      ctx,
      [
        -0.45 * r,
        -0.52 * r,
        0.2 * r,
        -0.52 * r,
        0.42 * r,
        -0.05 * r,
        -0.12 * r,
        0.2 * r,
        -0.66 * r,
        -0.05 * r,
      ],
      '#b9c4cc'
    );
    for (const s of [-1, 1]) {
      line(
        ctx,
        [(-0.12 + s * 0.54) * r, -0.05 * r, (-0.12 + s * 0.86) * r, 0.3 * r],
        OUTLINE,
        1.6
      );
    }
    slab(ctx, -r * 1.22, r * 0.34, r * 2.2, r * 0.24, r * 0.1, '#caa25a');
    for (let i = 0; i < 6; i++) {
      disc(ctx, -r * 1.05 + i * r * 0.37, r * 0.46, 1.6, OUTLINE);
    }
    for (const [x, y] of [
      [-0.35, -0.3],
      [0.1, -0.3],
      [-0.12, 0.02],
    ]) {
      disc(ctx, x * r, y * r, 1.6, '#56616c');
    }
  },
  knight(ctx, r) {
    slab(ctx, -r * 0.55, -r * 0.35, r * 0.95, r * 0.88, r * 0.22, '#4668a8');
    blob(ctx, -r * 0.08, -r * 0.68, r * 0.42, r * 0.4, '#b9c4cc');
    line(ctx, [r * 0.02, -r * 0.66, r * 0.3, -r * 0.66], OUTLINE, 2.4);
    // A cooking pot worn as a helm.
    slab(ctx, -r * 0.54, -r * 1.34, r * 0.92, r * 0.48, r * 0.1, '#8d99a3');
    slab(ctx, -r * 0.62, -r * 0.92, r * 1.08, r * 0.14, 2, '#aab6c1');
    line(ctx, [-r * 0.54, -r * 1.2, -r * 0.98, -r * 1.2], '#56616c', 3.4);
    poly(
      ctx,
      [-r * 0.1, -r * 1.34, -r * 0.45, -r * 1.78, r * 0.18, -r * 1.52],
      '#d8503f'
    );
    gloss(ctx, -r * 0.25, -r * 1.18, r * 0.2, r * 0.09);
    slab(ctx, -r * 0.55, r * 0.12, r * 0.95, r * 0.16, 2, '#8a5a30');
  },
  marbles(ctx, r) {
    const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, 1, 0, 0, r * 1.05);
    g.addColorStop(0, '#f1fdff');
    g.addColorStop(0.4, '#5fc7ea');
    g.addColorStop(1, '#1b5688');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ring(ctx, 0, 0, r, OUTLINE, 1.6);
  },
  mole(ctx, r) {
    blob(ctx, -r * 0.3, r * 0.1, r * 0.82, r * 0.64, '#7d5140');
    blob(ctx, r * 0.3, r * 0.14, r * 0.45, r * 0.46, '#c89478');
    // The drill it wears for a nose.
    slab(ctx, r * 0.55, -r * 0.18, r * 0.2, r * 0.66, 2, '#56616c');
    poly(
      ctx,
      [r * 0.74, -r * 0.14, r * 1.62, r * 0.15, r * 0.74, r * 0.44],
      '#d3dae0'
    );
    slab(ctx, -r * 0.08, -r * 0.42, r * 0.62, r * 0.26, r * 0.12, '#3a2416');
    disc(ctx, r * 0.3, -r * 0.29, r * 0.11, '#8fe4ff');
    blob(ctx, r * 0.32, r * 0.55, r * 0.3, r * 0.2, '#f0d2b4');
    gloss(ctx, -r * 0.55, -r * 0.2, r * 0.26, r * 0.13);
  },
  jack(ctx, r) {
    slab(ctx, -r * 0.82, -r * 0.62, r * 1.62, r * 1.34, 3, '#7b4fa0');
    poly(
      ctx,
      [
        -r * 0.82,
        r * 0.05,
        -r * 0.01,
        -r * 0.6,
        r * 0.8,
        r * 0.05,
        -r * 0.01,
        r * 0.7,
      ],
      '#f0c14e'
    );
    disc(ctx, -r * 0.01, r * 0.05, r * 0.22, '#d8503f');
    // The lid lifting, with someone peering out.
    slab(ctx, -r * 0.5, -r * 1.0, r * 0.98, r * 0.4, 2, '#241530');
    eye(ctx, -r * 0.14, -r * 0.8, r * 0.16);
    eye(ctx, r * 0.24, -r * 0.8, r * 0.16);
    poly(
      ctx,
      [
        -r * 0.92,
        -r * 1.02,
        r * 0.86,
        -r * 1.34,
        r * 0.92,
        -r * 1.12,
        -r * 0.86,
        -r * 0.82,
      ],
      '#9a68c0'
    );
  },
  jacklet(ctx, r) {
    for (let i = 0; i < 3; i++) {
      const y = r * (0.65 - i * 0.34);
      ctx.beginPath();
      ctx.ellipse(0, y, r * 0.75, r * 0.22, 0, 0, Math.PI * 2);
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = '#d3dae0';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    blob(ctx, r * 0.1, -r * 0.6, r * 0.66, r * 0.62, '#f0a040');
    eye(ctx, r * 0.32, -r * 0.7, r * 0.2);
    disc(ctx, r * 0.74, -r * 0.52, r * 0.18, '#d8503f');
  },
  oilcan(ctx, r) {
    ring(ctx, -r * 0.72, -r * 0.18, r * 0.38, OUTLINE, 5.5);
    ring(ctx, -r * 0.72, -r * 0.18, r * 0.38, '#8c2e26', 3);
    poly(
      ctx,
      [
        r * 0.2,
        -r * 0.72,
        r * 1.34,
        -r * 1.34,
        r * 1.44,
        -r * 1.2,
        r * 0.44,
        -r * 0.48,
      ],
      '#b9c4cc'
    );
    slab(ctx, -r * 0.6, -r * 0.55, r * 1.2, r * 1.15, r * 0.18, '#d8503f');
    poly(
      ctx,
      [
        -r * 0.5,
        -r * 0.55,
        r * 0.5,
        -r * 0.55,
        r * 0.2,
        -r * 0.92,
        -r * 0.2,
        -r * 0.92,
      ],
      '#b9c4cc'
    );
    disc(ctx, r * 0.02, r * 0.06, r * 0.34, '#f8ecd2');
    // Cross emblem: this one mends.
    ctx.fillStyle = '#1f7a57';
    ctx.fillRect(-r * 0.05, -r * 0.18, r * 0.15, r * 0.48);
    ctx.fillRect(-r * 0.22, -r * 0.02, r * 0.48, r * 0.15);
    eye(ctx, r * 0.4, -r * 0.34, r * 0.14);
    gloss(ctx, -r * 0.34, -r * 0.28, r * 0.12, r * 0.24);
  },
  spinner(ctx, r) {
    poly(
      ctx,
      [
        -r * 0.9,
        -r * 0.25,
        r * 0.9,
        -r * 0.25,
        r * 0.5,
        r * 0.3,
        0,
        r * 0.95,
        -r * 0.5,
        r * 0.3,
      ],
      '#f0b429'
    );
    slab(ctx, -r * 0.9, -r * 0.34, r * 1.8, r * 0.24, r * 0.1, '#d8503f');
    blob(ctx, 0, -r * 0.55, r * 0.46, r * 0.34, '#f8ecd2');
    eye(ctx, r * 0.18, -r * 0.55, r * 0.17);
    line(ctx, [0, -r * 0.85, 0, -r * 1.15], '#56616c', 3);
  },
  plane(ctx, r) {
    poly(
      ctx,
      [r * 1.55, -r * 0.05, -r * 1.2, -r * 0.75, -r * 0.6, r * 0.05],
      '#f8f6ec'
    );
    poly(
      ctx,
      [r * 1.55, -r * 0.05, -r * 0.6, r * 0.05, -r * 0.85, r * 0.6],
      '#c9c5b4'
    );
    line(ctx, [-r * 0.75, -r * 0.45, r * 0.7, -r * 0.1], '#7d93b5', 1.2);
    disc(ctx, -r * 0.55, -r * 0.28, r * 0.17, '#d8503f');
  },
  frog(ctx, r) {
    blob(ctx, -r * 0.05, r * 0.18, r * 0.92, r * 0.6, '#63b83a');
    blob(ctx, r * 0.16, r * 0.4, r * 0.55, r * 0.3, '#c6ec86', false);
    for (const x of [0.18, 0.72]) {
      blob(ctx, x * r, -r * 0.42, r * 0.34, r * 0.34, '#63b83a');
      eye(ctx, x * r + r * 0.04, -r * 0.46, r * 0.22);
    }
    line(ctx, [r * 0.35, r * 0.14, r * 0.92, r * 0.06], OUTLINE, 1.8);
    gloss(ctx, -r * 0.45, -r * 0.1, r * 0.28, r * 0.12);
  },
  bunny(ctx, r) {
    for (const [x, lean] of [
      [-0.35, -0.9],
      [0.2, -0.5],
    ]) {
      blob(ctx, x * r, -r * 0.9, r * 0.18, r * 0.52, '#8d86a2', true, lean);
    }
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      blob(
        ctx,
        Math.cos(a) * r * 0.55,
        Math.sin(a) * r * 0.5,
        r * 0.4,
        r * 0.4,
        i % 2 ? '#aaa4bb' : '#948da6'
      );
    }
    blob(ctx, 0, 0, r * 0.68, r * 0.64, '#aaa4bb', false);
    eye(ctx, r * 0.2, -r * 0.14, r * 0.24);
    eye(ctx, r * 0.66, -r * 0.1, r * 0.2);
  },
  crab(ctx, r) {
    for (const x of [-0.05, 0.4]) {
      line(ctx, [x * r, -r * 0.1, x * r + r * 0.08, -r * 0.62], OUTLINE, 3.6);
      eye(ctx, x * r + r * 0.08, -r * 0.7, r * 0.17);
    }
    ctx.beginPath();
    ctx.ellipse(-r * 0.15, r * 0.3, r * 1.0, r * 0.66, 0, Math.PI, 0);
    ctx.quadraticCurveTo(-r * 0.15, r * 0.82, -r * 1.15, r * 0.3);
    ctx.fillStyle = '#c4663c';
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2;
    ctx.stroke();
    gloss(ctx, -r * 0.5, -r * 0.08, r * 0.3, r * 0.13);
    // The horseshoe magnet held out in front.
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = r * 0.42;
    ctx.beginPath();
    ctx.arc(r * 0.98, r * 0.05, r * 0.36, Math.PI * 0.5, Math.PI * 1.5);
    ctx.stroke();
    ctx.strokeStyle = '#e0443a';
    ctx.lineWidth = r * 0.28;
    ctx.stroke();
    for (const y of [-0.45, 0.27]) {
      slab(ctx, r * 0.96, y * r, r * 0.34, r * 0.28, 1, '#e8edf2');
    }
  },
  drummer(ctx, r) {
    slab(ctx, -r * 0.62, -r * 0.35, r * 0.9, r * 0.86, r * 0.18, '#d8503f');
    line(ctx, [-r * 0.5, -r * 0.2, r * 0.15, r * 0.3], '#f8ecd2', 2.4);
    blob(ctx, -r * 0.14, -r * 0.66, r * 0.4, r * 0.36, '#f0cfa8');
    eye(ctx, r * 0.04, -r * 0.7, r * 0.12);
    // A tall plumed shako.
    slab(ctx, -r * 0.5, -r * 1.46, r * 0.72, r * 0.54, 3, '#22305a');
    slab(ctx, -r * 0.56, -r * 1.0, r * 0.92, r * 0.13, 2, '#141c36');
    disc(ctx, -r * 0.12, -r * 1.2, r * 0.13, C.brass);
    blob(ctx, -r * 0.12, -r * 1.68, r * 0.16, r * 0.26, '#f8ecd2');
    // The drum, carried in front.
    slab(ctx, r * 0.1, -r * 0.14, r * 0.9, r * 0.66, r * 0.1, '#f2e8d8');
    for (const y of [-0.14, 0.4]) {
      slab(ctx, r * 0.04, y * r, r * 1.02, r * 0.13, 2, '#c8952c');
    }
    line(
      ctx,
      [
        r * 0.16,
        r * 0.02,
        r * 0.34,
        r * 0.38,
        r * 0.54,
        r * 0.02,
        r * 0.74,
        r * 0.38,
        r * 0.94,
        r * 0.02,
      ],
      '#8c2e26',
      1.6
    );
  },
  dancer(ctx, r) {
    line(ctx, [-r * 0.1, r * 0.1, -r * 0.1, r * 0.9], '#f0d0b0', 3.2);
    line(ctx, [r * 0.12, r * 0.1, r * 0.55, r * 0.55], '#f0d0b0', 3.2);
    poly(
      ctx,
      [
        -r * 0.28,
        -r * 0.4,
        r * 0.28,
        -r * 0.4,
        r * 0.16,
        r * 0.1,
        -r * 0.16,
        r * 0.1,
      ],
      '#e0568c'
    );
    line(
      ctx,
      [-r * 0.2, -r * 0.34, -r * 0.78, -r * 0.8, -r * 0.34, -r * 1.3],
      '#f0d0b0',
      3
    );
    line(
      ctx,
      [r * 0.2, -r * 0.34, r * 0.8, -r * 0.62, r * 0.66, -r * 1.14],
      '#f0d0b0',
      3
    );
    blob(ctx, 0, -r * 0.82, r * 0.34, r * 0.34, '#f0d0b0');
    blob(ctx, -r * 0.14, -r * 1.14, r * 0.26, r * 0.22, '#6a3a2a');
    eye(ctx, r * 0.13, -r * 0.84, r * 0.11);
  },
  tick(ctx, r) {
    // A grandfather clock that got up and walked.
    slab(ctx, -r * 0.62, -r * 0.5, r * 1.24, r * 1.16, r * 0.1, '#7c4a28');
    slab(ctx, -r * 0.34, -r * 0.22, r * 0.68, r * 0.76, r * 0.08, '#2a1408');
    slab(ctx, -r * 0.76, -r * 1.34, r * 1.52, r * 0.9, r * 0.16, '#8f5a32');
    poly(
      ctx,
      [-r * 0.82, -r * 1.3, 0, -r * 1.76, r * 0.82, -r * 1.3],
      '#6a3c20'
    );
    disc(ctx, 0, -r * 1.58, r * 0.11, C.brass);
    blob(ctx, 0, -r * 0.9, r * 0.42, r * 0.42, C.brass);
    disc(ctx, 0, -r * 0.9, r * 0.34, '#fbf3dc');
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      disc(
        ctx,
        Math.cos(a) * r * 0.27,
        -r * 0.9 + Math.sin(a) * r * 0.27,
        i % 3 ? 1.2 : 2.2,
        OUTLINE
      );
    }
    slab(ctx, -r * 0.74, r * 0.6, r * 1.48, r * 0.14, 3, '#c9975a');
  },
  roller(ctx, r) {
    slab(ctx, -r * 1.2, -r * 0.34, r * 1.6, r * 0.82, r * 0.14, '#2f7a68');
    slab(ctx, -r * 1.1, -r * 1.12, r * 0.86, r * 0.84, r * 0.12, '#3f8f7a');
    slab(ctx, -r * 0.98, -r * 0.98, r * 0.6, r * 0.44, 3, '#1c2b2a');
    disc(ctx, -r * 0.68, -r * 0.7, r * 0.17, '#f0cfa8');
    eye(ctx, -r * 0.6, -r * 0.74, r * 0.09);
    slab(ctx, -r * 1.2, -r * 1.24, r * 1.06, r * 0.16, 3, '#d8503f');
    slab(ctx, -r * 0.02, -r * 0.98, r * 0.3, r * 0.68, 2, '#2c2f36');
    slab(ctx, -r * 0.08, -r * 1.1, r * 0.42, r * 0.17, 2, C.brass);
    slab(ctx, r * 0.2, -r * 0.24, r * 0.58, r * 0.2, 2, '#56616c');
  },
  musicbox(ctx, r) {
    // The open lid, lined with a mirror.
    poly(
      ctx,
      [
        -r * 0.96,
        -r * 0.16,
        -r * 1.14,
        -r * 1.3,
        -r * 0.1,
        -r * 1.42,
        r * 0.1,
        -r * 0.16,
      ],
      '#6a2f52'
    );
    poly(
      ctx,
      [
        -r * 0.82,
        -r * 0.3,
        -r * 0.96,
        -r * 1.14,
        -r * 0.24,
        -r * 1.22,
        -r * 0.08,
        -r * 0.3,
      ],
      '#bfe4f2'
    );
    slab(ctx, -r * 1.02, -r * 0.2, r * 2.04, r * 0.88, r * 0.14, '#7d3a62');
    slab(ctx, -r * 1.08, -r * 0.3, r * 2.16, r * 0.2, 3, C.brass);
    for (const x of [-0.62, 0, 0.62]) {
      poly(
        ctx,
        [
          x * r,
          r * 0.02,
          x * r + r * 0.18,
          r * 0.24,
          x * r,
          r * 0.46,
          x * r - r * 0.18,
          r * 0.24,
        ],
        '#f0d9b0'
      );
    }
    for (const x of [-0.86, 0.86]) {
      slab(ctx, x * r - r * 0.12, r * 0.62, r * 0.24, r * 0.22, 2, C.brass);
    }
    eye(ctx, r * 0.6, -r * 0.0, r * 0.13);
    eye(ctx, r * 0.9, -r * 0.0, r * 0.11);
  },
  dragon(ctx, r) {
    // The head; the folded body is strung out behind it live.
    poly(
      ctx,
      [
        -r * 0.3,
        -r * 0.5,
        r * 0.5,
        -r * 0.55,
        r * 1.35,
        -r * 0.1,
        r * 0.5,
        r * 0.06,
        r * 1.15,
        r * 0.36,
        r * 0.2,
        r * 0.55,
        -r * 0.3,
        r * 0.4,
      ],
      '#e3503f'
    );
    poly(
      ctx,
      [-r * 0.3, -r * 0.5, r * 0.5, -r * 0.55, r * 0.1, -r * 0.1],
      '#f07a5c',
      false
    );
    poly(
      ctx,
      [-r * 0.1, -r * 0.48, -r * 0.62, -r * 1.2, r * 0.26, -r * 0.54],
      C.brass
    );
    poly(
      ctx,
      [r * 0.3, -r * 0.52, r * 0.1, -r * 1.02, r * 0.6, -r * 0.46],
      C.brass
    );
    eye(ctx, r * 0.42, -r * 0.24, r * 0.17);
    poly(
      ctx,
      [r * 0.62, r * 0.08, r * 0.76, r * 0.24, r * 0.88, r * 0.1],
      '#fffdf4',
      false
    );
  },
  clockmaker(ctx, r) {
    // A tall old toymaker in a long coat and a geared hat.
    poly(
      ctx,
      [
        -r * 0.4,
        -r * 0.5,
        r * 0.34,
        -r * 0.5,
        r * 0.72,
        r * 0.82,
        -r * 0.82,
        r * 0.82,
      ],
      '#2f3154'
    );
    line(ctx, [-r * 0.04, -r * 0.45, 0, r * 0.78], '#c8463d', 4);
    for (const y of [-0.2, 0.14, 0.48])
      disc(ctx, r * 0.14, y * r, 2.6, C.brass);
    blob(ctx, 0, -r * 0.76, r * 0.4, r * 0.38, '#f0cfa8');
    blob(ctx, -r * 0.12, -r * 0.52, r * 0.34, r * 0.22, '#e8e8ee');
    ring(ctx, r * 0.2, -r * 0.8, r * 0.15, OUTLINE, 4);
    ring(ctx, r * 0.2, -r * 0.8, r * 0.15, C.brass, 2.2);
    disc(ctx, r * 0.22, -r * 0.8, r * 0.06, OUTLINE);
    slab(ctx, -r * 0.5, -r * 1.76, r * 0.94, r * 0.72, 3, '#1b1c30');
    slab(ctx, -r * 0.72, -r * 1.1, r * 1.38, r * 0.14, 3, '#1b1c30');
    slab(ctx, -r * 0.5, -r * 1.3, r * 0.94, r * 0.18, 1, '#c8463d');
    cog(ctx, r * 0.18, -r * 1.44, r * 0.2, 0.3);
    // The great key he carries like a staff.
    line(ctx, [r * 0.78, -r * 0.6, r * 0.78, r * 0.86], C.brassDark, 4.4);
    ring(ctx, r * 0.78, -r * 0.82, r * 0.22, OUTLINE, 6);
    ring(ctx, r * 0.78, -r * 0.82, r * 0.22, C.brass, 3.6);
  },
};

/** Poses in one turn of a toy's clockwork. */
const POSES = 12;
/** How fast the clockwork runs, in radians a second. */
const GAIT = 11;

/** Side of the square a kind is painted into, in radii: room for its trail. */
const ROOM: Partial<Record<EnemyKind, number>> = {
  dragon: 6.4,
  roller: 5.2,
  musicbox: 5,
  plane: 5,
  tick: 4.4,
  clockmaker: 4.4,
};

/** Legs, wheels, wings and tails that sit behind the body, at one pose. */
function under(
  ctx: Ctx,
  kind: EnemyKind,
  r: number,
  pose: number,
  leaping: boolean
): void {
  const swing = Math.sin(pose) * 0.55;
  switch (kind) {
    case 'beetle':
    case 'crab': {
      for (let i = 0; i < 3; i++) {
        const x = r * (-0.72 + i * 0.55);
        leg(
          ctx,
          x,
          r * 0.36,
          r * 0.46,
          i % 2 ? swing : -swing,
          kind === 'crab' ? '#a9532f' : '#3b414c',
          3
        );
      }
      break;
    }
    case 'tortoise': {
      for (const [x, s] of [
        [-0.8, swing],
        [0.5, -swing],
      ]) {
        leg(ctx, x * r, r * 0.46, r * 0.36, s * 0.6, '#8fae58', r * 0.3);
      }
      break;
    }
    case 'knight':
    case 'drummer':
    case 'oilcan':
    case 'jack': {
      const hip = kind === 'oilcan' || kind === 'jack' ? 0.6 : 0.4;
      const color = kind === 'jack' ? '#5a3a78' : '#39415a';
      leg(ctx, -r * 0.3, r * hip, r * (0.9 - hip), swing, color, r * 0.2);
      leg(ctx, r * 0.15, r * hip, r * (0.9 - hip), -swing, color, r * 0.2);
      break;
    }
    case 'clockmaker':
    case 'tick': {
      const wood = '#3a2416';
      leg(ctx, -r * 0.34, r * 0.66, r * 0.24, swing * 0.5, wood, r * 0.18);
      leg(ctx, r * 0.3, r * 0.66, r * 0.24, -swing * 0.5, wood, r * 0.18);
      break;
    }
    case 'hare':
    case 'frog': {
      // Coil springs for hind legs, stretched mid-leap.
      const reach = leaping ? 1.5 : 1 + Math.sin(pose) * 0.25;
      const pts: number[] = [];
      for (let i = 0; i <= 6; i++) {
        pts.push(
          -r * 0.45 - (i % 2) * r * 0.28 * (i < 6 ? 1 : 0),
          r * (0.3 + i * 0.09 * reach)
        );
      }
      line(ctx, pts, OUTLINE, 4.4);
      line(ctx, pts, '#c9d1d8', 2.2);
      const foot = r * (0.3 + 0.54 * reach);
      blob(ctx, -r * 0.35, foot, r * 0.34, r * 0.13, '#8a5a30');
      const paw = kind === 'frog' ? '#63b83a' : '#f4ead8';
      leg(ctx, r * 0.45, r * 0.4, r * 0.42, swing * 0.5, paw, 3.6);
      break;
    }
    case 'dragon': {
      for (let i = 7; i >= 1; i--) {
        const x = -r * (0.1 + 0.34 * i);
        const y = Math.sin(pose - i * 0.8) * r * 0.26;
        const s = r * (0.52 - i * 0.045);
        poly(
          ctx,
          [x + s, y, x, y - s, x - s, y, x, y + s],
          i % 2 ? '#e3503f' : C.brass
        );
      }
      const flap = Math.sin(pose) * r * 0.55;
      poly(
        ctx,
        [
          -r * 0.5,
          -r * 0.2,
          -r * 1.3,
          -r * 1.3 + flap,
          -r * 0.9,
          -r * 0.55,
          -r * 1.75,
          -r * 0.6 + flap * 0.6,
          -r * 1.05,
          -r * 0.05,
        ],
        '#f2a03c'
      );
      break;
    }
    case 'spinner': {
      const w = Math.abs(Math.cos(pose * 1.5)) * 0.9 + 0.2;
      blob(ctx, 0, -r * 1.16, r * 1.3 * w, r * 0.13, 'rgba(236,244,255,0.85)');
      break;
    }
    default:
      break;
  }
}

/** Keys, wheels and gears riding in front, at one pose. */
function over(ctx: Ctx, kind: EnemyKind, r: number, pose: number): void {
  /** How far round the turn, 0 to 1. */
  const t = pose / (Math.PI * 2);
  switch (kind) {
    case 'mouse':
      wheel(ctx, -r * 0.55, r * 0.62, r * 0.3, pose);
      wheel(ctx, r * 0.45, r * 0.64, r * 0.26, pose);
      key(ctx, -r * 0.6, -r * 0.7, r, pose);
      break;
    case 'mole': {
      wheel(ctx, -r * 0.65, r * 0.66, r * 0.26, pose);
      wheel(ctx, -r * 0.05, r * 0.66, r * 0.26, pose);
      // Flutes turning on the drill.
      for (let i = 0; i < 3; i++) {
        const k = (t + i / 3) % 1;
        const x = r * (0.78 + k * 0.7);
        const h = r * 0.27 * (1 - k);
        line(ctx, [x - 2, r * 0.15 - h, x + 2, r * 0.15 + h], '#56616c', 1.8);
      }
      break;
    }
    case 'beetle':
      key(ctx, -r * 0.7, -r * 0.78, r, pose);
      break;
    case 'hare':
      key(ctx, -r * 0.82, -r * 0.3, r, pose);
      break;
    case 'tortoise':
      key(ctx, -r * 0.75, -r * 0.7, r, pose);
      break;
    case 'dancer': {
      // The tutu flares as she turns.
      const flare = 1 + Math.sin(pose) * 0.14;
      blob(ctx, 0, r * 0.08, r * 0.92 * flare, r * 0.27, '#f7a9cb');
      blob(ctx, 0, r * 0.02, r * 0.6 * flare, r * 0.14, '#fbd0e2', false);
      break;
    }
    case 'marbles': {
      ctx.strokeStyle = '#ffd86a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.52, pose, pose + 2.2);
      ctx.stroke();
      disc(ctx, -r * 0.34, -r * 0.36, r * 0.2, '#ffffff');
      break;
    }
    case 'jack': {
      const x = -r * 0.88;
      const hx = x + Math.cos(pose) * r * 0.34;
      const hy = r * 0.05 + Math.sin(pose) * r * 0.34;
      line(ctx, [x, r * 0.05, hx, hy], '#d3dae0', 2.8);
      disc(ctx, hx, hy, 3, '#d8503f');
      break;
    }
    case 'drummer': {
      for (const s of [0, Math.PI]) {
        const hit = Math.max(0, Math.sin(pose + s));
        const hx = r * (0.34 + (s ? 0.34 : 0));
        const hy = -r * (0.22 + (1 - hit) * 0.34);
        line(ctx, [0, -r * 0.26, hx, hy], '#8a5a30', 2.4);
        disc(ctx, hx, hy, 2.8, '#f8ecd2');
      }
      break;
    }
    case 'oilcan':
      disc(ctx, r * 1.42, -r * 1.2 + t * r * 0.9, 2.8 - t * 1.4, '#8fe59a');
      break;
    case 'plane':
      line(
        ctx,
        [-r * 1.4, -r * 0.3, -r * (2 + Math.sin(pose) * 0.2), -r * 0.3],
        'rgba(236,244,255,0.6)',
        2
      );
      break;
    case 'tick': {
      // Two teeth to a turn, so the gears never jump.
      cog(ctx, -r * 0.88, r * 0.1, r * 0.3, pose / 4);
      cog(ctx, r * 0.86, r * 0.28, r * 0.22, -pose / 4);
      const face = -r * 0.9;
      for (const [len, angle, width] of [
        [0.26, pose, 2],
        [0.17, 0.6, 3.4],
      ]) {
        line(
          ctx,
          [
            0,
            face,
            Math.cos(angle) * r * len,
            face + Math.sin(angle) * r * len,
          ],
          OUTLINE,
          width
        );
      }
      const a = Math.sin(pose) * 0.5;
      const bx = Math.sin(a) * r * 0.5;
      const by = -r * 0.18 + Math.cos(a) * r * 0.5;
      line(ctx, [0, -r * 0.18, bx, by], C.brassDark, 3);
      disc(ctx, bx, by, r * 0.13, C.brass);
      break;
    }
    case 'roller': {
      const x = r * 0.82;
      const y = r * 0.28;
      blob(ctx, x, y, r * 0.64, r * 0.64, '#8f9aa6');
      blob(ctx, x, y, r * 0.42, r * 0.42, '#6b7580');
      for (let i = 0; i < 3; i++) {
        const a = pose / 3 + (i * Math.PI) / 3;
        const dx = Math.cos(a) * r * 0.4;
        const dy = Math.sin(a) * r * 0.4;
        line(ctx, [x - dx, y - dy, x + dx, y + dy], '#c9d1d8', 3);
      }
      disc(ctx, x, y, r * 0.1, C.brass);
      wheel(ctx, -r * 0.82, r * 0.52, r * 0.42, pose);
      for (let i = 0; i < 3; i++) {
        const k = (t + i / 3) % 1;
        disc(
          ctx,
          r * 0.12 - k * r * 0.9,
          -r * 1.2 - k * r * 0.7,
          3 + k * 10,
          `rgba(236,240,250,${0.75 * (1 - k)})`
        );
      }
      break;
    }
    case 'musicbox': {
      // The little dancer turning, and her tune rising.
      ctx.save();
      ctx.translate(r * 0.42, -r * 0.3);
      ctx.scale(Math.cos(pose) || 0.1, 1);
      line(ctx, [0, -r * 0.1, 0, -r * 0.4], '#f0d0b0', 3);
      blob(ctx, 0, -r * 0.44, r * 0.34, r * 0.1, '#f7a9cb');
      line(ctx, [0, -r * 0.5, -r * 0.22, -r * 0.86], '#f0d0b0', 2.6);
      line(ctx, [0, -r * 0.5, r * 0.22, -r * 0.86], '#f0d0b0', 2.6);
      blob(ctx, 0, -r * 0.76, r * 0.14, r * 0.14, '#f0d0b0');
      ctx.restore();
      for (let i = 0; i < 3; i++) {
        const k = (t + i / 3) % 1;
        const x = r * 0.4 + Math.sin(i * 2.4 + pose) * r * 0.8;
        const y = -r * (0.9 + k * 0.9);
        const ink = `rgba(255,233,168,${1 - k})`;
        disc(ctx, x, y, 3.4, ink);
        ctx.fillStyle = ink;
        ctx.fillRect(x + 2.2, y - 12, 1.8, 12);
      }
      break;
    }
    case 'clockmaker': {
      for (let i = 0; i < 3; i++) {
        const a = pose / 3 + (i * Math.PI * 2) / 3;
        cog(
          ctx,
          Math.cos(a) * r * 1.3,
          -r * 0.4 + Math.sin(a) * r * 0.9,
          r * 0.22,
          -pose / 4
        );
      }
      break;
    }
    default:
      break;
  }
}

/** The pot lid held out in front; one rivet for each hit it will still take. */
function lid(ctx: Ctx, kind: EnemyKind, r: number, shield: number): void {
  if (shield <= 0 || (kind !== 'knight' && kind !== 'dancer')) return;
  const x = r * 0.66;
  const y = kind === 'knight' ? r * 0.02 : -r * 0.4;
  const tall = kind === 'knight' ? r * 0.82 : r * 0.6;
  blob(ctx, x, y, r * 0.36, tall, '#dbe3ea');
  blob(ctx, x, y, r * 0.2, tall * 0.62, '#aab6c1', false);
  blob(ctx, x + r * 0.16, y, r * 0.12, r * 0.18, '#2c2f36');
  const n = Math.min(8, shield);
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + ((i + 0.5) / n) * Math.PI * 2;
    disc(
      ctx,
      x + Math.cos(a) * r * 0.26,
      y + Math.sin(a) * tall * 0.78,
      1.5,
      '#2c2f36'
    );
  }
}

export class ToyArt {
  /**
   * Each pose is painted once and then only copied, so a crowd of sixty costs
   * sixty images rather than thousands of paths.
   */
  private readonly poses = new Map<EnemyKind, Array<Layer | undefined>>();

  reset(): void {
    this.poses.clear();
  }

  private pose(kind: EnemyKind, at: number, leaping: boolean): Layer {
    let set = this.poses.get(kind);
    if (!set) {
      set = new Array<Layer | undefined>(POSES * 2);
      this.poses.set(kind, set);
    }
    const slot = at + (leaping ? POSES : 0);
    let layer = set[slot];
    if (!layer) {
      const r = toyRadius(kind);
      const side = Math.ceil(r * (ROOM[kind] ?? 4.2));
      layer = makeLayer(side, side);
      layer.ctx.translate(side / 2, side / 2);
      const angle = (at / POSES) * Math.PI * 2;
      under(layer.ctx, kind, r, angle, leaping);
      BODY[kind](layer.ctx, r);
      over(layer.ctx, kind, r, angle);
      set[slot] = layer;
    }
    return layer;
  }

  /** A toy standing still, its whole outline fitted around (x, y). */
  portrait(
    ctx: Ctx,
    kind: EnemyKind,
    x: number,
    y: number,
    radius: number,
    time = 0
  ): void {
    const r = toyRadius(kind);
    const k = radius / r;
    ctx.save();
    // Side views stand taller than they sit, so drop the feet a little.
    ctx.translate(x, y + radius * 0.3);
    ctx.scale(k, k);
    stamp(ctx, this.pose(kind, poseAt(time * GAIT), false), 0, 0);
    lid(ctx, kind, r, ENEMIES[kind].shield ?? 0);
    ctx.restore();
  }

  /**
   * A toy on the sheet, centred on (x, y) and walking left or right. Frozen
   * and stunned toys stop working.
   */
  draw(
    ctx: Ctx,
    e: Enemy,
    x: number,
    y: number,
    facing: 1 | -1,
    time: number,
    hidden: boolean
  ): void {
    const r = toyRadius(e.kind);
    const still = e.freezeT > 0 || e.stunT > 0;
    const beat = still ? e.id : time * GAIT + e.id;
    ctx.save();
    if (hidden) ctx.globalAlpha = 0.34;
    if (e.under > 0) {
      // Only a mound of shavings shows where it is digging.
      for (let i = 0; i < 7; i++) {
        const a = i * 1.05 + idleTime(time) * 7;
        disc(
          ctx,
          x + Math.cos(a) * r * 0.7,
          y + r * 0.4 + Math.sin(a) * r * 0.3,
          4 + (i % 3),
          i % 2 ? '#d7ac72' : '#8a5f37'
        );
      }
      ctx.restore();
      return;
    }
    const flying = !!ENEMIES[e.kind].flying;
    const air = flightHeight(e.kind) + (e.leap > 0 ? 8 + e.leap * 26 : 0);
    ctx.fillStyle = 'rgba(3,8,24,0.42)';
    ctx.beginPath();
    ctx.ellipse(
      x,
      y + r * 0.86,
      r * (air ? 0.7 : 1.05),
      r * 0.3,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
    // A clockwork waddle: a little hop and a rock.
    const calm = getPlayerSettings().reducedMotion;
    const bob = still || calm ? 0 : Math.abs(Math.sin(beat)) * 2.2;
    ctx.translate(x, y - air - bob);
    ctx.scale(facing, 1);
    if (!flying) {
      ctx.translate(0, r * 0.85);
      ctx.rotate(calm ? 0 : Math.sin(beat) * 0.055);
      ctx.translate(0, -r * 0.85);
    } else {
      if (!calm) ctx.translate(0, Math.sin(time * 4 + e.id) * 2);
    }
    stamp(ctx, this.pose(e.kind, poseAt(beat), e.leap > 0), 0, 0);
    lid(ctx, e.kind, r, e.shield);
    ctx.restore();
  }
}

/** Which painted pose a clockwork angle calls for. */
const poseAt = (angle: number): number =>
  Math.floor((angle / (Math.PI * 2)) * POSES) % POSES;
