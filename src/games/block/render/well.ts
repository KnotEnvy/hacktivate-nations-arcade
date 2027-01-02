// The cabinet's own well: a dark lacquered case with a pewter inlay, side
// lamps that take the mood's colour, and a light box behind the glass.

import { blink, MARK_COLORS } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { roundRectPath, withAlpha } from '@/games/shared/hud/canvasUi';
import { HIDDEN_ROWS, COLS, ROWS, cellsOf, type Board } from '../logic/board';
import type { Round } from '../logic/round';
import { layer } from './cache';
import { CELL, DANGER, GLASS, MOODS, PEWTER, WELL } from './theme';
import type { Tiles } from './tiles';

type Ctx = CanvasRenderingContext2D;

const PAD = 12;
const FRAME = {
  x: WELL.x - PAD,
  y: WELL.y - PAD,
  w: WELL.w + PAD * 2,
  h: WELL.h + PAD * 2,
};

export const cellX = (col: number): number => WELL.x + col * CELL;
export const cellY = (row: number): number =>
  WELL.y + (row - HIDDEN_ROWS) * CELL;

function paintFrame(ctx: Ctx): void {
  const p = 8;
  ctx.translate(p, p);
  const w = FRAME.w;
  const h = FRAME.h;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  roundRectPath(ctx, -6, 0, w + 12, h + 6, 18);
  ctx.fill();

  const wood = ctx.createLinearGradient(0, 0, w, 0);
  wood.addColorStop(0, '#33232b');
  wood.addColorStop(0.06, '#1d131a');
  wood.addColorStop(0.94, '#1d131a');
  wood.addColorStop(1, '#2c1e25');
  ctx.fillStyle = wood;
  roundRectPath(ctx, 0, 0, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = '#4a343e';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.strokeStyle = PEWTER;
  ctx.lineWidth = 2;
  roundRectPath(ctx, PAD - 3, PAD - 3, WELL.w + 6, WELL.h + 6, 4);
  ctx.stroke();

  const glass = ctx.createLinearGradient(0, PAD, 0, PAD + WELL.h);
  glass.addColorStop(0, '#05040a');
  glass.addColorStop(1, '#100d18');
  ctx.fillStyle = glass;
  ctx.fillRect(PAD, PAD, WELL.w, WELL.h);

  // Pin lights where the lead lines would cross.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.13)';
  for (let x = 1; x < COLS; x++) {
    for (let y = 1; y < 20; y++) {
      ctx.fillRect(PAD + x * CELL - 1, PAD + y * CELL - 1, 2, 2);
    }
  }
  const lip = ctx.createLinearGradient(0, PAD, 0, PAD + 44);
  lip.addColorStop(0, 'rgba(0, 0, 0, 0.8)');
  lip.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = lip;
  ctx.fillRect(PAD, PAD, WELL.w, 44);

  for (const [sx, sy] of [
    [6, 6],
    [w - 6, 6],
    [6, h - 6],
    [w - 6, h - 6],
  ]) {
    ctx.fillStyle = '#9a9eb0';
    ctx.beginPath();
    ctx.arc(sx, sy, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2a2a33';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sx - 1.6, sy - 1.6);
    ctx.lineTo(sx + 1.6, sy + 1.6);
    ctx.stroke();
  }
}

export interface WellLook {
  mood: number;
  /** Rows each board row still has to slide down, after a clear. */
  slide: number[] | null;
  slideT: number;
  /** 0..1 pulse of the warning lamps. */
  danger: number;
  time: number;
  /** Rows gone dark while the run ends, counted from the floor. */
  darkRows: number;
  /** Extra backlight after a big clear, 0..1. */
  flare: number;
  /** Where a new level's light stands on the glass; -1 when there is none. */
  wipeY?: number;
}

export class WellView {
  private frame: HTMLCanvasElement | null = null;
  private readonly lights: (HTMLCanvasElement | null)[] = MOODS.map(() => null);

  private detail = 2;

  constructor(private readonly tiles: Tiles) {}

  setDetail(detail: number): void {
    if (detail === this.detail) return;
    this.detail = detail;
    this.frame = null;
    this.lights.fill(null);
  }

  drawCase(ctx: Ctx, look: WellLook): void {
    this.frame ??= layer(FRAME.w + 16, FRAME.h + 16, paintFrame, this.detail);
    ctx.drawImage(
      this.frame,
      FRAME.x - 8,
      FRAME.y - 8,
      FRAME.w + 16,
      FRAME.h + 16
    );

    const mood = MOODS[look.mood];
    const light = (this.lights[look.mood] ??= layer(WELL.w, 200, c => {
      const g = c.createRadialGradient(
        WELL.w / 2,
        230,
        10,
        WELL.w / 2,
        230,
        220
      );
      g.addColorStop(0, withAlpha(mood.lamp, 0.45));
      g.addColorStop(1, withAlpha(mood.lamp, 0));
      c.fillStyle = g;
      c.fillRect(0, 0, WELL.w, 200);
    }));
    ctx.globalAlpha = 0.75 + Math.min(1, look.flare) * 0.25;
    ctx.drawImage(light, WELL.x, WELL.y + WELL.h - 200, WELL.w, 200);
    ctx.globalAlpha = 1;

    const lamp = look.danger > 0 ? DANGER : mood.lamp;
    const pulse = look.danger > 0 ? 0.5 + look.danger * 0.5 : 0.85;
    const wipe = look.wipeY ?? -1;
    for (let i = 0; i < 6; i++) {
      const y = WELL.y + 40 + i * 96;
      // A new level's light passing a lamp flares it.
      const lit = wipe < 0 ? 0 : Math.max(0, 1 - Math.abs(y - wipe - 40) / 110);
      for (const x of [FRAME.x + 6, FRAME.x + FRAME.w - 6]) {
        ctx.globalAlpha = Math.min(1, 0.25 * pulse + 0.5 * lit);
        ctx.fillStyle = lamp;
        ctx.beginPath();
        ctx.arc(x, y, 8 + 6 * lit, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = Math.min(1, pulse + lit);
        ctx.beginPath();
        ctx.arc(x, y, 3 + 2 * lit, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    if (look.danger > 0) {
      ctx.strokeStyle = withAlpha(DANGER, 0.35 + look.danger * 0.5);
      ctx.lineWidth = 3;
      roundRectPath(ctx, WELL.x - 3, WELL.y - 3, WELL.w + 6, WELL.h + 6, 4);
      ctx.stroke();
    }
  }

  drawStack(ctx: Ctx, board: Board, look: WellLook): void {
    const lift = (row: number): number =>
      look.slide
        ? -look.slide[row] * CELL * (1 - look.slideT * look.slideT)
        : 0;
    ctx.globalCompositeOperation = 'lighter';
    for (let row = HIDDEN_ROWS; row < ROWS - look.darkRows; row++) {
      for (let col = 0; col < COLS; col++) {
        const kind = board[row][col];
        if (kind)
          this.tiles.glow(ctx, kind, cellX(col), cellY(row) + lift(row));
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    for (let row = HIDDEN_ROWS - 1; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const kind = board[row][col];
        if (!kind) continue;
        const y = cellY(row) + lift(row);
        this.tiles.draw(ctx, kind, cellX(col), y);
        if (row >= ROWS - look.darkRows) {
          ctx.fillStyle = 'rgba(8, 6, 14, 0.78)';
          ctx.fillRect(cellX(col) + 1, y + 1, CELL - 2, CELL - 2);
        }
      }
    }
  }

  drawFalling(ctx: Ctx, round: Round, look: WellLook): void {
    const piece = round.piece;
    if (!piece || round.over) return;
    const glass = GLASS[piece.kind];
    const ghost = round.ghostY();
    if (ghost !== piece.y) {
      ctx.lineWidth = 2;
      for (const [col, row] of cellsOf({ ...piece, y: ghost })) {
        ctx.fillStyle = withAlpha(glass.mid, 0.13);
        ctx.strokeStyle = withAlpha(glass.mid, 0.9);
        roundRectPath(
          ctx,
          cellX(col) + 3,
          cellY(row) + 3,
          CELL - 6,
          CELL - 6,
          4
        );
        ctx.fill();
        ctx.stroke();
      }
    }
    const cells = cellsOf(piece);
    ctx.globalCompositeOperation = 'lighter';
    for (const [col, row] of cells) {
      this.tiles.glow(ctx, piece.kind, cellX(col), cellY(row));
      this.tiles.glow(ctx, piece.kind, cellX(col), cellY(row));
    }
    ctx.globalCompositeOperation = 'source-over';
    // About to set: the pane whitens, pulsing faster as time runs out.
    const setting = round.lockProgress;
    // With flashes off the pane whitens steadily instead.
    const flash = blink(
      setting * (0.18 + 0.14 * Math.sin(look.time * (14 + setting * 22))),
      setting * 0.3
    );
    for (const [col, row] of cells) {
      this.tiles.draw(ctx, piece.kind, cellX(col), cellY(row));
      if (flash > 0.01) {
        ctx.fillStyle = withAlpha(glass.core, flash);
        ctx.fillRect(cellX(col) + 2, cellY(row) + 2, CELL - 4, CELL - 4);
      }
    }
    if (!getPlayerSettings().highContrast) return;
    // High contrast: the pane in play is ringed, and where it lands is dashed.
    ctx.save();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = MARK_COLORS.player;
    for (const [col, row] of cells) {
      ctx.strokeRect(cellX(col) + 1, cellY(row) + 1, CELL - 2, CELL - 2);
    }
    if (ghost !== piece.y) {
      ctx.setLineDash([5, 4]);
      for (const [col, row] of cellsOf({ ...piece, y: ghost })) {
        ctx.strokeRect(cellX(col) + 3, cellY(row) + 3, CELL - 6, CELL - 6);
      }
    }
    ctx.restore();
  }
}
