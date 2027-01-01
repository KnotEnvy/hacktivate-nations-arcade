// The tube: a layer that fades slowly (the afterglow), a quarter-size copy of
// it for bloom, and the glass in front. The afterglow is kept in field units,
// so it follows the field wherever the layout puts it.
import { getPlayerSettings } from '@/lib/playerSettings';
import { VIEW } from '../data/constants';
import { Beam, type Ctx } from './beam';
import { enterField, layoutFor, uprightAngle, type Layout } from './layout';

interface Layer {
  canvas: HTMLCanvasElement;
  ctx: Ctx;
}

function layer(
  scale: number,
  paint?: (ctx: Ctx) => void,
  w = VIEW.w,
  h: number = VIEW.h
): Layer | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.scale(scale, scale);
  paint?.(ctx);
  return { canvas, ctx };
}

function paintFront(ctx: Ctx): void {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
  for (let y = 0; y < VIEW.h; y += 3) ctx.fillRect(0, y, VIEW.w, 1);
  const g = ctx.createRadialGradient(400, 300, 260, 400, 300, 530);
  g.addColorStop(0, 'rgba(0, 0, 0, 0)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
}

/** A tall tube only darkens toward its corners: scanlines would alias there. */
function paintTallFront(ctx: Ctx, h: number): void {
  const g = ctx.createRadialGradient(400, h / 2, h * 0.3, 400, h / 2, h * 0.66);
  g.addColorStop(0, 'rgba(0, 0, 0, 0)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0.4)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.w, h);
}

export interface Painters {
  /** The base of the frame: everything behind the beam. */
  ground: (ctx: Ctx) => void;
  /** Leaves trails. In field units. */
  moving: (beam: Beam) => void;
  /** Redrawn sharp over the glow, in field units. */
  still: (beam: Beam) => void;
  /** Readouts and notices, in canvas units. */
  over: (beam: Beam) => void;
}

export class Phosphor {
  private glow: Layer | null = null;
  private bloom: Layer | null = null;
  private front: Layer | null = null;
  private tallFront: { h: number; layer: Layer | null } | null = null;
  private stale = 0;

  paint(): void {
    this.glow = layer(2);
    this.bloom = layer(0.25);
    this.front = layer(2, paintFront);
  }

  clear(): void {
    this.glow?.ctx.clearRect(0, 0, VIEW.w, VIEW.h);
    this.stale = 0;
  }

  /** Call once per update, so a paused picture does not fade away. */
  advance(dt: number): void {
    this.stale += dt;
  }

  present(
    ctx: Ctx,
    { ground, moving, still, over }: Painters,
    layout: Layout = layoutFor(VIEW.h)
  ): void {
    // High contrast takes the tube away: plain black, no bloom or scanlines.
    const { highContrast, reducedMotion } = getPlayerSettings();
    ground(ctx);
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    ctx.save();
    enterField(ctx, layout);
    const face = uprightAngle(layout);
    // off the field is off the monitor, as it is on a 4:3 one
    if (layout.tall) {
      ctx.beginPath();
      ctx.rect(0, 0, VIEW.w, VIEW.h);
      ctx.clip();
    }
    const glow = this.glow;
    if (!glow) {
      moving(new Beam(ctx, face));
    } else {
      if (this.stale > 0) {
        const g = glow.ctx;
        g.globalCompositeOperation = 'destination-out';
        // Reduce motion: no trails smeared behind whatever moves.
        const fade = reducedMotion ? 1 : 1 - Math.exp(-this.stale * 26);
        g.fillStyle = `rgba(0, 0, 0, ${fade})`;
        g.fillRect(0, 0, VIEW.w, VIEW.h);
        g.globalCompositeOperation = 'source-over';
        g.lineJoin = 'round';
        g.lineCap = 'round';
        moving(new Beam(g, face));
        this.stale = 0;
        const b = this.bloom;
        if (b) {
          b.ctx.clearRect(0, 0, VIEW.w, VIEW.h);
          b.ctx.drawImage(glow.canvas, 0, 0, VIEW.w, VIEW.h);
        }
      }
      ctx.globalCompositeOperation = 'lighter';
      if (this.bloom && !highContrast) {
        ctx.drawImage(this.bloom.canvas, 0, 0, VIEW.w, VIEW.h);
      }
      ctx.drawImage(glow.canvas, 0, 0, VIEW.w, VIEW.h);
    }
    ctx.globalCompositeOperation = 'lighter';
    still(new Beam(ctx, face));
    ctx.restore();

    ctx.globalCompositeOperation = 'lighter';
    over(new Beam(ctx));
    ctx.restore();

    if (!highContrast) this.drawFront(ctx, layout);
  }

  private drawFront(ctx: Ctx, layout: Layout): void {
    if (!layout.tall) {
      if (this.front)
        ctx.drawImage(this.front.canvas, 0, 0, VIEW.w, VIEW.h);
      return;
    }
    const { h } = layout;
    if (this.tallFront?.h !== h) {
      // a smooth shade loses nothing at half size
      this.tallFront = {
        h,
        layer: layer(0.5, own => paintTallFront(own, h), VIEW.w, h),
      };
    }
    const front = this.tallFront.layer;
    if (!front) return;
    // nearest sample: a gradient this gentle looks the same and costs less
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(front.canvas, 0, 0, VIEW.w, h);
    ctx.restore();
  }
}
