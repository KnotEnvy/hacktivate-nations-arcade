/** A song's sleeve: two plates of art printed on a square of stock. */
import type { Palette, SongDef } from '../content/types';
import { STOCKS } from '../state/progress';
import { H, LayerCache, stamp, W } from './print';
import { paintPlate } from './posters';

/** A song's inks on whichever paper the player has chosen. */
export function stocked(palette: Palette, stockId: string): Palette {
  const paper = STOCKS.find(s => s.id === stockId)?.paper;
  return paper ? { ...palette, paper } : palette;
}

export class Covers {
  private readonly cache = new LayerCache(48);

  private plate(song: SongDef, plate: 0 | 1, size: number) {
    return this.cache.get(`${song.id}:${plate}:${size}`, size, size, ctx =>
      paintPlate(ctx, song.motif, song.palette, plate, size)
    );
  }

  /**
   * `kick` is how far out of register the second plate sits. `paper` null
   * leaves whatever is behind (for big background art).
   */
  draw(
    ctx: CanvasRenderingContext2D,
    song: SongDef,
    x: number,
    y: number,
    size: number,
    kick = 2,
    paper: string | null = song.palette.paper
  ): void {
    if (x > W || y > H) return;
    if (paper) {
      ctx.fillStyle = paper;
      ctx.fillRect(x, y, size, size);
    }
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    stamp(ctx, this.plate(song, 1, size), x + kick, y + kick * 0.6);
    stamp(ctx, this.plate(song, 0, size), x, y);
    ctx.restore();
  }
}
