import { roundRectPath, withAlpha } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import { KINDS, SHAPES, type Kind } from '../logic/pieces';
import { layer } from './cache';
import { CELL, GLASS } from './theme';

/** Glow reaches this far past the tile. */
const HALO = 10;

interface TileSet {
  body: Record<Kind, HTMLCanvasElement>;
  halo: Record<Kind, HTMLCanvasElement>;
}

/** An etched mark per shape, so colour is never the only difference. */
function etch(
  ctx: CanvasRenderingContext2D,
  kind: Kind,
  strong: boolean
): void {
  const c = CELL / 2;
  ctx.save();
  ctx.strokeStyle = strong
    ? 'rgba(10, 8, 16, 0.85)'
    : 'rgba(255, 255, 255, 0.38)';
  ctx.fillStyle = ctx.strokeStyle;
  ctx.lineWidth = strong ? 2.4 : 1.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (kind === 'I') {
    ctx.moveTo(c - 5, c - 3);
    ctx.lineTo(c + 5, c - 3);
    ctx.moveTo(c - 5, c + 3);
    ctx.lineTo(c + 5, c + 3);
    ctx.stroke();
  } else if (kind === 'O') {
    ctx.arc(c, c, 5, 0, Math.PI * 2);
    ctx.stroke();
  } else if (kind === 'T') {
    ctx.moveTo(c - 5, c + 2.5);
    ctx.lineTo(c, c - 3.5);
    ctx.lineTo(c + 5, c + 2.5);
    ctx.stroke();
  } else if (kind === 'S' || kind === 'Z') {
    const lean = kind === 'S' ? 1 : -1;
    ctx.moveTo(c - 4, c + 4 * lean);
    ctx.lineTo(c + 4, c - 4 * lean);
    ctx.stroke();
  } else if (kind === 'J') {
    for (const dx of [-5, 0, 5]) {
      ctx.moveTo(c + dx + 1.6, c);
      ctx.arc(c + dx, c, 1.6, 0, Math.PI * 2);
    }
    ctx.fill();
  } else {
    ctx.moveTo(c, c - 5);
    ctx.lineTo(c + 5, c);
    ctx.lineTo(c, c + 5);
    ctx.lineTo(c - 5, c);
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
}

function glassBody(
  ctx: CanvasRenderingContext2D,
  kind: Kind,
  strong: boolean
): void {
  const { core, mid, edge } = GLASS[kind];
  const s = CELL;
  // Lead came around every pane.
  ctx.fillStyle = '#0a0710';
  roundRectPath(ctx, 0.25, 0.25, s - 0.5, s - 0.5, 5);
  ctx.fill();

  const body = ctx.createLinearGradient(0, 0, s, s);
  body.addColorStop(0, mid);
  body.addColorStop(1, edge);
  ctx.fillStyle = body;
  roundRectPath(ctx, 1.5, 1.5, s - 3, s - 3, 4);
  ctx.fill();

  const lit = ctx.createRadialGradient(
    s * 0.48,
    s * 0.55,
    0,
    s * 0.48,
    s * 0.55,
    s * 0.55
  );
  lit.addColorStop(0, withAlpha(core, 0.9));
  lit.addColorStop(0.55, withAlpha(core, 0.25));
  lit.addColorStop(1, withAlpha(core, 0));
  ctx.fillStyle = lit;
  roundRectPath(ctx, 2, 2, s - 4, s - 4, 4);
  ctx.fill();

  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.beginPath();
  ctx.moveTo(3, s - 6);
  ctx.lineTo(3, 6);
  ctx.quadraticCurveTo(3, 3, 6, 3);
  ctx.lineTo(s - 6, 3);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.moveTo(s - 3, 6);
  ctx.lineTo(s - 3, s - 6);
  ctx.quadraticCurveTo(s - 3, s - 3, s - 6, s - 3);
  ctx.lineTo(6, s - 3);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(6.5, 11);
  ctx.lineTo(11, 6.5);
  ctx.stroke();

  etch(ctx, kind, strong);
}

function build(strong: boolean, detail: number): TileSet {
  const body = {} as TileSet['body'];
  const halo = {} as TileSet['halo'];
  for (const kind of KINDS) {
    body[kind] = layer(CELL, CELL, ctx => glassBody(ctx, kind, strong), detail);
    const size = CELL + HALO * 2;
    halo[kind] = layer(
      size,
      size,
      ctx => {
        const c = size / 2;
        const glow = ctx.createRadialGradient(c, c, CELL * 0.3, c, c, c);
        glow.addColorStop(0, withAlpha(GLASS[kind].mid, 0.34));
        glow.addColorStop(1, withAlpha(GLASS[kind].mid, 0));
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, size, size);
      },
      detail
    );
  }
  return { body, halo };
}

export class Tiles {
  private plain: TileSet | null = null;
  private contrast: TileSet | null = null;
  private detail = 2;

  setDetail(detail: number): void {
    if (detail === this.detail) return;
    this.detail = detail;
    this.plain = this.contrast = null;
  }

  private set(): TileSet {
    return getPlayerSettings().highContrast
      ? (this.contrast ??= build(true, this.detail))
      : (this.plain ??= build(false, this.detail));
  }

  draw(
    ctx: CanvasRenderingContext2D,
    kind: Kind,
    x: number,
    y: number,
    size = CELL
  ): void {
    ctx.drawImage(this.set().body[kind], x, y, size, size);
  }

  glow(
    ctx: CanvasRenderingContext2D,
    kind: Kind,
    x: number,
    y: number,
    size = CELL
  ): void {
    const pad = (HALO * size) / CELL;
    ctx.drawImage(
      this.set().halo[kind],
      x - pad,
      y - pad,
      size + pad * 2,
      size + pad * 2
    );
  }

  /** A whole piece in its spawn pose, centred on (cx, cy). */
  piece(
    ctx: CanvasRenderingContext2D,
    kind: Kind,
    cx: number,
    cy: number,
    size: number
  ): void {
    const cells = SHAPES[kind][0];
    const xs = cells.map(c => c[0]);
    const ys = cells.map(c => c[1]);
    const left = cx - ((Math.min(...xs) + Math.max(...xs) + 1) * size) / 2;
    const top = cy - ((Math.min(...ys) + Math.max(...ys) + 1) * size) / 2;
    for (const [x, y] of cells) {
      this.draw(ctx, kind, left + x * size, top + y * size, size);
    }
  }
}
