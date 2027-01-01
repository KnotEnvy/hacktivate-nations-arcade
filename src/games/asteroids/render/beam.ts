// The electron beam: every shape is a stroke with a soft halo round a bright
// core. No shadowBlur, so it costs two strokes.
import { getPlayerSettings } from '@/lib/playerSettings';
import { INK } from './palette';
import { glyph, textWidth } from './vectorFont';

export type Ctx = CanvasRenderingContext2D;
export type Point = [number, number];
export type Align = 'left' | 'center' | 'right';
export interface Lines {
  path: Path2D;
  color: string;
  width: number;
  alpha: number;
}

export class Beam {
  constructor(
    readonly ctx: Ctx,
    /** What something with a right way up must be turned by; see `standing`. */
    readonly face = 0
  ) {}

  /** Runs `paint` with whatever is at (x, y) the right way up on screen. */
  standing(x: number, y: number, paint: (beam: Beam) => void): void {
    if (!this.face) return paint(this);
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(this.face);
    ctx.translate(-x, -y);
    paint(new Beam(ctx));
    ctx.restore();
  }

  /** A faint body under an outline, so a shape reads as solid. */
  fill(
    points: readonly Point[],
    x: number,
    y: number,
    angle: number,
    color: string,
    alpha: number
  ): void {
    const ctx = this.ctx;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    ctx.beginPath();
    points.forEach(([px, py], i) => {
      const tx = x + px * cos - py * sin;
      const ty = y + px * sin + py * cos;
      if (i) ctx.lineTo(tx, ty);
      else ctx.moveTo(tx, ty);
    });
    ctx.closePath();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  /** A ready-cut outline and its inner lines, turned and placed, over a faint
   * body. */
  solid(
    path: Path2D,
    x: number,
    y: number,
    angle: number,
    color: string,
    width: number,
    body: string | null,
    inner: readonly Lines[] = []
  ): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    if (body) {
      ctx.globalAlpha = 0.04;
      ctx.fillStyle = body;
      ctx.fill(path);
    }
    for (const line of [{ path, color, width, alpha: 1 }, ...inner]) {
      ctx.strokeStyle = line.color;
      ctx.globalAlpha = 0.26 * line.alpha;
      ctx.lineWidth = line.width * 4;
      ctx.stroke(line.path);
      ctx.globalAlpha = line.alpha;
      ctx.lineWidth = line.width;
      ctx.stroke(line.path);
    }
    ctx.restore();
  }

  /** Strokes whatever path is current. */
  ink(color: string, width = 1.7, alpha = 1): void {
    const ctx = this.ctx;
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.26 * alpha;
    ctx.lineWidth = width * 4;
    ctx.stroke();
    ctx.globalAlpha = alpha;
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  trace(points: readonly Point[], closed = false): void {
    const ctx = this.ctx;
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i][0], points[i][1]);
    }
    if (closed) ctx.closePath();
  }

  line(
    points: readonly Point[],
    color: string,
    closed = false,
    width = 1.7,
    alpha = 1
  ): void {
    this.ctx.beginPath();
    this.trace(points, closed);
    this.ink(color, width, alpha);
  }

  /** A shape given about its own origin, turned and placed. */
  shape(
    points: readonly Point[],
    x: number,
    y: number,
    angle: number,
    color: string,
    closed = true,
    width = 1.7,
    scale = 1,
    alpha = 1
  ): void {
    const cos = Math.cos(angle) * scale;
    const sin = Math.sin(angle) * scale;
    const ctx = this.ctx;
    ctx.beginPath();
    points.forEach(([px, py], i) => {
      const tx = x + px * cos - py * sin;
      const ty = y + px * sin + py * cos;
      if (i) ctx.lineTo(tx, ty);
      else ctx.moveTo(tx, ty);
    });
    if (closed) ctx.closePath();
    this.ink(color, width, alpha);
  }

  circle(
    x: number,
    y: number,
    r: number,
    color: string,
    width = 1.7,
    alpha = 1
  ): void {
    this.ctx.beginPath();
    this.ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
    this.ink(color, width, alpha);
  }

  /** `y` is the middle of the capitals. */
  text(
    text: string,
    x: number,
    y: number,
    size: number,
    color: string,
    align: Align = 'center',
    alpha = 1
  ): void {
    const width = textWidth(text, size);
    let left =
      align === 'center' ? x - width / 2 : align === 'right' ? x - width : x;
    const unit = size / 6;
    const ctx = this.ctx;
    ctx.beginPath();
    for (const char of text) {
      for (const stroke of glyph(char)) {
        stroke.forEach(([gx, gy], i) => {
          const px = left + gx * unit;
          const py = y - size / 2 + gy * unit;
          if (i) ctx.lineTo(px, py);
          else ctx.moveTo(px, py);
        });
      }
      left += size;
    }
    const weight = Math.max(1.4, size / 11);
    if (getPlayerSettings().highContrast) this.cut(color, weight, alpha);
    else this.ink(color, weight, alpha);
  }

  /** High contrast lettering: no halo, a solid black keyline, full strength. */
  private cut(color: string, width: number, alpha: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = alpha >= 0.35 ? 1 : alpha;
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = width + 4;
    ctx.stroke();
    ctx.strokeStyle = color === INK.dim ? INK.text : color;
    ctx.lineWidth = width * 1.2;
    ctx.stroke();
    ctx.restore();
  }
}
