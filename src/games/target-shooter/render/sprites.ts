// The painted targets. Each is drawn once, worn and riveted, into a cached
// layer at a standard radius and scaled where it is used.

import { createRng } from '@/games/shared/fx/juice';
import type { TargetKind } from '../core/types';
import {
  bar,
  BRASS,
  BRASS_HI,
  BRASS_LO,
  BRASS_STOPS,
  CREAM,
  DECOY_RED,
  INK,
  makeLayer,
  PAINT,
  starPath,
  WOOD,
  WOOD_HI,
  WOOD_LO,
  type Ctx,
  type Layer,
} from './kit';

/** Radius every sprite is painted at. */
export const SPRITE_R = 40;
export const SPRITE_BOX = 112;

const disc = (
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  fill: string | CanvasGradient
) => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
};

const ring = (
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  stroke: string,
  width: number
) => {
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
};

const oval = (
  ctx: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  fill: string,
  turn = 0
) => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  ctx.fill();
};

/** Light from the upper left, shade to the lower right. */
function gloss(ctx: Ctx, r: number): void {
  const g = ctx.createRadialGradient(-r * 0.45, -r * 0.55, 2, 0, 0, r * 1.15);
  g.addColorStop(0, 'rgba(255, 244, 214, 0.45)');
  g.addColorStop(0.45, 'rgba(255, 244, 214, 0)');
  g.addColorStop(1, 'rgba(20, 6, 24, 0.5)');
  disc(ctx, 0, 0, r, g);
}

/** Chips, scratches and a rivet or two: tin that has seen some seasons. */
function wear(ctx: Ctx, r: number, seed: number): void {
  const rng = createRng(seed);
  for (let i = 0; i < 9; i++) {
    const a = rng() * Math.PI * 2;
    const d = (0.55 + rng() * 0.4) * r;
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d;
    oval(ctx, x, y, 1 + rng() * 2.6, 0.8 + rng() * 1.4, '#7d7f86', a);
    oval(ctx, x - 0.4, y - 0.4, 0.7 + rng(), 0.5, '#c9ccd2', a);
  }
  ctx.strokeStyle = 'rgba(255, 250, 235, 0.35)';
  ctx.lineWidth = 0.8;
  for (let i = 0; i < 6; i++) {
    const x = (rng() - 0.5) * r * 1.2;
    const y = (rng() - 0.5) * r * 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 3 + rng() * 9, y - 1 - rng() * 4);
    ctx.stroke();
  }
}

/** Rust blooming in from the rim, and paint flaked back to the tin. */
function rust(ctx: Ctx, r: number, seed: number): void {
  const rng = createRng(seed * 7 + 3);
  for (let i = 0; i < 4; i++) {
    const a = rng() * Math.PI * 2;
    const x = Math.cos(a) * r * (0.7 + rng() * 0.2);
    const y = Math.sin(a) * r * (0.7 + rng() * 0.2);
    const size = 4 + rng() * 7;
    const g = ctx.createRadialGradient(x, y, 0, x, y, size);
    g.addColorStop(0, 'rgba(146, 72, 30, 0.75)');
    g.addColorStop(1, 'rgba(146, 72, 30, 0)');
    disc(ctx, x, y, size, g);
    for (let k = 0; k < 4; k++) {
      disc(ctx, x + (rng() - 0.5) * size, y + (rng() - 0.5) * size, 0.9, INK);
    }
  }
  for (let i = 0; i < 2; i++) {
    const a = rng() * Math.PI * 2;
    const d = r * (0.45 + rng() * 0.3);
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d;
    for (const [fill, grow, shift] of [
      ['#4a4d55', 1.2, 0.8],
      ['#b9bcc4', 1, 0],
    ] as const) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const t = (k / 6) * Math.PI * 2;
        const q = (2 + ((k * 7 + i * 3 + seed) % 5)) * grow;
        const px = x + shift + Math.cos(t) * q;
        const py = y + shift + Math.sin(t) * q * 0.7;
        if (k) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
  }
}

/** Hand-painted trim, different on each colour of target. */
function trim(ctx: Ctx, r: number, style: number): void {
  ctx.fillStyle = CREAM;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (style === 0) disc(ctx, x, y, 2, CREAM);
    else if (style === 1) oval(ctx, x, y, 4, 1.5, CREAM, a);
    else if (style === 2 && i % 2 === 0) {
      starPath(ctx, x, y, 4);
      ctx.fill();
    } else if (style === 3) oval(ctx, x, y, 1.4, 4, CREAM, a);
  }
}

const rivet = (ctx: Ctx, x: number, y: number) => {
  disc(ctx, x, y, 2.6, '#5c5e66');
  disc(ctx, x - 0.7, y - 0.7, 1.2, '#f2f2ee');
};

/** The cross that says "leave me be", on red with a cream edge. */
function cross(ctx: Ctx, r: number): void {
  disc(ctx, 0, 0, r + 2.5, CREAM);
  disc(ctx, 0, 0, r, DECOY_RED);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = r * 0.34;
  ctx.lineCap = 'round';
  const k = r * 0.5;
  ctx.beginPath();
  ctx.moveTo(-k, -k);
  ctx.lineTo(k, k);
  ctx.moveTo(k, -k);
  ctx.lineTo(-k, k);
  ctx.stroke();
}

function paintPlate(ctx: Ctx, color: string, decoy: boolean, seed: number) {
  disc(ctx, 0, 0, 40, '#cfd3da');
  disc(ctx, 0, 0, 37, '#8a8f9a');
  disc(ctx, 0, 0, 35, decoy ? DECOY_RED : color);
  disc(ctx, 0, 0, 25, CREAM);
  disc(ctx, 0, 0, 16, decoy ? DECOY_RED : color);
  if (!decoy) {
    trim(ctx, 30, seed % 4);
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.rotate((i / 8) * Math.PI * 2);
      oval(ctx, 0, -20, 2.4, 4.6, color);
      ctx.restore();
    }
    disc(ctx, 0, 0, 8, CREAM);
    disc(ctx, 0, 0, 3.6, INK);
  }
  gloss(ctx, 40);
  wear(ctx, 36, seed);
  rust(ctx, 36, seed);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    rivet(ctx, Math.cos(a) * 31, Math.sin(a) * 31);
  }
  if (decoy) cross(ctx, 19);
  ring(ctx, 0, 0, 40, INK, 2);
}

function duckPath(ctx: Ctx) {
  ctx.beginPath();
  ctx.moveTo(-44, -6);
  ctx.quadraticCurveTo(-44, 30, -8, 32);
  ctx.lineTo(14, 32);
  ctx.quadraticCurveTo(44, 26, 38, 0);
  ctx.quadraticCurveTo(36, -6, 30, -10);
  ctx.quadraticCurveTo(40, -36, 20, -38);
  ctx.quadraticCurveTo(2, -38, 6, -18);
  ctx.quadraticCurveTo(8, -10, 4, -8);
  ctx.quadraticCurveTo(-18, 0, -28, -6);
  ctx.quadraticCurveTo(-36, -12, -44, -6);
  ctx.closePath();
}

function paintDuck(ctx: Ctx, color: string, decoy: boolean, seed: number) {
  // Bill first so the head overlaps it.
  ctx.fillStyle = '#d9772f';
  ctx.beginPath();
  ctx.moveTo(30, -28);
  ctx.lineTo(48, -22);
  ctx.lineTo(30, -16);
  ctx.closePath();
  ctx.fill();
  duckPath(ctx);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.save();
  duckPath(ctx);
  ctx.clip();
  oval(ctx, -2, 30, 46, 14, 'rgba(20, 6, 24, 0.35)');
  oval(ctx, -8, -30, 40, 12, 'rgba(255, 244, 214, 0.28)');
  // Feathers picked out in short strokes.
  ctx.strokeStyle = 'rgba(246, 231, 200, 0.55)';
  ctx.lineWidth = 1.4;
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(14 + i * 7 - row * 4, -2 + row * 9, 3.6, 0.15, Math.PI - 0.15);
      ctx.stroke();
    }
  }
  wear(ctx, 30, seed);
  rust(ctx, 32, seed);
  ctx.restore();
  // A ribbon round the neck.
  ctx.strokeStyle = DECOY_RED;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(8, -15);
  ctx.quadraticCurveTo(18, -9, 30, -12);
  ctx.stroke();
  // Painted wing.
  ctx.strokeStyle = CREAM;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-34, 6);
  ctx.quadraticCurveTo(-20, 24, 4, 18);
  ctx.moveTo(-28, 4);
  ctx.quadraticCurveTo(-18, 15, -2, 12);
  ctx.stroke();
  disc(ctx, 22, -27, 4.4, CREAM);
  disc(ctx, 23, -27, 2.2, INK);
  duckPath(ctx);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  rivet(ctx, -36, 0);
  if (decoy) {
    ctx.translate(4, 8);
    cross(ctx, 17);
    ctx.translate(-4, -8);
  } else {
    disc(ctx, 10, 8, 12, CREAM);
    disc(ctx, 10, 8, 7, '#2a1420');
    disc(ctx, 10, 8, 2.8, CREAM);
  }
}

function bottlePath(ctx: Ctx) {
  ctx.beginPath();
  ctx.moveTo(-8, -48);
  ctx.lineTo(8, -48);
  ctx.lineTo(8, -28);
  ctx.quadraticCurveTo(26, -18, 26, 0);
  ctx.lineTo(26, 40);
  ctx.quadraticCurveTo(26, 50, 16, 50);
  ctx.lineTo(-16, 50);
  ctx.quadraticCurveTo(-26, 50, -26, 40);
  ctx.lineTo(-26, 0);
  ctx.quadraticCurveTo(-26, -18, -8, -28);
  ctx.closePath();
}

const GLASS = ['#3fae7a', '#4a93c9', '#b5763a', '#6fae4a'] as const;

function paintBottle(ctx: Ctx, variant: number, decoy: boolean) {
  const color = GLASS[variant % GLASS.length];
  bottlePath(ctx);
  ctx.globalAlpha = 0.86;
  ctx.fillStyle = color;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.save();
  bottlePath(ctx);
  ctx.clip();
  oval(ctx, 22, 12, 12, 52, 'rgba(12, 4, 20, 0.4)');
  oval(ctx, -14, 14, 4.5, 34, 'rgba(255, 255, 255, 0.55)');
  oval(ctx, -3, -40, 2.4, 9, 'rgba(255, 255, 255, 0.6)');
  ctx.restore();
  bar(ctx, -10, -54, 20, 8, BRASS_STOPS, 3);
  if (decoy) {
    ctx.translate(0, 16);
    cross(ctx, 19);
    ctx.translate(0, -16);
  } else {
    ctx.fillStyle = CREAM;
    ctx.fillRect(-22, 8, 44, 22);
    disc(ctx, 0, 19, 8, '#7a3b2a');
    ctx.fillStyle = CREAM;
    starPath(ctx, 0, 19, 6);
    ctx.fill();
    ctx.strokeStyle = '#7a3b2a';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-19, 11, 38, 16);
    for (const x of [-15, 15]) disc(ctx, x, 19, 2, '#7a3b2a');
    // Bubbles trapped in cheap glass.
    for (const [x, y, q] of [
      [10, -14, 2.2],
      [-8, -6, 1.4],
      [13, 40, 1.8],
    ]) {
      ring(ctx, x, y, q, 'rgba(255, 255, 255, 0.6)', 0.9);
    }
  }
  bottlePath(ctx);
  ctx.strokeStyle = 'rgba(235, 250, 255, 0.8)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function paintClay(ctx: Ctx, decoy: boolean) {
  oval(ctx, 0, 6, 50, 26, '#7b2e1a');
  oval(ctx, 0, 0, 50, 26, '#e2743a');
  oval(ctx, 0, -3, 34, 17, '#f08a47');
  ctx.strokeStyle = '#a84a24';
  ctx.lineWidth = 2;
  for (const k of [0.82, 0.52]) {
    ctx.beginPath();
    ctx.ellipse(0, -2, 50 * k, 26 * k, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  oval(ctx, -16, -11, 13, 5, 'rgba(255, 232, 196, 0.6)', -0.3);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 2, 50, 28, 0, 0, Math.PI * 2);
  ctx.stroke();
  if (decoy) cross(ctx, 17);
}

function bellPath(ctx: Ctx) {
  ctx.beginPath();
  ctx.moveTo(-10, -34);
  ctx.quadraticCurveTo(-28, -28, -27, 4);
  ctx.quadraticCurveTo(-28, 22, -40, 30);
  ctx.lineTo(40, 30);
  ctx.quadraticCurveTo(28, 22, 27, 4);
  ctx.quadraticCurveTo(28, -28, 10, -34);
  ctx.closePath();
}

function paintBell(ctx: Ctx, decoy: boolean) {
  ring(ctx, 0, -38, 7, BRASS_LO, 5);
  disc(ctx, 0, 36, 8, BRASS_LO);
  const g = ctx.createLinearGradient(-38, 0, 38, 0);
  g.addColorStop(0, BRASS_LO);
  g.addColorStop(0.32, BRASS_HI);
  g.addColorStop(0.55, BRASS);
  g.addColorStop(1, BRASS_LO);
  bellPath(ctx);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();
  bar(ctx, -42, 28, 84, 9, [BRASS_HI, BRASS, BRASS_LO]);
  ctx.strokeStyle = 'rgba(90, 58, 18, 0.8)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-28, 16);
  ctx.quadraticCurveTo(0, 22, 28, 16);
  ctx.moveTo(-23, -16);
  ctx.quadraticCurveTo(0, -10, 23, -16);
  ctx.stroke();
  oval(ctx, -12, -8, 4, 18, 'rgba(255, 248, 220, 0.6)', 0.15);
  if (!decoy) {
    ctx.fillStyle = 'rgba(90, 58, 18, 0.85)';
    for (const x of [-16, 0, 16]) {
      starPath(ctx, x, 6, 5);
      ctx.fill();
    }
    // Verdigris in the low places.
    oval(ctx, 22, 22, 9, 4, 'rgba(70, 150, 120, 0.55)', -0.5);
    oval(ctx, -28, 27, 6, 3, 'rgba(70, 150, 120, 0.5)');
  }
  if (decoy) cross(ctx, 16);
}

function paintStar(ctx: Ctx) {
  const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 52);
  glow.addColorStop(0, 'rgba(255, 224, 130, 0.75)');
  glow.addColorStop(1, 'rgba(255, 224, 130, 0)');
  disc(ctx, 0, 0, 52, glow);
  starPath(ctx, 0, 2, 44, 0.48);
  ctx.fillStyle = '#ffd35c';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  starPath(ctx, 0, 2, 27, 0.48);
  ctx.fillStyle = '#fff0b8';
  ctx.fill();
  rivet(ctx, 0, 2);
}

function paintBoard(ctx: Ctx, color: string, decoy: boolean, seed: number) {
  disc(ctx, 0, 0, 40, WOOD_LO);
  disc(ctx, 0, 0, 36, WOOD_HI);
  for (let r = 33; r > 4; r -= 5) ring(ctx, 1.5, 1, r, WOOD, 1);
  ring(ctx, 0, 0, 27, decoy ? DECOY_RED : CREAM, 7);
  ring(ctx, 0, 0, 13, decoy ? DECOY_RED : color, 7);
  if (!decoy) {
    // Painted spokes like a fairground wheel.
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.rotate((i / 8) * Math.PI * 2);
      ctx.fillStyle = i % 2 ? color : CREAM;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-3, -22);
      ctx.lineTo(3, -22);
      ctx.fill();
      ctx.restore();
    }
    trim(ctx, 33, (seed + 1) % 4);
    disc(ctx, 0, 0, 5.5, CREAM);
    disc(ctx, 0, 0, 2.4, INK);
  }
  gloss(ctx, 40);
  rust(ctx, 36, seed);
  const rng = createRng(seed);
  // Old pellet scars.
  for (let i = 0; i < 6; i++) {
    disc(ctx, (rng() - 0.5) * 52, (rng() - 0.5) * 52, 1.6, INK);
  }
  if (decoy) cross(ctx, 19);
  ring(ctx, 0, 0, 40, INK, 2);
}

function cogPath(ctx: Ctx, r: number, teeth: number) {
  ctx.beginPath();
  for (let i = 0; i < teeth * 4; i++) {
    const a = (i / (teeth * 4)) * Math.PI * 2;
    const k = i % 4 < 2 ? r : r * 0.82;
    const x = Math.cos(a) * k;
    const y = Math.sin(a) * k;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function paintGear(ctx: Ctx, seed: number) {
  cogPath(ctx, 43, 11);
  ctx.fillStyle = BRASS;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();
  disc(ctx, 0, 0, 27, BRASS_LO);
  ctx.fillStyle = BRASS_HI;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ctx.save();
    ctx.rotate(a);
    bar(ctx, 6, -4, 22, 8, BRASS_STOPS, 2);
    ctx.restore();
  }
  disc(ctx, 0, 0, 11, BRASS_HI);
  disc(ctx, 0, 0, 5, INK);
  gloss(ctx, 42);
  wear(ctx, 26, seed);
}

function paintValve(ctx: Ctx) {
  ring(ctx, 0, 0, 33, '#1d4d52', 14);
  ring(ctx, 0, 0, 33, '#3fa3a8', 8);
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i / 6) * Math.PI * 2);
    bar(ctx, 0, -4, 32, 8, BRASS_STOPS, 3);
    disc(ctx, 39, 0, 5, BRASS);
    ctx.restore();
  }
  disc(ctx, 0, 0, 13, BRASS);
  disc(ctx, -3, -3, 6, BRASS_HI);
  disc(ctx, 0, 0, 4, INK);
}

function paintHub(ctx: Ctx) {
  for (let i = 0; i < 16; i++) {
    ctx.save();
    ctx.rotate((i / 16) * Math.PI * 2);
    ctx.fillStyle = i % 2 ? BRASS : BRASS_HI;
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(i % 2 ? 42 : 50, 0);
    ctx.lineTo(0, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  disc(ctx, 0, 0, 33, BRASS_LO);
  disc(ctx, 0, 0, 29, '#ffcf4a');
  disc(ctx, 0, 0, 20, '#2f8f8c');
  disc(ctx, 0, 0, 11, CREAM);
  disc(ctx, 0, 0, 4.5, INK);
  gloss(ctx, 33);
  ring(ctx, 0, 0, 33, INK, 2.5);
}

function paintRope(ctx: Ctx) {
  const coil = (y: number, w: number) => {
    oval(ctx, 0, y, w, 10, '#8a6a3c');
    oval(ctx, -2, y - 2, w - 5, 6, '#d6b47a');
  };
  coil(-18, 18);
  coil(0, 24);
  coil(18, 18);
  ctx.strokeStyle = '#6b4a25';
  ctx.lineWidth = 2.5;
  for (let x = -18; x <= 18; x += 9) {
    ctx.beginPath();
    ctx.moveTo(x - 5, 24);
    ctx.lineTo(x + 7, -24);
    ctx.stroke();
  }
  ring(ctx, 0, 0, 34, 'rgba(255, 231, 163, 0.75)', 2);
}

function paintVane(ctx: Ctx) {
  ring(ctx, 0, 0, 34, BRASS_LO, 3);
  bar(ctx, -42, -4, 84, 8, BRASS_STOPS, 3);
  ctx.fillStyle = BRASS_HI;
  ctx.beginPath();
  ctx.moveTo(48, 0);
  ctx.lineTo(28, -17);
  ctx.lineTo(28, 17);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2f8f8c';
  ctx.beginPath();
  ctx.moveTo(-24, -4);
  ctx.lineTo(-46, -26);
  ctx.lineTo(-34, -2);
  ctx.lineTo(-46, 26);
  ctx.lineTo(-24, 4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();
  disc(ctx, 0, 0, 10, BRASS);
  disc(ctx, 0, 0, 4, INK);
}

function paintDeflector(ctx: Ctx) {
  // A steel plate with a stamped arrow, facing along +x.
  ctx.fillStyle = '#59616f';
  ctx.beginPath();
  ctx.moveTo(-30, -36);
  ctx.lineTo(14, -36);
  ctx.lineTo(42, 0);
  ctx.lineTo(14, 36);
  ctx.lineTo(-30, 36);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  bar(ctx, -26, -32, 38, 64, ['#cfd6e2', '#98a2b4', '#636c7c'], 4);
  ctx.strokeStyle = BRASS_HI;
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-14, 0);
  ctx.lineTo(24, 0);
  ctx.moveTo(10, -15);
  ctx.lineTo(27, 0);
  ctx.lineTo(10, 15);
  ctx.stroke();
  for (const [x, y] of [
    [-21, -27],
    [-21, 27],
    [6, -27],
    [6, 27],
  ]) {
    rivet(ctx, x, y);
  }
}

const cache = new Map<string, Layer>();

export function sprite(
  kind: TargetKind,
  decoy: boolean,
  variant: number
): Layer {
  const v = variant % PAINT.length;
  const key = `${kind}:${decoy ? 1 : 0}:${v}`;
  let layer = cache.get(key);
  if (layer) return layer;
  layer = makeLayer(SPRITE_BOX, SPRITE_BOX, ctx => {
    ctx.translate(SPRITE_BOX / 2, SPRITE_BOX / 2);
    const color = PAINT[v];
    const seed = 11 + v * 7 + kind.length;
    switch (kind) {
      case 'plate':
        paintPlate(ctx, color, decoy, seed);
        break;
      case 'duck':
        paintDuck(ctx, color, decoy, seed);
        break;
      case 'bottle':
        paintBottle(ctx, v, decoy);
        break;
      case 'clay':
        paintClay(ctx, decoy);
        break;
      case 'bell':
        paintBell(ctx, decoy);
        break;
      case 'star':
        paintStar(ctx);
        break;
      case 'disc':
        paintBoard(ctx, color, decoy, seed);
        break;
      case 'gear':
        paintGear(ctx, seed);
        break;
      case 'valve':
        paintValve(ctx);
        break;
      case 'hub':
        paintHub(ctx);
        break;
      case 'rope':
        paintRope(ctx);
        break;
      case 'vane':
        paintVane(ctx);
        break;
      case 'deflector':
        paintDeflector(ctx);
        break;
    }
  });
  cache.set(key, layer);
  return layer;
}

/** Paint every sprite of a kind up front so a drill never stalls on one. */
export function warmSprites(kinds: Iterable<TargetKind>): void {
  for (const kind of kinds) {
    for (let v = 0; v < PAINT.length; v++) {
      sprite(kind, false, v);
      sprite(kind, true, v);
    }
  }
}

export function clearSprites(): void {
  cache.clear();
}
