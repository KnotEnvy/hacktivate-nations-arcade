// The floor's stone stands still, so it is painted once and kept: the map is
// cut into square pieces, each drawn at the screen's own pixel size the first
// time the camera reaches it and copied 1:1 after that. Only flames, the
// stairwell and drifting litter are drawn every frame. A stand-in context (no
// pixels to copy) gets every tile drawn straight onto it instead.

import { BiomePalette, TILE } from '../data/constants';
import { TileMap } from '../dungeon/TileMap';
import { paintTile, paintTileMotion, tileMoves } from './terrain';

/** Tiles along one side of a kept piece. */
const PIECE = 4;
/** Pixels of stone held at once (4 bytes each); pieces out of sight go first. */
const BUDGET = 9_000_000;

interface Piece {
  canvas: HTMLCanvasElement;
  /** Tiles in it with something that moves. */
  moving: Array<[number, number]>;
  usedAt: number;
}

/** The real pixel transform, past any wrapping; null on a stand-in context. */
function pixels(ctx: CanvasRenderingContext2D): DOMMatrix | null {
  if (typeof CanvasRenderingContext2D === 'undefined' || !(ctx instanceof CanvasRenderingContext2D)) return null;
  return CanvasRenderingContext2D.prototype.getTransform.call(ctx);
}

export class Stonework {
  private pieces = new Map<number, Piece>();
  /** Pieces a stand-in context has already been shown. */
  private shown = new Set<number>();
  private held = 0;
  private frame = 0;
  private key = '';

  /** Forget every kept piece. */
  reset(): void {
    this.pieces.clear();
    this.shown.clear();
    this.held = 0;
    this.key = '';
  }

  /**
   * Draw the tiles the camera sees. `scenery` paints what stands on the floor
   * and never moves (the town's houses and lamps); `sceneryKey` names it.
   */
  render(
    ctx: CanvasRenderingContext2D,
    map: TileMap,
    biome: BiomePalette,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    time: number,
    drift: number,
    stairsLocked: boolean,
    scenery: ((g: CanvasRenderingContext2D) => void) | null = null,
    sceneryKey = '',
  ): void {
    const x0 = Math.max(0, Math.floor(camX / TILE));
    const y0 = Math.max(0, Math.floor(camY / TILE));
    const x1 = Math.min(map.cols - 1, Math.floor((camX + viewW) / TILE) + 1);
    const y1 = Math.min(map.rows - 1, Math.floor((camY + viewH) / TILE) + 1);

    const m = pixels(ctx);
    const skew = m !== null && (m.b !== 0 || m.c !== 0 || !(m.a > 0) || m.a !== m.d);
    const look = `${map.cols}x${map.rows}|${map.version}|${biome.id}${biome.floorA}${biome.wallFace}${biome.flameOuter}${biome.flameInner}|${sceneryKey}`;
    if (!m || skew) {
      // No pixels to keep. A stand-in context is shown each piece once, as a
      // real one paints it once; a turned or squashed one gets it every frame.
      const key = `plain|${look}`;
      if (key !== this.key || this.map !== map) {
        this.reset();
        this.key = key;
        this.map = map;
      }
      let fresh = skew;
      for (let py = Math.floor(y0 / PIECE); py <= Math.floor(y1 / PIECE); py++) {
        for (let px = Math.floor(x0 / PIECE); px <= Math.floor(x1 / PIECE); px++) {
          const id = py * Math.ceil(map.cols / PIECE) + px;
          if (!skew && this.shown.has(id)) continue;
          this.shown.add(id);
          fresh = true;
          for (let ty = py * PIECE; ty < (py + 1) * PIECE; ty++) {
            for (let tx = px * PIECE; tx < (px + 1) * PIECE; tx++) paintTile(ctx, map, biome, tx, ty);
          }
        }
      }
      if (fresh) scenery?.(ctx);
      for (let ty = y0; ty <= y1; ty++) {
        for (let tx = x0; tx <= x1; tx++) paintTileMotion(ctx, map, biome, tx, ty, time, drift, stairsLocked);
      }
      return;
    }

    const k = Math.round(m.a * 1000) / 1000;
    const key = `${k}|${look}`;
    if (key !== this.key || this.map !== map) {
      this.reset();
      this.key = key;
      this.map = map;
    }
    this.frame++;

    // An odd scale leaves no whole number of pixels to a piece: each is then
    // painted a little past its edge and laid over its neighbour.
    const span = PIECE * TILE * k;
    const exact = Math.abs(span - Math.round(span)) < 1e-6;
    const side = exact ? Math.round(span) : Math.ceil(span) + 1;
    // Past the map's edge lies the same bedrock, so the view never ends in a
    // black bar: pieces are kept out there too.
    const px0 = Math.floor(camX / TILE / PIECE);
    const py0 = Math.floor(camY / TILE / PIECE);
    const px1 = Math.floor((camX + viewW) / TILE / PIECE);
    const py1 = Math.floor((camY + viewH) / TILE / PIECE);
    const set = CanvasRenderingContext2D.prototype.setTransform as (this: CanvasRenderingContext2D, ...matrix: number[]) => void;
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    set.call(ctx, 1, 0, 0, 1, 0, 0);
    const seen: Piece[] = [];
    for (let py = py0; py <= py1; py++) {
      for (let px = px0; px <= px1; px++) {
        const id = (py + 512) * 4096 + px + 512;
        let piece = this.pieces.get(id);
        if (!piece) {
          piece = this.paint(map, biome, px, py, side, k, exact ? 0 : 1, scenery) ?? undefined;
          if (!piece) continue;
          this.pieces.set(id, piece);
          this.held += side * side;
        }
        piece.usedAt = this.frame;
        seen.push(piece);
        // Whole device pixels: a plain copy, never a resample.
        const left = m.a * px * PIECE * TILE + m.e;
        const top = m.d * py * PIECE * TILE + m.f;
        ctx.drawImage(piece.canvas, exact ? Math.round(left) : Math.floor(left), exact ? Math.round(top) : Math.floor(top));
      }
    }
    set.call(ctx, m.a, m.b, m.c, m.d, m.e, m.f);
    ctx.imageSmoothingEnabled = smooth;
    for (const piece of seen) {
      for (const [tx, ty] of piece.moving) paintTileMotion(ctx, map, biome, tx, ty, time, drift, stairsLocked);
    }
    if (this.held > BUDGET) this.trim();
  }

  private map: TileMap | null = null;

  private paint(
    map: TileMap,
    biome: BiomePalette,
    px: number,
    py: number,
    side: number,
    k: number,
    over: number,
    scenery: ((g: CanvasRenderingContext2D) => void) | null,
  ): Piece | null {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = side;
    const g = canvas.getContext('2d');
    if (!g) return null;
    g.setTransform(k, 0, 0, k, -px * PIECE * TILE * k, -py * PIECE * TILE * k);
    const moving: Array<[number, number]> = [];
    for (let ty = py * PIECE; ty < (py + 1) * PIECE + over; ty++) {
      for (let tx = px * PIECE; tx < (px + 1) * PIECE + over; tx++) {
        paintTile(g, map, biome, tx, ty);
        const own = tx < (px + 1) * PIECE && ty < (py + 1) * PIECE;
        if (own && tileMoves(map, biome, tx, ty)) moving.push([tx, ty]);
      }
    }
    scenery?.(g);
    return { canvas, moving, usedAt: this.frame };
  }

  /** Let go of the pieces longest out of sight, never one on screen now. */
  private trim(): void {
    const old = [...this.pieces].filter(([, p]) => p.usedAt !== this.frame).sort((a, b) => a[1].usedAt - b[1].usedAt);
    for (const [id, piece] of old) {
      if (this.held <= BUDGET) break;
      this.pieces.delete(id);
      this.held -= piece.canvas.width * piece.canvas.height;
    }
  }
}
