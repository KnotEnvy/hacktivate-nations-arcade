/** Pre-printed note heads and receptors, one per lane, palette and style. */
import type { Palette } from '../content/types';
import { laneShape, LayerCache, PAPER_WHITE, type Layer } from './print';

export const SPRITE_W = 92;
export const SPRITE_H = 76;
/** Half sizes that make the four shapes look equally heavy. */
export const SHAPE_SIZE = [26, 25, 25, 23] as const;

/** Outer lanes print in the first ink, inner lanes in the second. */
export const laneInk = (palette: Palette, lane: number): string =>
  lane === 0 || lane === 3 ? palette.inkA : palette.inkB;

export const otherInk = (palette: Palette, lane: number): string =>
  lane === 0 || lane === 3 ? palette.inkB : palette.inkA;

export class Sprites {
  private readonly cache = new LayerCache(96);

  /** `zoom` is how large it will be drawn, so it is printed sharp. */
  note(
    lane: number,
    palette: Palette,
    style: string,
    highContrast: boolean,
    zoom = 1
  ): Layer | null {
    const key = `n:${lane}:${palette.inkA}:${palette.inkB}:${style}:${highContrast}:${zoom}`;
    return this.cache.get(
      key,
      SPRITE_W,
      SPRITE_H,
      ctx => {
        const cx = SPRITE_W / 2;
        const cy = SPRITE_H / 2;
        const s = SHAPE_SIZE[lane];
        const ink = laneInk(palette, lane);

        // The second plate, printed off register.
        ctx.fillStyle = otherInk(palette, lane);
        laneShape(ctx, lane, cx + 3.5, cy + 3.5, s);
        ctx.fill();

        ctx.fillStyle = ink;
        laneShape(ctx, lane, cx, cy, s);
        ctx.fill();
        ctx.lineJoin = 'round';
        ctx.strokeStyle = palette.over;
        ctx.lineWidth = highContrast ? 5 : 3.2;
        ctx.stroke();

        const inner = lane === 1 ? cy + 3 : cy;
        ctx.fillStyle = PAPER_WHITE;
        if (style === 'keyline') {
          laneShape(ctx, lane, cx, inner, s * 0.66);
          ctx.fill();
          ctx.fillStyle = ink;
          laneShape(ctx, lane, cx, inner, s * 0.3);
          ctx.fill();
        } else if (style === 'dots') {
          for (let y = -12; y <= 12; y += 8) {
            for (let x = -12; x <= 12; x += 8) {
              if (Math.abs(x) + Math.abs(y) > 16) continue;
              ctx.beginPath();
              ctx.arc(cx + x, inner + y, 2.6, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        } else if (style === 'stripe') {
          ctx.save();
          laneShape(ctx, lane, cx, inner, s * 0.62);
          ctx.clip();
          for (let x = -30; x < 30; x += 7) {
            ctx.fillRect(cx + x, cy - 30, 3, 60);
          }
          ctx.restore();
        } else {
          laneShape(ctx, lane, cx, inner, s * (highContrast ? 0.5 : 0.4));
          ctx.fill();
        }
      },
      2 * zoom
    );
  }

  receptor(
    lane: number,
    palette: Palette,
    down: boolean,
    zoom = 1
  ): Layer | null {
    const key = `r:${lane}:${palette.inkA}:${palette.inkB}:${down}:${zoom}`;
    return this.cache.get(
      key,
      SPRITE_W,
      SPRITE_H,
      ctx => {
        const cx = SPRITE_W / 2;
        const cy = SPRITE_H / 2;
        const s = SHAPE_SIZE[lane] + 3;
        const ink = laneInk(palette, lane);
        ctx.lineJoin = 'round';
        ctx.fillStyle = down ? ink : PAPER_WHITE;
        laneShape(ctx, lane, cx, cy, s);
        ctx.fill();
        ctx.strokeStyle = palette.over;
        ctx.lineWidth = 4.5;
        ctx.stroke();
        ctx.strokeStyle = down ? PAPER_WHITE : ink;
        ctx.lineWidth = 4;
        laneShape(ctx, lane, cx, lane === 1 ? cy + 2 : cy, s * 0.6);
        ctx.stroke();
      },
      2 * zoom
    );
  }

  clear(): void {
    this.cache.clear();
  }
}
