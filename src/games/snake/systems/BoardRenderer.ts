// ===== src/games/snake/systems/BoardRenderer.ts =====
//
// The terrarium: a bed of moss under glass. The squares are still there (a
// two-tone checker), but the bed is a living floor: nap and tufts, pebbles
// and clover, light falling in pools through leaves whose shadows lie in the
// corners, and the shade of the case along its walls. Round it, a bevelled
// frame with four corner brackets; over it, a few drifting spores.
//
// The bed and frame never change, so they are painted once, at the screen's
// own resolution, and copied dot for dot each frame; the HUD bands behind
// the chrome are cached too.

import { withAlpha, roundRectPath } from '@/games/shared/hud/canvasUi';
import {
  BOARD_H,
  BOARD_RADIUS,
  BOARD_W,
  BOARD_X,
  BOARD_Y,
  BOTTOM_BAND_Y,
  CANVAS_H,
  CANVAS_W,
  CELL,
  COLS,
  FRAME,
  PAL,
  ROWS,
  TOP_BAND,
} from '../constants';
import { pickSurfaceScale } from '@/games/shared/render/surface';
import { TALL_FRAME, type Tall } from './Layout';

/** The bed as it is painted: where, how big, how many squares. */
interface Bed {
  x: number;
  y: number;
  w: number;
  h: number;
  cell: number;
  cols: number;
  rows: number;
  frame: number;
  radius: number;
}

const WIDE_BED: Bed = {
  x: BOARD_X,
  y: BOARD_Y,
  w: BOARD_W,
  h: BOARD_H,
  cell: CELL,
  cols: COLS,
  rows: ROWS,
  frame: FRAME,
  radius: BOARD_RADIUS,
};

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  size: number;
  alpha: number;
}

const MOTE_COUNT = 22;

function makeLayer(
  width: number = CANVAS_W,
  height: number = CANVAS_H
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  return c.getContext('2d') ? c : null;
}

export class BoardRenderer {
  private bedLayer: HTMLCanvasElement | null = null;
  private bedKey = '';
  private bandLayer: HTMLCanvasElement | null = null;
  private readonly motes: Mote[] = [];

  constructor() {
    for (let i = 0; i < MOTE_COUNT; i++) {
      this.motes.push({
        x: Math.random() * BOARD_W,
        y: Math.random() * BOARD_H,
        vx: (Math.random() - 0.5) * 8,
        vy: -3 - Math.random() * 6,
        phase: Math.random() * Math.PI * 2,
        size: 0.8 + Math.random() * 1.4,
        alpha: 0.1 + Math.random() * 0.22,
      });
    }
  }

  /** Board frame and bed, at a shake offset. */
  drawBoard(ctx: CanvasRenderingContext2D): void {
    this.drawBed(ctx, WIDE_BED, 'wide');
  }

  /** The upright bed and its frame. */
  drawTallBoard(ctx: CanvasRenderingContext2D, t: Tall): void {
    this.drawBed(
      ctx,
      {
        ...t.board,
        cell: t.cell,
        cols: ROWS,
        rows: COLS,
        frame: TALL_FRAME,
        radius: BOARD_RADIUS * t.k,
      },
      `tall:${t.height}`
    );
  }

  /**
   * A bed painted once at the screen's own resolution, so it is copied dot
   * for dot: sharper than a stretched copy, and cheaper.
   */
  private drawBed(ctx: CanvasRenderingContext2D, bed: Bed, name: string): void {
    const x = bed.x - bed.frame;
    const y = bed.y - bed.frame;
    const w = bed.w + bed.frame * 2;
    const h = bed.h + bed.frame * 2;
    const shown = ctx.canvas?.clientWidth || CANVAS_W;
    const res = pickSurfaceScale(
      shown,
      CANVAS_W,
      typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1
    );
    const key = `${name}:${res}`;
    if (key !== this.bedKey) {
      this.bedKey = key;
      this.bedLayer = makeLayer(Math.ceil(w * res), Math.ceil(h * res));
      const lctx = this.bedLayer?.getContext('2d');
      if (lctx) {
        lctx.save();
        lctx.scale(res, res);
        lctx.translate(-x, -y);
        paintBoard(lctx, bed);
        lctx.restore();
      }
    }
    if (this.bedLayer) ctx.drawImage(this.bedLayer, x, y, w, h);
    else paintBoard(ctx, bed);
  }

  /** The two HUD bands; drawn unshaken, over everything else. */
  drawBands(ctx: CanvasRenderingContext2D): void {
    if (!this.bandLayer) {
      this.bandLayer = makeLayer();
      const lctx = this.bandLayer?.getContext('2d');
      if (lctx) paintBands(lctx);
    }
    if (this.bandLayer) {
      ctx.drawImage(this.bandLayer, 0, 0);
    } else {
      paintBands(ctx);
    }
  }

  /** Spores drifting over the bed; a pure function of time. */
  drawMotes(ctx: CanvasRenderingContext2D, time: number): void {
    ctx.save();
    ctx.fillStyle = PAL.bone;
    for (const m of this.motes) {
      const x = wrap(
        m.x + m.vx * time + Math.sin(time * 0.6 + m.phase) * 7,
        BOARD_W
      );
      const y = wrap(m.y + m.vy * time, BOARD_H);
      const twinkle = 0.6 + 0.4 * Math.sin(time * 1.3 + m.phase * 3);
      ctx.globalAlpha = m.alpha * twinkle;
      // The smallest are a dot either way: a square is one call, not three.
      if (m.size < 1.3) {
        const d = m.size * 1.8;
        ctx.fillRect(BOARD_X + x - d / 2, BOARD_Y + y - d / 2, d, d);
        continue;
      }
      ctx.beginPath();
      ctx.arc(BOARD_X + x, BOARD_Y + y, m.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

/** Clip to the bed (call inside save/restore). */
export function clipToBoard(ctx: CanvasRenderingContext2D): void {
  roundRectPath(ctx, BOARD_X, BOARD_Y, BOARD_W, BOARD_H, BOARD_RADIUS);
  ctx.clip();
}

/** A tint over the whole bed: speed-tier flash, dying dim. */
export function tintBoard(
  ctx: CanvasRenderingContext2D,
  color: string,
  alpha: number
): void {
  if (alpha <= 0) return;
  ctx.save();
  ctx.fillStyle = withAlpha(color, Math.min(1, alpha));
  roundRectPath(ctx, BOARD_X, BOARD_Y, BOARD_W, BOARD_H, BOARD_RADIUS);
  ctx.fill();
  ctx.restore();
}

/** A red edge vignette inside the bed (hits). */
export function boardVignette(
  ctx: CanvasRenderingContext2D,
  color: string,
  strength: number
): void {
  if (strength <= 0) return;
  const cx = BOARD_X + BOARD_W / 2;
  const cy = BOARD_Y + BOARD_H / 2;
  ctx.save();
  const g = ctx.createRadialGradient(
    cx,
    cy,
    BOARD_H * 0.35,
    cx,
    cy,
    BOARD_W * 0.62
  );
  g.addColorStop(0, withAlpha(color, 0));
  g.addColorStop(1, withAlpha(color, 0.5 * Math.min(1, strength)));
  ctx.fillStyle = g;
  roundRectPath(ctx, BOARD_X, BOARD_Y, BOARD_W, BOARD_H, BOARD_RADIUS);
  ctx.fill();
  ctx.restore();
}

function wrap(v: number, size: number): number {
  return ((v % size) + size) % size;
}

function paintBoard(ctx: CanvasRenderingContext2D, bed: Bed): void {
  const { x: left, y: top, w: width, h: height, cell, radius, frame } = bed;
  const clipBed = () => {
    roundRectPath(ctx, left, top, width, height, radius);
    ctx.clip();
  };
  const fx = left - frame;
  const fy = top - frame;
  const fw = width + frame * 2;
  const fh = height + frame * 2;

  ctx.save();
  // The glass case's frame, lit from above.
  const rim = ctx.createLinearGradient(0, fy, 0, fy + fh);
  rim.addColorStop(0, PAL.frameLight);
  rim.addColorStop(0.08, PAL.frameMid);
  rim.addColorStop(1, PAL.frameDark);
  ctx.fillStyle = rim;
  roundRectPath(ctx, fx, fy, fw, fh, radius + frame);
  ctx.fill();
  ctx.strokeStyle = 'rgba(239, 233, 214, 0.10)';
  ctx.lineWidth = 1;
  roundRectPath(ctx, fx + 0.5, fy + 0.5, fw - 1, fh - 1, radius + frame);
  ctx.stroke();
  // The frame's own bevel: a bright lip on top, a dark one underneath.
  ctx.fillStyle = 'rgba(190, 255, 225, 0.16)';
  ctx.fillRect(fx + radius + frame, fy + 1.5, fw - (radius + frame) * 2, 1.5);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fillRect(
    fx + radius + frame,
    fy + fh - 3,
    fw - (radius + frame) * 2,
    1.5
  );

  // The bed: the checker, then everything that makes it a floor.
  ctx.save();
  clipBed();
  ctx.fillStyle = PAL.bedA;
  ctx.fillRect(left, top, width, height);
  ctx.fillStyle = PAL.bedB;
  for (let y = 0; y < bed.rows; y++) {
    for (let x = y % 2 ^ 1; x < bed.cols; x += 2) {
      ctx.fillRect(left + x * cell, top + y * cell, cell, cell);
    }
  }
  paintMoss(ctx, bed);
  // Light pooling in the middle, darker toward the glass.
  const cx = left + width / 2;
  const cy = top + height / 2;
  const pool = ctx.createRadialGradient(
    cx,
    cy - 40,
    30,
    cx,
    cy,
    Math.max(width, height) * 0.62
  );
  pool.addColorStop(0, 'rgba(130, 235, 180, 0.1)');
  pool.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
  pool.addColorStop(1, 'rgba(0, 8, 8, 0.36)');
  ctx.fillStyle = pool;
  ctx.fillRect(left, top, width, height);
  paintCanopy(ctx, bed);
  // The walls of the case shade the floor beside them, most along the top.
  const shade = cell * 1.1;
  const walls: Array<[number, number, number, number, number]> = [
    [left, top, left, top + shade, 0.42],
    [left, top, left + shade, top, 0.3],
    [left, top + height, left, top + height - shade, 0.2],
    [left + width, top, left + width - shade, top, 0.2],
  ];
  for (const [x0, y0, x1, y1, a] of walls) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, `rgba(0, 10, 10, ${a})`);
    g.addColorStop(1, 'rgba(0, 10, 10, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(left, top, width, height);
  }
  // Faint inner glow along the glass.
  for (const [w, a] of [
    [10, 0.03],
    [5, 0.05],
    [2, 0.1],
  ] as const) {
    ctx.strokeStyle = withAlpha(PAL.bedGlow, a);
    ctx.lineWidth = w;
    roundRectPath(ctx, left, top, width, height, radius);
    ctx.stroke();
  }
  ctx.restore();

  // A dark seam where the bed meets the frame.
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.lineWidth = 1.5;
  roundRectPath(ctx, left - 0.5, top - 0.5, width + 1, height + 1, radius);
  ctx.stroke();

  // Corner brackets.
  ctx.strokeStyle = withAlpha(PAL.marker, 0.38);
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  const inset = 7;
  const arm = 12;
  const corners: Array<[number, number, number, number]> = [
    [left + inset, top + inset, 1, 1],
    [left + width - inset, top + inset, -1, 1],
    [left + inset, top + height - inset, 1, -1],
    [left + width - inset, top + height - inset, -1, -1],
  ];
  for (const [x, y, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(x, y + sy * arm);
    ctx.lineTo(x, y);
    ctx.lineTo(x + sx * arm, y);
    ctx.stroke();
  }
  ctx.restore();
}

/** A small repeatable generator, so the bed is the same every time. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The floor itself, in the bed's own tones so nothing on it can be mistaken
 * for something to eat: moss nap, dapples of light, tufts, pebbles, clover.
 * Sizes follow the square, so the upright bed gets the same floor, larger.
 */
function paintMoss(ctx: CanvasRenderingContext2D, bed: Bed): void {
  const { x: left, y: top, w: width, h: height, cell } = bed;
  const rnd = seeded(7151);
  const u = cell / 24;
  const at = (): [number, number] => [
    left + rnd() * width,
    top + rnd() * height,
  ];

  // Dapples: soft pools of light and shade, a few squares across.
  for (let i = 0; i < 26; i++) {
    const [x, y] = at();
    const r = cell * (1.6 + rnd() * 2.6);
    const light = i % 3 !== 0;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(
      0,
      light ? 'rgba(120, 230, 170, 0.075)' : 'rgba(0, 12, 12, 0.2)'
    );
    g.addColorStop(1, light ? 'rgba(120, 230, 170, 0)' : 'rgba(0, 12, 12, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Nap: the moss's own grain, thousands of flecks.
  const flecks = Math.round((width * height) / (u * u * 38));
  for (let i = 0; i < flecks; i++) {
    const [x, y] = at();
    const light = rnd() < 0.55;
    ctx.fillStyle = light
      ? `rgba(130, 235, 165, ${(0.05 + rnd() * 0.11).toFixed(3)})`
      : `rgba(0, 14, 12, ${(0.12 + rnd() * 0.2).toFixed(3)})`;
    const s = (rnd() < 0.7 ? 1 : 1.8) * u;
    ctx.fillRect(x, y, s, s);
  }

  // Tufts, seen from above: blades falling outward from one root.
  ctx.lineCap = 'round';
  for (let i = 0; i < 64; i++) {
    const [x, y] = at();
    const blades = 5 + Math.floor(rnd() * 3);
    const tone = rnd();
    ctx.strokeStyle =
      tone < 0.5
        ? 'rgba(110, 215, 150, 0.26)'
        : tone < 0.8
          ? 'rgba(70, 170, 130, 0.3)'
          : 'rgba(160, 240, 170, 0.22)';
    ctx.lineWidth = 1.1 * u;
    const turn = rnd() * Math.PI * 2;
    ctx.beginPath();
    for (let b = 0; b < blades; b++) {
      const a = turn + (b / blades) * Math.PI * 2 + (rnd() - 0.5) * 0.5;
      const len = (2.4 + rnd() * 3.2) * u;
      const bend = a + (rnd() - 0.5) * 0.9;
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(
        x + Math.cos(a) * len * 0.6,
        y + Math.sin(a) * len * 0.6,
        x + Math.cos(bend) * len,
        y + Math.sin(bend) * len
      );
    }
    ctx.stroke();
  }

  // Clover: three round leaves on a sprig.
  for (let i = 0; i < 22; i++) {
    const [x, y] = at();
    const r = (2 + rnd() * 1.4) * u;
    const turn = rnd() * Math.PI * 2;
    ctx.fillStyle = 'rgba(0, 14, 12, 0.3)';
    for (let k = 0; k < 3; k++) {
      const a = turn + (k * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(
        x + Math.cos(a) * r + u,
        y + Math.sin(a) * r + 1.4 * u,
        r,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.fillStyle = rnd() < 0.5 ? '#1f6f55' : '#2a8261';
    for (let k = 0; k < 3; k++) {
      const a = turn + (k * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(170, 245, 190, 0.28)';
    for (let k = 0; k < 3; k++) {
      const a = turn + (k * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(
        x + Math.cos(a) * r - 0.5 * u,
        y + Math.sin(a) * r - 0.6 * u,
        r * 0.45,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  }

  // Pebbles: wet stone, a shadow on one side and a glint on the other.
  for (let i = 0; i < 18; i++) {
    const [x, y] = at();
    const rx = (2.6 + rnd() * 3) * u;
    const ry = rx * (0.6 + rnd() * 0.3);
    const turn = rnd() * Math.PI;
    ctx.fillStyle = 'rgba(0, 12, 12, 0.42)';
    ctx.beginPath();
    ctx.ellipse(x + 1.2 * u, y + 1.8 * u, rx, ry, turn, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = rnd() < 0.5 ? '#2c5f5c' : '#3a706a';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(200, 245, 230, 0.3)';
    ctx.beginPath();
    ctx.ellipse(
      x - rx * 0.25,
      y - ry * 0.3,
      rx * 0.4,
      ry * 0.3,
      turn,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
}

/**
 * Leaves hang over the corners of the case. Only their shadows reach the
 * floor, so they frame the bed without ever covering a square.
 */
function paintCanopy(ctx: CanvasRenderingContext2D, bed: Bed): void {
  const { x: left, y: top, w: width, h: height, cell } = bed;
  const rnd = seeded(3307);
  const corners: Array<[number, number, number]> = [
    [left, top, Math.PI * 0.25],
    [left + width, top, Math.PI * 0.75],
    [left, top + height, -Math.PI * 0.25],
    [left + width, top + height, -Math.PI * 0.75],
  ];
  ctx.fillStyle = 'rgba(0, 14, 12, 0.3)';
  for (const [x, y, toward] of corners) {
    const fronds = 4 + Math.floor(rnd() * 2);
    for (let f = 0; f < fronds; f++) {
      const a = toward + (f / (fronds - 1) - 0.5) * 1.5;
      const len = cell * (3.2 + rnd() * 2.4);
      frond(ctx, x, y, a, len, cell * 0.5);
    }
  }
}

/** One fern frond's shadow: leaflets either side of a stem, shrinking. */
function frond(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  length: number,
  leaf: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const pairs = 7;
  ctx.beginPath();
  for (let i = 1; i <= pairs; i++) {
    const k = i / pairs;
    const px = length * k;
    const size = leaf * (1.25 - k * 0.8);
    for (const side of [-1, 1]) {
      ctx.moveTo(px, 0);
      ctx.quadraticCurveTo(
        px - size * 0.2,
        side * size * 1.1,
        px + size * 0.9,
        side * size * 1.5
      );
      ctx.quadraticCurveTo(px + size * 0.7, side * size * 0.4, px, 0);
    }
  }
  ctx.fill();
  ctx.fillRect(0, -length * 0.008, length, length * 0.016);
  ctx.restore();
}

function paintBands(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  const top = ctx.createLinearGradient(0, 0, 0, TOP_BAND);
  top.addColorStop(0, PAL.bandEdge);
  top.addColorStop(1, PAL.band);
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, CANVAS_W, TOP_BAND);
  ctx.fillStyle = PAL.band;
  ctx.fillRect(0, BOTTOM_BAND_Y, CANVAS_W, CANVAS_H - BOTTOM_BAND_Y);

  ctx.fillStyle = 'rgba(157, 188, 171, 0.16)';
  ctx.fillRect(0, TOP_BAND - 1, CANVAS_W, 1);
  ctx.fillRect(0, BOTTOM_BAND_Y, CANVAS_W, 1);
  // A thin sprout rule under the band's middle third: the studio's mark.
  const rule = ctx.createLinearGradient(260, 0, 540, 0);
  rule.addColorStop(0, withAlpha(PAL.sprout, 0));
  rule.addColorStop(0.5, withAlpha(PAL.sprout, 0.35));
  rule.addColorStop(1, withAlpha(PAL.sprout, 0));
  ctx.fillStyle = rule;
  ctx.fillRect(260, TOP_BAND - 1, 280, 1);
  ctx.restore();
}
