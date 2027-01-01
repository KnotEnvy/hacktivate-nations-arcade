// ===== src/games/snake/systems/BoardRenderer.ts =====
//
// The terrarium: a moss bed with a two-tone checker, a bevelled glass-case
// frame with a faint inner glow, four corner brackets, and a few spores
// drifting over it. The bed, checker and frame never change, so they are
// painted once into an offscreen canvas and blitted each frame; the HUD
// bands behind the chrome are cached the same way.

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
  private boardLayer: HTMLCanvasElement | null = null;
  private bandLayer: HTMLCanvasElement | null = null;
  private tallLayer: HTMLCanvasElement | null = null;
  private tallKey = '';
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
    if (!this.boardLayer) {
      this.boardLayer = makeLayer();
      const lctx = this.boardLayer?.getContext('2d');
      if (lctx) paintBoard(lctx, WIDE_BED);
    }
    if (this.boardLayer) {
      ctx.drawImage(this.boardLayer, 0, 0);
    } else {
      paintBoard(ctx, WIDE_BED);
    }
  }

  /**
   * The upright bed and its frame, painted once at the screen's own
   * resolution so it is copied dot for dot.
   */
  drawTallBoard(ctx: CanvasRenderingContext2D, t: Tall): void {
    const bed: Bed = {
      ...t.board,
      cell: t.cell,
      cols: ROWS,
      rows: COLS,
      frame: TALL_FRAME,
      radius: BOARD_RADIUS * t.k,
    };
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
    const key = `${t.height}:${res}`;
    if (key !== this.tallKey) {
      this.tallKey = key;
      this.tallLayer = makeLayer(Math.ceil(w * res), Math.ceil(h * res));
      const lctx = this.tallLayer?.getContext('2d');
      if (lctx) {
        lctx.scale(res, res);
        lctx.translate(-x, -y);
        paintBoard(lctx, bed);
      }
    }
    if (this.tallLayer) ctx.drawImage(this.tallLayer, x, y, w, h);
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
    for (const m of this.motes) {
      const x = wrap(
        m.x + m.vx * time + Math.sin(time * 0.6 + m.phase) * 7,
        BOARD_W
      );
      const y = wrap(m.y + m.vy * time, BOARD_H);
      const twinkle = 0.6 + 0.4 * Math.sin(time * 1.3 + m.phase * 3);
      ctx.globalAlpha = m.alpha * twinkle;
      ctx.fillStyle = PAL.bone;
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

  // The bed and its checker.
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
  pool.addColorStop(0, 'rgba(120, 220, 170, 0.07)');
  pool.addColorStop(0.6, 'rgba(0, 0, 0, 0)');
  pool.addColorStop(1, 'rgba(0, 8, 8, 0.32)');
  ctx.fillStyle = pool;
  ctx.fillRect(left, top, width, height);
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
