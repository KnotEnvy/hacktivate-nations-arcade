// The tube: a layer that fades slowly (the afterglow), a quarter-size copy of
// it for bloom, and the glass in front.
import { createRng } from '@/games/shared/fx/juice';
import { getPlayerSettings } from '@/lib/playerSettings';
import { VIEW } from '../data/constants';
import { Beam, type Ctx } from './beam';

interface Layer {
  canvas: HTMLCanvasElement;
  ctx: Ctx;
}

function layer(scale: number, paint?: (ctx: Ctx) => void): Layer | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = VIEW.w * scale;
  canvas.height = VIEW.h * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.scale(scale, scale);
  paint?.(ctx);
  return { canvas, ctx };
}

function paintGlass(ctx: Ctx): void {
  const g = ctx.createRadialGradient(400, 300, 40, 400, 300, 520);
  g.addColorStop(0, '#06170f');
  g.addColorStop(0.65, '#030b08');
  g.addColorStop(1, '#010302');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // the graticule
  ctx.fillStyle = 'rgba(93, 255, 160, 0.13)';
  for (let x = 40; x < VIEW.w; x += 40) {
    for (let y = 20; y < VIEW.h; y += 40) ctx.fillRect(x, y, 1, 1);
  }
  const rng = createRng(7);
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = `rgba(190, 255, 220, ${0.08 + rng() * 0.22})`;
    const s = rng() < 0.1 ? 2 : 1;
    ctx.fillRect(rng() * VIEW.w, rng() * VIEW.h, s, s);
  }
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

export class Phosphor {
  private glow: Layer | null = null;
  private bloom: Layer | null = null;
  private glass: Layer | null = null;
  private front: Layer | null = null;
  private stale = 0;

  paint(): void {
    this.glow = layer(2);
    this.bloom = layer(0.25);
    this.glass = layer(1, paintGlass);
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

  /** `moving` leaves trails; `still` is redrawn sharp on top. */
  present(
    ctx: Ctx,
    moving: (beam: Beam) => void,
    still: (beam: Beam) => void
  ): void {
    // High contrast takes the tube away: plain black, no bloom or scanlines.
    const { highContrast, reducedMotion } = getPlayerSettings();
    if (this.glass && !highContrast) {
      ctx.drawImage(this.glass.canvas, 0, 0, VIEW.w, VIEW.h);
    } else {
      ctx.fillStyle = highContrast ? '#000000' : '#030b08';
      ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    }
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const glow = this.glow;
    if (!glow) {
      moving(new Beam(ctx));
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
        moving(new Beam(g));
        this.stale = 0;
        const b = this.bloom;
        if (b) {
          b.ctx.clearRect(0, 0, VIEW.w, VIEW.h);
          b.ctx.drawImage(glow.canvas, 0, 0, VIEW.w, VIEW.h);
        }
      }
      ctx.globalCompositeOperation = 'lighter';
      if (this.bloom && !highContrast) {
        ctx.globalAlpha = 1;
        ctx.drawImage(this.bloom.canvas, 0, 0, VIEW.w, VIEW.h);
        ctx.globalAlpha = 1;
      }
      ctx.drawImage(glow.canvas, 0, 0, VIEW.w, VIEW.h);
    }
    ctx.globalCompositeOperation = 'lighter';
    still(new Beam(ctx));
    ctx.restore();
    if (this.front && !highContrast) {
      ctx.drawImage(this.front.canvas, 0, 0, VIEW.w, VIEW.h);
    }
  }
}
