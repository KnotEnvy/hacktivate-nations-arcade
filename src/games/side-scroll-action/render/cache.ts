/** Backing pixels per logical pixel for cached art. */
export const CACHE_SCALE = 2;

export interface Sprite {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
}

/**
 * Art drawn once to an offscreen canvas. Where there is no DOM (server, some
 * tests) the sprite is empty and drawing it is skipped.
 */
export function makeSprite(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  scale = CACHE_SCALE
): Sprite | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.scale(scale, scale);
  draw(ctx);
  return { canvas, w, h };
}

export function stamp(
  ctx: CanvasRenderingContext2D,
  sprite: Sprite | null,
  x: number,
  y: number,
  w = sprite?.w ?? 0,
  h = sprite?.h ?? 0
): void {
  if (sprite) ctx.drawImage(sprite.canvas, x, y, w, h);
}

const glows = new Map<string, Sprite | null>();

/** A soft round light, cached per colour. Colour must be '#rrggbb'. */
export function glow(color: string): Sprite | null {
  let sprite = glows.get(color);
  if (sprite === undefined) {
    sprite = makeSprite(64, 64, ctx => {
      const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, `${color}ff`);
      g.addColorStop(0.35, `${color}88`);
      g.addColorStop(1, `${color}00`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    });
    glows.set(color, sprite);
  }
  return sprite;
}

export function light(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  alpha = 1
): void {
  const sprite = glow(color);
  if (!sprite || alpha <= 0) return;
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * Math.min(1, alpha);
  ctx.drawImage(sprite.canvas, x - radius, y - radius, radius * 2, radius * 2);
  ctx.globalAlpha = prev;
}

export const clearSprites = (): void => glows.clear();
