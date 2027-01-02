// Parallax scenery, painted once per stage into tiles and scrolled from there.

import { VIEW_H, VIEW_W } from '../core/constants';
import { createRng } from '@/games/shared/fx/juice';
import type { StageId } from '../sim/types';
import { CACHE_SCALE, light, makeSprite, stamp, type Sprite } from './cache';
import type { Layout } from './layout';
import { PALETTES, type StagePalette } from './palette';

const TILE = 1600;

type Ctx = CanvasRenderingContext2D;
type Rng = () => number;

/** A polygon with a ragged, brushed edge. */
function brush(ctx: Ctx, rng: Rng, points: Array<[number, number]>, jag = 3): void {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i <= points.length; i++) {
    const [ax, ay] = points[i - 1];
    const [bx, by] = points[i % points.length];
    const steps = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 26));
    for (let s = 1; s <= steps; s++) {
      const k = s / steps;
      const edge = s === steps ? 0 : (rng() - 0.5) * jag;
      ctx.lineTo(ax + (bx - ax) * k + edge, ay + (by - ay) * k + edge);
    }
  }
  ctx.closePath();
  ctx.fill();
}

const box = (ctx: Ctx, rng: Rng, x: number, y: number, w: number, h: number, jag = 3) =>
  brush(ctx, rng, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], jag);

function line(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, width: number): void {
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

/** A steel lattice mast or boom. */
function truss(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, width: number): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * width * 0.5;
  const ny = (dx / len) * width * 0.5;
  line(ctx, x0 + nx, y0 + ny, x1 + nx, y1 + ny, 3);
  line(ctx, x0 - nx, y0 - ny, x1 - nx, y1 - ny, 3);
  const bays = Math.max(1, Math.round(len / width));
  for (let i = 0; i < bays; i++) {
    const a = i / bays;
    const b = (i + 1) / bays;
    const s = i % 2 ? 1 : -1;
    line(ctx, x0 + dx * a + nx * s, y0 + dy * a + ny * s, x0 + dx * b - nx * s, y0 + dy * b - ny * s, 1.6);
  }
}

function windows(ctx: Ctx, rng: Rng, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  for (let wx = x + 8; wx < x + w - 8; wx += 16) {
    for (let wy = y + 10; wy < y + h - 8; wy += 22) {
      if (rng() < 0.16) ctx.fillRect(wx, wy, 4, 7);
    }
  }
}

/** A brushed column of smoke leaning with the wind. */
function plume(ctx: Ctx, rng: Rng, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  for (let i = 0; i < 9; i++) {
    ctx.globalAlpha = 0.34 * (1 - i / 10);
    ctx.beginPath();
    ctx.ellipse(x + i * i * 2.1 + rng() * 8, y - i * 13 + i * i * 0.5, 9 + i * 4, 7 + i * 2.6, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** A works building with one of three rooflines. */
function works(ctx: Ctx, rng: Rng, x: number, base: number, w: number, h: number): void {
  const top = base - h;
  const roof = rng();
  if (roof < 0.34) {
    // Sawtooth north lights.
    const bay = w / Math.max(2, Math.round(w / 40));
    const points: Array<[number, number]> = [[x, base + 200], [x, top]];
    for (let at = x; at < x + w - 1; at += bay) points.push([at + bay * 0.2, top - 20], [at + bay, top]);
    points.push([x + w, base + 200]);
    brush(ctx, rng, points, 2);
  } else if (roof < 0.66) {
    brush(ctx, rng, [[x, base + 200], [x, top], [x + w / 2, top - 30], [x + w, top], [x + w, base + 200]]);
  } else {
    box(ctx, rng, x, top, w, h + 200);
    box(ctx, rng, x + w * 0.18, top - 22, w * 0.3, 24);
    box(ctx, rng, x + w * 0.64, top - 12, w * 0.18, 14);
  }
}

function yardFar(ctx: Ctx, rng: Rng, p: StagePalette): void {
  for (let x = 0; x < TILE; ) {
    const w = 70 + rng() * 100;
    const h = 50 + rng() * 110;
    ctx.fillStyle = p.far;
    works(ctx, rng, x, 440, w, h);
    if (rng() < 0.4) {
      // A tapered stack, banded, smoking.
      const cx = x + w * (0.2 + rng() * 0.6);
      const top = 440 - h - 70 - rng() * 60;
      ctx.fillStyle = p.far;
      brush(ctx, rng, [[cx - 11, 440 - h + 20], [cx - 7, top], [cx + 7, top], [cx + 11, 440 - h + 20]], 1);
      box(ctx, rng, cx - 10, top - 6, 20, 7, 1);
      box(ctx, rng, cx - 10, top + 26, 20, 4, 1);
      plume(ctx, rng, cx, top - 12, p.mid);
    }
    windows(ctx, rng, x, 440 - h, w, h, `${p.glow}99`);
    x += w + rng() * 26;
  }
  // Gasometers.
  for (const gx of [380, 1180]) {
    ctx.strokeStyle = p.far;
    ctx.fillStyle = p.far;
    for (let i = 0; i <= 5; i++) line(ctx, gx + i * 30, 440, gx + i * 30, 215, 4);
    for (let j = 0; j < 4; j++) line(ctx, gx, 225 + j * 55, gx + 150, 225 + j * 55, 3);
    for (let i = 0; i < 5; i++) line(ctx, gx + i * 30, 280, gx + i * 30 + 30, 225, 1.5);
    box(ctx, rng, gx + 6, 290, 138, 150);
    ctx.beginPath();
    ctx.ellipse(gx + 75, 292, 69, 22, 0, Math.PI, 0);
    ctx.fill();
  }
}

/** One parked wagon: roof curve, ribs, door, bogies and couplers. */
function wagon(ctx: Ctx, rng: Rng, x: number, p: StagePalette): void {
  const kind = Math.floor(rng() * 3);
  const h = 58 + rng() * 16;
  const top = 446 - h;
  ctx.fillStyle = p.mid;
  if (kind === 0) {
    brush(ctx, rng, [[x + 8, 446], [x + 8, top + 8], [x + 30, top], [x + 136, top], [x + 158, top + 8], [x + 158, 446]], 1.5);
    ctx.strokeStyle = p.near;
    for (let at = x + 22; at < x + 150; at += 16) line(ctx, at, top + 10, at, 438, 3);
    ctx.fillStyle = p.near;
    ctx.fillRect(x + 62, top + 10, 42, h - 16);
    ctx.strokeStyle = p.far;
    line(ctx, x + 64, 440, x + 102, top + 14, 2);
  } else if (kind === 1) {
    // Tank wagon on a frame.
    ctx.beginPath();
    ctx.ellipse(x + 83, top + 30, 74, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    box(ctx, rng, x + 68, top - 8, 26, 14, 1);
    box(ctx, rng, x + 10, 436, 146, 10, 1);
    ctx.strokeStyle = p.near;
    for (const at of [44, 124]) line(ctx, x + at, top + 4, x + at, 440, 4);
  } else {
    // Open hopper, heaped.
    brush(ctx, rng, [[x + 8, top + 22], [x + 40, top + 8], [x + 72, top + 18], [x + 108, top + 4], [x + 158, top + 22], [x + 140, 446], [x + 26, 446]], 3);
    ctx.strokeStyle = p.near;
    for (let at = x + 36; at < x + 140; at += 26) line(ctx, at, top + 26, at - 6, 440, 3);
    line(ctx, x + 8, top + 24, x + 158, top + 24, 3);
  }
  ctx.strokeStyle = p.far;
  line(ctx, x + 14, kind === 1 ? 436 : top + 3, x + 152, kind === 1 ? 436 : top + 3, 1.5);
  ctx.fillStyle = p.mid;
  box(ctx, rng, x - 6, 434, 16, 6, 0);
  for (const wx of [30, 52, 114, 136]) {
    ctx.beginPath();
    ctx.arc(x + wx, 452, 10, 0, Math.PI * 2);
    ctx.fill();
  }
}

function yardMid(ctx: Ctx, rng: Rng, p: StagePalette): void {
  ctx.fillStyle = p.mid;
  ctx.strokeStyle = p.mid;
  // Cranes.
  for (const cx of [150, 920]) {
    truss(ctx, cx, 520, cx, 130, 34);
    truss(ctx, cx - 70, 150, cx + 300, 150, 24);
    line(ctx, cx, 90, cx + 280, 140, 2);
    line(ctx, cx, 90, cx - 66, 140, 2);
    line(ctx, cx, 90, cx, 150, 4);
    box(ctx, rng, cx - 70, 152, 46, 40);
    box(ctx, rng, cx - 18, 160, 36, 30);
    const hook = cx + 190 + rng() * 80;
    line(ctx, hook, 160, hook, 260, 2);
    box(ctx, rng, hook - 24, 260, 48, 28);
  }
  // Water tower.
  truss(ctx, 560, 520, 574, 300, 18);
  truss(ctx, 650, 520, 636, 300, 18);
  line(ctx, 566, 430, 644, 360, 2);
  line(ctx, 644, 430, 566, 360, 2);
  box(ctx, rng, 548, 222, 114, 84);
  brush(ctx, rng, [[542, 224], [605, 186], [668, 224]]);
  ctx.strokeStyle = p.near;
  for (const y of [240, 264, 288]) line(ctx, 548, y, 662, y, 2);
  ctx.strokeStyle = p.mid;
  // Signal gantry.
  truss(ctx, 1290, 480, 1290, 290, 14);
  truss(ctx, 1480, 480, 1480, 290, 14);
  truss(ctx, 1280, 296, 1490, 296, 16);
  for (const x of [1330, 1385, 1440]) {
    box(ctx, rng, x - 9, 304, 18, 34, 1);
    light(ctx, x, 314, 10, p.glow, 0.9);
    ctx.fillStyle = p.mid;
  }
  for (let x = 0; x < TILE; x += 170) {
    if (rng() < 0.82) wagon(ctx, rng, x, p);
  }
  ctx.fillStyle = p.mid;
  box(ctx, rng, 0, 456, TILE, 160, 0);
}

/** Posts, sagging wire and clutter just behind the play deck. */
function yardNear(ctx: Ctx, rng: Rng, p: StagePalette): void {
  ctx.fillStyle = p.near;
  ctx.strokeStyle = p.near;
  for (let x = 90; x < TILE; x += 320) {
    line(ctx, x, 540, x, 336, 7);
    line(ctx, x - 20, 346, x + 20, 346, 4);
    line(ctx, x - 16, 362, x + 16, 362, 4);
    for (const [dx, y] of [[-18, 346], [18, 346], [-14, 362]]) {
      ctx.beginPath();
      ctx.lineWidth = 1.5;
      ctx.moveTo(x + dx, y);
      ctx.quadraticCurveTo(x + dx + 160, y + 42, x + dx + 320, y);
      ctx.stroke();
    }
  }
  for (let x = 0; x < TILE; x += 40 + rng() * 120) {
    const kind = rng();
    if (kind < 0.3) {
      box(ctx, rng, x, 476 - rng() * 14, 26 + rng() * 26, 90, 4);
    } else if (kind < 0.5) {
      for (let i = 0; i < 4; i++) line(ctx, x + i * 13, 540, x + i * 13, 462, 3);
      line(ctx, x - 4, 470, x + 43, 470, 3);
    } else if (kind < 0.62) {
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(x + 20, 486, 18, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  box(ctx, rng, 0, 488, TILE, 120, 5);
}

function trainFar(ctx: Ctx, rng: Rng, p: StagePalette): void {
  ctx.fillStyle = p.far;
  const ridge: Array<[number, number]> = [[0, 600], [0, 340]];
  for (let x = 90; x < TILE - 80; x += 90 + rng() * 80) ridge.push([x, 210 + rng() * 150]);
  ridge.push([TILE, 340], [TILE, 600]);
  brush(ctx, rng, ridge, 9);
}

function trainMid(ctx: Ctx, rng: Rng, p: StagePalette): void {
  ctx.fillStyle = p.mid;
  ctx.strokeStyle = p.mid;
  const hills: Array<[number, number]> = [[0, 600], [0, 440]];
  for (let x = 60; x < TILE - 60; x += 80 + rng() * 90) hills.push([x, 390 + rng() * 80]);
  hills.push([TILE, 440], [TILE, 600]);
  brush(ctx, rng, hills, 12);
  // Dead pines along the cutting.
  for (let i = 0; i < 26; i++) {
    const x = rng() * (TILE - 60) + 30;
    const y = 420 + rng() * 40;
    const h = 40 + rng() * 70;
    line(ctx, x, y, x, y - h, 4);
    for (let j = 1; j < 5; j++) {
      const by = y - h + j * (h / 6);
      line(ctx, x, by, x - 4 - j * 3, by + 9, 2.5);
      line(ctx, x, by, x + 4 + j * 3, by + 9, 2.5);
    }
  }
}

function foundryFar(ctx: Ctx, rng: Rng, p: StagePalette): void {
  ctx.fillStyle = p.far;
  ctx.strokeStyle = p.far;
  for (let x = 40; x < TILE - 200; x += 290) {
    const w = 130 + rng() * 60;
    const y = 190 + rng() * 120;
    brush(ctx, rng, [[x, y], [x + w, y], [x + w - 24, y + 190], [x + 24, y + 190]]);
    box(ctx, rng, x - 8, y - 14, w + 16, 16);
    line(ctx, x + w * 0.2, 0, x + w * 0.2, y, 5);
    line(ctx, x + w * 0.8, 0, x + w * 0.8, y, 5);
    box(ctx, rng, x + 40, y + 190, 18, 420);
    box(ctx, rng, x + w - 58, y + 190, 18, 420);
    light(ctx, x + w / 2, y - 6, w * 0.5, p.glow, 0.55);
    ctx.fillStyle = p.far;
  }
  for (const py of [90, 130]) box(ctx, rng, 0, py, TILE, 18, 0);
}

function foundryMid(ctx: Ctx, rng: Rng, p: StagePalette): void {
  ctx.fillStyle = p.mid;
  ctx.strokeStyle = p.mid;
  for (let x = 30; x < TILE; x += 240) {
    truss(ctx, x, 600, x, 60, 30);
    truss(ctx, x, 260 + (x % 3) * 30, x + 240, 260 + (x % 3) * 30, 20);
    const cx = x + 80 + rng() * 80;
    const len = 90 + rng() * 190;
    for (let y = 0; y < len; y += 12) {
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(cx, y, 4, 7, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, len + 14, 12, -Math.PI / 2, Math.PI * 0.9);
    ctx.stroke();
  }
  for (let i = 0; i < 6; i++) {
    const x = rng() * (TILE - 100) + 50;
    const y = 320 + rng() * 120;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(x, y, 34 + rng() * 26, 0, Math.PI * 2);
    ctx.stroke();
    for (let a = 0; a < 6; a++) {
      line(ctx, x, y, x + Math.cos((a * Math.PI) / 3) * 40, y + Math.sin((a * Math.PI) / 3) * 40, 5);
    }
  }
}

function trainNear(ctx: Ctx, rng: Rng, p: StagePalette): void {
  ctx.fillStyle = p.near;
  ctx.strokeStyle = p.near;
  // Scrub and fence posts whipping past below the deck.
  const ground: Array<[number, number]> = [[0, 600], [0, 520]];
  for (let x = 50; x < TILE - 40; x += 40 + rng() * 60) ground.push([x, 500 + rng() * 40]);
  ground.push([TILE, 520], [TILE, 600]);
  brush(ctx, rng, ground, 14);
  for (let x = 40; x < TILE; x += 130) line(ctx, x, 540, x + 4, 478 + rng() * 12, 5);
  line(ctx, 0, 496, TILE, 496, 1.5);
  for (let x = 200; x < TILE; x += 800) {
    line(ctx, x, 540, x, 300, 8);
    box(ctx, rng, x - 4, 296, 40, 10);
    light(ctx, x + 30, 310, 12, p.glow, 0.9);
    ctx.fillStyle = p.near;
  }
}

function foundryNear(ctx: Ctx, rng: Rng, p: StagePalette): void {
  ctx.fillStyle = p.near;
  ctx.strokeStyle = p.near;
  for (const y of [300, 476]) {
    box(ctx, rng, 0, y, TILE, 14, 0);
    for (let x = 20; x < TILE; x += 90) box(ctx, rng, x, y - 3, 10, 20, 0);
  }
  for (let x = 130; x < TILE; x += 420) {
    box(ctx, rng, x, 0, 16, 600, 0);
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(x + 8, 300, 26, 0, Math.PI * 2);
    ctx.stroke();
    line(ctx, x - 22, 300, x + 38, 300, 4);
    line(ctx, x + 8, 270, x + 8, 330, 4);
  }
}

function skyNear(ctx: Ctx, rng: Rng, p: StagePalette): void {
  for (let i = 0; i < 8; i++) {
    cloud(ctx, rng, 40 + rng() * (TILE - 260), 520 + rng() * 60, 140 + rng() * 160, `${p.mid}cc`);
  }
  ctx.strokeStyle = p.near;
  ctx.fillStyle = p.near;
  line(ctx, 0, 60, TILE, 210, 4);
  for (let x = 120; x < TILE; x += 260) line(ctx, x, 60 + (x / TILE) * 150, x, 90 + (x / TILE) * 150, 3);
}

function cloud(ctx: Ctx, rng: Rng, x: number, y: number, w: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 7; i++) {
    const cx = x + (i / 6) * w;
    const r = 14 + rng() * 22 + (i > 1 && i < 5 ? 16 : 0);
    ctx.moveTo(cx + r, y);
    ctx.arc(cx, y, r, 0, Math.PI * 2);
  }
  ctx.rect(x, y, w, 14);
  ctx.fill();
}

function skyFar(ctx: Ctx, rng: Rng, p: StagePalette): void {
  for (let i = 0; i < 11; i++) {
    cloud(ctx, rng, 40 + rng() * (TILE - 260), 300 + rng() * 260, 90 + rng() * 150, `${p.far}bb`);
  }
  ctx.fillStyle = p.far;
  ctx.strokeStyle = p.far;
  // Distant spires poking through the cloud deck.
  for (const x of [260, 690, 1060, 1430]) {
    const top = 260 + rng() * 130;
    brush(ctx, rng, [[x - 24, 600], [x - 5, top], [x + 5, top], [x + 24, 600]]);
    box(ctx, rng, x - 16, top + 36, 32, 9);
  }
}

function skyMid(ctx: Ctx, rng: Rng, p: StagePalette): void {
  ctx.strokeStyle = p.mid;
  ctx.fillStyle = p.mid;
  // The cable line and its pylons.
  for (let x = 100; x < TILE; x += 500) {
    truss(ctx, x - 30, 600, x, 90, 20);
    truss(ctx, x + 30, 600, x, 90, 20);
    box(ctx, rng, x - 44, 100, 88, 14);
  }
  ctx.lineWidth = 3;
  for (const [y, sag] of [[104, 70], [132, 90]]) {
    ctx.beginPath();
    ctx.moveTo(0, y + sag * 0.55);
    for (let x = 100; x < TILE + 500; x += 500) {
      ctx.quadraticCurveTo(x - 250, y + sag * 1.4, x, y);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 5; i++) {
    const x = 120 + rng() * (TILE - 240);
    const y = 170 + rng() * 90;
    line(ctx, x, y - 40, x, y, 2);
    box(ctx, rng, x - 26, y, 52, 30);
  }
}

/** Height of the ironwork that frames the top of a tall screen. */
const OVERHEAD_H = 230;

/** An upright screen sees the distance bigger, so the skyline fills its sky. */
const TALL_FAR = 1.6;
/** The line in the far art that stays put when it is enlarged. */
const FAR_BASE = 440;

/**
 * What hangs over an upright screen's extra sky: a signal gantry, the wires of
 * the line, a ladle crane or the cable run. All in the backdrop's colours, so
 * none of it reads as something to stand on or shoot.
 */
function overhead(ctx: Ctx, rng: Rng, p: StagePalette, stage: StageId): void {
  ctx.fillStyle = p.mid;
  ctx.strokeStyle = p.mid;
  if (stage === 'yard') {
    truss(ctx, -20, 46, TILE + 20, 46, 34);
    for (let x = 130; x < TILE; x += 400) {
      line(ctx, x, 0, x, 30, 10);
      // Lamps on drop rods, each under a broad shade so none reads as a pickup.
      const drop = 40 + rng() * 70;
      line(ctx, x + 170, 60, x + 170, 62 + drop, 4);
      brush(ctx, rng, [[x + 158, 60 + drop], [x + 182, 60 + drop], [x + 206, 84 + drop], [x + 134, 84 + drop]], 0);
      ctx.fillStyle = p.glow;
      ctx.fillRect(x + 148, 85 + drop, 44, 4);
      ctx.fillStyle = p.mid;
    }
  } else if (stage === 'foundry') {
    box(ctx, rng, 0, 30, TILE, 22, 0);
    for (let x = 90; x < TILE; x += 260) {
      const len = 40 + rng() * 120;
      for (let y = 52; y < 52 + len; y += 12) {
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(x, y, 4, 7, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      // A tipping ladle, glowing at the lip.
      brush(ctx, rng, [[x - 34, 66 + len], [x + 34, 66 + len], [x + 22, 116 + len], [x - 22, 116 + len]], 1);
      light(ctx, x, 66 + len, 44, p.glow, 0.7);
      ctx.fillStyle = p.mid;
    }
  } else {
    // Telegraph wire over the night run, cable and cars for the sky line.
    const sag = stage === 'train' ? 26 : 44;
    for (const y of stage === 'train' ? [52, 74, 96] : [48, 96]) {
      ctx.beginPath();
      ctx.lineWidth = stage === 'train' ? 2 : 3.5;
      ctx.moveTo(0, y);
      for (let x = 400; x <= TILE; x += 400) ctx.quadraticCurveTo(x - 200, y + sag * 2, x, y);
      ctx.stroke();
    }
    for (let x = 200; x < TILE; x += 400) {
      if (stage === 'train') {
        line(ctx, x - 200, 36, x - 200, 112, 7);
        line(ctx, x - 224, 52, x - 176, 52, 4);
        line(ctx, x - 220, 74, x - 180, 74, 4);
      } else {
        const y = 92 + rng() * 10;
        line(ctx, x, y, x, y + 42, 3);
        box(ctx, rng, x - 30, y + 42, 60, 36, 0);
        light(ctx, x - 10, y + 58, 12, p.glow, 0.8);
        ctx.fillStyle = p.near;
      }
    }
  }
}

/** Stars, sun and brushed smoke over a sky as tall as the canvas. */
function tallSky(ctx: Ctx, p: StagePalette, stage: StageId, layout: Layout): void {
  const { height, top } = layout;
  const g = ctx.createLinearGradient(0, 0, 0, height);
  g.addColorStop(0, p.skyTop);
  g.addColorStop((top * 0.4) / height, p.skyTop);
  g.addColorStop((top + VIEW_H * 0.45) / height, p.skyMid);
  g.addColorStop((top + VIEW_H * 0.86) / height, p.skyLow);
  g.addColorStop(1, p.skyMid);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, height);
  const rng = createRng(7);
  if (stage === 'train' || stage === 'skyhook') {
    ctx.fillStyle = '#ffe9d0';
    for (let i = 0; i < 150; i++) {
      ctx.globalAlpha = 0.15 + rng() * 0.55;
      const s = rng() < 0.1 ? 2.6 : 1.4;
      ctx.fillRect(rng() * VIEW_W, rng() * (top + 260), s, s);
    }
    ctx.globalAlpha = 1;
  }
  if (stage !== 'foundry') {
    // A bigger sun than the wide view's, riding higher: the tall screen has room for it.
    const sx = stage === 'train' ? 610 : stage === 'skyhook' ? 220 : 540;
    const sy = stage === 'train' ? top * 0.6 + 100 : top + (stage === 'skyhook' ? 270 : 210);
    const r = stage === 'train' ? 52 : 130;
    light(ctx, sx, sy, r * 3.1, p.glow, 0.55);
    ctx.fillStyle = stage === 'train' ? '#ffe3c4' : p.glow;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    if (stage !== 'train') {
      ctx.fillStyle = p.skyLow;
      for (let i = 0; i < 6; i++) ctx.fillRect(sx - r, sy + 16 + i * 20, r * 2, 3 + i);
    }
  } else {
    // The works' own glow from below, and vent light high in the roof.
    light(ctx, 400, height - VIEW_H * 0.4, 520, '#ff6a1f', 0.3);
    light(ctx, 150, top * 0.5, 260, '#ff6a1f', 0.18);
  }
  ctx.strokeStyle = p.skyTop;
  ctx.lineCap = 'round';
  for (let i = 0; i < 30; i++) {
    ctx.globalAlpha = 0.1 + rng() * 0.18;
    ctx.lineWidth = 5 + rng() * 20;
    const y = 30 + rng() * (top + 220);
    const x = rng() * VIEW_W - 60;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 90, y - 12 - rng() * 20, x + 160 + rng() * 200, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

type Painter = (c: Ctx, r: Rng, p: StagePalette) => void;

/** Distance, middle and near layers. */
const PAINTERS: Record<StageId, [Painter, Painter, Painter]> = {
  yard: [yardFar, yardMid, yardNear],
  train: [trainFar, trainMid, trainNear],
  foundry: [foundryFar, foundryMid, foundryNear],
  skyhook: [skyFar, skyMid, skyNear],
};

export class Backdrop {
  private sky: Sprite | null;
  private far: Sprite | null;
  private mid: Sprite | null;
  private near: Sprite | null;
  private high: Sprite | null = null;
  private big: Sprite | null | undefined;
  private highFor = 0;
  private gantry: Sprite | null | undefined;

  constructor(private readonly stage: StageId, private readonly scale: number) {
    const p = PALETTES[stage];
    this.sky = makeSprite(
      VIEW_W,
      VIEW_H,
      ctx => {
        const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
        g.addColorStop(0, p.skyTop);
        g.addColorStop(0.5, p.skyMid);
        g.addColorStop(0.86, p.skyLow);
        g.addColorStop(1, p.skyMid);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
        const rng = createRng(7);
        if (stage === 'train') {
          ctx.fillStyle = '#ffe9d0';
          for (let i = 0; i < 90; i++) {
            ctx.globalAlpha = 0.2 + rng() * 0.6;
            const s = rng() < 0.1 ? 2.4 : 1.2;
            ctx.fillRect(rng() * VIEW_W, rng() * 250, s, s);
          }
          ctx.globalAlpha = 1;
        }
        if (stage !== 'foundry') {
          // A low, fat sun (a moon on the night run).
          const sx = stage === 'train' ? 620 : stage === 'skyhook' ? 210 : 560;
          const sy = stage === 'train' ? 110 : stage === 'skyhook' ? 330 : 300;
          const r = stage === 'train' ? 38 : 84;
          light(ctx, sx, sy, r * 3.2, p.glow, 0.55);
          ctx.fillStyle = stage === 'train' ? '#ffe3c4' : p.glow;
          ctx.beginPath();
          ctx.arc(sx, sy, r, 0, Math.PI * 2);
          ctx.fill();
          if (stage !== 'train') {
            // Printed bands across the disc.
            ctx.fillStyle = p.skyLow;
            for (let i = 0; i < 5; i++) ctx.fillRect(sx - r, sy + 10 + i * 16, r * 2, 2 + i);
          }
        }
        // Brushed streaks of smoke.
        ctx.strokeStyle = p.skyTop;
        ctx.lineCap = 'round';
        for (let i = 0; i < 16; i++) {
          ctx.globalAlpha = 0.12 + rng() * 0.16;
          ctx.lineWidth = 4 + rng() * 16;
          const y = 30 + rng() * 260;
          const x = rng() * VIEW_W;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.quadraticCurveTo(x + 90, y - 10 - rng() * 14, x + 150 + rng() * 160, y);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      },
      scale
    );
    const [far, mid, near] = PAINTERS[stage];
    this.far = makeSprite(TILE, VIEW_H, ctx => far(ctx, createRng(31), p), scale);
    this.mid = makeSprite(TILE, VIEW_H, ctx => mid(ctx, createRng(77), p), scale);
    this.near = makeSprite(TILE, VIEW_H, ctx => near(ctx, createRng(13), p), scale);
  }

  /**
   * `above` is the room over the layer on a tall screen. Its topmost row is
   * drawn out to fill it, so masts and chains run on instead of stopping short.
   */
  private tile(ctx: Ctx, sprite: Sprite | null, offset: number, y: number, above = 0): void {
    // Whole backing pixels: a resampled full-screen blit costs several times more.
    const snap = (v: number) => Math.round(v * CACHE_SCALE) / CACHE_SCALE;
    const across = sprite?.w ?? TILE;
    const x = snap(-((offset % across) + across) % across);
    for (let at = x; at < VIEW_W; at += across) {
      stamp(ctx, sprite, at, snap(y));
      if (above > 0 && sprite) {
        ctx.drawImage(sprite.canvas, 0, 0, sprite.canvas.width, 1, at, snap(y) - above, sprite.w, above);
      }
    }
  }

  private farther(): Sprite | null {
    if (this.big === undefined) {
      const p = PALETTES[this.stage];
      const [far] = PAINTERS[this.stage];
      this.big = makeSprite(
        TILE * TALL_FAR,
        VIEW_H * TALL_FAR,
        ctx => {
          ctx.scale(TALL_FAR, TALL_FAR);
          far(ctx, createRng(31), p);
        },
        // Hazy distance: one backing pixel each is plenty.
        1
      );
    }
    return this.big;
  }

  /** The tall sky is painted for one canvas height, and again if that changes. */
  private skyFor(layout: Layout): Sprite | null {
    if (this.highFor !== layout.height) {
      const p = PALETTES[this.stage];
      this.high = makeSprite(VIEW_W, layout.height, ctx => tallSky(ctx, p, this.stage, layout), 1);
      this.highFor = layout.height;
    }
    return this.high;
  }

  /** `drift` scrolls scenery on its own: the train is always moving. */
  draw(ctx: Ctx, camX: number, camY: number, drift: number, heightSpan: number, layout?: Layout): void {
    const tall = layout?.tall ? layout : null;
    // Scenery sinks a little as the camera climbs.
    const climb = heightSpan > 0 ? 1 - camY / heightSpan : 0;
    const moving = this.stage === 'train';
    const p = PALETTES[this.stage];
    if (tall) {
      stamp(ctx, this.skyFor(tall), 0, 0);
      // Only the foundry's ironwork goes on to the roof; elsewhere it is open sky.
      const above = this.stage === 'foundry' ? tall.top : 0;
      ctx.save();
      ctx.translate(0, tall.top);
      const rise = FAR_BASE * (TALL_FAR - 1);
      this.tile(ctx, this.farther(), camX * 0.12 + (moving ? drift * 46 : 0), climb * 60 - rise, above && above - rise);
      this.tile(ctx, this.mid, camX * 0.34 + (moving ? drift * 230 : 0), climb * 120, above);
      ctx.fillStyle = p.skyLow;
      ctx.globalAlpha = 0.1;
      ctx.fillRect(0, VIEW_H * 0.55, VIEW_W, VIEW_H * 0.45);
      ctx.globalAlpha = 1;
      this.tile(ctx, this.near, camX * 0.62 + (moving ? drift * 620 : 0), climb * 190, above);
      ctx.restore();
      if (tall.top > 150) {
        if (this.gantry === undefined) {
          this.gantry = makeSprite(TILE, OVERHEAD_H, c => overhead(c, createRng(5), p, this.stage), this.scale);
        }
        this.tile(ctx, this.gantry, camX * 0.5 + (moving ? drift * 340 : 0), Math.min(206, tall.top - 40));
      }
      return;
    }
    stamp(ctx, this.sky, 0, 0);
    this.tile(ctx, this.far, camX * 0.12 + (moving ? drift * 46 : 0), climb * 60);
    this.tile(ctx, this.mid, camX * 0.34 + (moving ? drift * 230 : 0), climb * 120);
    // Haze keeps the play layer the darkest thing on screen.
    ctx.fillStyle = p.skyLow;
    ctx.globalAlpha = 0.1;
    ctx.fillRect(0, VIEW_H * 0.55, VIEW_W, VIEW_H * 0.45);
    ctx.globalAlpha = 1;
    this.tile(ctx, this.near, camX * 0.62 + (moving ? drift * 620 : 0), climb * 190);
  }
}

/** Menu cards show a stage this small, so their art is cached to match. */
const CARD_SCALE = 0.5;
const full = new Map<StageId, Backdrop>();
const cards = new Map<StageId, Backdrop>();

/**
 * A stage's skyline. Full-size art is tens of megabytes, so only the stage on
 * screen keeps it.
 */
export function backdropFor(stage: StageId, card = false): Backdrop {
  const cache = card ? cards : full;
  let backdrop = cache.get(stage);
  if (!backdrop) {
    if (!card) full.clear();
    backdrop = new Backdrop(stage, card ? CARD_SCALE : CACHE_SCALE);
    cache.set(stage, backdrop);
  }
  return backdrop;
}

export function releaseBackdrops(): void {
  full.clear();
  cards.clear();
}
